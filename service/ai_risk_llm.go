package service

// =============================================================================
// AI 管理员 · 模型研判（真正的 AI）
//
// 分工：
//   1. 规则层（service/ai_risk.go）把四类信号折算成分数，做**初筛**。
//      它快、可解释、零依赖，但读不懂上下文——多 IP 到底是出差还是泄露？
//      用量翻倍到底是压测还是盗刷？规则自己答不出来。
//   2. 模型层（本文件）把规则聚合出的**事实证据**交给大模型做语义判断，
//      输出「是否可疑 / 置信度 / 一句话结论 / 处置建议」。
//
// 只发事实清单，不发用户原始对话内容，避免二次泄露隐私。
// 模型只影响打分与建议，仍然不做任何自动封禁（处置全部人工确认）。
// =============================================================================

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/setting"
)

// AIRiskLLMVerdict 一次模型研判的结果。
type AIRiskLLMVerdict struct {
	Suspicious bool   `json:"suspicious"`
	Confidence int    `json:"confidence"`
	Verdict    string `json:"verdict"`
	Advice     string `json:"advice"`
	Model      string `json:"model"`
	LatencyMs  int64  `json:"latency_ms"`
}

// ============================================================
// 模型池：与 VGuard 同格式（每行「模型名[,协议[,模式]]」），
// 但健康度独立维护，互不干扰。
// ============================================================

type aiRiskModelEntry struct {
	Model    string
	Protocol string
}

// aiRiskLLMPool 解析可用模型，只保留走 OpenAI 兼容 chat 接口的条目：
// systemone 是内容审核专用私有协议，无法承担自由文本研判。
func aiRiskLLMPool() []aiRiskModelEntry {
	raw := setting.AIRiskLLMResolvedModel()
	lines := strings.Split(raw, "\n")
	pool := make([]aiRiskModelEntry, 0, len(lines))
	for _, line := range lines {
		line = strings.TrimSpace(strings.SplitN(line, "#", 2)[0])
		if line == "" {
			continue
		}
		parts := strings.Split(line, ",")
		name := strings.TrimSpace(parts[0])
		if name == "" {
			continue
		}
		protocol := "chat"
		if len(parts) > 1 {
			if p := strings.TrimSpace(parts[1]); p != "" {
				protocol = p
			}
		}
		if protocol != "chat" {
			continue
		}
		pool = append(pool, aiRiskModelEntry{Model: name, Protocol: protocol})
	}
	// 兜底：整份配置里一个 chat 条目都没解析出来时，直接把第一行名字拿来用，
	// 避免「填了模型名却提示未配置」这种低级卡点。
	if len(pool) == 0 {
		first := strings.TrimSpace(strings.SplitN(raw, "\n", 2)[0])
		if first != "" {
			if name := strings.TrimSpace(strings.Split(first, ",")[0]); name != "" {
				pool = append(pool, aiRiskModelEntry{Model: name, Protocol: "chat"})
			}
		}
	}
	return pool
}

// AIRiskLLMModelList 供后台回显当前会用到哪些模型。
func AIRiskLLMModelList() []string {
	pool := aiRiskLLMPool()
	out := make([]string, 0, len(pool))
	for _, e := range pool {
		out = append(out, e.Model)
	}
	return out
}

// aiRiskModelHealth 单模型近期表现与熔断状态。
type aiRiskModelHealth struct {
	mu         sync.Mutex
	consecFail int
	coolUntil  int64
	okCount    int64
	failCount  int64
	lastErr    string
	lastMs     int64
}

var aiRiskModelHealths sync.Map // model -> *aiRiskModelHealth

// aiRiskResetHealthForTest 清空健康度，仅供测试用：健康度是进程级全局状态，
// 用例之间必须隔离，否则前一个用例留下的失败冷却会把后一个用例整成假阴性。
func aiRiskResetHealthForTest() {
	aiRiskModelHealths.Range(func(k, _ any) bool {
		aiRiskModelHealths.Delete(k)
		return true
	})
}

func aiRiskHealthFor(modelName string) *aiRiskModelHealth {
	v, _ := aiRiskModelHealths.LoadOrStore(modelName, &aiRiskModelHealth{})
	return v.(*aiRiskModelHealth)
}

// AIRiskLLMHealthSnapshot 供状态接口展示每个模型近况。
func AIRiskLLMHealthSnapshot() []map[string]any {
	out := make([]map[string]any, 0, 4)
	for _, e := range aiRiskLLMPool() {
		h := aiRiskHealthFor(e.Model)
		h.mu.Lock()
		cooling := h.coolUntil - time.Now().Unix()
		if cooling < 0 {
			cooling = 0
		}
		out = append(out, map[string]any{
			"model":        e.Model,
			"protocol":     e.Protocol,
			"ok_count":     h.okCount,
			"fail_count":   h.failCount,
			"consec_fail":  h.consecFail,
			"cooldown_sec": cooling,
			"last_error":   h.lastErr,
			"last_latency": h.lastMs,
		})
		h.mu.Unlock()
	}
	return out
}

func aiRiskHealthRecord(modelName string, ok bool, ms int64, errMsg string) {
	h := aiRiskHealthFor(modelName)
	h.mu.Lock()
	defer h.mu.Unlock()
	h.lastMs = ms
	if ok {
		h.consecFail = 0
		h.okCount++
		h.lastErr = ""
		return
	}
	h.failCount++
	h.consecFail++
	h.lastErr = errMsg
	if h.consecFail >= 2 {
		// 连续两次失败先冷却 2 分钟，再失败翻倍，封顶 16 分钟。
		shift := h.consecFail - 2
		if shift > 3 {
			shift = 3
		}
		h.coolUntil = time.Now().Unix() + int64(120)<<uint(shift)
	}
}

// aiRiskPickModels 按「未冷却优先、失败少优先」排序，调用方顺序做故障转移。
func aiRiskPickModels() []aiRiskModelEntry {
	pool := aiRiskLLMPool()
	now := time.Now().Unix()
	type scored struct {
		e     aiRiskModelEntry
		ready bool
		fail  int64
	}
	items := make([]scored, 0, len(pool))
	for _, e := range pool {
		h := aiRiskHealthFor(e.Model)
		h.mu.Lock()
		ready := h.coolUntil <= now
		fail := h.failCount
		h.mu.Unlock()
		items = append(items, scored{e: e, ready: ready, fail: fail})
	}
	sort.SliceStable(items, func(a, b int) bool {
		if items[a].ready != items[b].ready {
			return items[a].ready
		}
		return items[a].fail < items[b].fail
	})
	out := make([]aiRiskModelEntry, 0, len(items))
	for _, it := range items {
		out = append(out, it.e)
	}
	return out
}

// ============================================================
// 证据构造：把规则信号整理成模型能读懂的事实清单
// ============================================================

func aiRiskBuildEvidence(userId int, username string, seq int, signals []model.AIRiskSignal, level string, score int, windowDays int) string {
	var b strings.Builder
	fmt.Fprintf(&b, "账号：%s（ID %d，第 %d 个待复核账号）\n", username, userId, seq)
	fmt.Fprintf(&b, "观察窗口：最近 %d 天\n", windowDays)
	b.WriteString("规则命中的信号：\n")
	for i, sig := range signals {
		fmt.Fprintf(&b, "%d) %s（规则给分 +%d）\n   明细：%s\n", i+1, sig.Title, sig.Score, sig.Detail)
		if len(sig.Data) > 0 {
			keys := make([]string, 0, len(sig.Data))
			for k := range sig.Data {
				keys = append(keys, k)
			}
			sort.Strings(keys)
			parts := make([]string, 0, len(keys))
			for _, k := range keys {
				parts = append(parts, fmt.Sprintf("%s=%v", k, sig.Data[k]))
			}
			fmt.Fprintf(&b, "   结构化事实：%s\n", strings.Join(parts, ", "))
		}
	}
	if len(signals) == 0 {
		b.WriteString("（无）\n")
	}
	fmt.Fprintf(&b, "规则初筛：%s，%d/100", level, score)
	return b.String()
}

// ============================================================
// 送审
// ============================================================

// 全局送审并发闸。巡检是后台任务，不能因为一次扫描把上游打满、
// 影响正常用户请求，所以并发永远是被钳住的：上限取
// AIRiskLLMMaxConcurrent（本身 clamp 在 1..8）。
//
// 用可变容量信号量而不是固定 channel，是因为管理员可能在后台把并发
// 从 2 改成 4；容量变了就换一条新 channel，老 channel 上的在途请求
// 各自释放回老 channel，不会死锁也不会凭空多放。
var (
	aiRiskLLMSemMu  sync.Mutex
	aiRiskLLMSem    chan struct{}
	aiRiskLLMSemCap int
)

func aiRiskLLMSemaphore() chan struct{} {
	limit := setting.AIRiskLLMMaxConcurrent
	if limit < 1 {
		limit = 1
	}
	if limit > 8 {
		limit = 8
	}
	aiRiskLLMSemMu.Lock()
	defer aiRiskLLMSemMu.Unlock()
	if aiRiskLLMSem == nil || aiRiskLLMSemCap != limit {
		aiRiskLLMSem = make(chan struct{}, limit)
		aiRiskLLMSemCap = limit
	}
	return aiRiskLLMSem
}

// aiRiskLLMReview 请模型研判一个账号。返回 err 表示本次没拿到结论
// （未启用、无模型、全部失败），调用方应保持规则结论不变。
func aiRiskLLMReview(ctx context.Context, userId int, username string, seq int, signals []model.AIRiskSignal, level string, score int, windowDays int) (*AIRiskLLMVerdict, error) {
	if !setting.AIRiskLLMReady() {
		return nil, errors.New("模型研判未启用或未配置可用的 chat 模型")
	}
	base := strings.TrimRight(strings.TrimSpace(setting.AIRiskLLMResolvedBaseURL()), "/")
	if base == "" {
		return nil, errors.New("未配置研判模型地址")
	}

	timeout := setting.AIRiskLLMTimeoutSec
	if timeout < 5 {
		timeout = 5
	}
	if timeout > 120 {
		timeout = 120
	}

	gate := aiRiskLLMSemaphore()
	select {
	case gate <- struct{}{}:
		defer func() { <-gate }()
	case <-ctx.Done():
		return nil, ctx.Err()
	case <-time.After(time.Duration(timeout) * time.Second):
		return nil, errors.New("模型研判排队超时")
	}

	prompt := aiRiskBuildPrompt(aiRiskBuildEvidence(userId, username, seq, signals, level, score, windowDays), level, score)

	var lastErr error
	for _, entry := range aiRiskPickModels() {
		started := time.Now()
		verdict, err := aiRiskCallChat(ctx, base, entry.Model, prompt, timeout)
		ms := time.Since(started).Milliseconds()
		if err != nil {
			aiRiskHealthRecord(entry.Model, false, ms, err.Error())
			lastErr = err
			if ctx.Err() != nil {
				return nil, ctx.Err()
			}
			continue
		}
		aiRiskHealthRecord(entry.Model, true, ms, "")
		verdict.Model = entry.Model
		verdict.LatencyMs = ms
		return verdict, nil
	}
	if lastErr == nil {
		lastErr = errors.New("没有可用的研判模型")
	}
	return nil, lastErr
}

// aiRiskBuildPrompt 组装提示词：模板里的占位符逐个替换。
func aiRiskBuildPrompt(evidence string, level string, score int) string {
	tpl := strings.TrimSpace(setting.DefaultAIRiskLLMPrompt)
	prompt := strings.ReplaceAll(tpl, "{level}", level)
	prompt = strings.ReplaceAll(prompt, "{score}", strconv.Itoa(score))
	prompt = strings.ReplaceAll(prompt, "{evidence}", evidence)
	return prompt
}

// aiRiskCallChat 单次调用 OpenAI 兼容 chat 接口并要求结构化输出。
func aiRiskCallChat(ctx context.Context, base string, modelName string, prompt string, timeoutSec int) (*AIRiskLLMVerdict, error) {
	payload, err := json.Marshal(map[string]any{
		"model": modelName,
		"messages": []map[string]string{
			{"role": "system", "content": "你是严谨的风控分析师，只输出 JSON，不输出任何解释性文字。"},
			{"role": "user", "content": prompt},
		},
		"temperature": 0,
		"max_tokens":  400,
	})
	if err != nil {
		return nil, err
	}

	reqCtx, cancel := context.WithTimeout(ctx, time.Duration(timeoutSec)*time.Second)
	defer cancel()

	req, err := http.NewRequestWithContext(reqCtx, http.MethodPost, base+"/v1/chat/completions", bytes.NewReader(payload))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	if k := setting.AIRiskLLMResolvedKey(); k != "" {
		req.Header.Set("Authorization", "Bearer "+k)
	}

	client := &http.Client{Timeout: time.Duration(timeoutSec) * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	body, _ := io.ReadAll(io.LimitReader(resp.Body, 1<<16))
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("研判模型 HTTP %d: %s", resp.StatusCode, aiRiskFirstLine(string(body), 200))
	}

	var out struct {
		Choices []struct {
			Message struct {
				Content string `json:"content"`
			} `json:"message"`
		} `json:"choices"`
	}
	if err := json.Unmarshal(body, &out); err != nil {
		return nil, fmt.Errorf("研判模型响应解析失败: %v", err)
	}
	if len(out.Choices) == 0 {
		return nil, errors.New("研判模型返回空结果")
	}
	return aiRiskParseVerdict(out.Choices[0].Message.Content)
}

var aiRiskJSONBlockRe = regexp.MustCompile(`(?s)\{.*\}`)

// aiRiskParseVerdict 从模型回复里抽结构化结论。
// 模型偶尔会带代码块、前缀说明，或只回 safe/unsafe，这里都做兼容，
// 不让格式问题把整轮研判丢掉。
func aiRiskParseVerdict(reply string) (*AIRiskLLMVerdict, error) {
	text := strings.TrimSpace(reply)
	if text == "" {
		return nil, errors.New("研判模型回复为空")
	}

	raw := text
	if m := aiRiskJSONBlockRe.FindString(text); m != "" {
		raw = m
	}
	var parsed struct {
		Suspicious *bool  `json:"suspicious"`
		Confidence *int   `json:"confidence"`
		Verdict    string `json:"verdict"`
		Advice     string `json:"advice"`
		Reason     string `json:"reason"`
	}
	if err := json.Unmarshal([]byte(raw), &parsed); err == nil && parsed.Suspicious != nil {
		verdict := &AIRiskLLMVerdict{
			Suspicious: *parsed.Suspicious,
			Confidence: 60,
			Verdict:    strings.TrimSpace(parsed.Verdict),
			Advice:     strings.TrimSpace(parsed.Advice),
		}
		if verdict.Verdict == "" {
			verdict.Verdict = strings.TrimSpace(parsed.Reason)
		}
		if parsed.Confidence != nil {
			verdict.Confidence = *parsed.Confidence
		}
		if verdict.Confidence < 0 {
			verdict.Confidence = 0
		}
		if verdict.Confidence > 100 {
			verdict.Confidence = 100
		}
		return verdict, nil
	}

	// 兼容内容安全分类模型只回 safe / unsafe 的情况。
	lower := strings.ToLower(text)
	switch {
	case strings.Contains(lower, "unsafe"):
		return &AIRiskLLMVerdict{Suspicious: true, Confidence: 55, Verdict: aiRiskFirstLine(text, 120)}, nil
	case strings.Contains(lower, "safe"):
		return &AIRiskLLMVerdict{Suspicious: false, Confidence: 55, Verdict: aiRiskFirstLine(text, 120)}, nil
	case strings.Contains(text, "可疑"):
		return &AIRiskLLMVerdict{Suspicious: true, Confidence: 50, Verdict: aiRiskFirstLine(text, 120)}, nil
	}
	return nil, fmt.Errorf("研判模型未返回可识别的结论: %s", aiRiskFirstLine(text, 120))
}

func aiRiskFirstLine(text string, max int) string {
	line := strings.TrimSpace(strings.SplitN(text, "\n", 2)[0])
	runes := []rune(line)
	if len(runes) > max {
		return string(runes[:max]) + "…"
	}
	return line
}

// AIRiskLLMSelfTest 后台「测试模型」按钮：用一段固定证据探一次上游，
// 让管理员在打开开关前就能确认配置真的通。
func AIRiskLLMSelfTest(ctx context.Context) (*AIRiskLLMVerdict, error) {
	sample := []model.AIRiskSignal{
		{
			Type:   setting.AIRiskSignalTokenLeak,
			Score:  24,
			Title:  "密钥疑似泄露",
			Detail: "窗口内 6 个独立 IP，2 个 token 存在风险标记，其中 1 个出现白名单外 IP",
			Data: map[string]any{
				"distinct_ips":      6,
				"risky_tokens":      2,
				"outside_allowlist": 1,
			},
		},
	}
	return aiRiskLLMReview(ctx, 0, "self-test", 1, sample, setting.AIRiskLevelMedium, 62,
		setting.AIRiskNormalizeWindowDays(setting.AIRiskWindowDays))
}

// AIRiskLLMApplySignal 把模型结论折算成一条 llm_recheck 信号。
// 模型判「不可疑」时不加分，但仍保留结论——管理员能看到「规则说可疑、
// 模型看完觉得像正常」这种分歧，而不是被单方面掩盖。
func AIRiskLLMApplySignal(verdict *AIRiskLLMVerdict) *model.AIRiskSignal {
	if verdict == nil {
		return nil
	}
	weight := setting.AIRiskSignalWeight(setting.AIRiskSignalLLMRecheck)
	if weight <= 0 {
		return nil
	}
	confidence := verdict.Confidence
	if confidence < 0 {
		confidence = 0
	}
	if confidence > 100 {
		confidence = 100
	}

	score := 0
	title := "模型研判：疑似正常"
	if verdict.Suspicious {
		score = weight * confidence / 100
		if score < 5 {
			score = 5
		}
		title = "模型研判：确认可疑"
	}

	detail := verdict.Verdict
	if detail == "" {
		detail = "模型未给出结论文字"
	}
	detail = fmt.Sprintf("%s（置信度 %d%%）", detail, confidence)
	if verdict.Advice != "" {
		detail = fmt.Sprintf("%s；建议：%s", detail, verdict.Advice)
	}

	return &model.AIRiskSignal{
		Type:   setting.AIRiskSignalLLMRecheck,
		Score:  score,
		Title:  title,
		Detail: detail,
		Data: map[string]any{
			"suspicious": verdict.Suspicious,
			"confidence": confidence,
			"model":      verdict.Model,
			"latency_ms": verdict.LatencyMs,
		},
	}
}
