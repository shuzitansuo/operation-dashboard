/**
 * dsh-marketing-dashboard — browser half.
 *
 * A "营销看板" panel: the sidebar entry renders a small bar-chart glyph; the
 * main slot renders the dashboard. Data comes from `/marketing-dashboard-api`
 * (host half), which periodically pulls two Feishu workbooks through lark-cli.
 * Everything is plain React via the host module table; no build step.
 */
window.__ModuleLoader__.load({
  id: "@local/dsh-marketing-dashboard",
  factory: function (require) {
    var module = { exports: {} }
    var exports = module.exports
    var React = require("react")
    var h = React.createElement
    var useState = React.useState
    var useEffect = React.useEffect
    var useRef = React.useRef

    var API_PATH = "/marketing-dashboard-api"
    var PANEL_ID = "marketing-dashboard"
    var LOCALE_NS = "marketing-dashboard"
    var WECHAT_COLOR = "#1f9d55"
    var ZHIHU_COLOR = "#2f6fed"
    var ZHIHU_SOFT = "#9db3d6"
    var TYPE_COLORS = ["#2f6fed", "#12a594", "#7c5cff", "#e08a1e"]
    var MEMBER_COLORS = ["#2f6fed", "#1f9d55", "#7c5cff", "#e08a1e", "#12a594", "#64748b"]
    var INSIGHT_SHORT = {
      "标题结构": "数字+疑问标题，拉高打开率。",
      "触达渠道": "公众号消息和推荐为主，裂变弱。",
      "互动话题": "AI数字员工话题可做系列。",
      "发布节奏": "同日两篇间隔1小时，建议错峰。",
      "留言引导": "三期仅1条留言，文末加开放提问。",
      "数据复核": "最新篇仅2.5小时，24小时后再复核。",
      "回答是主力": "贡献88%阅读，优先做高关注问答。",
      "收藏率偏低": "内容偏工具型，结尾多抛开放问题。",
      "标题规律": "多用复盘、失败类强好奇标题。",
      "近期冷启动": "近期有回升，靠热榜问题破圈。",
      "关注转化弱": "转关注仅0.6%，强化人设系列化。",
      "零视频零转发": "转发为0，加可截图结论卡片。",
    }

    function shortInsight(item) {
      var title = item && item.title ? String(item.title).trim() : ""
      if (Object.prototype.hasOwnProperty.call(INSIGHT_SHORT, title)) return INSIGHT_SHORT[title]
      var text = item && item.text ? String(item.text).trim() : ""
      if (!text) return ""
      var parts = text.split(/[。！？；]/).map(function (part) { return part.trim() }).filter(Boolean)
      for (var i = parts.length - 1; i >= 0; i--) {
        if (/(建议|应|需|可|优先|复制|拉高|错峰|强化|加|抛|破圈|复核|系列)/.test(parts[i]) && parts[i].length <= 30) {
          return parts[i] + "。"
        }
      }
      var first = parts[0] || text
      return first.length > 30 ? first.slice(0, 29) + "…" : first + "。"
    }

    var DICTS = {
      zh: {
        appTitle: "营销看板",
        dragHint: "拖动顶部移动窗口",
        versionLabel: "插件版本",
        updateButton: "检查更新",
        updateChecking: "检查中…",
        updateInstalling: "更新中…",
        updateUpToDate: "已是最新",
        updateDone: "更新完成，正在加载…",
        updateFailed: "更新失败",
        updateError: "检查更新失败",
        updateAvailable: "发现新版本 v{n}",
        subtitle: "公众号 · 知乎 · 内容数据与增长分析",
        navTitle: "营销看板",
        tabWechat: "公众号",
        tabZhihu: "知乎",
        tabMembers: "成员",
        syncNow: "立即同步",
        syncing: "同步中…",
        lastSync: "上次同步",
        neverSynced: "尚未同步",
        autoSyncHours: "每 {n} 小时自动同步",
        autoSyncMinutes: "每 {n} 分钟自动同步",
        adviceTitle: "建议",
        overallAdvice: "综合建议",
        mom: "环比",
        yoy: "同比",
        kpiOpenRate: "平均打开率",
        kpiFollowers: "总关注数",
        kpiRead30d: "近30天阅读",
        kpiReadYesterday: "昨日阅读",
        kpiOriginal: "原创内容",
        kpiShareYesterday: "昨日分享",
        kpiZhihuFollowers: "关注者",
        kpiZhihuReadTotal: "累计阅读",
        kpiZhihuAgree: "累计赞同",
        kpiZhihuCollect: "累计收藏",
        kpiZhihuAnswers: "回答数",
        kpiZhihuArticles: "文章数",
        kpiUnitPost: "篇",
        todayPlus: "今日 +{n}",
        chartReadTrend: "文章阅读趋势",
        chartReadTrendSub: "按发布时间从早到晚",
        chartSources: "流量来源",
        chartSourcesSub: "阅读来源占比",
        chartPace: "阅读节奏",
        chartPaceSub: "近7天日均 vs 近30天日均",
        chartTypes: "内容类型对比",
        chartTypesSub: "回答 vs 文章",
        chartEngagement: "近期互动",
        chartEngagementSub: "近7天 vs 近30天",
        legend7d: "近7天",
        legend30d: "近30天",
        avg7d: "近7天日均",
        avg30d: "近30天日均",
        perDay: "/天",
        paceVs: "近7天日均较近30天日均",
        momentumUp: "较 30 天提速",
        momentumDown: "较 30 天放缓",
        momentumFlat: "与 30 天持平",
        typeCount: "{n} 篇",
        shareOfRead: "占阅读 {n}%",
        avgRead: "篇均阅读",
        typeRatio: "回答篇均阅读是文章的 {n} 倍",
        window7: "近7天阅读",
        window30: "近30天阅读",
        windowAll: "累计阅读",
        postsTitle: "文章明细",
        postsSubWechat: "共 {n} 篇 · 含较上篇环比",
        postsSubZhihu: "共 {n} 篇",
        colTitle: "标题",
        colAuthor: "作者",
        colType: "类型",
        colRead: "阅读",
        colReadDelta: "较上次",
        colSeries: "较上篇",
        colLike: "点赞",
        colShare: "分享",
        colWow: "在看",
        colComment: "留言",
        colDate: "日期",
        colAgree: "赞同",
        colCollect: "收藏",
        filterAll: "全部",
        original: "原创",
        provisional: "数据未稳定",
        insightsWechat: "公众号洞察建议",
        insightsZhihu: "知乎洞察建议",
        insightsSource: "来自飞书表格内的分析内容",
        noInsights: "暂无洞察建议",
        emptyTitle: "还没有同步数据",
        emptyDesc: "首次同步会在后台自动开始，数据就绪后这里会自动刷新；也可以点击“立即同步”。",
        loading: "正在加载看板…",
        loadError: "加载失败",
        retry: "重试",
        staleBanner: "同步失败：{msg}",
        connectTitle: "连接飞书",
        connectDesc: "授权飞书后，会自动同步公众号和知乎的数据。",
        connectCliMissing: "未检测到飞书 CLI，先在终端安装：",
        connectRecheck: "重新检测",
        connectConfig: "配置飞书",
        connectConfigDesc: "在飞书页面完成应用配置，完成后会自动进入授权。",
        connectAuth: "打开飞书授权页",
        connectAuthDesc: "在飞书页面完成授权，完成后会自动同步数据。",
        connectWaitingConfig: "等待完成飞书配置…",
        connectWaitingAuth: "等待飞书授权…",
        connectOpen: "打开飞书页面",
        connectRetry: "重试",
        connectReady: "授权成功，正在同步数据…",
        connectCode: "授权码 {code}",
        connectChecking: "正在检测飞书连接…",
        footerSources: "数据来源",
        footerSync: "由 lark-cli 定时读取飞书表格 · 数据保存在本机",
        collectedAt: "采集 {time}",
        postsEmpty: "暂无文章数据",
        chartEmpty: "暂无数据",
        wechatMeta: "{followers} 关注 · {original} 篇原创",
        zhihuMeta: "{followers} 关注 · {answers} 回答 · {articles} 文章",
        vsLastTip: "上次 {from} → 本次 {to}",
        noCompareHint: "需要对比快照，同步后逐步积累",
        sourceLink: "飞书原表",
        unitPeople: "人",
        totalLabel: "合计",
        view: "查看",
        membersTitle: "团队成员",
        membersHint: "按表格「作者」列统计 · {members} 人 · {posts} 篇",
        membersCaveat: "仅统计两表文章明细中的阅读与互动，账号整体数据无法归属到个人；未填写作者的文章归入“未标注作者”。",
        membersTeamStat: "文章阅读 {read} · {members} 位成员 · {posts} 篇文章",
        memberMeta: "{posts} 篇 · 公众号 {wechat} · 知乎 {zhihu}",
        memberShare: "占阅读 {n}%",
        memberReadLabel: "文章阅读合计",
        memberAvgRead: "篇均阅读",
        memberInteraction: "互动",
        memberInteractionRate: "互动率",
        memberCompare: "较上次",
        memberCompareTip: "基于 {n} 篇已追踪文章",
        memberBest: "最高阅读",
        memberAdvice: "分析",
        memberTable: "成员文章明细",
        memberTableSub: "共 {n} 篇 · 按发布日期倒序",
        memberFilterAll: "全部成员",
        memberChart: "成员阅读贡献",
        memberChartSub: "文章阅读合计与篇数",
        memberUnassigned: "未标注作者",
        memberNoPosts: "暂无成员文章数据",
        memberNoInsights: "暂无建议",
        colMember: "成员",
        colPlatform: "平台",
        memberTeamTop: "团队主力：{name} 贡献 {n}% 文章阅读",
        memberCompareSummary: "已追踪文章较上次 {pct}",
        memberUnassignedSummary: "{n} 篇未填写作者",
        memberInteractionTip: "互动 = 公众号点赞+分享+在看+留言 / 知乎赞同+收藏",
      },
      en: {
        appTitle: "Marketing dashboard",
        dragHint: "Drag the top to move the window",
        versionLabel: "Plugin version",
        updateButton: "Check for updates",
        updateChecking: "Checking…",
        updateInstalling: "Updating…",
        updateUpToDate: "Up to date",
        updateDone: "Updated, reloading…",
        updateFailed: "Update failed",
        updateError: "Update check failed",
        updateAvailable: "New version v{n} available",
        subtitle: "WeChat & Zhihu · content data and growth analysis",
        navTitle: "Marketing dashboard",
        tabWechat: "WeChat",
        tabZhihu: "Zhihu",
        tabMembers: "Members",
        syncNow: "Sync now",
        syncing: "Syncing…",
        lastSync: "Last sync",
        neverSynced: "Not synced yet",
        autoSyncHours: "Auto-sync every {n}h",
        autoSyncMinutes: "Auto-sync every {n} min",
        adviceTitle: "Advice",
        overallAdvice: "Overall",
        mom: "MoM",
        yoy: "YoY",
        kpiOpenRate: "Avg open rate",
        kpiFollowers: "Followers",
        kpiRead30d: "Reads · 30d",
        kpiReadYesterday: "Reads · yesterday",
        kpiOriginal: "Original posts",
        kpiShareYesterday: "Shares · yesterday",
        kpiZhihuFollowers: "Followers",
        kpiZhihuReadTotal: "Total reads",
        kpiZhihuAgree: "Total upvotes",
        kpiZhihuCollect: "Total saves",
        kpiZhihuAnswers: "Answers",
        kpiZhihuArticles: "Articles",
        kpiUnitPost: "posts",
        todayPlus: "Today +{n}",
        chartReadTrend: "Post reads trend",
        chartReadTrendSub: "Oldest to newest",
        chartSources: "Traffic sources",
        chartSourcesSub: "Share of reads",
        chartPace: "Reading pace",
        chartPaceSub: "7-day vs 30-day daily average",
        chartTypes: "Content type comparison",
        chartTypesSub: "Answers vs articles",
        chartEngagement: "Recent engagement",
        chartEngagementSub: "7 days vs 30 days",
        legend7d: "7d",
        legend30d: "30d",
        avg7d: "7-day daily avg",
        avg30d: "30-day daily avg",
        perDay: "/day",
        paceVs: "7-day daily avg vs 30-day daily avg",
        momentumUp: "faster than 30-day",
        momentumDown: "slower than 30-day",
        momentumFlat: "flat vs 30-day",
        typeCount: "{n} posts",
        shareOfRead: "{n}% of reads",
        avgRead: "Avg reads / post",
        typeRatio: "Answer avg reads are {n}× articles",
        window7: "Reads · 7d",
        window30: "Reads · 30d",
        windowAll: "All-time reads",
        postsTitle: "Post details",
        postsSubWechat: "{n} posts · series delta included",
        postsSubZhihu: "{n} posts",
        colTitle: "Title",
        colAuthor: "Author",
        colType: "Type",
        colRead: "Reads",
        colReadDelta: "vs last",
        colSeries: "vs prev",
        colLike: "Likes",
        colShare: "Shares",
        colWow: "Wows",
        colComment: "Comments",
        colDate: "Date",
        colAgree: "Upvotes",
        colCollect: "Saves",
        filterAll: "All",
        original: "Original",
        provisional: "Provisional",
        insightsWechat: "WeChat insights",
        insightsZhihu: "Zhihu insights",
        insightsSource: "Analysis from the source sheet",
        noInsights: "No insights yet",
        emptyTitle: "No data yet",
        emptyDesc: "The first sync starts in the background and this page refreshes automatically. You can also click “Sync now”.",
        loading: "Loading dashboard…",
        loadError: "Failed to load",
        retry: "Retry",
        staleBanner: "Sync failed: {msg}",
        connectTitle: "Connect Feishu",
        connectDesc: "Authorize Feishu to automatically sync your WeChat and Zhihu data.",
        connectCliMissing: "Feishu CLI not found. Install it in a terminal first:",
        connectRecheck: "Check again",
        connectConfig: "Configure Feishu",
        connectConfigDesc: "Complete the app setup in the Feishu page; authorization starts automatically when it finishes.",
        connectAuth: "Open Feishu authorization",
        connectAuthDesc: "Finish authorization in the Feishu page; data syncs automatically when it finishes.",
        connectWaitingConfig: "Waiting for Feishu setup…",
        connectWaitingAuth: "Waiting for Feishu authorization…",
        connectOpen: "Open Feishu page",
        connectRetry: "Retry",
        connectReady: "Authorized. Syncing data…",
        connectCode: "Code {code}",
        connectChecking: "Checking Feishu connection…",
        footerSources: "Sources",
        footerSync: "Scheduled reads from Feishu via lark-cli · stored locally",
        collectedAt: "Collected {time}",
        postsEmpty: "No posts",
        chartEmpty: "No data",
        wechatMeta: "{followers} followers · {original} original posts",
        zhihuMeta: "{followers} followers · {answers} answers · {articles} articles",
        vsLastTip: "Last {from} → now {to}",
        noCompareHint: "Needs another snapshot; comparison builds up after syncs",
        sourceLink: "Feishu sheet",
        unitPeople: "people",
        totalLabel: "Total",
        view: "View",
        membersTitle: "Team members",
        membersHint: "By the “author” column · {members} people · {posts} posts",
        membersCaveat: "Counts only post-level reads and engagement from the two sheets; account-level totals cannot be split per person. Posts without an author are grouped as “Unassigned”.",
        membersTeamStat: "{read} reads · {members} members · {posts} posts",
        memberMeta: "{posts} posts · WeChat {wechat} · Zhihu {zhihu}",
        memberShare: "{n}% of reads",
        memberReadLabel: "Post reads",
        memberAvgRead: "Avg reads",
        memberInteraction: "Engagement",
        memberInteractionRate: "Engagement rate",
        memberCompare: "vs last",
        memberCompareTip: "Based on {n} tracked posts",
        memberBest: "Top post",
        memberAdvice: "Insight",
        memberTable: "Member post details",
        memberTableSub: "{n} posts · newest first",
        memberFilterAll: "All members",
        memberChart: "Member read contribution",
        memberChartSub: "Total post reads and post count",
        memberUnassigned: "Unassigned",
        memberNoPosts: "No member posts",
        memberNoInsights: "No advice yet",
        colMember: "Member",
        colPlatform: "Platform",
        memberTeamTop: "Top contributor: {name} with {n}% of post reads",
        memberCompareSummary: "Tracked posts vs last: {pct}",
        memberUnassignedSummary: "{n} posts have no author",
        memberInteractionTip: "Engagement = WeChat like+share+wow+comment / Zhihu agree+save",
      },
    }

    /* ------------------------------------------------------------------ *
     * Locale plumbing (same shape as the workbench-nav client).            *
     * ------------------------------------------------------------------ */

    function createStoreLike() {
      var subs = new Set()
      return {
        current: null,
        set: function (value) {
          this.current = value
          var list = Array.from(subs)
          for (var i = 0; i < list.length; i++) list[i]()
        },
        subscribe: function (fn) {
          subs.add(fn)
          return function () { subs.delete(fn) }
        },
      }
    }

    var localeStore = createStoreLike()

    function tr(key) {
      var locale = localeStore.current
      var active = "zh"
      if (locale !== null && locale !== undefined && typeof locale.getLocale === "function") {
        try {
          var snapshot = locale.getLocale()
          if (snapshot !== null && typeof snapshot.active === "string") active = snapshot.active
        } catch (error) {
          /* keep default */
        }
      }
      if (locale !== null && locale !== undefined && typeof locale.bind === "function") {
        try {
          var tf0 = locale.bind(LOCALE_NS)
          if (typeof tf0 === "function") {
            var value = tf0(key)
            if (typeof value === "string" && value !== key) return value
          }
        } catch (error) {
          /* fall back to the literal dictionary */
        }
      }
      var dict = active.indexOf("zh") === 0 ? DICTS.zh : DICTS.en
      return Object.prototype.hasOwnProperty.call(dict, key) ? dict[key] : key
    }

    function tf(key, vars) {
      var text = tr(key)
      for (var name in vars) {
        if (Object.prototype.hasOwnProperty.call(vars, name)) {
          text = text.split("{" + name + "}").join(String(vars[name]))
        }
      }
      return text
    }

    function useLocale() {
      var state = useState(localeStore.current)
      var locale = state[0]
      var setLocale = state[1]
      var rev = useState(0)
      var setRev = rev[1]
      useEffect(function () {
        return localeStore.subscribe(function () { setLocale(localeStore.current) })
      }, [])
      useEffect(function () {
        if (locale === null || locale === undefined || typeof locale.subscribe !== "function") return undefined
        return locale.subscribe(function () { setRev(function (value) { return value + 1 }) })
      }, [locale])
      return [locale, rev[0]]
    }

    /* ------------------------------------------------------------------ *
     * Formatting helpers.                                                  *
     * ------------------------------------------------------------------ */

    function isNum(value) {
      return value !== null && value !== undefined && typeof value === "number" && isFinite(value)
    }

    function fmtInt(value) {
      if (!isNum(value)) return "—"
      return Math.round(value).toLocaleString("en-US")
    }

    function fmtNum(value) {
      if (!isNum(value)) return "—"
      var rounded = Math.round(value * 10) / 10
      var text = rounded.toLocaleString("en-US", { maximumFractionDigits: 1 })
      return text
    }

    function fmtPct(value, digits) {
      if (!isNum(value)) return "—"
      var factor = digits === undefined ? 100 : Math.pow(10, digits)
      var rounded = Math.round(value * factor) / factor
      return String(rounded) + "%"
    }

    function fmtSignedPct(value) {
      if (!isNum(value)) return "—"
      var rounded = Math.round(value * 10) / 10
      return (rounded > 0 ? "+" : "") + String(rounded) + "%"
    }

    function pad2(n) {
      return n < 10 ? "0" + n : String(n)
    }

    function fmtStamp(value) {
      if (typeof value !== "string" || value.trim() === "") return "—"
      var text = value.trim()
      if (text.indexOf("T") >= 0) {
        var date = new Date(text)
        if (isFinite(date.getTime())) {
          return pad2(date.getMonth() + 1) + "-" + pad2(date.getDate()) + " " + pad2(date.getHours()) + ":" + pad2(date.getMinutes())
        }
      }
      if (text.length >= 16) return text.slice(5, 16)
      return text
    }

    function deltaClass(value) {
      if (!isNum(value) || value === 0) return "flat"
      return value > 0 ? "up" : "down"
    }

    function intervalLabel(minutes) {
      if (!isNum(minutes) || minutes <= 0) return ""
      if (minutes % 60 === 0) return tf("autoSyncHours", { n: minutes / 60 })
      return tf("autoSyncMinutes", { n: minutes })
    }

    function clampPct(value) {
      if (!isNum(value)) return 0
      return Math.max(0, Math.min(100, value))
    }

    /* ------------------------------------------------------------------ *
     * Icons (self-authored inline SVG, stroke currentColor).               *
     * ------------------------------------------------------------------ */

    function IconGlyph(props) {
      var s = props.size || 16
      return h("svg", {
        width: s, height: s, viewBox: "0 0 24 24", fill: "none",
        stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round",
        strokeLinejoin: "round", "aria-hidden": true,
      },
        h("path", { d: "M5.5 20v-5.5" }),
        h("path", { d: "M11 20V10" }),
        h("path", { d: "M16.5 20V6.5" }),
        h("path", { d: "M22 20v-8" }),
        h("path", { d: "M4 22h17", strokeWidth: 1.6, opacity: 0.5 })
      )
    }

    function IconTrend(props) {
      var s = props.size || 16
      return h("svg", {
        width: s, height: s, viewBox: "0 0 24 24", fill: "none",
        stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round",
        strokeLinejoin: "round", "aria-hidden": true,
      },
        h("path", { d: "M3.5 16.5l5.5-5.5 4 3 7-8" }),
        h("path", { d: "M14.5 6H20v5.5" })
      )
    }

    function IconAlert(props) {
      var s = props.size || 16
      return h("svg", {
        width: s, height: s, viewBox: "0 0 24 24", fill: "none",
        stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round",
        strokeLinejoin: "round", "aria-hidden": true,
      },
        h("circle", { cx: 12, cy: 12, r: 9 }),
        h("path", { d: "M12 7.5v5.5" }),
        h("path", { d: "M12 16.4v.2" })
      )
    }

    function IconSpark(props) {
      var s = props.size || 16
      return h("svg", {
        width: s, height: s, viewBox: "0 0 24 24", fill: "currentColor",
        "aria-hidden": true,
      },
        h("path", { d: "M11 3l1.7 4.4L17 9l-4.3 1.6L11 15l-1.7-4.4L5 9l4.3-1.6z" }),
        h("path", { d: "M18.5 14l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" })
      )
    }

    function IconRefresh(props) {
      var s = props.size || 16
      return h("svg", {
        width: s, height: s, viewBox: "0 0 24 24", fill: "none",
        stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round",
        strokeLinejoin: "round", "aria-hidden": true,
      },
        h("path", { d: "M20.5 12a8.5 8.5 0 1 1-2.5-6" }),
        h("path", { d: "M20.5 3.5V9H15" })
      )
    }

    function IconGrip(props) {
      var s = props.size || 14
      return h("svg", {
        width: s, height: s, viewBox: "0 0 16 16", fill: "currentColor", "aria-hidden": true,
      },
        h("circle", { cx: 5, cy: 3, r: 1.3 }),
        h("circle", { cx: 11, cy: 3, r: 1.3 }),
        h("circle", { cx: 5, cy: 8, r: 1.3 }),
        h("circle", { cx: 11, cy: 8, r: 1.3 }),
        h("circle", { cx: 5, cy: 13, r: 1.3 }),
        h("circle", { cx: 11, cy: 13, r: 1.3 })
      )
    }

    function IconExternal(props) {
      var s = props.size || 14
      return h("svg", {
        width: s, height: s, viewBox: "0 0 24 24", fill: "none",
        stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round",
        strokeLinejoin: "round", "aria-hidden": true,
      },
        h("path", { d: "M14 4h6v6" }),
        h("path", { d: "M20 4l-9 9" }),
        h("path", { d: "M10 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4" })
      )
    }

    function IconChat(props) {
      var s = props.size || 16
      return h("svg", {
        width: s, height: s, viewBox: "0 0 24 24", fill: "none",
        stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round",
        strokeLinejoin: "round", "aria-hidden": true,
      },
        h("path", { d: "M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H10l-4.5 3.5V16H6.5A2.5 2.5 0 0 1 4 13.5z" }),
        h("path", { d: "M8 8.5h8" }),
        h("path", { d: "M8 11.5h5" })
      )
    }

    function IconBulb(props) {
      var s = props.size || 16
      return h("svg", {
        width: s, height: s, viewBox: "0 0 24 24", fill: "none",
        stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round",
        strokeLinejoin: "round", "aria-hidden": true,
      },
        h("path", { d: "M9 18h6" }),
        h("path", { d: "M10 21h4" }),
        h("path", { d: "M12 3a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1.1 1.9l.1 1.3h4.8l.1-1.3c.1-.7.5-1.4 1.1-1.9A6 6 0 0 0 12 3z" })
      )
    }

    function IconChart(props) {
      var s = props.size || 16
      return h("svg", {
        width: s, height: s, viewBox: "0 0 24 24", fill: "none",
        stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round",
        strokeLinejoin: "round", "aria-hidden": true,
      },
        h("path", { d: "M4 20h16" }),
        h("path", { d: "M7 20v-6" }),
        h("path", { d: "M12 20V8" }),
        h("path", { d: "M17 20V4" })
      )
    }

    /* ------------------------------------------------------------------ *
     * Small presentational pieces.                                         *
     * ------------------------------------------------------------------ */

    function PanelButton(props) {
      var size = Number(props.size) || 18
      useLocale()
      return h("span", {
        title: tr("navTitle"),
        "aria-hidden": true,
        style: {
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          width: size,
          height: size,
          color: "currentColor",
        },
      }, h(IconGlyph, { size: size }))
    }

    function DeltaLine(props) {
      var cmp = props.cmp
      var label = props.label
      var mode = props.mode
      var value = null
      var text = "—"
      var tip = tr("noCompareHint")
      if (cmp !== null && cmp !== undefined && isNum(cmp.current) && isNum(cmp.previous)) {
        if (mode === "pp") {
          value = cmp.delta
          if (isNum(value)) {
            var pp = Math.round(value * 10) / 10
            text = (pp > 0 ? "+" : "") + String(pp) + "pt"
            tip = tr("mom") + ": " + fmtNum(cmp.previous) + " → " + fmtNum(cmp.current)
          }
        } else {
          value = cmp.pct
          if (isNum(cmp.pct)) {
            text = fmtSignedPct(cmp.pct)
            tip = tr("mom") + ": " + fmtInt(cmp.previous) + " → " + fmtInt(cmp.current)
          } else if (isNum(cmp.delta)) {
            value = cmp.delta
            text = (cmp.delta > 0 ? "+" : "") + fmtNum(cmp.delta)
            tip = tr("mom") + ": " + fmtInt(cmp.previous) + " → " + fmtInt(cmp.current)
          }
        }
      }
      return h("span", {
        className: "mkt-delta " + deltaClass(value),
        title: tip,
      },
        h("span", { className: "mkt-delta-k" }, label),
        h("span", null, text)
      )
    }

    function KpiCard(props) {
      var delta = props.delta || {}
      return h("div", { className: "mkt-kpi" },
        h("div", { className: "mkt-kpi-label", title: props.label }, props.label),
        h("div", { className: "mkt-kpi-value" },
          props.value,
          props.unit ? h("span", { className: "mkt-kpi-unit" }, props.unit) : null
        ),
        props.note ? h("div", { className: "mkt-kpi-note" }, props.note) : null,
        h("div", { className: "mkt-kpi-deltas" },
          h(DeltaLine, { label: tr("mom"), cmp: delta.previous, mode: props.mode }),
          h(DeltaLine, { label: tr("yoy"), cmp: delta.yoy, mode: props.mode })
        )
      )
    }

    function Card(props) {
      return h("div", { className: "mkt-card" + (props.className ? " " + props.className : "") },
        props.title
          ? h("div", { className: "mkt-card-head" },
              h("div", { className: "mkt-card-heading" },
                h("h3", { className: "mkt-card-title" }, props.title),
                props.sub ? h("p", { className: "mkt-card-sub" }, props.sub) : null
              ),
              props.right ? h("div", { className: "mkt-card-right" }, props.right) : null
            )
          : null,
        props.children
      )
    }

    function HBars(props) {
      var rows = (props.rows || []).filter(function (row) {
        return row && row.value !== null && row.value !== undefined
      })
      if (rows.length === 0) return h("div", { className: "mkt-muted" }, tr("chartEmpty"))
      var computedMax = 0
      for (var i = 0; i < rows.length; i++) {
        if (isNum(rows[i].value) && rows[i].value > computedMax) computedMax = rows[i].value
      }
      var max = isNum(props.max) ? props.max : (computedMax > 0 ? computedMax : 1)
      return h("div", { className: "mkt-hbars" + (props.className ? " " + props.className : "") },
        rows.map(function (row, index) {
          var width = clampPct((row.value / max) * 100)
          return h("div", { className: "mkt-hrow", key: index + "-" + row.label },
            h("div", { className: "mkt-hlabel", title: row.title || row.label }, row.label),
            h("div", { className: "mkt-htrack" },
              h("div", {
                className: "mkt-hfill",
                style: {
                  width: width + "%",
                  background: row.color || props.color || "var(--dsw-alias-brand-primary)",
                },
              })
            ),
            h("div", { className: "mkt-hval" }, row.display)
          )
        })
      )
    }

    function PctChip(props) {
      if (!isNum(props.value)) {
        return h("span", { className: "mkt-dash", title: props.title || tr("noCompareHint") }, "—")
      }
      var cls = props.neutral ? "neutral" : deltaClass(props.value)
      return h("span", { className: "mkt-pct " + cls, title: props.title || "" }, fmtSignedPct(props.value))
    }

    function ReadCell(props) {
      var value = props.value
      var pct = isNum(value) && isNum(props.max) && props.max > 0 ? clampPct((value / props.max) * 100) : 0
      return h("div", { className: "mkt-readcell" },
        h("span", { className: "mkt-readcell-val" }, fmtInt(value)),
        isNum(value)
          ? h("div", { className: "mkt-meter" },
              h("div", { className: "mkt-meter-fill", style: { width: Math.max(value > 0 ? 4 : 0, pct) + "%", background: props.color } })
            )
          : null
      )
    }

    function AdvicePanel(props) {
      var advice = props.advice || {}
      var rows = [
        { key: "wechat", label: tr("tabWechat"), text: advice.wechat },
        { key: "zhihu", label: tr("tabZhihu"), text: advice.zhihu },
        { key: "overall", label: tr("overallAdvice"), text: advice.overall },
      ].filter(function (row) { return typeof row.text === "string" && row.text })
      if (rows.length === 0) return null
      return h("div", { className: "mkt-advice" },
        rows.map(function (row) {
          return h("div", {
            key: row.key,
            className: "mkt-advice-row" + (row.key === "overall" ? " mkt-advice-row-overall" : ""),
          },
            h("span", { className: "mkt-advice-label" }, row.label),
            h("span", { className: "mkt-advice-text" }, row.text)
          )
        })
      )
    }

    function InsightsCard(props) {
      var items = props.items || []
      return h(Card, { title: props.title },
        items.length === 0
          ? h("div", { className: "mkt-muted" }, tr("noInsights"))
          : h("div", { className: "mkt-insights" },
              items.map(function (item, index) {
                return h("div", { className: "mkt-insight", key: String(item.index || index) + "-" + index },
                  h("span", { className: "mkt-insight-num" }, String(item.index || index + 1)),
                  h("div", { className: "mkt-insight-body" },
                    item.title ? h("span", { className: "mkt-insight-title" }, item.title + "：") : null,
                    h("span", { className: "mkt-insight-text" }, shortInsight(item))
                  )
                )
              })
            )
      )
    }

    function PlatformHead(props) {
      var isWechat = props.platform === "wechat"
      var Icon = isWechat ? IconChat : IconBulb
      return h("div", { className: "mkt-platform-head" },
        h("div", { className: "mkt-platform-badge", style: { background: isWechat ? WECHAT_COLOR : ZHIHU_COLOR } },
          h(Icon, { size: 17 })
        ),
        h("div", { className: "mkt-platform-info" },
          h("h2", { className: "mkt-platform-title" }, props.title)
        )
      )
    }

    /* ------------------------------------------------------------------ *
     * WeChat section.                                                      *
     * ------------------------------------------------------------------ */

    function PostReadChart(props) {
      var posts = (props.posts || []).slice().sort(function (a, b) {
        return String(a.publishedAt || a.date || "").localeCompare(String(b.publishedAt || b.date || ""))
      })
      if (posts.length === 0) return h("div", { className: "mkt-muted" }, tr("postsEmpty"))
      var max = 1
      var bestKey = null
      var bestRead = -1
      for (var i = 0; i < posts.length; i++) {
        var read = posts[i].read
        if (isNum(read) && read > max) max = read
        if (isNum(read) && read > bestRead) { bestRead = read; bestKey = posts[i].key }
      }
      return h("div", { className: "mkt-vbars" },
        posts.map(function (post) {
          var height = isNum(post.read) && post.read > 0 ? Math.max(5, Math.round((post.read / max) * 100)) : 0
          var dim = isNum(post.read) && bestKey !== null && post.key !== bestKey
          var cls = "mkt-vfill" + (post.provisional ? " is-provisional" : "") + (dim ? " is-dim" : "")
          return h("div", { className: "mkt-vcol", key: post.key, title: post.title },
            h("div", { className: "mkt-vval" }, fmtInt(post.read)),
            h("div", { className: "mkt-vtrack" },
              isNum(post.read)
                ? h("div", { className: cls, style: { height: height + "%", background: props.color } })
                : null
            ),
            h("div", { className: "mkt-vlabel" },
              h("b", null, String(post.issue || "").replace("(最新)", "")),
              h("span", null, String(post.date || "").length >= 10 ? String(post.date).slice(5) : String(post.date || ""))
            )
          )
        })
      )
    }

    function WechatSection(props) {
      var p = props.platform || {}
      var comp = props.comparison || {}
      var prev = comp.previous || {}
      var yoy = comp.yoy || {}
      var acc = p.account || {}
      var derived = p.derived || {}
      var posts = p.posts || []
      var sources = p.sources || []

      var maxRead = 1
      for (var i = 0; i < posts.length; i++) {
        if (isNum(posts[i].read) && posts[i].read > maxRead) maxRead = posts[i].read
      }

      var sourceRows = sources.map(function (source) {
        return {
          label: source.label,
          value: source.value,
          display: fmtPct(source.value, 1),
          color: WECHAT_COLOR,
        }
      })

      return h("section", { className: "mkt-platform" },
        h(PlatformHead, { platform: "wechat", title: tr("tabWechat") }),
        h("div", { className: "mkt-kpi-grid" },
          h(KpiCard, { label: tr("kpiFollowers"), value: fmtInt(acc.followers), delta: { previous: prev.followers, yoy: yoy.followers } }),
          h(KpiCard, { label: tr("kpiRead30d"), value: fmtInt(acc.read30d), delta: { previous: prev.read30d, yoy: yoy.read30d } }),
          h(KpiCard, { label: tr("kpiOpenRate"), value: fmtPct(acc.openRate, 1), delta: { previous: prev.openRate, yoy: yoy.openRate }, mode: "pp" }),
          h(KpiCard, { label: tr("kpiReadYesterday"), value: fmtInt(acc.readYesterday), delta: { previous: prev.readYesterday, yoy: yoy.readYesterday } }),
          h(KpiCard, { label: tr("kpiOriginal"), value: fmtInt(acc.originalCount), unit: tr("kpiUnitPost"), delta: { previous: prev.originalCount, yoy: yoy.originalCount } }),
          h(KpiCard, { label: tr("kpiShareYesterday"), value: fmtInt(acc.shareYesterday), delta: { previous: prev.shareYesterday, yoy: yoy.shareYesterday } })
        ),
        h("div", { className: "mkt-chart-grid" },
          h(Card, { title: tr("chartReadTrend") },
            h(PostReadChart, { posts: posts, color: WECHAT_COLOR })
          ),
          h(Card, { title: tr("chartSources") },
            h(HBars, { rows: sourceRows, max: 100, color: WECHAT_COLOR })
          )
        ),
        h(Card, { className: "mkt-card-spaced", title: tr("postsTitle") },
          posts.length === 0
            ? h("div", { className: "mkt-muted" }, tr("postsEmpty"))
            : h("div", { className: "mkt-table-wrap" },
                h("table", { className: "mkt-table" },
                  h("thead", null,
                    h("tr", null,
                      h("th", null, tr("colTitle")),
                      h("th", null, tr("colAuthor")),
                      h("th", null, tr("colType")),
                      h("th", { className: "mkt-th-num" }, tr("colRead")),
                      h("th", { className: "mkt-th-num" }, tr("colSeries")),
                      h("th", { className: "mkt-th-num" }, tr("colLike")),
                      h("th", { className: "mkt-th-num" }, tr("colShare")),
                      h("th", { className: "mkt-th-num" }, tr("colWow")),
                      h("th", { className: "mkt-th-num" }, tr("colComment"))
                    )
                  ),
                  h("tbody", null,
                    posts.map(function (post) {
                      var series = post.seriesCompare || null
                      var seriesTitle = series
                        ? String(series.previousIssue || "") + ": " + fmtInt(series.previousRead) + " → " + fmtInt(post.read)
                        : tr("noCompareHint")
                      return h("tr", { key: post.key },
                        h("td", { className: "mkt-col-title" },
                          h("div", { className: "mkt-post-title", title: post.title }, post.title),
                          h("div", { className: "mkt-post-meta" },
                            post.issue ? h("span", null, post.issue) : null,
                            post.date ? h("span", null, post.date + (post.time ? " " + post.time : "")) : null,
                            post.original ? h("span", null, tr("original")) : null,
                            post.provisional ? h("span", { className: "mkt-tag mkt-tag-warn" }, tr("provisional")) : null
                          )
                        ),
                        h("td", { className: "mkt-col-author" }, post.author || "—"),
                        h("td", null, h("span", { className: "mkt-type-tag" }, post.type || "—")),
                        h("td", { className: "mkt-num" },
                          h(ReadCell, { value: post.read, max: maxRead, color: WECHAT_COLOR })
                        ),
                        h("td", { className: "mkt-num" },
                          h(PctChip, {
                            value: series ? series.readPct : null,
                            neutral: !!post.provisional,
                            title: seriesTitle,
                          })
                        ),
                        h("td", { className: "mkt-num" }, fmtInt(post.like)),
                        h("td", { className: "mkt-num" }, fmtInt(post.share)),
                        h("td", { className: "mkt-num" }, fmtInt(post.wow)),
                        h("td", { className: "mkt-num" }, fmtInt(post.comment))
                      )
                    })
                  )
                )
              )
        ),
        h(Card, { className: "mkt-card-spaced" },
          h(InsightsCard, { title: tr("insightsWechat"), items: p.insights || [] })
        )
      )
    }

    /* ------------------------------------------------------------------ *
     * Zhihu section.                                                       *
     * ------------------------------------------------------------------ */

    function ZhihuSection(props) {
      var p = props.platform || {}
      var comp = props.comparison || {}
      var prev = comp.previous || {}
      var yoy = comp.yoy || {}
      var acc = p.account || {}
      var derived = p.derived || {}
      var posts = p.posts || []
      var windows = p.windows || []
      var types = p.types || []

      var filterState = useState("all")
      var filter = filterState[0]
      var setFilter = filterState[1]

      var maxRead = 1
      for (var i = 0; i < posts.length; i++) {
        if (isNum(posts[i].read) && posts[i].read > maxRead) maxRead = posts[i].read
      }

      var filterTypes = []
      for (var j = 0; j < posts.length; j++) {
        var typeName = posts[j].type || ""
        if (typeName && filterTypes.indexOf(typeName) < 0) filterTypes.push(typeName)
      }
      var filteredPosts = filter === "all"
        ? posts
        : posts.filter(function (post) { return (post.type || "") === filter })

      function findWindow(label) {
        for (var k = 0; k < windows.length; k++) {
          if (windows[k].label === label) return windows[k]
        }
        return null
      }
      var win7 = findWindow("最近7天")
      var win30 = findWindow("最近30天")
      var winAll = findWindow("累计")

      var momentum = derived.momentumPct
      var momentumDir = isNum(momentum) ? (momentum > 0 ? "up" : momentum < 0 ? "down" : "flat") : "flat"
      var momentumText = momentumDir === "up" ? tr("momentumUp") : momentumDir === "down" ? tr("momentumDown") : tr("momentumFlat")

      var paceRows = [
        { label: tr("avg7d"), value: derived.avgDaily7d, display: isNum(derived.avgDaily7d) ? fmtNum(derived.avgDaily7d) + tr("perDay") : "—", color: ZHIHU_COLOR },
        { label: tr("avg30d"), value: derived.avgDaily30d, display: isNum(derived.avgDaily30d) ? fmtNum(derived.avgDaily30d) + tr("perDay") : "—", color: ZHIHU_SOFT },
      ]

      var windowChips = []
      if (win7 && isNum(win7.read)) windowChips.push({ label: tr("window7"), value: fmtInt(win7.read) })
      if (win30 && isNum(win30.read)) windowChips.push({ label: tr("window30"), value: fmtInt(win30.read) })
      if (winAll && isNum(winAll.read)) windowChips.push({ label: tr("windowAll"), value: fmtInt(winAll.read) })

      var typeRows = []
      var maxAvg = 1
      var typeItems = []
      for (var t = 0; t < types.length; t++) {
        if (types[t].name === "合计") continue
        typeItems.push(types[t])
        if (isNum(types[t].avgRead) && types[t].avgRead > maxAvg) maxAvg = types[t].avgRead
      }

      var engagementRows = []
      var engagementMetrics = [
        { key: "agree", label: tr("colAgree") },
        { key: "collect", label: tr("colCollect") },
        { key: "share", label: tr("colShare") },
      ]
      for (var m = 0; m < engagementMetrics.length; m++) {
        var metric = engagementMetrics[m]
        if (win7 && isNum(win7[metric.key])) {
          engagementRows.push({
            label: tr("legend7d") + " " + metric.label,
            value: win7[metric.key],
            display: fmtInt(win7[metric.key]),
            color: ZHIHU_COLOR,
          })
        }
        if (win30 && isNum(win30[metric.key])) {
          engagementRows.push({
            label: tr("legend30d") + " " + metric.label,
            value: win30[metric.key],
            display: fmtInt(win30[metric.key]),
            color: ZHIHU_SOFT,
          })
        }
      }

      return h("section", { className: "mkt-platform" },
        h(PlatformHead, { platform: "zhihu", title: tr("tabZhihu") }),
        h("div", { className: "mkt-kpi-grid" },
          h(KpiCard, {
            label: tr("kpiZhihuFollowers"), value: fmtInt(acc.followers),
            note: isNum(acc.followersDelta) && acc.followersDelta > 0 ? tf("todayPlus", { n: fmtInt(acc.followersDelta) }) : "",
            delta: { previous: prev.followers, yoy: yoy.followers },
          }),
          h(KpiCard, {
            label: tr("kpiZhihuReadTotal"), value: fmtInt(acc.readTotal),
            note: isNum(acc.readToday) && acc.readToday > 0 ? tf("todayPlus", { n: fmtInt(acc.readToday) }) : "",
            delta: { previous: prev.readTotal, yoy: yoy.readTotal },
          }),
          h(KpiCard, { label: tr("kpiZhihuAgree"), value: fmtInt(acc.agree), delta: { previous: prev.agree, yoy: yoy.agree } }),
          h(KpiCard, {
            label: tr("kpiZhihuCollect"), value: fmtInt(acc.collect),
            note: isNum(acc.collectToday) && acc.collectToday > 0 ? tf("todayPlus", { n: fmtInt(acc.collectToday) }) : "",
            delta: { previous: prev.collect, yoy: yoy.collect },
          }),
          h(KpiCard, { label: tr("kpiZhihuAnswers"), value: fmtInt(acc.answers), unit: tr("kpiUnitPost"), delta: { previous: prev.answers, yoy: yoy.answers } }),
          h(KpiCard, { label: tr("kpiZhihuArticles"), value: fmtInt(acc.articles), unit: tr("kpiUnitPost"), delta: { previous: prev.articles, yoy: yoy.articles } })
        ),
        h("div", { className: "mkt-chart-grid" },
          h(Card, { title: tr("chartPace") },
            isNum(momentum)
              ? h("div", { className: "mkt-momentum" },
                  h("span", { className: "mkt-momentum-badge " + momentumDir }, (momentum > 0 ? "+" : "") + fmtNum(momentum) + "%"),
                  h("span", { className: "mkt-momentum-text" }, momentumText + " · " + tr("paceVs"))
                )
              : h("div", { className: "mkt-muted" }, tr("chartEmpty")),
            h(HBars, { rows: paceRows, color: ZHIHU_COLOR }),
            windowChips.length > 0
              ? h("div", { className: "mkt-window-chips" },
                  windowChips.map(function (chip) {
                    return h("div", { className: "mkt-window-chip", key: chip.label },
                      h("span", null, chip.label),
                      h("b", null, chip.value)
                    )
                  })
                )
              : null
          ),
          h(Card, { title: tr("chartTypes") },
            typeItems.length === 0
              ? h("div", { className: "mkt-muted" }, tr("chartEmpty"))
              : h("div", { className: "mkt-types" },
                  typeItems.map(function (type, index) {
                    var color = TYPE_COLORS[index % TYPE_COLORS.length]
                    var width = clampPct(((isNum(type.avgRead) ? type.avgRead : 0) / maxAvg) * 100)
                    return h("div", { className: "mkt-type-row", key: type.name },
                      h("div", { className: "mkt-type-head" },
                        h("span", { className: "mkt-type-name" }, type.name),
                        h("span", { className: "mkt-type-count" }, tf("typeCount", { n: fmtInt(type.count) })),
                        isNum(type.sharePercent)
                          ? h("span", { className: "mkt-type-share" }, tf("shareOfRead", { n: fmtNum(type.sharePercent) }))
                          : null
                      ),
                      h("div", { className: "mkt-type-track" },
                        h("div", { className: "mkt-type-fill", style: { width: width + "%", background: color } })
                      ),
                      h("div", { className: "mkt-type-vals" },
                        h("span", null, tr("avgRead") + " ", h("b", null, fmtNum(type.avgRead))),
                        h("span", null, tr("colAgree") + " " + fmtInt(type.agree) + " · " + tr("colCollect") + " " + fmtInt(type.collect))
                      )
                    )
                  })
                ),
            isNum(derived.answerVsArticleRatio)
              ? h("div", { className: "mkt-footnote" }, tf("typeRatio", { n: derived.answerVsArticleRatio }))
              : null
          ),
          h(Card, { title: tr("chartEngagement") },
            engagementRows.length === 0
              ? h("div", { className: "mkt-muted" }, tr("chartEmpty"))
              : h(HBars, { rows: engagementRows, color: ZHIHU_COLOR })
          )
        ),
        h(Card, {
          className: "mkt-card-spaced",
          title: tr("postsTitle"),
          right: h("div", { className: "mkt-filters", role: "tablist" },
            [{ key: "all", label: tr("filterAll") }].concat(filterTypes.map(function (name) {
              return { key: name, label: name }
            })).map(function (item) {
              var active = filter === item.key
              return h("button", {
                key: item.key,
                type: "button",
                role: "tab",
                "aria-selected": active,
                className: "mkt-filter" + (active ? " active" : ""),
                onClick: function () { setFilter(item.key) },
              }, item.label)
            })
          ),
        },
          filteredPosts.length === 0
            ? h("div", { className: "mkt-muted" }, tr("postsEmpty"))
            : h("div", { className: "mkt-table-wrap" },
                h("table", { className: "mkt-table mkt-table-zhihu" },
                  h("thead", null,
                    h("tr", null,
                      h("th", null, tr("colDate")),
                      h("th", null, tr("colType")),
                      h("th", null, tr("colTitle")),
                      h("th", { className: "mkt-th-num" }, tr("colRead")),
                      h("th", { className: "mkt-th-num" }, tr("colReadDelta")),
                      h("th", { className: "mkt-th-num" }, tr("colAgree")),
                      h("th", { className: "mkt-th-num" }, tr("colCollect"))
                    )
                  ),
                  h("tbody", null,
                    filteredPosts.map(function (post) {
                      var before = post.previousSnapshot && post.previousSnapshot.read ? post.previousSnapshot.read : null
                      var tip = before
                        ? tf("vsLastTip", { from: fmtInt(before.previous), to: fmtInt(before.current) })
                        : tr("noCompareHint")
                      return h("tr", { key: post.key },
                        h("td", { className: "mkt-nowrap" }, post.date || "—"),
                        h("td", null, h("span", { className: "mkt-type-tag" }, post.type || "—")),
                        h("td", { className: "mkt-col-title" },
                          h("div", { className: "mkt-post-title", title: post.title }, post.title)
                        ),
                        h("td", { className: "mkt-num" },
                          h(ReadCell, { value: post.read, max: maxRead, color: ZHIHU_COLOR })
                        ),
                        h("td", { className: "mkt-num" },
                          h(PctChip, { value: before ? before.pct : null, title: tip })
                        ),
                        h("td", { className: "mkt-num" }, fmtInt(post.agree)),
                        h("td", { className: "mkt-num" }, fmtInt(post.collect))
                      )
                    })
                  )
                )
              )
        ),
        h(Card, { className: "mkt-card-spaced" },
          h(InsightsCard, { title: tr("insightsZhihu"), items: p.insights || [] })
        )
      )
    }

    /* ------------------------------------------------------------------ *
     * Dashboard.                                                           *
     * ------------------------------------------------------------------ */

    function MemberCard(props) {
      var member = props.member || {}
      var color = props.color || MEMBER_COLORS[0]
      var name = member.name || tr("memberUnassigned")
      var initial = member.name ? member.name.slice(0, 1) : "?"
      var best = member.bestPost
      var cmp = member.compare
      var advice = Array.isArray(member.insights) ? member.insights : []
      return h("div", { className: "mkt-card mkt-member" },
        h("div", { className: "mkt-member-head" },
          h("div", { className: "mkt-member-avatar", style: { background: color } }, initial),
          h("div", { className: "mkt-member-id" },
            h("div", { className: "mkt-member-name", title: name }, name),
            h("div", { className: "mkt-member-meta" }, tf("memberMeta", {
              posts: member.postCount || 0,
              wechat: member.wechatCount || 0,
              zhihu: member.zhihuCount || 0,
            }))
          ),
          isNum(member.readSharePct)
            ? h("div", { className: "mkt-member-share" }, tf("memberShare", { n: fmtNum(member.readSharePct) }))
            : null
        ),
        h("div", { className: "mkt-member-read" },
          h("span", { className: "mkt-member-read-val" }, fmtInt(member.read)),
          h("span", { className: "mkt-member-read-label" }, tr("memberReadLabel"))
        ),
        isNum(member.readSharePct)
          ? h("div", { className: "mkt-member-meter" },
              h("div", { className: "mkt-member-meter-fill", style: { width: clampPct(member.readSharePct) + "%", background: color } })
            )
          : null,
        h("div", { className: "mkt-member-stats" },
          h("div", { className: "mkt-member-stat" },
            h("span", null, tr("memberAvgRead")),
            h("b", null, fmtNum(member.avgRead))
          ),
          h("div", { className: "mkt-member-stat", title: tr("memberInteractionTip") },
            h("span", null, tr("memberInteraction")),
            h("b", null, fmtInt(member.interaction))
          ),
          h("div", { className: "mkt-member-stat" },
            h("span", null, tr("memberInteractionRate")),
            h("b", null, isNum(member.interactionRate) ? fmtNum(member.interactionRate) + "%" : "—")
          ),
          h("div", { className: "mkt-member-stat" },
            h("span", null, tr("memberCompare")),
            h("b", {
              className: "mkt-delta " + deltaClass(cmp ? cmp.readPct : null),
              title: cmp ? tf("memberCompareTip", { n: cmp.posts }) : tr("noCompareHint"),
            }, cmp && isNum(cmp.readPct) ? fmtSignedPct(cmp.readPct) : "—")
          )
        ),
        best
          ? h("div", { className: "mkt-member-best" },
              h("span", { className: "mkt-member-best-label" }, tr("memberBest")),
              h("span", { className: "mkt-member-best-title" }, "《" + best.title + "》"),
              h("span", { className: "mkt-member-best-val" }, fmtInt(best.read))
            )
          : null,
        advice.length > 0
          ? h("div", { className: "mkt-member-advice" },
              advice.map(function (text, index) {
                return h("div", { key: index, className: "mkt-member-advice-row" },
                  h("span", { className: "mkt-member-advice-label" }, index === 0 ? tr("memberAdvice") : ""),
                  h("span", { className: "mkt-member-advice-text" }, text)
                )
              })
            )
          : null
      )
    }

    function MembersSection(props) {
      var members = props.members || {}
      var list = members.list || []
      var state = useState("all")
      var filter = state[0]
      var setFilter = state[1]

      if (list.length === 0) {
        return h("section", { className: "mkt-members" },
          h("div", { className: "mkt-section-head" },
            h("h2", { className: "mkt-section-title" },
              h("span", { className: "mkt-ic" }, h(IconChart, { size: 15 })),
              tr("membersTitle")
            )
          ),
          h("div", { className: "mkt-muted" }, tr("memberNoPosts"))
        )
      }

      var allPosts = []
      list.forEach(function (member, index) {
        (member.posts || []).forEach(function (post) {
          allPosts.push({ post: post, member: member, color: MEMBER_COLORS[index % MEMBER_COLORS.length] })
        })
      })
      allPosts.sort(function (a, b) {
        var byDate = String(b.post.date || "").localeCompare(String(a.post.date || ""))
        if (byDate !== 0) return byDate
        return (b.post.read !== null && isNum(b.post.read) ? b.post.read : -1) - (a.post.read !== null && isNum(a.post.read) ? a.post.read : -1)
      })
      var visible = filter === "all"
        ? allPosts
        : allPosts.filter(function (row) { return row.member.key === filter })

      var top = list[0]
      var summary = []
      if (top && top.name && isNum(top.readSharePct)) {
        summary.push(tf("memberTeamTop", { name: top.name, n: fmtNum(top.readSharePct) }))
      }
      var cur = 0
      var prev = 0
      list.forEach(function (member) {
        if (member.compare && isNum(member.compare.currentRead) && isNum(member.compare.previousRead)) {
          cur += member.compare.currentRead
          prev += member.compare.previousRead
        }
      })
      if (prev > 0) {
        var pct = Math.round(((cur - prev) / prev) * 1000) / 10
        summary.push(tf("memberCompareSummary", { pct: fmtSignedPct(pct) }))
      }
      if (members.unassigned) {
        var unassigned = list.filter(function (member) { return !member.name })[0]
        if (unassigned) summary.push(tf("memberUnassignedSummary", { n: unassigned.postCount }))
      }

      var filterItems = [{ key: "all", label: tr("memberFilterAll") }].concat(
        list.map(function (member) {
          return { key: member.key, label: member.name || tr("memberUnassigned") }
        })
      )
      var chartRows = list.map(function (member, index) {
        var name = member.name || tr("memberUnassigned")
        return {
          label: name,
          title: name,
          value: member.read,
          display: fmtInt(member.read) + " · " + tf("typeCount", { n: member.postCount }),
          color: MEMBER_COLORS[index % MEMBER_COLORS.length],
        }
      })

      return h("section", { className: "mkt-members" },
        h("div", { className: "mkt-section-head", title: tr("membersCaveat") },
          h("h2", { className: "mkt-section-title" },
            h("span", { className: "mkt-ic" }, h(IconChart, { size: 15 })),
            tr("membersTitle")
          )
        ),
        h("div", { className: "mkt-member-summary" },
          h("span", { className: "mkt-member-summary-main" }, tf("membersTeamStat", {
            read: fmtInt(members.totalRead),
            members: members.totalMembers,
            posts: members.totalPosts,
          })),
          summary.map(function (text, index) {
            return h("span", { key: index, className: "mkt-member-summary-item" }, text)
          })
        ),
        h("div", { className: "mkt-member-grid" },
          list.map(function (member, index) {
            return h(MemberCard, {
              key: member.key,
              member: member,
              color: MEMBER_COLORS[index % MEMBER_COLORS.length],
            })
          })
        ),
        h(Card, {
          className: "mkt-card-spaced",
          title: tr("memberChart"),
        },
          h(HBars, { rows: chartRows })
        ),
        h(Card, {
          className: "mkt-card-spaced",
          title: tr("memberTable"),
          right: h("div", { className: "mkt-filters", role: "tablist", "aria-label": tr("memberTable") },
            filterItems.map(function (item) {
              var active = filter === item.key
              return h("button", {
                key: item.key,
                type: "button",
                role: "tab",
                "aria-selected": active,
                className: "mkt-filter" + (active ? " active" : ""),
                onClick: function () { setFilter(item.key) },
              }, item.label)
            })
          ),
        },
          visible.length === 0
            ? h("div", { className: "mkt-muted" }, tr("postsEmpty"))
            : h("div", { className: "mkt-table-wrap" },
                h("table", { className: "mkt-table mkt-table-members" },
                  h("thead", null,
                    h("tr", null,
                      h("th", null, tr("colMember")),
                      h("th", null, tr("colPlatform")),
                      h("th", null, tr("colDate")),
                      h("th", null, tr("colTitle")),
                      h("th", null, tr("colType")),
                      h("th", { className: "mkt-th-num" }, tr("colRead")),
                      h("th", { className: "mkt-th-num", title: tr("memberInteractionTip") }, tr("memberInteraction")),
                      h("th", { className: "mkt-th-num" }, tr("memberCompare"))
                    )
                  ),
                  h("tbody", null,
                    visible.map(function (row, index) {
                      var post = row.post
                      var platformLabel = post.platform === "wechat" ? tr("tabWechat") : tr("tabZhihu")
                      var compareTip = isNum(post.previousRead)
                        ? tr("mom") + ": " + fmtInt(post.previousRead) + " → " + fmtInt(post.read)
                        : tr("noCompareHint")
                      return h("tr", { key: post.platform + "|" + row.member.key + "|" + post.key + "|" + index },
                        h("td", { className: "mkt-nowrap" },
                          h("span", { className: "mkt-member-tag" },
                            row.member.name || tr("memberUnassigned")
                          )
                        ),
                        h("td", { className: "mkt-nowrap" },
                          h("span", { className: "mkt-platform-tag " + post.platform }, platformLabel)
                        ),
                        h("td", { className: "mkt-nowrap" }, post.date || "—"),
                        h("td", { className: "mkt-col-title" },
                          h("div", { className: "mkt-post-title" }, post.title || "—"),
                          post.provisional
                            ? h("div", { className: "mkt-post-meta" },
                                h("span", { className: "mkt-tag mkt-tag-warn" }, tr("provisional"))
                              )
                            : null
                        ),
                        h("td", { className: "mkt-nowrap" }, post.type || "—"),
                        h("td", { className: "mkt-th-num" }, fmtInt(post.read)),
                        h("td", { className: "mkt-th-num" }, fmtInt(post.interaction)),
                        h("td", { className: "mkt-th-num" },
                          isNum(post.previousPct)
                            ? h(PctChip, { value: post.previousPct, title: compareTip })
                            : h("span", { className: "mkt-dash", title: compareTip }, "—")
                        )
                      )
                    })
                  )
                )
              )
        )
      )
    }

    function Onboarding(props) {
      var onboard = props.onboard || {}
      var status = onboard.status || "unknown"
      var url = onboard.url
      var error = props.error || onboard.error
      var starting = props.starting
      var waiting = function (text) {
        return h("span", { className: "mkt-onboard-wait" },
          h("span", { className: "mkt-spin", style: { display: "inline-flex" } }, h(IconRefresh, { size: 14 })),
          text
        )
      }
      var link = function (href, label) {
        return h("a", {
          className: "mkt-btn mkt-btn-primary mkt-onboard-link",
          href: href,
          target: "_blank",
          rel: "noreferrer noopener",
        }, h(IconExternal, { size: 14 }), label)
      }
      var body
      if (error && status !== "config_pending" && status !== "auth_pending") {
        body = h(React.Fragment, null,
          h("p", { className: "mkt-onboard-error" }, String(error)),
          h("button", {
            type: "button",
            className: "mkt-btn mkt-btn-primary",
            disabled: starting,
            onClick: props.onStart,
          }, tr("connectRetry"))
        )
      } else if (status === "cli_missing") {
        body = h(React.Fragment, null,
          h("p", { className: "mkt-onboard-note" }, tr("connectCliMissing")),
          h("code", { className: "mkt-onboard-code" }, "npx @larksuite/cli@latest install"),
          h("button", {
            type: "button",
            className: "mkt-btn",
            disabled: starting,
            onClick: props.onRefresh,
          }, tr("connectRecheck"))
        )
      } else if (status === "config_required") {
        body = h(React.Fragment, null,
          h("p", { className: "mkt-onboard-note" }, tr("connectConfigDesc")),
          h("button", {
            type: "button",
            className: "mkt-btn mkt-btn-primary",
            disabled: starting,
            onClick: props.onStart,
          }, tr("connectConfig"))
        )
      } else if (status === "config_pending") {
        body = h(React.Fragment, null,
          h("p", { className: "mkt-onboard-note" }, tr("connectConfigDesc")),
          url ? link(url, tr("connectOpen")) : null,
          waiting(tr("connectWaitingConfig"))
        )
      } else if (status === "auth_required") {
        body = waiting(tr("connectWaitingAuth"))
      } else if (status === "auth_pending") {
        body = h(React.Fragment, null,
          h("p", { className: "mkt-onboard-note" }, tr("connectAuthDesc")),
          url ? link(url, tr("connectAuth")) : null,
          onboard.userCode ? h("p", { className: "mkt-onboard-note" }, tf("connectCode", { code: onboard.userCode })) : null,
          waiting(tr("connectWaitingAuth"))
        )
      } else if (status === "ready") {
        body = waiting(tr("connectReady"))
      } else {
        body = waiting(tr("connectChecking"))
      }
      return h("section", { className: "mkt-onboard" },
        h("div", { className: "mkt-onboard-card" },
          h("div", { className: "mkt-onboard-badge" }, h(IconChat, { size: 22 })),
          h("h2", { className: "mkt-onboard-title" }, tr("connectTitle")),
          h("p", { className: "mkt-onboard-desc" }, tr("connectDesc")),
          h("div", { className: "mkt-onboard-body" }, body)
        )
      )
    }

    function Dashboard() {
      useLocale()
      var dataState = useState(null)
      var data = dataState[0]
      var setData = dataState[1]
      var loadingState = useState(true)
      var loading = loadingState[0]
      var setLoading = loadingState[1]
      var errorState = useState(null)
      var error = errorState[0]
      var setError = errorState[1]
      var syncingState = useState(false)
      var syncing = syncingState[0]
      var setSyncing = syncingState[1]
      var unsyncState = useState("wechat")
      var tab = unsyncState[0]
      var setTab = unsyncState[1]
      var onboardState = useState(null)
      var onboard = onboardState[0]
      var setOnboard = onboardState[1]
      var startingState = useState(false)
      var starting = startingState[0]
      var setStarting = startingState[1]
      var connectErrorState = useState(null)
      var connectError = connectErrorState[0]
      var setConnectError = connectErrorState[1]
      var autoStartRef = useRef(false)
      var syncKickRef = useRef(false)
      var updateState = useState(null)
      var update = updateState[0]
      var setUpdate = updateState[1]
      var updateBusyState = useState("")
      var updateBusy = updateBusyState[0]
      var setUpdateBusy = updateBusyState[1]
      var updateNoteState = useState(null)
      var updateNote = updateNoteState[0]
      var setUpdateNote = updateNoteState[1]

      useEffect(function () {
        var cancelled = false
        function pull(silent) {
          if (!silent) setLoading(true)
          fetch(API_PATH + "/data", { headers: { accept: "application/json" } })
            .then(function (res) {
              return res.json().then(function (body) { return { ok: res.ok, body: body } })
            })
            .then(function (result) {
              if (cancelled) return
              if (result.body && typeof result.body === "object") setData(result.body)
              if (!result.ok) {
                setError((result.body && result.body.error) || tr("loadError"))
              } else {
                setError(null)
              }
            })
            .catch(function (err) {
              if (cancelled) return
              setError(err && err.message ? err.message : String(err))
            })
            .then(function () {
              if (!cancelled) setLoading(false)
            })
        }
        pull(false)
        var timer = setInterval(function () { pull(true) }, 20000)
        return function () {
          cancelled = true
          clearInterval(timer)
        }
      }, [])

      function pullOnboarding(force) {
        return fetch(API_PATH + "/onboarding" + (force ? "?force=1" : ""), {
          headers: { accept: "application/json" },
        })
          .then(function (res) {
            return res.json().then(function (body) { return { ok: res.ok, body: body } })
          })
          .then(function (result) {
            if (!result.ok || !result.body || typeof result.body !== "object") return null
            setOnboard(result.body)
            return result.body
          })
          .catch(function (err) {
            setConnectError(err && err.message ? err.message : String(err))
            return null
          })
      }

      function startOnboarding() {
        if (starting) return
        setStarting(true)
        setConnectError(null)
        fetch(API_PATH + "/onboarding/start", {
          method: "POST",
          headers: { accept: "application/json" },
        })
          .then(function (res) {
            return res.json().then(function (body) { return { ok: res.ok, body: body } })
          })
          .then(function (result) {
            if (result.body && typeof result.body === "object") setOnboard(result.body)
            if (!result.ok || (result.body && result.body.ok === false)) {
              setConnectError((result.body && result.body.error) || tr("loadError"))
            }
          })
          .catch(function (err) {
            setConnectError(err && err.message ? err.message : String(err))
          })
          .then(function () {
            setStarting(false)
          })
      }

      useEffect(function () {
        var cancelled = false
        pullOnboarding(true).then(function (status) {
          if (cancelled || !status) return
          if (status.status === "auth_required" && !autoStartRef.current) {
            autoStartRef.current = true
            startOnboarding()
          }
        })
        return function () { cancelled = true }
      }, [])

      useEffect(function () {
        if (!onboard) return
        if (onboard.status !== "config_pending" && onboard.status !== "auth_pending") return
        var cancelled = false
        var timer = setInterval(function () {
          if (!cancelled) pullOnboarding(false)
        }, 1500)
        return function () {
          cancelled = true
          clearInterval(timer)
        }
      }, [onboard && onboard.status])

      useEffect(function () {
        if (!onboard || onboard.status !== "ready") return
        if (data && !data.empty) return
        if (syncKickRef.current) return
        syncKickRef.current = true
        sync()
      }, [onboard && onboard.status, data && data.empty])

      function sync() {
        if (syncing) return
        setSyncing(true)
        fetch(API_PATH + "/sync", { method: "POST", headers: { accept: "application/json" } })
          .then(function (res) {
            return res.json().then(function (body) { return { ok: res.ok, body: body } })
          })
          .then(function (result) {
            if (result.body && typeof result.body === "object") setData(result.body)
            if (!result.ok) {
              setError((result.body && result.body.error) || tr("loadError"))
            } else {
              setError(null)
            }
          })
          .catch(function (err) {
            setError(err && err.message ? err.message : String(err))
          })
          .then(function () {
            setSyncing(false)
          })
      }

      useEffect(function () {
        var cancelled = false
        function check() {
          fetch(API_PATH + "/update/check", { headers: { accept: "application/json" } })
            .then(function (res) {
              return res.json().then(function (body) { return { ok: res.ok, body: body } })
            })
            .then(function (result) {
              if (cancelled || !result.ok || !result.body || result.body.ok === false) return
              setUpdate(result.body)
            })
            .catch(function () {
              // background check failure stays silent
            })
        }
        check()
        var timer = setInterval(check, 5 * 60 * 1000)
        return function () {
          cancelled = true
          clearInterval(timer)
        }
      }, [])

      function installUpdate() {
        if (updateBusy) return
        setUpdateBusy("installing")
        setUpdateNote(null)
        fetch(API_PATH + "/update/install", {
          method: "POST",
          headers: { accept: "application/json" },
        })
          .then(function (res) {
            return res.json().then(function (body) { return { ok: res.ok, body: body } })
          })
          .then(function (result) {
            if (result.ok && result.body && result.body.ok) {
              var body = result.body
              setUpdate({
                currentVersion: body.currentVersion,
                latestVersion: body.latestVersion,
                available: false,
                repo: update && update.repo,
              })
              if (body.updated) {
                setUpdateBusy("done")
                setUpdateNote({ error: false, text: tr("updateDone") })
                setTimeout(function () { window.location.reload() }, 2200)
              } else {
                setUpdateBusy("")
                setUpdateNote({ error: false, text: tr("updateUpToDate") })
              }
            } else {
              setUpdateBusy("")
              setUpdateNote({
                error: true,
                text: (result.body && result.body.error) || tr("updateFailed"),
              })
            }
          })
          .catch(function (err) {
            setUpdateBusy("")
            setUpdateNote({
              error: true,
              text: (err && err.message) || tr("updateFailed"),
            })
          })
      }

      var busy = syncing || !!(data && data.syncing)
      var lastSync = data && (data.lastSyncAt || data.fetchedAt) ? (data.lastSyncAt || data.fetchedAt) : null
      var syncInfo = lastSync ? tr("lastSync") + " " + fmtStamp(lastSync) : tr("neverSynced")
      var autoSync = data && isNum(data.intervalMinutes) ? intervalLabel(data.intervalMinutes) : ""
      var serverError = data && data.lastError ? data.lastError : null
      var hasData = !!(data && !data.empty)
      var onboardingActive = !!(onboard && onboard.status && onboard.status !== "ready" && !hasData)
      var readySyncing = !!(onboard && onboard.status === "ready" && !hasData && !serverError && !error)
      var hideSync = onboardingActive || readySyncing
      var alertMessage = hideSync ? null : error || serverError
      var currentVersion = (update && update.currentVersion)
        || (data && data.version)
        || (onboard && onboard.version)
        || "0.0.1"
      var updateLabel = updateBusy === "installing"
        ? tr("updateInstalling")
        : updateBusy === "done"
          ? tr("updateDone")
          : tr("updateButton")

      var content
      if (data && !data.empty) {
        var showMembers = tab === "members"
        var showWechat = tab === "wechat"
        var showZhihu = tab === "zhihu"
        var comp = data.comparison || {}
        var tabs = [
          { key: "wechat", label: tr("tabWechat") },
          { key: "zhihu", label: tr("tabZhihu") },
          { key: "members", label: tr("tabMembers") },
        ]
        content = h(React.Fragment, null,
          h("div", { className: "mkt-toolbar" },
            h("div", { className: "mkt-tabs", role: "tablist", "aria-label": tr("appTitle") },
              tabs.map(function (item) {
                var active = tab === item.key
                return h("button", {
                  key: item.key,
                  type: "button",
                  role: "tab",
                  "aria-selected": active,
                  className: "mkt-tab" + (active ? " active" : ""),
                  onClick: function () { setTab(item.key) },
                }, item.label)
              })
            )
          ),
          !showMembers && data.advice
            ? h("section", { className: "mkt-section" },
                h("div", { className: "mkt-section-head" },
                  h("h2", { className: "mkt-section-title" },
                    h("span", { className: "mkt-ic" }, h(IconBulb, { size: 15 })),
                    tr("adviceTitle")
                  )
                ),
                h(AdvicePanel, { advice: data.advice })
              )
            : null,
          showWechat
            ? h(WechatSection, { platform: data.platforms.wechat, comparison: comp.wechat })
            : null,
          showZhihu
            ? h(ZhihuSection, { platform: data.platforms.zhihu, comparison: comp.zhihu })
            : null,
          showMembers && data.members
            ? h(MembersSection, { members: data.members })
            : null,
          h("div", { className: "mkt-footer" },
            h("div", { className: "mkt-links" },
              (data.sources || []).filter(function (source) {
                return source && source.url
              }).map(function (source) {
                return h("a", {
                  key: source.platform,
                  className: "mkt-link",
                  href: source.url,
                  target: "_blank",
                  rel: "noreferrer noopener",
                }, h(IconExternal, { size: 12 }), source.label + " · " + tr("sourceLink"))
              })
            )
          )
        )
      } else if (onboardingActive) {
        content = h(Onboarding, {
          onboard: onboard,
          starting: starting,
          error: connectError,
          onStart: startOnboarding,
          onRefresh: function () {
            setConnectError(null)
            pullOnboarding(true)
          },
        })
      } else if (readySyncing) {
        content = h("div", { className: "mkt-state" },
          h("div", { className: "mkt-state-icon mkt-spin" }, h(IconRefresh, { size: 20 })),
          h("div", { className: "mkt-state-desc" }, tr("connectReady"))
        )
      } else if (loading && !data) {
        content = h("div", { className: "mkt-state" },
          h("div", { className: "mkt-state-icon mkt-spin" }, h(IconRefresh, { size: 20 })),
          h("div", { className: "mkt-state-desc" }, tr("loading"))
        )
      } else {
        content = h("div", { className: "mkt-state" },
          h("div", { className: "mkt-state-icon" }, h(IconChart, { size: 20 })),
          h("h2", { className: "mkt-state-title" }, tr("emptyTitle")),
          h("p", { className: "mkt-state-desc" }, tr("emptyDesc")),
          h("button", {
            type: "button",
            className: "mkt-btn mkt-btn-primary",
            disabled: busy,
            onClick: sync,
          }, busy ? tr("syncing") : tr("syncNow"))
        )
      }

      return h("div", { className: "mkt-root" },
        h("div", { className: "mkt-top-drag", "aria-hidden": true }),
        h("div", { className: "mkt-page" },
          h("header", { className: "mkt-header", title: tr("dragHint") },
            h("div", { className: "mkt-title-wrap" },
              h("div", { className: "mkt-title-line" },
                h("span", { className: "mkt-drag-grip", "aria-hidden": true }, h(IconGrip, { size: 14 })),
                h("h1", { className: "mkt-title" }, tr("appTitle")),
                h("span", { className: "mkt-version", title: tr("versionLabel") }, "v" + currentVersion),
                h("button", {
                  type: "button",
                  className: "mkt-update-btn",
                  disabled: updateBusy !== "",
                  onClick: installUpdate,
                  title: update && update.available
                    ? tf("updateAvailable", { n: update.latestVersion })
                    : tr("updateButton"),
                },
                  updateLabel,
                  update && update.available && updateBusy !== "installing" && updateBusy !== "done"
                    ? h("span", { className: "mkt-update-dot", "aria-hidden": true })
                    : null
                )
              ),
              updateNote
                ? h("div", {
                    className: "mkt-update-note" + (updateNote.error ? " is-error" : ""),
                    role: "status",
                  }, updateNote.text)
                : null
            ),
            hideSync
              ? null
              : h("div", { className: "mkt-header-actions" },
                  h("div", { className: "mkt-syncinfo" },
                    h("b", null, syncInfo),
                    autoSync ? h("span", null, autoSync) : null
                  ),
                  h("button", {
                    type: "button",
                    className: "mkt-btn mkt-btn-primary",
                    disabled: busy,
                    onClick: sync,
                    title: tr("syncNow"),
                  },
                    h("span", { className: busy ? "mkt-spin" : "", style: { display: "inline-flex" } }, h(IconRefresh, { size: 14 })),
                    busy ? tr("syncing") : tr("syncNow")
                  )
                )
          ),
          alertMessage
            ? h("div", { className: "mkt-alert", role: "alert" },
                h("span", { className: "mkt-alert-icon" }, h(IconAlert, { size: 15 })),
                h("span", { className: "mkt-alert-text" }, tf("staleBanner", { msg: String(alertMessage) }))
              )
            : null,
          content
        )
      )
    }

    /* ------------------------------------------------------------------ *
     * Styles (all DSH theme tokens with neutral fallbacks).                *
     * ------------------------------------------------------------------ */

    var CSS = [
      ".mkt-root{box-sizing:border-box;height:100%;min-height:100%;overflow:auto;padding:0 32px 48px;background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-primary,#1c1e21);font-size:14px;line-height:1.55;-webkit-font-smoothing:antialiased}",
      ".mkt-root *{box-sizing:border-box}",
      ".mkt-top-drag{height:30px;margin:0 -32px;app-region:drag;-webkit-app-region:drag;cursor:grab;user-select:none}",
      ".mkt-page{max-width:1180px;margin:0 auto;padding:0 0 8px}",
      ".mkt-header{display:flex;align-items:flex-start;justify-content:space-between;gap:16px 24px;flex-wrap:wrap;app-region:drag;-webkit-app-region:drag;cursor:grab;user-select:none}",
      ".mkt-header button,.mkt-header a{app-region:no-drag;-webkit-app-region:no-drag}",
      ".mkt-title-wrap{min-width:0}",
      ".mkt-title-line{display:flex;align-items:center;gap:8px;min-width:0;flex-wrap:wrap}",
      ".mkt-drag-grip{display:inline-flex;flex:none;color:var(--dsw-alias-label-caption,#8a8f98);opacity:.7}",
      ".mkt-title{margin:0;font-size:26px;font-weight:700;letter-spacing:-.02em;line-height:1.25}",
      ".mkt-version{flex:none;white-space:nowrap;font-size:11px;line-height:1;font-weight:500;color:var(--dsw-alias-label-caption,#8a8f98);padding:3px 6px;border-radius:999px;background:var(--dsw-alias-bg-layer-2,#f2f3f5)}",
      ".mkt-update-btn{position:relative;flex:none;display:inline-flex;align-items:center;justify-content:center;height:22px;padding:0 7px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.1));background:transparent;color:var(--dsw-alias-label-secondary);font-size:11px;font-weight:500;line-height:1;font-family:inherit;cursor:pointer;white-space:nowrap;transition:background .15s ease,color .15s ease}",
      ".mkt-update-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.04));color:var(--dsw-alias-label-primary)}",
      ".mkt-update-btn:disabled{opacity:.6;cursor:default}",
      ".mkt-update-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#2f6fed);outline-offset:2px}",
      ".mkt-update-dot{position:absolute;top:-2px;right:-2px;width:8px;height:8px;border-radius:50%;background:var(--dsw-alias-state-error-primary,#e5484d);box-shadow:0 0 0 2px var(--dsw-alias-bg-base,#fff)}",
      ".mkt-update-note{margin-top:4px;font-size:11px;line-height:1.4;color:var(--dsw-alias-label-caption,#8a8f98)}",
      ".mkt-update-note.is-error{color:var(--dsw-alias-state-error-primary,#e5484d)}",
      ".mkt-sub{margin:6px 0 0;color:var(--dsw-alias-label-secondary);font-size:13px}",
      ".mkt-header-actions{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding-top:4px}",
      ".mkt-syncinfo{display:flex;flex-direction:column;align-items:flex-end;gap:1px;font-size:12px;color:var(--dsw-alias-label-secondary);line-height:1.4}",
      ".mkt-syncinfo b{font-weight:500;color:var(--dsw-alias-label-primary)}",
      ".mkt-syncinfo span{font-size:11.5px;color:var(--dsw-alias-label-caption,#8a8f98)}",
      ".mkt-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:34px;padding:0 13px;border-radius:10px;border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.1));background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary);font-size:13px;font-weight:500;font-family:inherit;cursor:pointer;transition:background .15s ease,border-color .15s ease,opacity .15s ease}",
      ".mkt-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.04))}",
      ".mkt-btn:disabled{opacity:.6;cursor:default}",
      ".mkt-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#2f6fed);outline-offset:2px}",
      ".mkt-btn-primary{background:var(--dsw-alias-brand-primary,#2f6fed);border-color:transparent;color:#fff}",
      ".mkt-btn-primary:hover:not(:disabled){background:var(--dsw-alias-brand-primary,#2f6fed);filter:brightness(1.06)}",
      ".mkt-toolbar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:18px}",
      ".mkt-tabs{display:inline-flex;gap:2px;padding:3px;background:var(--dsw-alias-bg-layer-2,#f2f3f5);border-radius:10px}",
      ".mkt-tab{position:relative;border:none;background:transparent;color:var(--dsw-alias-label-secondary);font-size:13px;font-weight:500;font-family:inherit;padding:5px 14px;border-radius:8px;cursor:pointer;transition:background .15s ease,color .15s ease}",
      ".mkt-tab:hover{color:var(--dsw-alias-label-primary)}",
      ".mkt-tab.active{background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary);box-shadow:0 1px 2px rgba(0,0,0,.07)}",
      ".mkt-tab.active::after{content:\"\";position:absolute;left:12px;right:12px;bottom:1px;height:2px;border-radius:2px;background:var(--dsw-alias-brand-primary,#2f6fed)}",
      ".mkt-tab:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}",
      ".mkt-alert{display:flex;align-items:flex-start;gap:8px;margin-top:14px;padding:10px 13px;border-radius:11px;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-state-error-primary,#e5484d);font-size:12.5px}",
      ".mkt-alert-icon{flex:none;margin-top:1px;color:var(--dsw-alias-state-error-primary,#e5484d)}",
      ".mkt-alert-text{min-width:0;word-break:break-word}",
      ".mkt-section{margin-top:26px}",
      ".mkt-section-head{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:12px}",
      ".mkt-section-title{display:flex;align-items:center;gap:6px;margin:0;font-size:15px;font-weight:650;letter-spacing:.01em}",
      ".mkt-ic{display:inline-flex;color:var(--dsw-alias-brand-primary,#2f6fed)}",
      ".mkt-hint{font-size:12px;color:var(--dsw-alias-label-caption,#8a8f98)}",
      ".mkt-card{background:var(--dsw-alias-bg-layer-1,#fff);border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.08));border-radius:16px;padding:16px 18px;min-width:0}",
      ".mkt-card-spaced{margin-top:10px}",
      ".mkt-card-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;margin-bottom:12px}",
      ".mkt-card-heading{min-width:0}",
      ".mkt-card-title{margin:0;font-size:14px;font-weight:600;line-height:1.4}",
      ".mkt-card-sub{margin:2px 0 0;font-size:11.5px;color:var(--dsw-alias-label-caption,#8a8f98);line-height:1.4}",
      ".mkt-card-right{flex:none}",
      ".mkt-advice{display:flex;flex-direction:column;border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.08));border-radius:14px;background:var(--dsw-alias-bg-layer-1,#fff);overflow:hidden}",
      ".mkt-advice-row{display:flex;gap:12px;padding:12px 15px;align-items:flex-start}",
      ".mkt-advice-row+.mkt-advice-row{border-top:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.08))}",
      ".mkt-advice-row-overall{background:var(--dsw-alias-bg-layer-2,#f2f3f5)}",
      ".mkt-advice-label{flex:none;width:56px;font-size:12px;font-weight:600;line-height:1.65;color:var(--dsw-alias-label-secondary)}",
      ".mkt-advice-row-overall .mkt-advice-label{color:var(--dsw-alias-brand-primary,#2f6fed)}",
      ".mkt-advice-text{min-width:0;font-size:13px;line-height:1.65;color:var(--dsw-alias-label-primary);word-break:break-word}",
      ".mkt-platform{margin-top:26px}",
      ".mkt-platform-head{display:flex;align-items:center;gap:10px;margin-bottom:12px}",
      ".mkt-platform-badge{width:32px;height:32px;border-radius:10px;display:flex;align-items:center;justify-content:center;color:#fff;flex:none}",
      ".mkt-platform-info{min-width:0}",
      ".mkt-platform-title{margin:0;font-size:17px;font-weight:650;line-height:1.3}",
      ".mkt-platform-meta{margin-top:2px;font-size:12px;color:var(--dsw-alias-label-secondary)}",
      ".mkt-kpi-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px}",
      ".mkt-kpi{background:var(--dsw-alias-bg-layer-1,#fff);border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.08));border-radius:14px;padding:13px 15px;min-width:0}",
      ".mkt-kpi-label{font-size:12px;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
      ".mkt-kpi-value{margin-top:5px;font-size:24px;font-weight:650;line-height:1.15;letter-spacing:-.02em;font-variant-numeric:tabular-nums;display:flex;align-items:baseline;gap:3px}",
      ".mkt-kpi-unit{font-size:11.5px;font-weight:400;color:var(--dsw-alias-label-caption);letter-spacing:0}",
      ".mkt-kpi-note{margin-top:2px;font-size:11px;color:var(--dsw-alias-label-caption,#8a8f98)}",
      ".mkt-kpi-deltas{display:flex;flex-wrap:wrap;gap:2px 10px;margin-top:8px;padding-top:8px;border-top:1px dashed var(--dsw-alias-border-l1,rgba(0,0,0,.08));font-size:11.5px}",
      ".mkt-delta{display:inline-flex;align-items:baseline;gap:4px;white-space:nowrap;color:var(--dsw-alias-label-caption,#8a8f98);font-variant-numeric:tabular-nums}",
      ".mkt-delta-k{color:var(--dsw-alias-label-caption,#8a8f98)}",
      ".mkt-delta.up{color:var(--dsw-alias-state-success-primary,#1f9d55)}",
      ".mkt-delta.down{color:var(--dsw-alias-state-error-primary,#e5484d)}",
      ".mkt-delta.flat{color:var(--dsw-alias-label-secondary)}",
      ".mkt-chart-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(290px,1fr));gap:10px;margin-top:10px}",
      ".mkt-vbars{display:flex;align-items:flex-end;gap:16px;overflow-x:auto;padding:6px 2px 2px}",
      ".mkt-vcol{display:flex;flex-direction:column;align-items:center;gap:4px;flex:1 1 0;min-width:64px;max-width:150px}",
      ".mkt-vval{font-size:12px;font-weight:600;font-variant-numeric:tabular-nums}",
      ".mkt-vtrack{width:30px;height:128px;display:flex;align-items:flex-end;border-radius:8px;background:var(--dsw-alias-bg-layer-2,#f2f3f5);overflow:hidden}",
      ".mkt-vfill{width:100%;min-height:4px;border-radius:8px 8px 0 0;transition:height .3s ease}",
      ".mkt-vfill.is-provisional{opacity:.5;background-image:repeating-linear-gradient(135deg,rgba(255,255,255,.45) 0 4px,transparent 4px 8px)}",
      ".mkt-vfill.is-dim{opacity:.42}",
      ".mkt-vlabel{font-size:11.5px;color:var(--dsw-alias-label-secondary);text-align:center;line-height:1.3;max-width:100%}",
      ".mkt-vlabel b{display:block;font-weight:500;color:var(--dsw-alias-label-primary);white-space:nowrap}",
      ".mkt-vlabel span{display:block;font-size:10.5px;color:var(--dsw-alias-label-caption,#8a8f98)}",
      ".mkt-hbars{display:flex;flex-direction:column;gap:9px}",
      ".mkt-hrow{display:grid;grid-template-columns:78px 1fr 56px;align-items:center;gap:8px}",
      ".mkt-hlabel{font-size:12px;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
      ".mkt-htrack{height:8px;border-radius:999px;background:var(--dsw-alias-bg-layer-2,#f2f3f5);overflow:hidden}",
      ".mkt-hfill{height:100%;border-radius:999px}",
      ".mkt-hval{font-size:11.5px;color:var(--dsw-alias-label-secondary);text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}",
      ".mkt-momentum{display:flex;align-items:center;gap:6px;margin-bottom:11px;flex-wrap:wrap}",
      ".mkt-momentum-badge{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;font-size:12px;font-weight:600;background:var(--dsw-alias-bg-layer-2,#f2f3f5);color:var(--dsw-alias-brand-primary,#2f6fed);font-variant-numeric:tabular-nums}",
      ".mkt-momentum-badge.up{color:var(--dsw-alias-state-success-primary,#1f9d55)}",
      ".mkt-momentum-badge.down{color:var(--dsw-alias-state-error-primary,#e5484d)}",
      ".mkt-momentum-text{font-size:11.5px;color:var(--dsw-alias-label-secondary)}",
      ".mkt-window-chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:12px}",
      ".mkt-window-chip{flex:1 1 80px;background:var(--dsw-alias-bg-layer-2,#f2f3f5);border-radius:10px;padding:7px 9px}",
      ".mkt-window-chip span{display:block;font-size:10.5px;color:var(--dsw-alias-label-caption,#8a8f98)}",
      ".mkt-window-chip b{display:block;margin-top:1px;font-size:14px;font-weight:600;font-variant-numeric:tabular-nums}",
      ".mkt-types{display:flex;flex-direction:column;gap:12px}",
      ".mkt-type-head{display:flex;align-items:baseline;gap:8px;margin-bottom:5px}",
      ".mkt-type-name{font-size:13px;font-weight:600}",
      ".mkt-type-count{font-size:11.5px;color:var(--dsw-alias-label-caption,#8a8f98)}",
      ".mkt-type-share{margin-left:auto;font-size:11.5px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}",
      ".mkt-type-track{height:8px;border-radius:999px;background:var(--dsw-alias-bg-layer-2,#f2f3f5);overflow:hidden}",
      ".mkt-type-fill{height:100%;border-radius:999px}",
      ".mkt-type-vals{display:flex;justify-content:space-between;gap:10px;margin-top:4px;font-size:11.5px;color:var(--dsw-alias-label-secondary);flex-wrap:wrap}",
      ".mkt-type-vals b{font-weight:600;color:var(--dsw-alias-label-primary)}",
      ".mkt-footnote{margin-top:10px;padding-top:9px;border-top:1px dashed var(--dsw-alias-border-l1,rgba(0,0,0,.08));font-size:11.5px;color:var(--dsw-alias-label-secondary)}",
      ".mkt-table-wrap{overflow-x:auto;margin:0 -4px}",
      ".mkt-table{width:100%;border-collapse:collapse;font-size:13px;min-width:780px}",
      ".mkt-table-zhihu{min-width:700px}",
      ".mkt-table th{text-align:left;padding:7px 9px;font-size:11.5px;font-weight:500;color:var(--dsw-alias-label-caption,#8a8f98);white-space:nowrap;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.08))}",
      ".mkt-table td{padding:9px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.08));vertical-align:middle}",
      ".mkt-table tbody tr:last-child td{border-bottom:0}",
      ".mkt-table tbody tr:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(0,0,0,.03))}",
      ".mkt-th-num,.mkt-num{text-align:right!important;white-space:nowrap;font-variant-numeric:tabular-nums}",
      ".mkt-col-title{max-width:420px}",
      ".mkt-col-author{white-space:nowrap;color:var(--dsw-alias-label-secondary,#8a8f98);font-size:12.5px}",
      ".mkt-nowrap{white-space:nowrap}",
      ".mkt-post-title{font-weight:500;line-height:1.45;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word}",
      ".mkt-post-meta{display:flex;flex-wrap:wrap;gap:2px 8px;margin-top:2px;font-size:11px;color:var(--dsw-alias-label-caption,#8a8f98)}",
      ".mkt-type-tag{display:inline-flex;align-items:center;height:20px;padding:0 7px;border-radius:6px;background:var(--dsw-alias-bg-layer-2,#f2f3f5);color:var(--dsw-alias-label-secondary);font-size:11.5px;white-space:nowrap}",
      ".mkt-tag{display:inline-flex;align-items:center;padding:0 5px;border-radius:5px;background:var(--dsw-alias-bg-layer-2,#f2f3f5);font-size:10.5px}",
      ".mkt-tag-warn{color:var(--dsw-alias-state-warn-primary,#d97706)}",
      ".mkt-readcell{display:flex;flex-direction:column;align-items:flex-end;gap:2px}",
      ".mkt-readcell-val{font-weight:600;font-variant-numeric:tabular-nums}",
      ".mkt-meter{width:76px;height:4px;border-radius:999px;background:var(--dsw-alias-bg-layer-2,#f2f3f5);overflow:hidden}",
      ".mkt-meter-fill{height:100%;border-radius:999px}",
      ".mkt-pct{display:inline-flex;align-items:center;padding:1px 6px;border-radius:999px;font-size:11px;font-weight:600;font-variant-numeric:tabular-nums;background:var(--dsw-alias-bg-layer-2,#f2f3f5);color:var(--dsw-alias-label-secondary);white-space:nowrap}",
      ".mkt-pct.up{color:var(--dsw-alias-state-success-primary,#1f9d55)}",
      ".mkt-pct.down{color:var(--dsw-alias-state-error-primary,#e5484d)}",
      ".mkt-dash{color:var(--dsw-alias-label-caption,#8a8f98)}",
      ".mkt-insights{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:9px}",
      ".mkt-insight{display:flex;gap:9px;padding:11px 12px;border-radius:11px;background:var(--dsw-alias-bg-layer-2,#f2f3f5);min-width:0}",
      ".mkt-insight-num{flex:none;width:20px;height:20px;border-radius:6px;background:var(--dsw-alias-bg-layer-1,#fff);border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.08));display:flex;align-items:center;justify-content:center;font-size:10.5px;font-weight:600;color:var(--dsw-alias-label-secondary);margin-top:1px}",
      ".mkt-insight-body{min-width:0;font-size:12px;line-height:1.5;word-break:break-word}",
      ".mkt-insight-title{font-weight:600}",
      ".mkt-insight-text{color:var(--dsw-alias-label-secondary)}",
      ".mkt-members{margin-top:26px}",
      ".mkt-member-summary{display:flex;align-items:baseline;flex-wrap:wrap;gap:6px 14px;margin:-2px 0 12px;font-size:12px;color:var(--dsw-alias-label-secondary)}",
      ".mkt-member-summary-main{font-weight:600;color:var(--dsw-alias-label-primary)}",
      ".mkt-member-summary-item{display:inline-flex;align-items:center;padding:2px 8px;border-radius:999px;background:var(--dsw-alias-bg-layer-2,#f2f3f5);font-size:11px;line-height:1.5}",
      ".mkt-member-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(330px,1fr));gap:10px}",
      ".mkt-member{display:flex;flex-direction:column}",
      ".mkt-member-head{display:flex;align-items:center;gap:10px}",
      ".mkt-member-avatar{flex:none;width:34px;height:34px;border-radius:10px;display:flex;align-items:center;justify-content:center;color:#fff;font-size:14px;font-weight:600}",
      ".mkt-member-id{min-width:0;flex:1 1 auto}",
      ".mkt-member-name{font-size:15px;font-weight:650;line-height:1.35;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
      ".mkt-member-meta{margin-top:1px;font-size:11px;color:var(--dsw-alias-label-caption,#8a8f98)}",
      ".mkt-member-share{flex:none;font-size:11px;color:var(--dsw-alias-label-secondary)}",
      ".mkt-member-read{display:flex;align-items:baseline;gap:6px;margin-top:12px}",
      ".mkt-member-read-val{font-size:26px;font-weight:650;line-height:1.1;letter-spacing:-.02em;font-variant-numeric:tabular-nums}",
      ".mkt-member-read-label{font-size:11px;color:var(--dsw-alias-label-caption,#8a8f98)}",
      ".mkt-member-meter{height:5px;border-radius:999px;background:var(--dsw-alias-bg-layer-2,#f2f3f5);overflow:hidden;margin-top:7px}",
      ".mkt-member-meter-fill{height:100%;border-radius:999px}",
      ".mkt-member-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;margin-top:11px}",
      ".mkt-member-stat{background:var(--dsw-alias-bg-layer-2,#f2f3f5);border-radius:9px;padding:7px 8px;min-width:0}",
      ".mkt-member-stat span{display:block;font-size:10px;color:var(--dsw-alias-label-caption,#8a8f98);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
      ".mkt-member-stat b{display:block;margin-top:2px;font-size:12.5px;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}",
      ".mkt-member-best{display:flex;align-items:baseline;gap:6px;margin-top:11px;padding:8px 9px;border-radius:9px;background:var(--dsw-alias-bg-layer-2,#f2f3f5);font-size:11px;line-height:1.5;min-width:0}",
      ".mkt-member-best-label{flex:none;color:var(--dsw-alias-label-caption,#8a8f98)}",
      ".mkt-member-best-title{flex:1 1 auto;min-width:0;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}",
      ".mkt-member-best-val{flex:none;font-weight:600;color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums}",
      ".mkt-member-advice{margin-top:10px;padding-top:8px;border-top:1px dashed var(--dsw-alias-border-l1,rgba(0,0,0,.08));display:flex;flex-direction:column;gap:4px}",
      ".mkt-member-advice-row{display:flex;gap:6px;font-size:11.5px;line-height:1.6}",
      ".mkt-member-advice-label{flex:none;min-width:28px;color:var(--dsw-alias-brand-primary,#2f6fed);font-weight:600}",
      ".mkt-member-advice-text{min-width:0;color:var(--dsw-alias-label-secondary);word-break:break-word}",
      ".mkt-table-members{min-width:880px}",
      ".mkt-member-tag{display:inline-flex;align-items:center;gap:5px;font-size:12px;white-space:nowrap}",
      ".mkt-platform-tag{font-size:11.5px;font-weight:500}",
      ".mkt-platform-tag.wechat{color:var(--dsw-alias-state-success-primary,#1f9d55)}",
      ".mkt-platform-tag.zhihu{color:var(--dsw-alias-brand-primary,#2f6fed)}",
      ".mkt-members-caveat{margin:10px 2px 0;font-size:11px;line-height:1.6;color:var(--dsw-alias-label-caption,#8a8f98)}",
      ".mkt-footer{margin-top:30px;padding-top:14px;border-top:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.08));display:flex;flex-wrap:wrap;gap:8px 18px;justify-content:space-between;align-items:center;font-size:11.5px;color:var(--dsw-alias-label-caption,#8a8f98)}",
      ".mkt-links{display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center}",
      ".mkt-link{display:inline-flex;align-items:center;gap:3px;color:var(--dsw-alias-link,var(--dsw-alias-brand-primary,#2f6fed));text-decoration:none;font-size:11.5px}",
      ".mkt-link:hover{text-decoration:underline}",
      ".mkt-state{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:72px 20px;text-align:center}",
      ".mkt-state-icon{width:46px;height:46px;border-radius:14px;background:var(--dsw-alias-bg-layer-2,#f2f3f5);display:flex;align-items:center;justify-content:center;color:var(--dsw-alias-label-secondary)}",
      ".mkt-state-title{font-size:15px;font-weight:600;margin:4px 0 0}",
      ".mkt-state-desc{font-size:12.5px;color:var(--dsw-alias-label-secondary);max-width:360px;line-height:1.6;margin:0}",
      ".mkt-muted{font-size:12.5px;color:var(--dsw-alias-label-secondary)}",
      ".mkt-filters{display:inline-flex;gap:2px;padding:2px;border-radius:8px;background:var(--dsw-alias-bg-layer-2,#f2f3f5);flex-wrap:wrap}",
      ".mkt-filter{border:0;background:transparent;color:var(--dsw-alias-label-secondary);font-size:11.5px;font-family:inherit;padding:3px 8px;border-radius:6px;cursor:pointer}",
      ".mkt-filter:hover{color:var(--dsw-alias-label-primary)}",
      ".mkt-filter.active{background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary);font-weight:500}",
      ".mkt-filter:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}",
      ".mkt-spin{animation:mkt-spin .9s linear infinite}",
      "@keyframes mkt-spin{to{transform:rotate(360deg)}}",
      ".mkt-onboard{display:flex;justify-content:center;padding:44px 0 32px}",
      ".mkt-onboard-card{width:100%;max-width:520px;display:flex;flex-direction:column;align-items:center;gap:10px;padding:36px 32px;border:1px solid var(--dsw-alias-border-l1,rgba(0,0,0,.08));border-radius:16px;background:var(--dsw-alias-bg-layer-1,#fff);box-shadow:0 8px 28px rgba(0,0,0,.04);text-align:center}",
      ".mkt-onboard-badge{width:48px;height:48px;border-radius:14px;background:var(--dsw-alias-bg-layer-2,#f2f3f5);background:color-mix(in srgb,var(--dsw-alias-brand-primary,#2f6fed) 12%,transparent);color:var(--dsw-alias-brand-primary,#2f6fed);display:flex;align-items:center;justify-content:center}",
      ".mkt-onboard-title{font-size:20px;font-weight:650;margin:4px 0 0}",
      ".mkt-onboard-desc{font-size:13px;color:var(--dsw-alias-label-secondary);margin:0;max-width:380px;line-height:1.65}",
      ".mkt-onboard-body{display:flex;flex-direction:column;align-items:center;gap:10px;margin-top:10px;width:100%}",
      ".mkt-onboard-note{font-size:12.5px;color:var(--dsw-alias-label-secondary);margin:0;line-height:1.6;max-width:400px}",
      ".mkt-onboard-code{display:block;padding:8px 12px;border-radius:8px;background:var(--dsw-alias-bg-layer-2,#f2f3f5);color:var(--dsw-alias-label-primary);font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;word-break:break-all}",
      ".mkt-onboard-wait{display:inline-flex;align-items:center;gap:6px;font-size:12.5px;color:var(--dsw-alias-label-secondary)}",
      ".mkt-onboard-link{text-decoration:none}",
      ".mkt-onboard-error{font-size:12.5px;color:var(--dsw-alias-state-error-primary,#e5484d);margin:0;max-width:420px;line-height:1.6;word-break:break-word}",
      "@media (prefers-reduced-motion:reduce){.mkt-spin{animation:none}}",
      "@media (max-width:720px){.mkt-root{padding:0 16px 36px}.mkt-top-drag{height:22px;margin:0 -16px}.mkt-title{font-size:22px}.mkt-member-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.mkt-onboard{padding:26px 0}.mkt-onboard-card{padding:28px 20px}}",
    ].join("\n")

    /* ------------------------------------------------------------------ *
     * Entry.                                                               *
     * ------------------------------------------------------------------ */

    var inject = ["slots"]

    function apply(ctx) {
      ctx.inject(["locale"], function (inner) {
        inner.effect(function () {
          var locale = inner.locale
          var zh
          var en
          try {
            zh = locale.register(LOCALE_NS, "zh", DICTS.zh)
            en = locale.register(LOCALE_NS, "en", DICTS.en)
          } catch (error) {
            /* literal dictionaries remain the fallback */
          }
          localeStore.set(locale)
          return function () {
            localeStore.set(null)
            if (typeof zh === "function") zh()
            if (typeof en === "function") en()
          }
        }, "marketing-dashboard: locale dictionaries")
      })

      ctx.effect(function () {
        var existing = document.querySelector('style[data-plugin="dsh-marketing-dashboard"]')
        if (existing !== null && existing.parentNode !== null) existing.parentNode.removeChild(existing)
        var style = document.createElement("style")
        style.setAttribute("data-plugin", "dsh-marketing-dashboard")
        style.setAttribute("data-plugin-css", "dsh-marketing-dashboard/styles")
        style.textContent = CSS
        document.head.appendChild(style)
        return function () {
          if (style.parentNode !== null) style.parentNode.removeChild(style)
        }
      }, "marketing-dashboard: stylesheet")

      ctx.effect(function () {
        return ctx.slots.inject("sidebar.panellist", function () {
          return ctx.slots.register(
            { name: "sidebar.panellist", id: PANEL_ID, order: 8, label: "营销看板" },
            function (props) { return h(PanelButton, props) }
          )
        })
      }, "marketing-dashboard: sidebar entry")

      ctx.effect(function () {
        return ctx.slots.inject("main", function () {
          return ctx.slots.register(
            { name: "main", key: PANEL_ID },
            function () { return h(Dashboard) }
          )
        })
      }, "marketing-dashboard: main panel")
    }

    exports.apply = apply
    exports.inject = inject
    return module.exports
  },
})
