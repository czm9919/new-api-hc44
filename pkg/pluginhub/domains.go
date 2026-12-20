package pluginhub

import "github.com/czm9919/delta-api/model"

// DomainCatalog is the compiled-in catalog of the frontend domain plugins
// (the PLUGIN_DOMAINS list of web/scripts/ensure-plugin-stubs.mjs, with the
// package.json metadata of each domain in the new-api-plugins repo). The
// backend build cannot read the web tree or the plugins repo, so the list is
// frozen here and refreshed when either side changes.
type DomainCatalog struct {
	Domain      string
	Package     string // @hc63-plugin/<domain>
	Title       string
	TitleZh     string
	Description string
	Author      string
	Version     string
}

// domainCatalog is sorted by domain for stable listings.
var domainCatalog = []DomainCatalog{
	{Domain: "accel", Package: "@hc63-plugin/accel", Title: "Accel", TitleZh: "加速专线", Version: "3.4.0"},
	{Domain: "ai-risk", Package: "@hc63-plugin/ai-risk", Title: "AI Risk", TitleZh: "AI 风控", Version: "3.4.0"},
	{Domain: "buy", Package: "@hc63-plugin/buy", Title: "Buy", TitleZh: "购买", Version: "3.4.0"},
	{Domain: "channel-health", Package: "@hc63-plugin/channel-health", Title: "Channel Health", TitleZh: "渠道巡检", Version: "3.4.0"},
	{Domain: "chat", Package: "@hc63-plugin/chat", Title: "Chat", TitleZh: "聊天", Version: "3.4.0"},
	{Domain: "consumption-rank", Package: "@hc63-plugin/consumption-rank", Title: "Consumption Rank", TitleZh: "消耗排行", Version: "3.4.0"},
	{Domain: "cost-insight", Package: "@hc63-plugin/cost-insight", Title: "Cost Insight", TitleZh: "成本洞察", Version: "3.4.0"},
	{Domain: "enhanced-settings", Package: "@hc63-plugin/enhanced-settings", Title: "Enhanced Settings", TitleZh: "扩展设置", Version: "3.4.0"},
	{Domain: "key-pool", Package: "@hc63-plugin/key-pool", Title: "Key Pool", TitleZh: "号池", Version: "3.4.0"},
	{Domain: "lab", Package: "@hc63-plugin/lab", Title: "Lab", TitleZh: "实验室", Version: "3.4.0"},
	{Domain: "model-deployments", Package: "@hc63-plugin/model-deployments", Title: "Model Deployments", TitleZh: "模型部署", Version: "3.4.0"},
	{Domain: "performance-metrics", Package: "@hc63-plugin/performance-metrics", Title: "Performance Metrics", TitleZh: "性能指标", Version: "3.4.0"},
	{Domain: "playground", Package: "@hc63-plugin/playground", Title: "Playground", TitleZh: "操练场", Version: "3.4.0"},
	{Domain: "rankings", Package: "@hc63-plugin/rankings", Title: "Rankings", TitleZh: "排行榜", Version: "3.4.0"},
	{Domain: "request-processing", Package: "@hc63-plugin/request-processing", Title: "Request Processing", TitleZh: "请求处理", Version: "3.4.0"},
	{Domain: "security-overview", Package: "@hc63-plugin/security-overview", Title: "Security Overview", TitleZh: "安全概览", Version: "3.4.0"},
	{Domain: "subscriptions", Package: "@hc63-plugin/subscriptions", Title: "Subscriptions", TitleZh: "订阅套餐", Version: "3.4.0"},
	{Domain: "system-info", Package: "@hc63-plugin/system-info", Title: "System Info", TitleZh: "系统信息", Version: "3.4.0"},
	{Domain: "system-update", Package: "@hc63-plugin/system-update", Title: "System Update", TitleZh: "系统更新", Version: "3.4.0"},
	{Domain: "task-plugins", Package: "@hc63-plugin/task-plugins", Title: "Task Plugins", TitleZh: "任务插件", Version: "3.4.0"},
	{Domain: "token-risk", Package: "@hc63-plugin/token-risk", Title: "Token Risk", TitleZh: "令牌风控", Version: "3.4.0"},
}

// DomainCatalog returns the compiled-in domain catalog.
func DomainCatalogEntries() []DomainCatalog {
	out := make([]DomainCatalog, len(domainCatalog))
	copy(out, domainCatalog)
	return out
}

// IsKnownDomain reports whether domain is in the compiled-in catalog.
func IsKnownDomain(domain string) bool {
	for _, entry := range domainCatalog {
		if entry.Domain == domain {
			return true
		}
	}
	return false
}

// SyncPluginRegistry upserts every catalog domain into the plugin_records
// table. Missing domains are installed disabled (the web console shows the
// not-installed placeholder until an administrator enables them); existing
// rows keep their enabled flag and config but get refreshed metadata.
func SyncPluginRegistry() error {
	records := make([]model.PluginRecord, 0, len(domainCatalog))
	for _, entry := range domainCatalog {
		records = append(records, model.PluginRecord{
			Domain:      entry.Domain,
			Title:       entry.Title,
			TitleZh:     entry.TitleZh,
			Description: entry.Description,
			Author:      entry.Author,
			Version:     entry.Version,
		})
	}
	return model.UpsertPluginRecords(records)
}
