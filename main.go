package main

import (
	"bytes"
	"context"
	"embed"
	"errors"
	"html"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"strconv"
	"strings"
	"syscall"
	"time"

	"github.com/czm9919/delta-api/common"
	"github.com/czm9919/delta-api/constant"
	"github.com/czm9919/delta-api/controller"
	"github.com/czm9919/delta-api/i18n"
	"github.com/czm9919/delta-api/logger"
	"github.com/czm9919/delta-api/middleware"
	"github.com/czm9919/delta-api/model"
	"github.com/czm9919/delta-api/pkg/pluginhub"
	"github.com/czm9919/delta-api/oauth"
	"github.com/czm9919/delta-api/pkg/jsplugin"
	perfmetrics "github.com/czm9919/delta-api/pkg/perf_metrics"
	"github.com/czm9919/delta-api/pkg/wsmanager"
	"github.com/czm9919/delta-api/relay"
	"github.com/czm9919/delta-api/relay/requestplugin"
	kitutil "github.com/czm9919/delta-api/relaykit/relayconvert/kitutil"
	"github.com/czm9919/delta-api/router"
	"github.com/czm9919/delta-api/service"
	"github.com/czm9919/delta-api/service/authz"
	_ "github.com/czm9919/delta-api/setting/performance_setting"
	"github.com/czm9919/delta-api/setting/ratio_setting"

	"github.com/bytedance/gopkg/util/gopool"
	"github.com/gin-gonic/gin"
	"github.com/joho/godotenv"

	_ "net/http/pprof"
)

//go:embed web/dist
var buildFS embed.FS

//go:embed web/dist/index.html
var indexPage []byte

func main() {
	if len(os.Args) > 1 && os.Args[1] == "plugin" {
		os.Exit(jsplugin.RunCLI(os.Args[2:], os.Stdout, os.Stderr))
	}
	// B06：ldflags 没注入版本号时回落到编译期 embed 的 VERSION 文件。
	// 必须在任何日志/接口暴露版本号之前执行。
	applyEmbeddedVersion()
	startTime := time.Now()
	kitutil.SetLogging(common.SysLog, func(message string) {
		logger.LogError(nil, message)
	})
	kitutil.SetSystemErrorLogging(common.SysError)

	err := InitResources()
	if err != nil {
		common.FatalLog(common.LogText("failed to initialize resources: %s", err.Error()))
		return
	}

	common.SysLog(common.LogText("Delta API %s started", common.Version))
	if os.Getenv("GIN_MODE") != "debug" {
		gin.SetMode(gin.ReleaseMode)
	}
	if common.DebugEnabled {
		common.SysLog(common.LogText("running in debug mode"))
	}

	kitutil.Debug.Store(common.DebugEnabled)

	defer func() {
		err := model.CloseDB()
		if err != nil {
			common.FatalLog(common.LogText("failed to close database: %s", err.Error()))
		}
	}()

	if common.RedisEnabled {
		// for compatibility with old versions
		common.MemoryCacheEnabled = true
	}
	if common.MemoryCacheEnabled {
		common.SysLog(common.LogText("memory cache enabled"))
		common.SysLog(common.LogText("sync frequency: %d seconds", common.SyncFrequency))

		// Add panic recovery and retry for InitChannelCache
		func() {
			defer func() {
				if r := recover(); r != nil {
					common.SysLog(common.LogText("InitChannelCache panic: %v, retrying once", r))
					// Retry once
					_, _, fixErr := model.FixAbility()
					if fixErr != nil {
						common.FatalLog(common.LogText("InitChannelCache failed: %s", fixErr.Error()))
					}
				}
			}()
			model.InitChannelCache()
		}()

		go model.SyncChannelCache(common.SyncFrequency)
	}
	wsmanager.StartSubscriber(context.Background())

	// Warm pricing after channel cache initialization so Advanced Custom
	// endpoint inference can read cached route settings on first request.
	model.GetPricing()

	// The first plugin sync finishes before the server accepts requests, so no
	// request runs without the uploaded plugins.
	controller.SyncTaskPluginsOnce()

	// Every node reloads a topic within seconds of a write to it on any node.
	// The periodic reloads below stay for writes that do not bump a topic.
	service.RegisterSyncTopic(model.SyncTopicOptions, func(context.Context) error { return model.LoadOptionsFromDatabase() })
	if common.MemoryCacheEnabled || common.IsMasterNode {
		service.RegisterSyncTopic(model.SyncTopicChannels, func(ctx context.Context) error {
			if common.MemoryCacheEnabled {
				model.InitChannelCache()
			}
			return service.ScanScheduledPlugins(ctx)
		})
	}
	service.RegisterSyncTopic(model.SyncTopicAuthz, func(context.Context) error { return authz.ReloadPolicy() })
	service.RegisterSyncTopic(model.SyncTopicPlugins, controller.SyncTaskPluginsOnceContext)
	service.RegisterSyncTopic(model.SyncTopicOAuthProviders, func(context.Context) error { return oauth.LoadCustomProviders() })
	service.RegisterSyncTopic(model.SyncTopicModels, func(context.Context) error {
		model.RefreshPricing()
		return nil
	})
	if !common.RedisEnabled {
		// With Redis every node shares the plan cache.
		service.RegisterSyncTopic(model.SyncTopicSubscriptionPlans, func(context.Context) error { return model.PurgeSubscriptionPlanCache() })
	}
	service.StartNodeSync()

	// 热更新配置
	go model.SyncOptions(common.SyncFrequency)
	go controller.SyncTaskPlugins()

	// 周期性重载授权策略，保证多节点/多 master 部署下权限变更能传播到每个实例
	go authz.StartPolicySync(common.SyncFrequency)

	// 数据看板
	go model.UpdateQuotaData()

	// 官方定价自动同步（hc42）：按 OFFICIAL_PRICING_SYNC_INTERVAL 周期拉官方价目表，
	// 落成快照供 /rankings 价格榜使用。间隔为 0 时退化成只靠管理端手动刷新。
	controller.StartOfficialPricingAutoSync()

	// CHANNEL_UPDATE_FREQUENCY schedules the update of all balances, a system
	// task registered below.
	if os.Getenv("CHANNEL_UPDATE_FREQUENCY") != "" {
		if _, err := strconv.Atoi(os.Getenv("CHANNEL_UPDATE_FREQUENCY")); err != nil {
			common.FatalLog(common.LogText("failed to parse CHANNEL_UPDATE_FREQUENCY: %s", err.Error()))
		}
	}

	// Codex credential auto-refresh check every 10 minutes, refresh when expires within 1 day
	service.StartCodexCredentialAutoRefreshTask()

	// Plugin credential refresh before expiry, on the master node every minute
	service.StartPluginCredentialRefreshTask()

	// Subscription quota reset task (daily/weekly/monthly/custom)
	service.StartSubscriptionQuotaResetTask()

	// 号池「每日自动赠送号池余额」定时任务
	service.StartKeyPoolDailyGiftTask()

	// 用量异常提醒任务（B105）：当日消耗远超近几日日均时通知用户
	service.StartUsageAlertTask()

	// 号池健康守卫：某分组渠道全挂立即告警，恢复时告知；自动禁用占比过高提前预警
	service.StartPoolHealthGuard()

	// 每日战报：每天固定时刻把昨日的请求量、消耗、新增与渠道健康推给 root
	service.StartDailyReportTask()

	// Report this process as a system instance so the System Info page can show
	// all currently alive nodes in multi-instance deployments.
	service.StartSystemInstanceReporter()

	// Wire task polling adaptor factory (breaks service -> relay import cycle).
	// Must run before the system task runner starts: the async_task_poll handler
	// calls service.RunTaskPollingOnce, which needs this factory set.
	service.GetTaskAdaptorFunc = func(platform constant.TaskPlatform) service.TaskPollingAdaptor {
		a := relay.GetTaskAdaptor(platform)
		if a == nil {
			return nil
		}
		return a
	}
	service.ReportTaskFunc = requestplugin.ReportTask

	// Register the periodic channel test, balance update, upstream model update,
	// and async task polling (Midjourney / Suno / video) jobs as scheduled system tasks
	// (DB-lease dedup across masters + run history), then start the runner that
	// schedules and executes them. Master-only execution and the UpdateTask
	// switch are enforced inside the runner and each handler's Enabled().
	controller.RegisterScheduledSystemTasks()
	service.StartSystemTaskRunner()

	if os.Getenv("BATCH_UPDATE_ENABLED") == "true" {
		common.BatchUpdateEnabled = true
		common.SysLog(common.LogText("batch update enabled with interval %ss", strconv.Itoa(common.BatchUpdateInterval)))
		model.InitBatchUpdater()
	}

	// 消费日志异步批量写（v1.1.0 M1 · B09）：DB 已就绪，起后台 worker。
	// 不启动时 RecordConsumeLog 保持同步写，单元测试行为不变。
	model.StartConsumeLogWriter()

	// 基础监控告警（v1.1.0 M1 · B73）：渠道失败率 / 磁盘 / 内存巡检，
	// 命中阈值时限频通知 root。
	service.StartMonitorAlerts()

	host := os.Getenv("HOST")
	if os.Getenv("ENABLE_PPROF") == "true" {
		gopool.Go(func() {
			log.Println(http.ListenAndServe(net.JoinHostPort(host, "8005"), nil))
		})
		go common.Monitor()
		common.SysLog(common.LogText("pprof enabled"))
	}

	err = common.StartPyroScope()
	if err != nil {
		common.SysError(common.LogText("start pyroscope error : %v", err))
	}

	// Initialize HTTP server
	server := gin.New()
	if err := middleware.ConfigureTrustedProxies(server); err != nil {
		common.FatalLog(common.LogText("failed to configure trusted proxies: %s", err.Error()))
		return
	}
	// 加速域名水印前缀重路由（hc52）：必须挂在所有全局中间件之前。
	// 命中加速域名且带前缀时，剥前缀后 HandleContext 重走完整链条；
	// 未命中的请求直接透传，其余中间件只会执行一次。
	server.Use(middleware.AccelIngressRewrite(server))
	server.Use(middleware.PanicRecover())
	// This will cause SSE not to work!!!
	//server.Use(gzip.Gzip(gzip.DefaultCompression))
	server.Use(middleware.RequestId())
	// Prometheus 指标采集（v1.1.0 M1 · B08）：越靠前挂越能覆盖全量出口，
	// 但必须在 RequestId 之后，日志里 request_id 与指标口径才对得上。
	server.Use(middleware.MetricsRecorder())
	// 安全基线（v1.1.0 M1 · B01/B139）：统一响应头 + 每请求 CSP nonce。
	// 放在 RequestId 之后、其余中间件之前，保证任何出口路径（含 404/panic）
	// 都带着完整的安全头。
	server.Use(middleware.SecurityHeaders())
	server.Use(middleware.Version())
	server.Use(middleware.I18n())
	middleware.SetUpLogger(server)
	InjectUmamiAnalytics()
	InjectGoogleAnalytics()

	// 设置路由
	router.SetRouter(server, router.WebAssets{
		BuildFS:   buildFS,
		IndexPage: indexPage,
	})
	var port = os.Getenv("PORT")
	if port == "" {
		port = strconv.Itoa(*common.Port)
	}

	srv := &http.Server{
		Addr:    net.JoinHostPort(host, port),
		Handler: server,
	}

	go func() {
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			common.FatalLog(common.LogText("failed to start HTTP server: %s", err.Error()))
		}
	}()

	time.Sleep(100 * time.Millisecond)

	common.LogStartupSuccess(startTime, host, port)

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	sig := <-quit
	common.SysLog(common.LogText("received signal: %v, shutting down...", sig))

	// SSE streams may run for minutes; give them time to finish before forced exit
	shutdownTimeout := time.Duration(common.GetEnvOrDefault("SHUTDOWN_TIMEOUT_SECONDS", 120)) * time.Second
	ctx, cancel := context.WithTimeout(context.Background(), shutdownTimeout)
	defer cancel()
	if err := srv.Shutdown(ctx); err != nil {
		common.SysError(common.LogText("server forced to shutdown: %v", err))
	}
	// 内存中的看板数据保存入库，避免重启丢失未落库数据 (issue #5679)
	if common.DataExportEnabled {
		model.SaveQuotaDataCache()
	}
	// 排空消费日志异步队列（v1.1.0 M1 · B09）：必须在进程退出前完成，
	// 否则队列里最后一批请求的账务日志会丢。
	model.StopConsumeLogWriter(30 * time.Second)
	// 停止基础监控巡检（v1.1.0 M1 · B73）。
	service.StopMonitorAlerts(5 * time.Second)
	common.SysLog(common.LogText("server exited"))
}

// analyticsScriptAttr 转义属性值，防止环境变量里的引号提前闭合标签注入脚本。
func analyticsScriptAttr(value string) string {
	return html.EscapeString(value)
}

// InjectUmamiAnalytics also honours UMAMI_SCRIPT_INTEGRITY (v1.1.0 M1 · B140):
// setting it to a `sha384-...` digest turns on Subresource Integrity for the
// cross-domain analytics script, so a compromised CDN cannot run code inside a
// logged-in dashboard session. crossorigin="anonymous" additionally keeps the
// request from carrying dashboard cookies to the analytics origin.
func InjectUmamiAnalytics() {
	analyticsInjectBuilder := &strings.Builder{}
	if os.Getenv("UMAMI_WEBSITE_ID") != "" {
		umamiSiteID := os.Getenv("UMAMI_WEBSITE_ID")
		umamiScriptURL := os.Getenv("UMAMI_SCRIPT_URL")
		if umamiScriptURL == "" {
			umamiScriptURL = "https://analytics.umami.is/script.js"
		}
		analyticsInjectBuilder.WriteString("<script defer src=\"")
		analyticsInjectBuilder.WriteString(analyticsScriptAttr(umamiScriptURL))
		analyticsInjectBuilder.WriteString("\" data-website-id=\"")
		analyticsInjectBuilder.WriteString(analyticsScriptAttr(umamiSiteID))
		analyticsInjectBuilder.WriteString("\"")
		if umamiIntegrity := os.Getenv("UMAMI_SCRIPT_INTEGRITY"); umamiIntegrity != "" {
			// SRI only takes effect in CORS mode, so the two attributes travel
			// together; absent a hash the script keeps its original load mode.
			analyticsInjectBuilder.WriteString(" crossorigin=\"anonymous\" integrity=\"")
			analyticsInjectBuilder.WriteString(analyticsScriptAttr(umamiIntegrity))
			analyticsInjectBuilder.WriteString("\"")
		}
		analyticsInjectBuilder.WriteString("></script>")
	}
	analyticsInjectBuilder.WriteString("<!--Umami QuantumNous-->\n")
	analyticsInject := []byte(analyticsInjectBuilder.String())
	placeholder := []byte("<!--umami-->\n")
	indexPage = bytes.ReplaceAll(indexPage, placeholder, analyticsInject)
}

// InjectGoogleAnalytics honours GOOGLE_ANALYTICS_INTEGRITY the same way (B140).
func InjectGoogleAnalytics() {
	analyticsInjectBuilder := &strings.Builder{}
	if os.Getenv("GOOGLE_ANALYTICS_ID") != "" {
		gaID := os.Getenv("GOOGLE_ANALYTICS_ID")
		// Google Analytics 4 (gtag.js)
		analyticsInjectBuilder.WriteString("<script async src=\"https://www.googletagmanager.com/gtag/js?id=")
		analyticsInjectBuilder.WriteString(analyticsScriptAttr(gaID))
		analyticsInjectBuilder.WriteString("\" crossorigin=\"anonymous\"")
		if gaIntegrity := os.Getenv("GOOGLE_ANALYTICS_INTEGRITY"); gaIntegrity != "" {
			analyticsInjectBuilder.WriteString(" integrity=\"")
			analyticsInjectBuilder.WriteString(analyticsScriptAttr(gaIntegrity))
			analyticsInjectBuilder.WriteString("\"")
		}
		analyticsInjectBuilder.WriteString("></script>")
		analyticsInjectBuilder.WriteString("<script>")
		analyticsInjectBuilder.WriteString("window.dataLayer = window.dataLayer || [];")
		analyticsInjectBuilder.WriteString("function gtag(){dataLayer.push(arguments);}")
		analyticsInjectBuilder.WriteString("gtag('js', new Date());")
		analyticsInjectBuilder.WriteString("gtag('config', '")
		analyticsInjectBuilder.WriteString(analyticsScriptAttr(gaID))
		analyticsInjectBuilder.WriteString("');")
		analyticsInjectBuilder.WriteString("</script>")
	}
	analyticsInjectBuilder.WriteString("<!--Google Analytics QuantumNous-->\n")
	analyticsInject := []byte(analyticsInjectBuilder.String())
	placeholder := []byte("<!--Google Analytics-->\n")
	indexPage = bytes.ReplaceAll(indexPage, placeholder, analyticsInject)
}

func InitResources() error {
	// Initialize resources here if needed
	// This is a placeholder function for future resource initialization
	err := godotenv.Load(".env")
	if err != nil {
		if common.DebugEnabled {
			common.SysLog(common.LogText("No .env file found, using default environment variables. If needed, please create a .env file and set the relevant variables."))
		}
	}

	// 加载环境变量
	common.InitEnv()

	logger.SetupLogger()

	// Initialize model settings
	ratio_setting.InitRatioSettings()

	service.InitHttpClient()

	// Initialize SQL Database
	err = model.InitDB()
	if err != nil {
		common.FatalLog(common.LogText("failed to initialize database: %s", err.Error()))
		return err
	}
	// Before the loads below: a write made while they run is reloaded later.
	service.ReadStartupSyncRevisions()
	if err = authz.Init(model.DB); err != nil {
		common.FatalLog(common.LogText("failed to initialize authorization: %s", err.Error()))
		return err
	}
	if common.IsMasterNode {
		// The master rewrote the built-in role policies.
		model.BumpSyncTopic(model.SyncTopicAuthz)
	}
	if common.PasswordLoginEncryptionEnabled {
		if err = model.InitPasswordEncryption(); err != nil {
			common.FatalLog(common.LogText("failed to initialize password encryption: %s", err.Error()))
			return err
		}
	}

	model.CheckSetup()

	// hc78 插件生命周期内核：把编译期域清单同步进 plugin_records（缺的域
	// 以未启用状态入库），并注册钩子总线。失败不阻断启动，只记日志。
	if err := pluginhub.SyncPluginRegistry(); err != nil {
		common.SysError(common.LogText("failed to sync plugin registry: %s", err.Error()))
	} else {
		common.SysLog("plugin registry synced")
	}

	// Initialize options, should after model.InitDB()
	if common.IsMasterNode {
		if err := model.MigrateRetiredFrontendOptions(); err != nil {
			common.SysError(common.LogText("failed to migrate retired frontend options: %s", err.Error()))
		}
		if err := model.MigrateSensitiveWords(); err != nil {
			common.SysError(common.LogText("failed to migrate sensitive words: %s", err.Error()))
		}
	}
	model.InitOptionMap()

	// 修复历史号池渠道：基址去掉 /v1（否则中继请求会变成 /v1/v1/... 404）、
	// models 为字面量 "*" 时拉取上游真实模型列表（渠道模型是精确匹配，无通配）。
	// 必须在渠道缓存初始化之前完成，否则缓存里拿到的仍是旧值。
	if common.IsMasterNode {
		if err := service.MigrateKeyPoolChannels(); err != nil {
			common.SysError(common.LogText("failed to migrate key pool channels: %s", err.Error()))
		}
	}

	// 清理旧的磁盘缓存文件
	common.CleanupOldCacheFiles()

	// Initialize SQL Database
	err = model.InitLogDB()
	if err != nil {
		return err
	}

	// Initialize Redis
	err = common.InitRedisClient()
	if err != nil {
		return err
	}

	perfmetrics.Init()

	// 启动系统监控
	common.StartSystemMonitor()

	// Initialize i18n
	err = i18n.Init()
	if err != nil {
		common.SysError(common.LogText("failed to initialize i18n: %s", err.Error()))
		// Don't return error, i18n is not critical
	} else {
		common.SysLog(common.LogText("i18n initialized with languages: %s", strings.Join(i18n.SupportedLanguages(), ", ")))
	}
	// Register user language loader for lazy loading
	i18n.SetUserLangLoader(model.GetUserLanguage)

	// Load custom OAuth providers from database
	err = oauth.LoadCustomProviders()
	if err != nil {
		common.SysError(common.LogText("failed to load custom OAuth providers: %s", err.Error()))
		// Don't return error, custom OAuth is not critical
		// The node sync loads them again on its first tick.
		service.SyncTopicLoadFailed(model.SyncTopicOAuthProviders, err)
	}

	service.StartAuthArtifactCleanup()

	return nil
}
