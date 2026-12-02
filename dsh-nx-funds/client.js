/**
 * Browser half of the Funds workbench.
 *
 * A responsive fund tracker: a watchlist with live NAV estimates, technical
 * statistics, a recommendation and ranking explorer, a holdings ledger and the
 * migrated news feed. It is one component tree, laid out with container queries
 * so the same code works in a narrow phone panel, a split seat and a wide
 * desktop browser.
 *
 * Data comes from this package's own Host half at `/api/dsh-nx-funds`, which
 * reads the SQLite database migrated from the reference `findfunds` project.
 *
 * @module dsh-nx-funds/client
 */

window.__ModuleLoader__.load({
  id: 'dsh-nx-funds',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useMemo, useCallback, useRef } = React

    const NS = 'dsh-nx-funds'
    const API = '/api/dsh-nx-funds'

    const zh = {
      title: 'Funds',
      panelTitle: 'Funds',
      description: '基金实时估值、技术指标、排行与持仓',
      nav_funds: '自选',
      nav_ranking: '排行',
      nav_recommend: '推荐',
      nav_holdings: '持仓',
      nav_news: '资讯',
      market_open: '开盘中',
      market_closed: '已休市',
      refresh: '刷新',
      sync: '同步',
      syncing: '同步中',
      auto: '自动刷新',
      settings: '设置',
      close: '关闭',
      retry: '重试',
      loading: '正在读取…',
      failed: '读取失败',
      empty: '暂无数据',
      search_placeholder: '搜索基金代码或名称',
      search_hint: '输入 6 位代码直接添加，或搜索名称',
      no_search_result: '没有匹配的基金',
      add: '添加',
      added: '已添加',
      watched: '已自选',
      remove: '移除',
      cancel: '取消',
      confirm: '确定',
      funds_count: '{n} 只基金',
      avg_change: '平均涨跌',
      up_count: '上涨',
      best: '领涨',
      col_fund: '基金',
      col_nav: '净值 / 估值',
      col_change: '日涨跌',
      col_1w: '近 1 周',
      col_1m: '近 1 月',
      col_1y: '近 1 年',
      col_score: '上涨概率',
      col_actions: '操作',
      sort_added: '添加时间',
      sort_change: '涨跌幅',
      sort_name: '名称',
      sort_code: '代码',
      sort_by: '排序',
      all_tags: '全部',
      estimate: '估值',
      confirmed_nav: '单位净值',
      nav_date: '净值日期',
      estimate_time: '估值时间',
      day_change: '日涨跌',
      data_days: '数据天数',
      detail_overview: '概览',
      return_7d: '近 1 周',
      return_30d: '近 1 月',
      return_90d: '近 3 月',
      return_180d: '近 6 月',
      return_1y: '近 1 年',
      return_3y: '近 3 年',
      range_30: '30 天',
      range_90: '90 天',
      range_180: '180 天',
      range_1y: '1 年',
      nav_chart: '净值走势',
      nav_line: '净值',
      chart_ma20: 'MA20',
      chart_ma60: 'MA60',
      ma_signal: '均线信号',
      ma20: 'MA20',
      ma60: 'MA60',
      ma120: 'MA120',
      ma250: 'MA250',
      above: '上方',
      below: '下方',
      trend: '趋势',
      bullish: '看多',
      bearish: '看空',
      neutral: '中性',
      risk: '风险指标',
      volatility_1y: '年化波动率(1年)',
      volatility_3y: '年化波动率(3年)',
      sharpe_1y: '夏普比率(1年)',
      sharpe_3y: '夏普比率(3年)',
      max_drawdown_1y: '最大回撤(1年)',
      max_drawdown_3y: '最大回撤(3年)',
      recovery_days: '恢复天数',
      not_recovered: '尚未恢复',
      prediction: '未来 1 周方向概率',
      up: '上涨',
      down: '下跌',
      confidence: '置信度',
      confidence_high: '高',
      confidence_medium: '中',
      confidence_low: '低',
      signals: '信号明细',
      rsi: 'RSI(14)',
      acceleration: '动量加速度',
      daily_win_rate: '日胜率',
      positions: '重仓股',
      holding_ratio: '持仓占比',
      held_by: '同时持有',
      funds_n: '{n} 只',
      tags: '标签',
      save_tags: '保存标签',
      remove_from_watchlist: '从自选移除',
      remove_confirm: '确定将该基金移出自选吗？',
      ranking_title: '基金排行',
      ranking_sub: '按近一年收益排序的基金榜单，数据来自天天基金。',
      period_1w: '近 1 周',
      period_1m: '近 1 月',
      period_3m: '近 3 月',
      period_6m: '近 6 月',
      period_1y: '近 1 年',
      period_3y: '近 3 年',
      type_stock: '股票型',
      type_mixed: '混合型',
      type_index: '指数型',
      type_bond: '债券型',
      source_upstream: '实时数据',
      source_local: '本地数据',
      source_mixed: '实时 + 本地',
      source_watchlist: '自选范围',
      ranking_empty: '暂无排行数据',
      recommend_title: '基金推荐',
      recommend_sub: '对风险调整收益、动量、日胜率、回撤、波动和趋势打分。',
      scope_watchlist: '自选范围',
      scope_market: '全市场',
      composite: '综合评分',
      components: '评分构成',
      calmar: '风险收益',
      momentum: '动量',
      consistency: '日胜率',
      drawdown: '回撤',
      volatility: '波动率',
      trend_score: '趋势',
      recommend_empty: '当前范围没有可评分的基金',
      recommend_note: '评分取同一组基金内的百分位，仅用于横向比较，不构成投资建议。',
      holdings_title: '持仓',
      holdings_sub: '记录买入和卖出交易，按最新估值计算浮动盈亏。',
      total_invest: '总投入',
      current_value: '当前市值',
      profit: '浮动盈亏',
      profit_pct: '收益率',
      add_transaction: '记一笔',
      transaction_type: '方向',
      type_buy: '买入',
      type_sell: '卖出',
      amount: '金额 (元)',
      shares: '份额',
      avg_cost: '成本价',
      current_nav: '当前净值',
      date: '日期',
      delete: '删除',
      no_holdings: '还没有持仓记录，先记一笔买入。',
      transaction_history: '交易记录',
      nav_lookup: '查询当日净值',
      nav_lookup_failed: '该日期没有净值，请选择临近交易日',
      holding_optional_name: '基金名称（可自动带出）',
      fund_code: '基金代码',
      fund_name: '基金名称',
      save: '保存',
      news_title: '基金资讯',
      news_sub: '来自东方财富的基金要闻，与参考项目共用同一批缓存。',
      fetch_news: '抓取资讯',
      last_fetched: '最近抓取',
      read_more: '查看原文',
      previous: '上一页',
      next: '下一页',
      page_of: '第 {page} / {total} 页',
      news_empty: '暂无资讯，点击抓取。',
      settings_title: '设置与数据',
      data_source: '数据来源',
      db_path: '数据库',
      tag_path: '标签配置',
      records: '数据量',
      versions: '数据版本',
      actions: '维护',
      compute_metrics: '重算指标',
      compute_predictions: '重算预测',
      sync_now: '立即同步',
      about: '关于',
      about_text: '本工作台移植自 findfunds：数据库中的自选、净值历史、指标、预测、重仓股与资讯均已迁移，可离线使用。同步会访问天天基金与新浪财经。',
      auto_hint: '交易时段每 10 秒、其余时间每 60 秒刷新自选列表。',
      step_realtime: '实时估值',
      step_history: '历史净值',
      step_metrics: '技术指标',
      step_predictions: '方向预测',
      step_news: '资讯',
      step_done: '完成',
      unknown: '未知',
      toast_added: '已添加到自选',
      toast_removed: '已移出自选',
      toast_saved: '已保存',
      toast_synced: '同步完成',
      toast_sync_started: '同步已开始',
      toast_failed: '操作失败',
      toast_news: '资讯已更新',
      toast_metrics: '指标已重算',
      toast_predictions: '预测已重算',
      data_seeded: '已从内置数据库初始化',
      data_existing: '使用已有数据库',
      count_funds: '基金',
      count_history: '净值记录',
      count_news: '资讯',
      count_positions: '重仓股',
      updated_at: '更新于',
      add_to_watchlist: '加入自选',
      remove_failed: '移除失败',
      add_failed: '添加失败',
      form_required: '请填写所有必填项',
    }

    const en = {
      title: 'Funds',
      panelTitle: 'Funds',
      description: 'Live NAV estimates, technicals, rankings and holdings',
      nav_funds: 'Watchlist',
      nav_ranking: 'Ranking',
      nav_recommend: 'Picks',
      nav_holdings: 'Holdings',
      nav_news: 'News',
      market_open: 'Market open',
      market_closed: 'Market closed',
      refresh: 'Refresh',
      sync: 'Sync',
      syncing: 'Syncing',
      auto: 'Auto refresh',
      settings: 'Settings',
      close: 'Close',
      retry: 'Retry',
      loading: 'Loading…',
      failed: 'Could not load',
      empty: 'Nothing here yet',
      search_placeholder: 'Search by code or name',
      search_hint: 'Enter a 6-digit code to add, or search by name',
      no_search_result: 'No matching fund',
      add: 'Add',
      added: 'Added',
      watched: 'Watched',
      remove: 'Remove',
      cancel: 'Cancel',
      confirm: 'Confirm',
      funds_count: '{n} funds',
      avg_change: 'Average change',
      up_count: 'Gainers',
      best: 'Top gainer',
      col_fund: 'Fund',
      col_nav: 'NAV / estimate',
      col_change: 'Day',
      col_1w: '1 week',
      col_1m: '1 month',
      col_1y: '1 year',
      col_score: 'Up chance',
      col_actions: 'Actions',
      sort_added: 'Date added',
      sort_change: 'Change',
      sort_name: 'Name',
      sort_code: 'Code',
      sort_by: 'Sort',
      all_tags: 'All',
      estimate: 'Estimate',
      confirmed_nav: 'Confirmed NAV',
      nav_date: 'NAV date',
      estimate_time: 'Estimate time',
      day_change: 'Day change',
      data_days: 'Days of data',
      detail_overview: 'Overview',
      return_7d: '1 week',
      return_30d: '1 month',
      return_90d: '3 months',
      return_180d: '6 months',
      return_1y: '1 year',
      return_3y: '3 years',
      range_30: '30d',
      range_90: '90d',
      range_180: '180d',
      range_1y: '1y',
      nav_chart: 'NAV trend',
      nav_line: 'NAV',
      chart_ma20: 'MA20',
      chart_ma60: 'MA60',
      ma_signal: 'Moving averages',
      ma20: 'MA20',
      ma60: 'MA60',
      ma120: 'MA120',
      ma250: 'MA250',
      above: 'Above',
      below: 'Below',
      trend: 'Trend',
      bullish: 'Bullish',
      bearish: 'Bearish',
      neutral: 'Neutral',
      risk: 'Risk metrics',
      volatility_1y: 'Volatility (1y)',
      volatility_3y: 'Volatility (3y)',
      sharpe_1y: 'Sharpe (1y)',
      sharpe_3y: 'Sharpe (3y)',
      max_drawdown_1y: 'Max drawdown (1y)',
      max_drawdown_3y: 'Max drawdown (3y)',
      recovery_days: 'Recovery',
      not_recovered: 'Not recovered',
      prediction: 'Next-week direction',
      up: 'Up',
      down: 'Down',
      confidence: 'Confidence',
      confidence_high: 'High',
      confidence_medium: 'Medium',
      confidence_low: 'Low',
      signals: 'Signals',
      rsi: 'RSI(14)',
      acceleration: 'Momentum acceleration',
      daily_win_rate: 'Daily win rate',
      positions: 'Top holdings',
      holding_ratio: 'Weight',
      held_by: 'Held by',
      funds_n: '{n} funds',
      tags: 'Tags',
      save_tags: 'Save tags',
      remove_from_watchlist: 'Remove from watchlist',
      remove_confirm: 'Remove this fund from the watchlist?',
      ranking_title: 'Fund ranking',
      ranking_sub: 'Top funds by one-year return, sourced from East Money.',
      period_1w: '1 week',
      period_1m: '1 month',
      period_3m: '3 months',
      period_6m: '6 months',
      period_1y: '1 year',
      period_3y: '3 years',
      type_stock: 'Stock',
      type_mixed: 'Mixed',
      type_index: 'Index',
      type_bond: 'Bond',
      source_upstream: 'Live data',
      source_local: 'Local data',
      source_mixed: 'Live + local',
      source_watchlist: 'Watchlist',
      ranking_empty: 'No ranking data',
      recommend_title: 'Fund picks',
      recommend_sub: 'Scores risk-adjusted return, momentum, win rate, drawdown, volatility and trend.',
      scope_watchlist: 'Watchlist',
      scope_market: 'Market',
      composite: 'Composite',
      components: 'Score components',
      calmar: 'Risk-adjusted',
      momentum: 'Momentum',
      consistency: 'Win rate',
      drawdown: 'Drawdown',
      volatility: 'Volatility',
      trend_score: 'Trend',
      recommend_empty: 'No scorable fund in this scope',
      recommend_note: 'Scores are percentiles within the same peer group: useful for comparison, not investment advice.',
      holdings_title: 'Holdings',
      holdings_sub: 'Record buys and sells; profit is valued at the latest estimate.',
      total_invest: 'Invested',
      current_value: 'Value',
      profit: 'P/L',
      profit_pct: 'Return',
      add_transaction: 'Add transaction',
      transaction_type: 'Side',
      type_buy: 'Buy',
      type_sell: 'Sell',
      amount: 'Amount (CNY)',
      shares: 'Shares',
      avg_cost: 'Avg cost',
      current_nav: 'Current NAV',
      date: 'Date',
      delete: 'Delete',
      no_holdings: 'No holdings yet. Record a buy to start.',
      transaction_history: 'Transactions',
      nav_lookup: 'Get NAV for date',
      nav_lookup_failed: 'No NAV on that date; pick a nearby trading day',
      holding_optional_name: 'Fund name (auto-filled)',
      fund_code: 'Fund code',
      fund_name: 'Fund name',
      save: 'Save',
      news_title: 'Fund news',
      news_sub: 'Headlines from East Money, sharing the migrated cache.',
      fetch_news: 'Fetch news',
      last_fetched: 'Last fetched',
      read_more: 'Read original',
      previous: 'Previous',
      next: 'Next',
      page_of: 'Page {page} of {total}',
      news_empty: 'No news yet. Fetch the latest.',
      settings_title: 'Settings & data',
      data_source: 'Data source',
      db_path: 'Database',
      tag_path: 'Tag config',
      records: 'Records',
      versions: 'Data versions',
      actions: 'Maintenance',
      compute_metrics: 'Recompute metrics',
      compute_predictions: 'Recompute forecasts',
      sync_now: 'Sync now',
      about: 'About',
      about_text: 'Ported from findfunds. The migrated database already holds the watchlist, NAV history, metrics, forecasts, stock positions and news, so it works offline. Sync reaches East Money and Sina.',
      auto_hint: 'Refreshes the watchlist every 10 seconds while the market is open, every 60 seconds otherwise.',
      step_realtime: 'Live estimates',
      step_history: 'NAV history',
      step_metrics: 'Metrics',
      step_predictions: 'Forecasts',
      step_news: 'News',
      step_done: 'Done',
      unknown: 'Unknown',
      toast_added: 'Added to watchlist',
      toast_removed: 'Removed from watchlist',
      toast_saved: 'Saved',
      toast_synced: 'Sync complete',
      toast_sync_started: 'Sync started',
      toast_failed: 'Action failed',
      toast_news: 'News updated',
      toast_metrics: 'Metrics recomputed',
      toast_predictions: 'Forecasts recomputed',
      data_seeded: 'Seeded from the bundled database',
      data_existing: 'Using the existing database',
      count_funds: 'Funds',
      count_history: 'NAV rows',
      count_news: 'News',
      count_positions: 'Positions',
      updated_at: 'Updated',
      add_to_watchlist: 'Add to watchlist',
      remove_failed: 'Could not remove',
      add_failed: 'Could not add',
      form_required: 'Fill in every required field',
    }

    /** Replace `{name}` placeholders without a regex (keeps the bundle small). */
    function format(text, params) {
      let value = String(text ?? '')
      if (params === undefined || params === null) return value
      for (const key of Object.keys(params)) {
        value = value.split('{' + key + '}').join(String(params[key]))
      }
      return value
    }

    async function api(path, options = {}) {
      const init = {
        method: options.method ?? 'GET',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { accept: 'application/json' },
      }
      if (options.body !== undefined) {
        init.headers['content-type'] = 'application/json'
        init.body = JSON.stringify(options.body)
      }
      const response = await fetch(API + path, init)
      const value = await response.json().catch(() => ({}))
      if (!response.ok || value.ok !== true) {
        const message = value?.error?.message ?? ('HTTP ' + response.status)
        throw new Error(message)
      }
      return value.data
    }

    function useAsync(load, deps) {
      const [nonce, setNonce] = useState(0)
      const [state, setState] = useState({ loading: true, error: '', data: null })
      useEffect(() => {
        let alive = true
        setState(current => ({ ...current, loading: true, error: '' }))
        Promise.resolve()
          .then(load)
          .then(data => { if (alive) setState({ loading: false, error: '', data }) })
          .catch(error => { if (alive) setState({ loading: false, error: String(error?.message ?? error), data: null }) })
        return () => { alive = false }
      }, [...deps, nonce])
      return [state, () => setNonce(n => n + 1)]
    }

    function readStored(key, fallback) {
      try {
        const value = window.localStorage.getItem('dsh-nx-funds:' + key)
        return value === null ? fallback : value
      } catch {
        return fallback
      }
    }

    function store(key, value) {
      try { window.localStorage.setItem('dsh-nx-funds:' + key, String(value)) } catch {}
    }

    function isFundCode(value) {
      const text = String(value ?? '').trim()
      if (text.length !== 6) return false
      for (const char of text) if (char < '0' || char > '9') return false
      return true
    }

    function number(value, fallback = 0) {
      const parsed = Number(value)
      return Number.isFinite(parsed) ? parsed : fallback
    }

    function formatPct(value, digits = 2) {
      if (value === null || value === undefined || !Number.isFinite(Number(value))) return '--'
      const numberValue = Number(value)
      return (numberValue > 0 ? '+' : '') + numberValue.toFixed(digits) + '%'
    }

    function formatNav(value) {
      if (value === null || value === undefined || !Number.isFinite(Number(value))) return '--'
      return Number(value).toFixed(4)
    }

    function formatMoney(value) {
      if (value === null || value === undefined || !Number.isFinite(Number(value))) return '--'
      return '¥' + Number(value).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    }

    function formatNumber(value, digits = 2) {
      if (value === null || value === undefined || !Number.isFinite(Number(value))) return '--'
      return Number(value).toFixed(digits)
    }

    function pctClass(value) {
      const numberValue = Number(value)
      if (!Number.isFinite(numberValue) || numberValue === 0) return 'flat'
      return numberValue > 0 ? 'up' : 'down'
    }

    function trendKey(signal) {
      if (signal === 'bullish') return 'bullish'
      if (signal === 'bearish') return 'bearish'
      return 'neutral'
    }

    function drawdownText(value) {
      const numberValue = number(value)
      return numberValue > 0 ? '-' + numberValue.toFixed(2) + '%' : '0.00%'
    }

    function confidentKey(confidence) {
      if (confidence === 'high') return 'confidence_high'
      if (confidence === 'medium') return 'confidence_medium'
      return 'confidence_low'
    }

    function today() {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit',
      }).formatToParts(new Date())
      const get = type => parts.find(part => part.type === type)?.value ?? ''
      return get('year') + '-' + get('month') + '-' + get('day')
    }

    function Icon({ name, size = 18, className }) {
      const common = {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.8,
        strokeLinecap: 'round', strokeLinejoin: 'round',
        className, 'aria-hidden': 'true',
      }
      const paths = {
        fund: [h('path', { key: 'a', d: 'M4 19V9M10 19V5M16 19v-7M22 19H2' })],
        ranking: [h('path', { key: 'a', d: 'M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4Z' }), h('path', { key: 'b', d: 'M7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3' })],
        pick: [h('path', { key: 'a', d: 'm12 3 2.4 5.1 5.6.7-4.1 3.9 1 5.6-4.9-2.8-4.9 2.8 1-5.6L4 8.8l5.6-.7L12 3Z' })],
        wallet: [h('path', { key: 'a', d: 'M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z' }), h('path', { key: 'b', d: 'M3 7V6a2 2 0 0 1 2-2h11' }), h('circle', { key: 'c', cx: 16.5, cy: 13.5, r: 1.2 })],
        news: [h('path', { key: 'a', d: 'M4 5h13v14H5a1 1 0 0 1-1-1V5Z' }), h('path', { key: 'b', d: 'M17 8h3v9a2 2 0 0 1-2 2' }), h('path', { key: 'c', d: 'M7 9h7M7 13h7M7 16h4' })],
        sync: [h('path', { key: 'a', d: 'M20 11a8 8 0 0 0-13.7-5.3L4 8' }), h('path', { key: 'b', d: 'M4 4v4h4M4 13a8 8 0 0 0 13.7 5.3L20 16' }), h('path', { key: 'c', d: 'M20 20v-4h-4' })],
        refresh: [h('path', { key: 'a', d: 'M20 11a8 8 0 1 0-1.2 5.3' }), h('path', { key: 'b', d: 'M20 5v6h-6' })],
        settings: [h('circle', { key: 'a', cx: 12, cy: 12, r: 3 }), h('path', { key: 'b', d: 'M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z' })],
        close: [h('path', { key: 'a', d: 'M6 6l12 12M18 6 6 18' })],
        plus: [h('path', { key: 'a', d: 'M12 5v14M5 12h14' })],
        trash: [h('path', { key: 'a', d: 'M4 7h16M9 7V5h6v2M6 7l1 13h10l1-13M10 11v5M14 11v5' })],
        tag: [h('path', { key: 'a', d: 'M20 13 13 20l-9-9V4h7l9 9Z' }), h('circle', { key: 'b', cx: 8.5, cy: 8.5, r: 1.2 })],
        search: [h('circle', { key: 'a', cx: 11, cy: 11, r: 6.5 }), h('path', { key: 'b', d: 'm16 16 4.5 4.5' })],
        chevron: [h('path', { key: 'a', d: 'm9 6 6 6-6 6' })],
        external: [h('path', { key: 'a', d: 'M14 4h6v6M20 4l-9 9' }), h('path', { key: 'b', d: 'M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5' })],
        check: [h('path', { key: 'a', d: 'm5 12 4 4L19 6' })],
        up: [h('path', { key: 'a', d: 'm6 15 6-6 6 6' })],
        down: [h('path', { key: 'a', d: 'm6 9 6 6 6-6' })],
        chart: [h('path', { key: 'a', d: 'M3 3v18h18' }), h('path', { key: 'b', d: 'm7 14 4-4 3 3 5-6' })],
      }
      return h('svg', common, ...(paths[name] ?? paths.fund))
    }

    function Spinner({ size = 16 }) {
      return h('span', { className: 'fx-spinner', style: { width: size, height: size } })
    }

    function Skeleton({ rows = 3 }) {
      const items = []
      for (let index = 0; index < rows; index += 1) {
        items.push(h('div', { key: index, className: 'fx-skeleton', style: { width: (index % 3 === 0 ? 100 : index % 3 === 1 ? 72 : 88) + '%' } }))
      }
      return h('div', { className: 'fx-skeleton-group' }, ...items)
    }

    function ErrorBox({ message, onRetry, t }) {
      return h('div', { className: 'fx-error', role: 'alert' },
        h(Icon, { name: 'close', size: 16 }),
        h('span', { className: 'fx-error-text' }, t('failed') + (message === '' ? '' : ': ' + message)),
        onRetry === undefined ? null : h('button', { type: 'button', className: 'fx-btn fx-btn-sm', onClick: onRetry }, t('retry')),
      )
    }

    function Empty({ text, icon = 'fund', children }) {
      return h('div', { className: 'fx-empty' },
        h(Icon, { name: icon, size: 28 }),
        h('p', null, text),
        children ?? null,
      )
    }

    function Segmented({ options, value, onChange, size = 'md' }) {
      return h('div', { className: 'fx-seg' + (size === 'sm' ? ' fx-seg-sm' : ''), role: 'tablist' },
        ...options.map(option => h('button', {
          key: option.value,
          type: 'button',
          role: 'tab',
          'aria-selected': value === option.value,
          className: 'fx-seg-item' + (value === option.value ? ' is-active' : ''),
          onClick: () => onChange(option.value),
        }, option.label)),
      )
    }

    function Pct({ value, digits = 2, className = '' }) {
      return h('span', { className: 'fx-pct ' + pctClass(value) + (className === '' ? '' : ' ' + className) }, formatPct(value, digits))
    }

    function TagList({ tags }) {
      if (!tags || tags.length === 0) return null
      return h('span', { className: 'fx-tags-inline' }, ...tags.map(tag => h('span', { key: tag, className: 'fx-tag fx-tag-xs' }, tag)))
    }

    function ProgressBar({ value, max = 100, tone = 'brand' }) {
      const percent = Math.max(0, Math.min(100, max > 0 ? value / max * 100 : 0))
      return h('span', { className: 'fx-progress' },
        h('span', { className: 'fx-progress-fill fx-progress-' + tone, style: { width: percent + '%' } }),
      )
    }

    function StatTile({ label, value, hint, tone = '', icon }) {
      return h('div', { className: 'fx-tile' + (tone === '' ? '' : ' fx-tile-' + tone) },
        h('div', { className: 'fx-tile-label' }, icon === undefined ? null : h(Icon, { name: icon, size: 14 }), h('span', null, label)),
        h('div', { className: 'fx-tile-value' }, value),
        hint === undefined ? null : h('div', { className: 'fx-tile-hint' }, hint),
      )
    }

    function Sheet({ title, subtitle, onClose, children, wide = false }) {
      useEffect(() => {
        const onKey = event => { if (event.key === 'Escape') onClose() }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [onClose])
      return h('div', { className: 'fx-overlay', onClick: event => { if (event.target === event.currentTarget) onClose() } },
        h('section', { className: 'fx-sheet' + (wide ? ' fx-sheet-wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
          h('header', { className: 'fx-sheet-head' },
            h('div', { className: 'fx-sheet-titles' },
              h('h2', { className: 'fx-sheet-title' }, title),
              subtitle === undefined || subtitle === '' ? null : h('p', { className: 'fx-sheet-sub' }, subtitle),
            ),
            h('button', { type: 'button', className: 'fx-icon-btn', onClick: onClose, 'aria-label': 'Close' }, h(Icon, { name: 'close', size: 18 })),
          ),
          h('div', { className: 'fx-sheet-body' }, children),
        ),
      )
    }

    const STYLES = `
.fx-app {
  --fx-bg: var(--dsw-alias-bg-base, #ffffff);
  --fx-layer: var(--dsw-alias-bg-layer-1, #f6f7f9);
  --fx-layer2: var(--dsw-alias-bg-layer-2, #ffffff);
  --fx-border: var(--dsw-alias-border-l1, #e5e7eb);
  --fx-border2: var(--dsw-alias-border-l2, #d5d9e0);
  --fx-text: var(--dsw-alias-label-primary, #111827);
  --fx-muted: var(--dsw-alias-label-secondary, #667085);
  --fx-dim: var(--dsw-alias-label-tertiary, #98a2b3);
  --fx-brand: var(--dsw-alias-brand-primary, #4f6bed);
  --fx-up: #0a9d6c;
  --fx-down: #e5484d;
  --fx-warn: var(--dsw-alias-state-warn-primary, #b45309);
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  container-type: inline-size;
  container-name: fdx;
  background: var(--fx-bg);
  color: var(--fx-text);
  font-size: 13px;
  line-height: 1.45;
  -webkit-font-smoothing: antialiased;
}
.fx-app *, .fx-app *::before, .fx-app *::after { box-sizing: border-box; }
.fx-app button, .fx-app input, .fx-app select, .fx-app textarea { font: inherit; color: inherit; }
.fx-app button { cursor: pointer; }
.fx-app :focus-visible { outline: 2px solid var(--fx-brand); outline-offset: 2px; }
.fx-app ::-webkit-scrollbar { width: 8px; height: 8px; }
.fx-app ::-webkit-scrollbar-thumb { background: color-mix(in srgb, var(--fx-muted) 30%, transparent); border-radius: 999px; }
.fx-app ::-webkit-scrollbar-track { background: transparent; }

.fx-top {
  flex: none;
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 50px;
  padding: 0 14px;
  border-bottom: 1px solid var(--fx-border);
  background: color-mix(in srgb, var(--fx-bg) 88%, transparent);
  backdrop-filter: blur(10px);
  z-index: 4;
}
.fx-brand { display: flex; align-items: center; gap: 8px; flex: none; }
.fx-brand-mark {
  display: grid; place-items: center;
  width: 28px; height: 28px; border-radius: 9px;
  color: #fff; background: linear-gradient(145deg, #6c8bff, #3f5be8);
  box-shadow: 0 4px 12px color-mix(in srgb, #4f6bed 32%, transparent);
}
.fx-brand-name { font-size: 14px; font-weight: 720; letter-spacing: .2px; }
.fx-market { display: flex; align-items: center; gap: 7px; flex: none; font-size: 12px; color: var(--fx-muted); }
.fx-dot { width: 7px; height: 7px; border-radius: 999px; background: var(--fx-dim); }
.fx-dot.is-open { background: var(--fx-up); box-shadow: 0 0 0 3px color-mix(in srgb, var(--fx-up) 18%, transparent); }
.fx-market-time { font-variant-numeric: tabular-nums; color: var(--fx-dim); }
.fx-top-spacer { flex: 1 1 auto; min-width: 0; }
.fx-top-actions { display: flex; align-items: center; gap: 6px; flex: none; }
.fx-lastsync { color: var(--fx-dim); font-size: 11.5px; white-space: nowrap; }

.fx-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  min-height: 30px; padding: 0 11px;
  border: 1px solid var(--fx-border2); border-radius: 8px;
  background: var(--fx-layer2); color: var(--fx-text);
  font-size: 12.5px; font-weight: 560; white-space: nowrap;
  transition: background .15s, border-color .15s, color .15s, transform .1s;
}
.fx-btn:hover:not(:disabled) { border-color: var(--fx-brand); color: var(--fx-brand); }
.fx-btn:active:not(:disabled) { transform: translateY(1px); }
.fx-btn:disabled { opacity: .55; cursor: not-allowed; }
.fx-btn-sm { min-height: 26px; padding: 0 8px; font-size: 12px; border-radius: 7px; }
.fx-btn-primary { background: var(--fx-brand); border-color: var(--fx-brand); color: #fff; }
.fx-btn-primary:hover:not(:disabled) { background: color-mix(in srgb, var(--fx-brand) 86%, #000); color: #fff; border-color: transparent; }
.fx-btn-ghost { background: transparent; border-color: transparent; color: var(--fx-muted); }
.fx-btn-ghost:hover:not(:disabled) { background: var(--fx-layer); color: var(--fx-text); border-color: transparent; }
.fx-btn-danger { color: var(--fx-down); border-color: color-mix(in srgb, var(--fx-down) 40%, var(--fx-border)); background: transparent; }
.fx-btn-danger:hover:not(:disabled) { background: color-mix(in srgb, var(--fx-down) 10%, transparent); color: var(--fx-down); border-color: var(--fx-down); }
.fx-icon-btn {
  display: inline-grid; place-items: center; width: 30px; height: 30px;
  border: 1px solid transparent; border-radius: 8px; background: transparent; color: var(--fx-muted);
}
.fx-icon-btn:hover { background: var(--fx-layer); color: var(--fx-text); }
.fx-icon-btn:disabled { opacity: .5; cursor: not-allowed; }
.fx-icon-btn.is-on { color: var(--fx-brand); background: color-mix(in srgb, var(--fx-brand) 10%, transparent); }

.fx-switch { display: inline-flex; align-items: center; gap: 6px; color: var(--fx-muted); font-size: 12px; cursor: pointer; }
.fx-switch input { width: 14px; height: 14px; accent-color: var(--fx-brand); cursor: pointer; }

.fx-banner { flex: none; margin: 8px 14px 0; }
.fx-syncbar { flex: none; height: 2px; background: transparent; overflow: hidden; }
.fx-syncbar span { display: block; height: 100%; width: 32%; background: var(--fx-brand); animation: fx-slide 1.1s ease-in-out infinite; }
@keyframes fx-slide { 0% { transform: translateX(-100%); } 100% { transform: translateX(340%); } }

.fx-body { flex: 1 1 auto; display: flex; min-height: 0; min-width: 0; }
.fx-side {
  flex: 0 0 188px; display: flex; flex-direction: column; gap: 4px;
  padding: 12px 10px; border-right: 1px solid var(--fx-border); background: var(--fx-layer);
  min-height: 0;
}
.fx-side-nav { display: flex; flex-direction: column; gap: 3px; }
.fx-navitem {
  display: flex; align-items: center; gap: 9px; width: 100%;
  padding: 8px 10px; border: 1px solid transparent; border-radius: 9px;
  background: transparent; color: var(--fx-muted); text-align: left; font-size: 13px; font-weight: 540;
}
.fx-navitem:hover { background: color-mix(in srgb, var(--fx-text) 5%, transparent); color: var(--fx-text); }
.fx-navitem.is-active { background: var(--fx-layer2); color: var(--fx-text); border-color: var(--fx-border); box-shadow: 0 1px 2px rgba(16, 24, 40, .04); }
.fx-navitem.is-active .fx-navicon { color: var(--fx-brand); }
.fx-navicon { display: inline-grid; place-items: center; color: var(--fx-dim); flex: none; }
.fx-navcount { margin-left: auto; font-size: 11px; color: var(--fx-dim); font-variant-numeric: tabular-nums; }
.fx-side-foot { margin-top: auto; display: grid; gap: 3px; padding: 10px 6px 2px; border-top: 1px solid var(--fx-border); color: var(--fx-dim); font-size: 11px; }
.fx-side-foot strong { color: var(--fx-muted); font-weight: 600; }

.fx-main { flex: 1 1 auto; min-width: 0; min-height: 0; overflow: auto; overscroll-behavior: contain; }
.fx-page { width: 100%; max-width: 1180px; margin: 0 auto; padding: 16px 22px 36px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }
.fx-page > * { min-width: 0; }
.fx-page-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.fx-page-title { margin: 0; font-size: 18px; font-weight: 700; letter-spacing: -.2px; }
.fx-page-sub { margin: 3px 0 0; color: var(--fx-muted); font-size: 12.5px; max-width: 62ch; }
.fx-page-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }

.fx-panel { border: 1px solid var(--fx-border); border-radius: 12px; background: var(--fx-layer2); overflow: hidden; }
.fx-panel-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 14px; border-bottom: 1px solid var(--fx-border); }
.fx-panel-title { margin: 0; font-size: 13px; font-weight: 650; display: flex; align-items: center; gap: 6px; }
.fx-panel-body { padding: 12px 14px; }
.fx-section-title { margin: 0; font-size: 12px; font-weight: 650; color: var(--fx-muted); text-transform: uppercase; letter-spacing: .5px; }

.fx-tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.fx-tile { border: 1px solid var(--fx-border); border-radius: 11px; background: var(--fx-layer2); padding: 10px 12px; min-width: 0; }
.fx-tile-label { display: flex; align-items: center; gap: 5px; color: var(--fx-muted); font-size: 11.5px; font-weight: 550; }
.fx-tile-value { margin-top: 4px; font-size: 18px; font-weight: 700; font-variant-numeric: tabular-nums; letter-spacing: -.3px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fx-tile-hint { margin-top: 1px; color: var(--fx-dim); font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.fx-tile-up .fx-tile-value { color: var(--fx-up); }
.fx-tile-down .fx-tile-value { color: var(--fx-down); }

.fx-toolbar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.fx-toolbar-spacer { flex: 1 1 auto; }
.fx-input, .fx-select {
  min-height: 32px; padding: 0 10px;
  border: 1px solid var(--fx-border2); border-radius: 8px;
  background: var(--fx-layer2); color: var(--fx-text); font-size: 12.5px;
  min-width: 0;
}
.fx-input:hover, .fx-select:hover { border-color: color-mix(in srgb, var(--fx-brand) 45%, var(--fx-border2)); }
.fx-input:focus, .fx-select:focus { outline: 2px solid color-mix(in srgb, var(--fx-brand) 30%, transparent); outline-offset: 0; border-color: var(--fx-brand); }
.fx-input::placeholder { color: var(--fx-dim); }
.fx-select { padding-right: 6px; }

.fx-search-wrap { position: relative; flex: 1 1 240px; min-width: 160px; }
.fx-search { display: flex; align-items: center; gap: 7px; padding: 0 9px; min-height: 34px; border: 1px solid var(--fx-border2); border-radius: 9px; background: var(--fx-layer2); }
.fx-search:focus-within { border-color: var(--fx-brand); box-shadow: 0 0 0 3px color-mix(in srgb, var(--fx-brand) 12%, transparent); }
.fx-search .fx-navicon { color: var(--fx-dim); }
.fx-search input { flex: 1 1 auto; min-width: 0; border: 0; background: transparent; outline: none; font-size: 12.5px; height: 32px; }
.fx-search input::placeholder { color: var(--fx-dim); }
.fx-search-results {
  position: absolute; z-index: 12; top: calc(100% + 5px); left: 0; right: 0;
  max-height: 300px; overflow: auto;
  border: 1px solid var(--fx-border); border-radius: 10px; background: var(--fx-layer2);
  box-shadow: 0 12px 32px rgba(16, 24, 40, .18); padding: 4px;
}
.fx-search-row { display: flex; align-items: center; gap: 8px; width: 100%; padding: 7px 8px; border: 0; border-radius: 7px; background: transparent; text-align: left; }
.fx-search-row:hover { background: var(--fx-layer); }
.fx-search-row-main { flex: 1 1 auto; min-width: 0; }
.fx-search-name { display: block; font-size: 12.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fx-search-meta { display: block; color: var(--fx-dim); font-size: 11px; }
.fx-search-empty { padding: 10px; color: var(--fx-dim); font-size: 12px; text-align: center; }

.fx-chips { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; padding-bottom: 1px; }
.fx-chips::-webkit-scrollbar { display: none; }
.fx-chip {
  flex: none; padding: 4px 10px; border: 1px solid var(--fx-border); border-radius: 999px;
  background: transparent; color: var(--fx-muted); font-size: 11.5px; font-weight: 540; white-space: nowrap;
}
.fx-chip:hover { border-color: var(--fx-brand); color: var(--fx-brand); }
.fx-chip.is-active { background: var(--fx-text); border-color: var(--fx-text); color: var(--fx-bg); }

.fx-tag { display: inline-flex; align-items: center; padding: 1px 6px; border-radius: 5px; background: var(--fx-layer); border: 1px solid var(--fx-border); color: var(--fx-muted); font-size: 10.5px; line-height: 1.5; }
.fx-tag-xs { font-size: 10px; padding: 0 4px; }
.fx-tags-inline { display: inline-flex; gap: 3px; flex-wrap: wrap; align-items: center; }

.fx-table { width: 100%; border-collapse: separate; border-spacing: 0; }
.fx-table th {
  position: sticky; top: 0; z-index: 2;
  padding: 8px 8px; text-align: right; font-size: 11px; font-weight: 600; color: var(--fx-dim);
  background: var(--fx-layer); border-bottom: 1px solid var(--fx-border); white-space: nowrap;
}
.fx-table th:first-child, .fx-table td:first-child { text-align: left; padding-left: 12px; }
.fx-table th:last-child, .fx-table td:last-child { padding-right: 12px; }
.fx-table td { padding: 9px 8px; border-bottom: 1px solid var(--fx-border); text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
.fx-table tr:last-child td { border-bottom: 0; }
.fx-table tbody tr { transition: background .12s; cursor: pointer; }
.fx-table tbody tr:hover { background: color-mix(in srgb, var(--fx-brand) 4%, transparent); }
.fx-table .fx-col-fund { text-align: left; max-width: 300px; }
.fx-fund-name { display: flex; align-items: center; gap: 7px; min-width: 0; }
.fx-fund-name span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fx-fund-meta { display: flex; gap: 6px; align-items: center; margin-top: 2px; color: var(--fx-dim); font-size: 11px; }
.fx-code { font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 11px; color: var(--fx-muted); }
.fx-navcell { display: inline-flex; flex-direction: column; align-items: flex-end; gap: 1px; }
.fx-navcell-main { font-weight: 620; }
.fx-navcell-sub { color: var(--fx-dim); font-size: 10.5px; }
.fx-pct { font-variant-numeric: tabular-nums; font-weight: 620; }
.fx-pct.up { color: var(--fx-up); }
.fx-pct.down { color: var(--fx-down); }
.fx-pct.flat { color: var(--fx-muted); }
.fx-score { display: inline-flex; align-items: center; gap: 5px; justify-content: flex-end; }
.fx-score-bar { width: 34px; height: 4px; border-radius: 999px; background: var(--fx-border); overflow: hidden; }
.fx-score-bar span { display: block; height: 100%; background: var(--fx-brand); border-radius: 999px; }
.fx-row-actions { display: inline-flex; gap: 2px; justify-content: flex-end; }
.fx-row-actions .fx-icon-btn { width: 26px; height: 26px; }

.fx-cards { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
.fx-card {
  display: grid; grid-template-columns: minmax(0, 1fr); min-width: 0; gap: 8px; padding: 11px 12px;
  border: 1px solid var(--fx-border); border-radius: 11px; background: var(--fx-layer2);
  cursor: pointer; transition: border-color .15s, box-shadow .15s;
}
.fx-card:hover { border-color: color-mix(in srgb, var(--fx-brand) 45%, var(--fx-border)); box-shadow: 0 3px 12px rgba(16, 24, 40, .06); }
.fx-card-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
.fx-card-name { font-weight: 640; font-size: 13.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fx-card-meta { margin-top: 2px; display: flex; align-items: center; gap: 6px; color: var(--fx-dim); font-size: 11px; flex-wrap: wrap; }
.fx-card-side { text-align: right; flex: none; }
.fx-card-change { font-size: 17px; font-weight: 720; line-height: 1.1; font-variant-numeric: tabular-nums; }
.fx-card-change.up { color: var(--fx-up); }
.fx-card-change.down { color: var(--fx-down); }
.fx-card-change.flat { color: var(--fx-muted); }
.fx-card-sub { color: var(--fx-dim); font-size: 11px; }
.fx-card-metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
.fx-metric-mini { background: var(--fx-layer); border-radius: 7px; padding: 5px 7px; min-width: 0; }
.fx-metric-mini-label { color: var(--fx-dim); font-size: 10px; }
.fx-metric-mini-value { font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

.fx-overlay { position: absolute; inset: 0; z-index: 30; display: flex; justify-content: flex-end; background: rgba(9, 12, 20, .42); animation: fx-fade .16s ease-out; }
@keyframes fx-fade { from { opacity: 0; } to { opacity: 1; } }
.fx-sheet {
  width: min(560px, 100%); height: 100%; display: flex; flex-direction: column;
  background: var(--fx-bg); border-left: 1px solid var(--fx-border);
  box-shadow: -18px 0 42px rgba(9, 12, 20, .22);
  animation: fx-slidein .2s ease-out;
}
.fx-sheet-wide { width: min(720px, 100%); }
@keyframes fx-slidein { from { transform: translateX(24px); opacity: .6; } to { transform: none; opacity: 1; } }
.fx-sheet-head { flex: none; display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; padding: 12px 14px; border-bottom: 1px solid var(--fx-border); background: var(--fx-layer); }
.fx-sheet-titles { min-width: 0; }
.fx-sheet-title { margin: 0; font-size: 16px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fx-sheet-sub { margin: 2px 0 0; color: var(--fx-muted); font-size: 11.5px; display: flex; gap: 8px; flex-wrap: wrap; align-items: center; }
.fx-sheet-body { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 14px; display: grid; grid-template-columns: minmax(0, 1fr); gap: 12px; align-content: start; grid-auto-rows: max-content; }
.fx-sheet-body > * { min-width: 0; }

.fx-detail-hero { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; }
.fx-detail-price { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.fx-big-number { font-size: 28px; font-weight: 720; letter-spacing: -.6px; font-variant-numeric: tabular-nums; line-height: 1.1; }
.fx-big-side { text-align: right; }
.fx-big-change { font-size: 20px; font-weight: 720; font-variant-numeric: tabular-nums; }
.fx-big-change.up { color: var(--fx-up); }
.fx-big-change.down { color: var(--fx-down); }
.fx-big-change.flat { color: var(--fx-muted); }
.fx-kv { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 7px; }
.fx-kv-item { background: var(--fx-layer); border-radius: 8px; padding: 6px 8px; min-width: 0; }
.fx-kv-label { color: var(--fx-dim); font-size: 10px; }
.fx-kv-value { font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.fx-chart-wrap { position: relative; width: 100%; min-height: 190px; }
.fx-chart-legend { display: flex; gap: 12px; align-items: center; flex-wrap: wrap; color: var(--fx-muted); font-size: 11px; padding: 0 2px 4px; }
.fx-legend-dot { display: inline-block; width: 14px; height: 2px; border-radius: 2px; margin-right: 4px; vertical-align: middle; }
.fx-chart-tip {
  position: absolute; top: 6px; transform: translateX(-50%);
  background: color-mix(in srgb, var(--fx-text) 88%, transparent); color: var(--fx-bg);
  border-radius: 7px; padding: 5px 8px; font-size: 10.5px; pointer-events: none;
  white-space: nowrap; z-index: 3; box-shadow: 0 6px 16px rgba(0,0,0,.2);
}
.fx-chart-tip b { font-weight: 700; }
.fx-chart-empty { display: grid; place-items: center; min-height: 180px; color: var(--fx-dim); font-size: 12px; }

.fx-pred { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
.fx-pred-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.fx-pred-bar { display: flex; height: 10px; border-radius: 999px; overflow: hidden; background: var(--fx-border); }
.fx-pred-up { background: var(--fx-up); transition: width .3s ease; }
.fx-pred-down { background: var(--fx-down); transition: width .3s ease; }
.fx-pred-labels { display: flex; justify-content: space-between; font-size: 11.5px; }
.fx-pred-labels .up { color: var(--fx-up); font-weight: 650; }
.fx-pred-labels .down { color: var(--fx-down); font-weight: 650; }
.fx-pill { display: inline-flex; align-items: center; gap: 4px; padding: 1px 7px; border-radius: 999px; font-size: 10.5px; font-weight: 600; border: 1px solid var(--fx-border); color: var(--fx-muted); background: var(--fx-layer); }
.fx-pill-high { color: var(--fx-up); border-color: color-mix(in srgb, var(--fx-up) 35%, var(--fx-border)); background: color-mix(in srgb, var(--fx-up) 8%, transparent); }
.fx-pill-medium { color: var(--fx-warn); border-color: color-mix(in srgb, var(--fx-warn) 35%, var(--fx-border)); background: color-mix(in srgb, var(--fx-warn) 8%, transparent); }
.fx-pill-low { color: var(--fx-muted); }

.fx-stat-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 7px; }
.fx-stat { border: 1px solid var(--fx-border); border-radius: 9px; padding: 7px 9px; min-width: 0; }
.fx-stat-label { color: var(--fx-dim); font-size: 10.5px; }
.fx-stat-value { margin-top: 1px; font-size: 13.5px; font-weight: 650; font-variant-numeric: tabular-nums; }
.fx-ma-list { display: grid; gap: 4px; }
.fx-ma-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 5px 0; border-bottom: 1px dashed var(--fx-border); font-size: 12px; }
.fx-ma-row:last-child { border-bottom: 0; }
.fx-ma-label { color: var(--fx-muted); font-size: 11.5px; }
.fx-ma-value { font-variant-numeric: tabular-nums; font-weight: 600; }
.fx-ma-side { font-size: 10.5px; }
.fx-ma-side.up { color: var(--fx-up); }
.fx-ma-side.down { color: var(--fx-down); }

.fx-positions { display: grid; gap: 3px; }
.fx-position-row { display: grid; grid-template-columns: 1fr 1fr 52px; gap: 8px; align-items: center; padding: 6px 0; border-bottom: 1px solid var(--fx-border); }
.fx-position-row:last-child { border-bottom: 0; }
.fx-position-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; }
.fx-position-code { color: var(--fx-dim); font-size: 10.5px; margin-left: 4px; }
.fx-position-ratio { display: flex; align-items: center; gap: 6px; }
.fx-position-track { flex: 1 1 auto; height: 4px; border-radius: 999px; background: var(--fx-border); overflow: hidden; }
.fx-position-track span { display: block; height: 100%; background: var(--fx-brand); border-radius: 999px; }
.fx-position-count { text-align: right; color: var(--fx-dim); font-size: 10.5px; white-space: nowrap; }

.fx-tag-editor { display: flex; gap: 5px; flex-wrap: wrap; }
.fx-tag-toggle { padding: 3px 9px; border: 1px solid var(--fx-border); border-radius: 999px; background: transparent; color: var(--fx-muted); font-size: 11.5px; }
.fx-tag-toggle.is-on { background: color-mix(in srgb, var(--fx-brand) 12%, transparent); border-color: var(--fx-brand); color: var(--fx-brand); }
.fx-detail-footer { display: flex; gap: 8px; justify-content: flex-end; padding-top: 4px; }

.fx-seg { display: inline-flex; padding: 2px; border: 1px solid var(--fx-border); border-radius: 9px; background: var(--fx-layer); gap: 2px; max-width: 100%; overflow-x: auto; scrollbar-width: none; }
.fx-seg::-webkit-scrollbar { display: none; }
.fx-seg-item { border: 0; background: transparent; color: var(--fx-muted); padding: 4px 10px; border-radius: 7px; font-size: 12px; font-weight: 550; white-space: nowrap; }
.fx-seg-item:hover { color: var(--fx-text); }
.fx-seg-item.is-active { background: var(--fx-layer2); color: var(--fx-text); box-shadow: 0 1px 3px rgba(16,24,40,.1); }
.fx-seg-sm .fx-seg-item { padding: 3px 8px; font-size: 11.5px; }

.fx-data-table { width: 100%; border-collapse: separate; border-spacing: 0; }
.fx-data-table th { position: sticky; top: 0; z-index: 2; padding: 8px; font-size: 11px; color: var(--fx-dim); font-weight: 600; text-align: right; background: var(--fx-layer); border-bottom: 1px solid var(--fx-border); white-space: nowrap; }
.fx-data-table th:first-child { text-align: left; padding-left: 12px; }
.fx-data-table td { padding: 8px; border-bottom: 1px solid var(--fx-border); text-align: right; font-size: 12px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.fx-data-table td:first-child { text-align: left; padding-left: 12px; white-space: normal; }
.fx-data-table tr:last-child td { border-bottom: 0; }
.fx-data-table tbody tr:hover { background: color-mix(in srgb, var(--fx-brand) 4%, transparent); }

.fx-rank-badge { display: inline-grid; place-items: center; width: 20px; height: 20px; border-radius: 6px; background: var(--fx-layer); color: var(--fx-muted); font-size: 10.5px; font-weight: 700; margin-right: 8px; vertical-align: middle; }
.fx-rank-badge.is-top { background: color-mix(in srgb, var(--fx-brand) 14%, transparent); color: var(--fx-brand); }
.fx-rank-main { display: inline-flex; align-items: center; max-width: 100%; }
.fx-rank-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.fx-reco-list { display: grid; grid-template-columns: minmax(0, 1fr); gap: 9px; }
.fx-reco { display: grid; grid-template-columns: minmax(0, 1fr); min-width: 0; gap: 8px; padding: 11px 12px; border: 1px solid var(--fx-border); border-radius: 11px; background: var(--fx-layer2); }
.fx-reco-top { display: flex; align-items: flex-start; gap: 10px; }
.fx-reco-score { flex: none; display: grid; place-items: center; width: 46px; height: 46px; border-radius: 12px; background: color-mix(in srgb, var(--fx-brand) 12%, transparent); color: var(--fx-brand); font-weight: 750; font-size: 15px; font-variant-numeric: tabular-nums; }
.fx-reco-main { flex: 1 1 auto; min-width: 0; }
.fx-reco-name { font-weight: 640; font-size: 13.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fx-reco-meta { display: flex; gap: 8px; flex-wrap: wrap; color: var(--fx-dim); font-size: 11px; margin-top: 2px; }
.fx-reco-comps { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px 10px; }
.fx-comp { min-width: 0; }
.fx-comp-head { display: flex; justify-content: space-between; gap: 4px; color: var(--fx-dim); font-size: 10px; }
.fx-comp-track { margin-top: 2px; height: 4px; border-radius: 999px; background: var(--fx-border); overflow: hidden; }
.fx-comp-track span { display: block; height: 100%; background: var(--fx-brand); border-radius: 999px; }
.fx-reco-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; }

.fx-summary { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.fx-holding { display: grid; grid-template-columns: minmax(0, 1fr); min-width: 0; gap: 8px; padding: 11px 12px; border: 1px solid var(--fx-border); border-radius: 11px; background: var(--fx-layer2); }
.fx-holding-top { display: flex; justify-content: space-between; gap: 10px; align-items: flex-start; }
.fx-holding-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 7px; }
.fx-tx-list { display: grid; gap: 4px; padding-top: 6px; border-top: 1px dashed var(--fx-border); }
.fx-tx { display: flex; align-items: center; gap: 8px; font-size: 11.5px; color: var(--fx-muted); padding: 3px 0; }
.fx-tx-type { flex: none; font-size: 10.5px; font-weight: 650; padding: 0 5px; border-radius: 4px; background: var(--fx-layer); }
.fx-tx-type.buy { color: var(--fx-up); }
.fx-tx-type.sell { color: var(--fx-down); }
.fx-tx-main { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fx-tx .fx-icon-btn { width: 22px; height: 22px; }

.fx-form { display: grid; gap: 10px; }
.fx-form-row { display: grid; gap: 4px; }
.fx-form-label { color: var(--fx-muted); font-size: 11.5px; font-weight: 550; }
.fx-form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 9px; }
.fx-form-actions { display: flex; justify-content: flex-end; gap: 8px; padding-top: 4px; }

.fx-news-list { display: grid; grid-template-columns: minmax(0, 1fr); gap: 2px; }
.fx-news-item { display: grid; gap: 4px; padding: 10px 4px; border-bottom: 1px solid var(--fx-border); text-decoration: none; color: inherit; border-radius: 6px; }
.fx-news-item:hover { background: color-mix(in srgb, var(--fx-brand) 4%, transparent); }
.fx-news-title { font-size: 13px; font-weight: 560; line-height: 1.45; }
.fx-news-meta { display: flex; gap: 8px; color: var(--fx-dim); font-size: 11px; align-items: center; }
.fx-pager { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding-top: 8px; }
.fx-pager-label { color: var(--fx-muted); font-size: 11.5px; }

.fx-settings-list { display: grid; gap: 6px; }
.fx-setting-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 7px 0; border-bottom: 1px solid var(--fx-border); font-size: 12px; }
.fx-setting-row:last-child { border-bottom: 0; }
.fx-setting-label { color: var(--fx-muted); }
.fx-setting-value { font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 11px; text-align: right; overflow: hidden; text-overflow: ellipsis; max-width: 62%; }
.fx-settings-actions { display: flex; gap: 7px; flex-wrap: wrap; }
.fx-counts { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 7px; }
.fx-count { border: 1px solid var(--fx-border); border-radius: 8px; padding: 6px 8px; }
.fx-count b { display: block; font-size: 15px; font-variant-numeric: tabular-nums; }
.fx-count span { color: var(--fx-dim); font-size: 10.5px; }
.fx-note { color: var(--fx-dim); font-size: 11.5px; line-height: 1.55; margin: 0; }

.fx-toast {
  position: absolute; left: 50%; bottom: 20px; transform: translateX(-50%);
  z-index: 50; max-width: min(440px, calc(100% - 28px));
  display: flex; align-items: center; gap: 8px;
  padding: 9px 14px; border-radius: 10px;
  background: color-mix(in srgb, var(--fx-text) 92%, transparent); color: var(--fx-bg);
  box-shadow: 0 10px 26px rgba(9,12,20,.24); font-size: 12.5px;
  animation: fx-toast .18s ease-out;
}
@keyframes fx-toast { from { opacity: 0; transform: translate(-50%, 6px); } to { opacity: 1; transform: translate(-50%, 0); } }

.fx-bottom { display: none; flex: none; border-top: 1px solid var(--fx-border); background: color-mix(in srgb, var(--fx-bg) 92%, transparent); backdrop-filter: blur(10px); padding: 4px 4px calc(4px + env(safe-area-inset-bottom, 0px)); }
.fx-bottom-item { flex: 1 1 0; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 5px 2px; border: 0; border-radius: 8px; background: transparent; color: var(--fx-dim); font-size: 10px; font-weight: 550; }
.fx-bottom-item.is-active { color: var(--fx-brand); }
.fx-bottom-item .fx-navicon { color: inherit; }

.fx-spinner { display: inline-block; border: 2px solid color-mix(in srgb, currentColor 24%, transparent); border-top-color: currentColor; border-radius: 50%; animation: fx-spin .7s linear infinite; vertical-align: -2px; }
@keyframes fx-spin { to { transform: rotate(360deg); } }
.fx-skeleton-group { display: grid; gap: 8px; padding: 12px 4px; }
.fx-skeleton { height: 14px; border-radius: 5px; background: linear-gradient(90deg, var(--fx-layer) 25%, color-mix(in srgb, var(--fx-border) 70%, var(--fx-layer)) 50%, var(--fx-layer) 75%); background-size: 200% 100%; animation: fx-shimmer 1.3s linear infinite; }
@keyframes fx-shimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }
.fx-error { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border: 1px solid color-mix(in srgb, var(--fx-down) 35%, var(--fx-border)); border-radius: 9px; background: color-mix(in srgb, var(--fx-down) 6%, transparent); color: var(--fx-down); font-size: 12px; }
.fx-error-text { flex: 1 1 auto; min-width: 0; }
.fx-empty { display: grid; place-items: center; gap: 8px; padding: 34px 16px; color: var(--fx-dim); text-align: center; }
.fx-empty p { margin: 0; font-size: 12.5px; }
.fx-loading { display: flex; align-items: center; gap: 8px; padding: 24px; justify-content: center; color: var(--fx-muted); font-size: 12.5px; }
.fx-dim { color: var(--fx-dim); }
.fx-muted { color: var(--fx-muted); }
.fx-up { color: var(--fx-up); }
.fx-down { color: var(--fx-down); }
.fx-row-gap { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
.fx-narrow-only { display: none; }
.fx-progress { display: block; height: 4px; border-radius: 999px; background: var(--fx-border); overflow: hidden; }
.fx-progress-fill { display: block; height: 100%; background: var(--fx-brand); border-radius: 999px; }

@container fdx (max-width: 900px) {
  .fx-side { display: none; }
  .fx-bottom { display: flex; }
  .fx-page { padding: 12px 12px 30px; gap: 12px; }
  .fx-top { gap: 8px; padding: 0 10px; min-height: 46px; }
  .fx-lastsync { display: none; }
  .fx-tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .fx-summary { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .fx-tile-value { font-size: 16px; }
  .fx-wide-only { display: none !important; }
  .fx-narrow-only { display: block; }
  .fx-cards.fx-narrow-only { display: grid; }
  .fx-sheet { width: 100%; border-left: 0; }
  .fx-sheet-head { padding: 10px 12px; }
  .fx-sheet-body { padding: 12px; }
  .fx-detail-price { align-items: center; }
  .fx-big-number { font-size: 24px; }
  .fx-big-change { font-size: 18px; }
  .fx-stat-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .fx-kv { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .fx-reco-comps { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .fx-holding-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .fx-counts { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .fx-form-grid { grid-template-columns: 1fr; }
}

@container fdx (max-width: 560px) {
  .fx-brand-name { display: none; }
  .fx-market { font-size: 11px; gap: 5px; }
  .fx-top-actions { gap: 3px; }
  .fx-btn { padding: 0 8px; }
  .fx-btn-label { display: none; }
  .fx-page-title { font-size: 16px; }
  .fx-page-sub { font-size: 11.5px; }
  .fx-toolbar { gap: 6px; }
  .fx-search-wrap { flex-basis: 100%; }
  .fx-card-metrics { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .fx-kv { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .fx-page-actions { width: 100%; }
  .fx-page-actions .fx-seg { width: 100%; }
  .fx-seg-item { flex: 1 1 auto; text-align: center; }
  .fx-chart-legend { font-size: 10.5px; }
}

@media (prefers-reduced-motion: reduce) {
  .fx-app *, .fx-app *::before, .fx-app *::after { animation-duration: .01ms !important; transition-duration: .01ms !important; }
}
`

    function shortTime(value) {
      const text = String(value ?? '')
      if (text === '') return '--'
      return text.split('T').join(' ').slice(0, 16)
    }

    function FundSearch({ t, value, onChange, onAdd, onOpen, notify }) {
      const [results, setResults] = useState([])
      const [open, setOpen] = useState(false)
      const [searching, setSearching] = useState(false)
      const [searchError, setSearchError] = useState('')
      const [adding, setAdding] = useState('')
      const wrapRef = useRef(null)

      useEffect(() => {
        const text = String(value ?? '').trim()
        if (text.length < 2) {
          setResults([])
          setSearching(false)
          setSearchError('')
          return undefined
        }
        let alive = true
        const timer = setTimeout(() => {
          setSearching(true)
          setSearchError('')
          api('/search?q=' + encodeURIComponent(text))
            .then(data => { if (alive) setResults(Array.isArray(data?.items) ? data.items : []) })
            .catch(error => { if (alive) { setResults([]); setSearchError(String(error?.message ?? error)) } })
            .finally(() => { if (alive) setSearching(false) })
        }, 280)
        return () => { alive = false; clearTimeout(timer) }
      }, [value])

      useEffect(() => {
        const onDown = event => {
          if (wrapRef.current !== null && !wrapRef.current.contains(event.target)) setOpen(false)
        }
        document.addEventListener('mousedown', onDown)
        return () => document.removeEventListener('mousedown', onDown)
      }, [])

      const pick = async item => {
        if (item.watched === true) {
          setOpen(false)
          onChange('')
          onOpen(item.code)
          return
        }
        setAdding(item.code)
        try {
          await onAdd(item.code)
          setOpen(false)
          onChange('')
        } catch (error) {
          notify(t('toast_failed') + ': ' + String(error?.message ?? error), 'error')
        } finally {
          setAdding('')
        }
      }

      const submit = async () => {
        const text = String(value ?? '').trim()
        if (isFundCode(text)) {
          setAdding(text)
          try {
            await onAdd(text)
            setOpen(false)
            onChange('')
          } catch (error) {
            notify(t('toast_failed') + ': ' + String(error?.message ?? error), 'error')
          } finally {
            setAdding('')
          }
          return
        }
        if (results.length > 0) await pick(results[0])
      }

      const text = String(value ?? '').trim()
      const showDropdown = open && text.length >= 2
      return h('div', { className: 'fx-search-wrap', ref: wrapRef },
        h('div', { className: 'fx-search' },
          h('span', { className: 'fx-navicon' }, h(Icon, { name: 'search', size: 15 })),
          h('input', {
            type: 'text',
            value,
            placeholder: t('search_placeholder'),
            'aria-label': t('search_placeholder'),
            onChange: event => { onChange(event.target.value); setOpen(true) },
            onFocus: () => setOpen(true),
            onKeyDown: event => {
              if (event.key === 'Enter') { event.preventDefault(); void submit() }
              if (event.key === 'Escape') setOpen(false)
            },
          }),
          searching ? h(Spinner, { size: 13 }) : null,
          text === '' ? null : h('button', { type: 'button', className: 'fx-icon-btn', onClick: () => { onChange(''); setOpen(false) }, 'aria-label': t('close') }, h(Icon, { name: 'close', size: 13 })),
        ),
        showDropdown
          ? h('div', { className: 'fx-search-results' },
            isFundCode(text) ? h('button', {
              type: 'button',
              className: 'fx-search-row',
              disabled: adding !== '',
              onClick: () => void submit(),
            },
            h('span', { className: 'fx-navicon' }, h(Icon, { name: adding === text ? 'sync' : 'plus', size: 15 })),
            h('span', { className: 'fx-search-row-main' },
              h('span', { className: 'fx-search-name' }, t('add') + ' ' + text),
              h('span', { className: 'fx-search-meta' }, t('search_hint')),
            ),
            ) : null,
            results.map(item => h('button', {
              key: item.code,
              type: 'button',
              className: 'fx-search-row',
              disabled: adding !== '',
              onClick: () => void pick(item),
            },
            h('span', { className: 'fx-navicon' }, item.watched === true ? h(Icon, { name: 'check', size: 15 }) : h(Icon, { name: 'plus', size: 15 })),
            h('span', { className: 'fx-search-row-main' },
              h('span', { className: 'fx-search-name' }, item.name || item.code),
              h('span', { className: 'fx-search-meta' }, item.code + (item.type ? ' · ' + item.type : '') + (item.watched === true ? ' · ' + t('watched') : '')),
            ),
            adding === item.code ? h(Spinner, { size: 13 }) : null,
            )),
            searchError !== '' ? h('div', { className: 'fx-search-empty' }, searchError) : null,
            !searching && searchError === '' && results.length === 0 && !isFundCode(text)
              ? h('div', { className: 'fx-search-empty' }, t('no_search_result'))
              : null,
          )
          : null,
      )
    }

    function WatchlistTable({ items, t, onOpen, onRemove, onTag }) {
      return h('div', { className: 'fx-panel fx-wide-only' },
        h('table', { className: 'fx-table' },
          h('thead', null, h('tr', null,
            h('th', null, t('col_fund')),
            h('th', null, t('col_nav')),
            h('th', null, t('col_change')),
            h('th', null, t('col_1w')),
            h('th', null, t('col_1m')),
            h('th', null, t('col_1y')),
            h('th', null, t('col_score')),
            h('th', { 'aria-label': t('col_actions') }),
          )),
          h('tbody', null, ...items.map(item => h('tr', {
            key: item.code,
            tabIndex: 0,
            onClick: () => onOpen(item.code),
            onKeyDown: event => { if (event.key === 'Enter') onOpen(item.code) },
          },
          h('td', { className: 'fx-col-fund' },
            h('div', { className: 'fx-fund-name' },
              h('span', null, item.name || item.code),
              h(Icon, { name: 'chevron', size: 13, className: 'fx-dim' }),
            ),
            h('div', { className: 'fx-fund-meta' },
              h('span', { className: 'fx-code' }, item.code),
              item.fund_type ? h('span', null, '· ' + item.fund_type) : null,
              h(TagList, { tags: item.tags }),
            ),
          ),
          h('td', null, h('span', { className: 'fx-navcell' },
            h('span', { className: 'fx-navcell-main' }, formatNav(item.estimated_nav !== null ? item.estimated_nav : item.nav)),
            h('span', { className: 'fx-navcell-sub' }, item.estimated_nav !== null ? t('estimate') : (item.nav_date || '--')),
          )),
          h('td', null, h(Pct, { value: item.change })),
          h('td', null, h(Pct, { value: item.return_1w })),
          h('td', null, h(Pct, { value: item.return_1m })),
          h('td', null, h(Pct, { value: item.return_1y })),
          h('td', null, item.up_probability === null || item.up_probability === undefined
            ? h('span', { className: 'fx-dim' }, '--')
            : h('span', { className: 'fx-score' },
              h('span', { className: 'fx-score-bar' }, h('span', { style: { width: Math.max(0, Math.min(100, item.up_probability)) + '%' } })),
              h('span', null, formatNumber(item.up_probability, 1) + '%'),
            )),
          h('td', null, h('span', { className: 'fx-row-actions' },
            h('button', { type: 'button', className: 'fx-icon-btn', title: t('tags'), 'aria-label': t('tags'), onClick: event => { event.stopPropagation(); onTag(item.code) } }, h(Icon, { name: 'tag', size: 14 })),
            h('button', { type: 'button', className: 'fx-icon-btn', title: t('remove'), 'aria-label': t('remove'), onClick: event => { event.stopPropagation(); onRemove(item.code) } }, h(Icon, { name: 'trash', size: 14 })),
          )),
          ))),
        ),
      )
    }

    function WatchlistCards({ items, t, onOpen, onRemove, onTag }) {
      return h('div', { className: 'fx-cards fx-narrow-only' }, ...items.map(item => h('article', {
        key: item.code,
        className: 'fx-card',
        tabIndex: 0,
        onClick: () => onOpen(item.code),
        onKeyDown: event => { if (event.key === 'Enter') onOpen(item.code) },
      },
      h('div', { className: 'fx-card-top' },
        h('div', { style: { minWidth: 0 } },
          h('div', { className: 'fx-card-name' }, item.name || item.code),
          h('div', { className: 'fx-card-meta' },
            h('span', { className: 'fx-code' }, item.code),
            item.fund_type ? h('span', null, item.fund_type) : null,
            h(TagList, { tags: item.tags }),
          ),
        ),
        h('div', { className: 'fx-card-side' },
          h('div', { className: 'fx-card-change ' + pctClass(item.change) }, formatPct(item.change)),
          h('div', { className: 'fx-card-sub' }, formatNav(item.estimated_nav !== null ? item.estimated_nav : item.nav) + (item.estimated_nav !== null ? ' · ' + t('estimate') : '')),
        ),
      ),
      h('div', { className: 'fx-card-metrics' },
        h('div', { className: 'fx-metric-mini' }, h('div', { className: 'fx-metric-mini-label' }, t('col_1w')), h('div', { className: 'fx-metric-mini-value ' + pctClass(item.return_1w) }, formatPct(item.return_1w))),
        h('div', { className: 'fx-metric-mini' }, h('div', { className: 'fx-metric-mini-label' }, t('col_1m')), h('div', { className: 'fx-metric-mini-value ' + pctClass(item.return_1m) }, formatPct(item.return_1m))),
        h('div', { className: 'fx-metric-mini' }, h('div', { className: 'fx-metric-mini-label' }, t('col_1y')), h('div', { className: 'fx-metric-mini-value ' + pctClass(item.return_1y) }, formatPct(item.return_1y))),
        h('div', { className: 'fx-metric-mini' }, h('div', { className: 'fx-metric-mini-label' }, t('col_score')), h('div', { className: 'fx-metric-mini-value' }, item.up_probability === null || item.up_probability === undefined ? '--' : formatNumber(item.up_probability, 1) + '%')),
      ),
      h('div', { className: 'fx-row-gap' },
        h('span', { className: 'fx-dim', style: { fontSize: '10.5px' } }, t('nav_date') + ' ' + (item.nav_date || '--')),
        h('span', { className: 'fx-toolbar-spacer' }),
        h('button', { type: 'button', className: 'fx-btn fx-btn-sm', onClick: event => { event.stopPropagation(); onTag(item.code) } }, h(Icon, { name: 'tag', size: 13 }), t('tags')),
        h('button', { type: 'button', className: 'fx-btn fx-btn-sm fx-btn-danger', onClick: event => { event.stopPropagation(); onRemove(item.code) } }, h(Icon, { name: 'trash', size: 13 }), t('remove')),
      ),
      )))
    }

    function WatchlistPage({ t, tick, tags, notify, onOpen, onChanged }) {
      const [state, reload] = useAsync(() => api('/funds'), [tick])
      const [query, setQuery] = useState('')
      const [tag, setTag] = useState('')
      const [sort, setSort] = useState(() => readStored('sort', 'added'))

      const items = state.data?.items ?? []
      const filtered = useMemo(() => {
        const text = query.trim().toLowerCase()
        let list = items
        if (text !== '') {
          list = list.filter(item => item.code.includes(text) || String(item.name).toLowerCase().includes(text))
        }
        if (tag !== '') list = list.filter(item => item.tags.includes(tag))
        return list.slice().sort((a, b) => {
          if (sort === 'change') return number(b.change) - number(a.change)
          if (sort === 'name') return String(a.name).localeCompare(String(b.name), 'zh-CN')
          if (sort === 'code') return a.code.localeCompare(b.code)
          return String(b.added_at).localeCompare(String(a.added_at))
        })
      }, [items, query, tag, sort])

      const summary = useMemo(() => {
        if (items.length === 0) return { count: 0, average: 0, gainers: 0, best: null }
        let total = 0
        let gainers = 0
        let best = null
        for (const item of items) {
          total += number(item.change)
          if (number(item.change) > 0) gainers += 1
          if (best === null || number(item.change) > number(best.change)) best = item
        }
        return { count: items.length, average: total / items.length, gainers, best }
      }, [items])

      const addFund = async code => {
        try {
          await api('/funds', { method: 'POST', body: { code } })
          notify(t('toast_added'), 'success')
          reload()
          onChanged()
        } catch (error) {
          const message = String(error?.message ?? error)
          if (message.indexOf('already') >= 0) {
            notify(t('watched'), 'info')
            onOpen(code)
            return
          }
          throw error
        }
      }

      const removeFund = async code => {
        if (typeof window.confirm === 'function' && !window.confirm(t('remove_confirm'))) return
        try {
          await api('/funds/' + code, { method: 'DELETE' })
          notify(t('toast_removed'), 'success')
          reload()
          onChanged()
        } catch (error) {
          notify(t('toast_failed') + ': ' + String(error?.message ?? error), 'error')
        }
      }

      const openTags = code => {
        onOpen(code)
      }

      const sortOptions = [
        { value: 'added', label: t('sort_added') },
        { value: 'change', label: t('sort_change') },
        { value: 'name', label: t('sort_name') },
        { value: 'code', label: t('sort_code') },
      ]

      return h('div', { className: 'fx-page' },
        h('div', { className: 'fx-page-head' },
          h('div', null,
            h('h1', { className: 'fx-page-title' }, t('nav_funds')),
            h('p', { className: 'fx-page-sub' }, t('funds_count', { n: items.length }) + (summary.count > 0 ? ' · ' + t('up_count') + ' ' + summary.gainers + ' / ' + String(summary.count) : ' · ' + t('search_hint'))),
          ),
          h('div', { className: 'fx-page-actions' },
            h('button', { type: 'button', className: 'fx-btn', onClick: reload, disabled: state.loading },
              h(Icon, { name: 'refresh', size: 15 }), t('refresh')),
          ),
        ),

        h('div', { className: 'fx-tiles' },
          h(StatTile, { label: t('count_funds'), value: String(summary.count), hint: t('data_days') + ' · ' + (items[0]?.data_days ?? 0), icon: 'fund' }),
          h(StatTile, { label: t('avg_change'), value: formatPct(summary.average), tone: summary.average >= 0 ? 'up' : 'down', hint: t('day_change'), icon: 'chart' }),
          h(StatTile, { label: t('up_count'), value: summary.gainers + ' / ' + summary.count, hint: t('col_change'), icon: 'up' }),
          h(StatTile, { label: t('best'), value: summary.best === null ? '--' : formatPct(summary.best.change), tone: summary.best !== null && number(summary.best.change) >= 0 ? 'up' : 'down', hint: summary.best === null ? '--' : (summary.best.name || summary.best.code), icon: 'pick' }),
        ),

        h('div', { className: 'fx-toolbar' },
          h(FundSearch, { t, value: query, onChange: setQuery, onAdd: addFund, onOpen, notify }),
          h('select', {
            className: 'fx-select',
            value: sort,
            'aria-label': t('sort_by'),
            onChange: event => { setSort(event.target.value); store('sort', event.target.value) },
          }, ...sortOptions.map(option => h('option', { key: option.value, value: option.value }, t('sort_by') + ': ' + option.label))),
        ),

        tags.length === 0 ? null : h('div', { className: 'fx-chips' },
          h('button', { type: 'button', className: 'fx-chip' + (tag === '' ? ' is-active' : ''), onClick: () => setTag('') }, t('all_tags')),
          ...tags.map(item => h('button', {
            key: item.id,
            type: 'button',
            className: 'fx-chip' + (tag === item.id ? ' is-active' : ''),
            onClick: () => setTag(tag === item.id ? '' : item.id),
          }, item.name)),
        ),

        state.loading && state.data === null ? h(Skeleton, { rows: 5 }) : null,
        state.error !== '' ? h(ErrorBox, { message: state.error, onRetry: reload, t }) : null,
        state.data !== null && filtered.length === 0
          ? h(Empty, { text: query.trim() === '' ? t('empty') : t('no_search_result'), icon: 'search' },
            h('button', { type: 'button', className: 'fx-btn fx-btn-sm', onClick: () => { setQuery(''); setTag('') } }, t('all_tags')),
          )
          : null,
        filtered.length > 0 ? h(WatchlistTable, { items: filtered, t, onOpen, onRemove: removeFund, onTag: openTags }) : null,
        filtered.length > 0 ? h(WatchlistCards, { items: filtered, t, onOpen, onRemove: removeFund, onTag: openTags }) : null,
      )
    }

    function movingAverage(values, period) {
      const result = []
      let sum = 0
      for (let index = 0; index < values.length; index += 1) {
        sum += values[index]
        if (index >= period) sum -= values[index - period]
        result.push(index >= period - 1 ? sum / period : null)
      }
      return result
    }

    function linePath(points, x, y) {
      let path = ''
      let started = false
      for (let index = 0; index < points.length; index += 1) {
        const value = points[index]
        if (value === null || value === undefined) { started = false; continue }
        path += (started ? ' L ' : ' M ') + x(index) + ' ' + y(value)
        started = true
      }
      return path
    }

    function NavChart({ records, t }) {
      const boxRef = useRef(null)
      const [width, setWidth] = useState(640)
      const [hover, setHover] = useState(null)

      useEffect(() => {
        const element = boxRef.current
        if (element === null) return undefined
        const observer = new ResizeObserver(entries => {
          const next = entries[0]?.contentRect?.width ?? 640
          setWidth(Math.max(260, Math.round(next)))
        })
        observer.observe(element)
        setWidth(Math.max(260, Math.round(element.getBoundingClientRect().width)))
        return () => observer.disconnect()
      }, [])

      const data = useMemo(() => (Array.isArray(records) ? records.slice().reverse() : []), [records])
      const navs = useMemo(() => data.map(record => number(record.nav)), [data])
      const ma20 = useMemo(() => movingAverage(navs, 20), [navs])
      const ma60 = useMemo(() => movingAverage(navs, 60), [navs])
      const height = width < 520 ? 190 : 240
      const pad = { left: 42, right: 10, top: 12, bottom: 22 }
      const innerW = Math.max(10, width - pad.left - pad.right)
      const innerH = height - pad.top - pad.bottom
      const values = navs.filter(value => Number.isFinite(value))
      for (const value of ma20) if (value !== null) values.push(value)
      for (const value of ma60) if (value !== null) values.push(value)
      if (values.length === 0) {
        return h('div', { className: 'fx-chart-empty' }, t('empty'))
      }
      let min = Math.min(...values)
      let max = Math.max(...values)
      if (!(min > 0)) min = 0
      if (max === min) { max = min + 1; min = Math.max(0, min - 1) }
      const margin = (max - min) * 0.08
      min = Math.max(0, min - margin)
      max = max + margin
      const x = index => pad.left + (data.length <= 1 ? innerW / 2 : index / (data.length - 1) * innerW)
      const y = value => pad.top + (1 - (value - min) / (max - min)) * innerH
      const navPath = linePath(navs, x, y)
      const ma20Path = linePath(ma20, x, y)
      const ma60Path = linePath(ma60, x, y)
      const areaPath = navPath + ' L ' + x(data.length - 1) + ' ' + (pad.top + innerH) + ' L ' + x(0) + ' ' + (pad.top + innerH) + ' Z'
      const grid = []
      for (let index = 0; index <= 3; index += 1) {
        const value = min + (max - min) * index / 3
        const gy = y(value)
        grid.push(h('g', { key: index },
          h('line', { x1: pad.left, x2: width - pad.right, y1: gy, y2: gy, stroke: 'var(--fx-border)', strokeWidth: 1, strokeDasharray: index === 0 ? '0' : '3 4' }),
          h('text', { x: pad.left - 6, y: gy + 3, textAnchor: 'end', fontSize: 10, fill: 'var(--fx-dim)' }, value.toFixed(3)),
        ))
      }
      const xLabels = []
      const indexes = data.length <= 1 ? [0] : [0, Math.floor((data.length - 1) / 2), data.length - 1]
      for (const index of indexes) {
        if (data[index] === undefined) continue
        xLabels.push(h('text', {
          key: 'x' + index,
          x: x(index),
          y: height - 6,
          textAnchor: index === 0 ? 'start' : index === data.length - 1 ? 'end' : 'middle',
          fontSize: 10,
          fill: 'var(--fx-dim)',
        }, String(data[index].date).slice(5)))
      }
      const onMove = event => {
        const rect = event.currentTarget.getBoundingClientRect()
        const relative = Math.max(0, Math.min(rect.width, event.clientX - rect.left))
        const plotX = Math.max(0, Math.min(innerW, relative - pad.left))
        const index = data.length <= 1 ? 0 : Math.round(plotX / innerW * (data.length - 1))
        setHover({ index, left: relative })
      }
      const hoverRecord = hover === null ? null : data[hover.index]
      const lastIndex = data.length - 1
      return h('div', { className: 'fx-chart-wrap', ref: boxRef },
        h('div', { className: 'fx-chart-legend' },
          h('span', null, h('span', { className: 'fx-legend-dot', style: { background: 'var(--fx-brand)' } }), t('nav_line')),
          h('span', null, h('span', { className: 'fx-legend-dot', style: { background: '#f59e0b' } }), t('chart_ma20')),
          h('span', null, h('span', { className: 'fx-legend-dot', style: { background: '#8b5cf6' } }), t('chart_ma60')),
        ),
        h('svg', {
          width,
          height,
          role: 'img',
          'aria-label': t('nav_chart'),
          onPointerMove: onMove,
          onPointerLeave: () => setHover(null),
          style: { display: 'block', width: '100%', height: 'auto', touchAction: 'pan-y' },
        },
        h('defs', null, h('linearGradient', { id: 'fx-nav-grad', x1: '0', y1: '0', x2: '0', y2: '1' },
          h('stop', { offset: '0%', stopColor: '#4f6bed', stopOpacity: 0.22 }),
          h('stop', { offset: '100%', stopColor: '#4f6bed', stopOpacity: 0.01 }),
        )),
        ...grid,
        h('path', { d: areaPath, fill: 'url(#fx-nav-grad)', stroke: 'none' }),
        h('path', { d: ma60Path, fill: 'none', stroke: '#8b5cf6', strokeWidth: 1.4, strokeLinecap: 'round', opacity: 0.85 }),
        h('path', { d: ma20Path, fill: 'none', stroke: '#f59e0b', strokeWidth: 1.4, strokeLinecap: 'round', opacity: 0.9 }),
        h('path', { d: navPath, fill: 'none', stroke: 'var(--fx-brand)', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        ...xLabels,
        data.length > 0 ? h('circle', { cx: x(lastIndex), cy: y(navs[lastIndex]), r: 3, fill: 'var(--fx-brand)', stroke: 'var(--fx-bg)', strokeWidth: 1.5 }) : null,
        hoverRecord === undefined || hoverRecord === null ? null : h('g', null,
          h('line', { x1: x(hover.index), x2: x(hover.index), y1: pad.top, y2: pad.top + innerH, stroke: 'var(--fx-muted)', strokeWidth: 1, strokeDasharray: '3 3', opacity: 0.7 }),
          h('circle', { cx: x(hover.index), cy: y(number(hoverRecord.nav)), r: 3.5, fill: 'var(--fx-brand)', stroke: 'var(--fx-bg)', strokeWidth: 1.5 }),
        ),
        ),
        hoverRecord === undefined || hoverRecord === null ? null : h('div', {
          className: 'fx-chart-tip',
          style: { left: Math.max(70, Math.min(width - 70, hover.left)) + 'px' },
        },
        h('div', null, h('b', null, formatNav(hoverRecord.nav)), '  ', String(hoverRecord.date)),
        h('div', null, t('chart_ma20') + ' ' + (ma20[hover.index] === null ? '--' : formatNav(ma20[hover.index])) + '  ' + t('chart_ma60') + ' ' + (ma60[hover.index] === null ? '--' : formatNav(ma60[hover.index]))),
        ),
      )
    }

    function DetailSheet({ code, initialTab, onClose, t, tags, notify, onChanged }) {
      const [detailState, reloadDetail] = useAsync(() => api('/funds/' + code), [code])
      const [predictState] = useAsync(() => api('/funds/' + code + '/predict'), [code])
      const [range, setRange] = useState('180')
      const [historyState, reloadHistory] = useAsync(() => api('/funds/' + code + '/history?days=' + range), [code, range])
      const [draftTags, setDraftTags] = useState([])
      const [savingTags, setSavingTags] = useState(false)
      const detail = detailState.data
      const predict = predictState.data
      const stats = detail?.stats
      const records = historyState.data?.records ?? []
      const estimatedNav = detail?.realtime?.estimated_nav
      const heroNav = estimatedNav > 0 ? estimatedNav : (detail?.realtime?.last_nav ?? stats?.latest_nav)
      const heroChange = estimatedNav > 0 ? detail?.realtime?.estimated_change_pct : (stats?.recent_records?.[0]?.change_pct ?? detail?.realtime?.estimated_change_pct)

      useEffect(() => {
        if (detail !== null && detail !== undefined) setDraftTags(Array.isArray(detail.tags) ? detail.tags.slice() : [])
      }, [detail])

      const toggleTag = tag => {
        setDraftTags(current => current.includes(tag) ? current.filter(item => item !== tag) : [...current, tag])
      }

      const saveTags = async () => {
        setSavingTags(true)
        try {
          await api('/funds/' + code + '/tags', { method: 'PUT', body: { tags: draftTags } })
          notify(t('toast_saved'), 'success')
          reloadDetail()
          onChanged()
        } catch (error) {
          notify(t('toast_failed') + ': ' + String(error?.message ?? error), 'error')
        } finally {
          setSavingTags(false)
        }
      }

      const remove = async () => {
        if (typeof window.confirm === 'function' && !window.confirm(t('remove_confirm'))) return
        try {
          await api('/funds/' + code, { method: 'DELETE' })
          notify(t('toast_removed'), 'success')
          onChanged()
          onClose()
        } catch (error) {
          notify(t('toast_failed') + ': ' + String(error?.message ?? error), 'error')
        }
      }

      const rangeOptions = [
        { value: '30', label: t('range_30') },
        { value: '90', label: t('range_90') },
        { value: '180', label: t('range_180') },
        { value: '365', label: t('range_1y') },
      ]

      const returnLabel = period => ({
        '7d': t('return_7d'), '30d': t('return_30d'), '90d': t('return_90d'),
        '180d': t('return_180d'), '1y': t('return_1y'), '3y': t('return_3y'),
      }[period] ?? period)

      const maLabel = period => 'MA' + period
      const trend = trendKey(stats?.trend_signal ?? 'neutral')

      return h(Sheet, { title: detail?.name || code, subtitle: h('span', null, h('span', { className: 'fx-code' }, code), detail?.fund_type ? ' · ' + detail.fund_type : ''), onClose, wide: true },
        detailState.loading && detail === null ? h(Skeleton, { rows: 5 }) : null,
        detailState.error !== '' ? h(ErrorBox, { message: detailState.error, onRetry: reloadDetail, t }) : null,
        detail === null || detail === undefined ? null : h(React.Fragment, null,
          h('div', { className: 'fx-detail-hero' },
            h('div', { className: 'fx-detail-price' },
              h('div', null,
                h('div', { className: 'fx-big-number' }, formatNav(heroNav)),
                h('div', { className: 'fx-dim', style: { fontSize: '11px' } }, detail.realtime?.estimated_nav > 0 ? t('estimate') + ' · ' + shortTime(detail.realtime?.estimated_time) : t('confirmed_nav')),
              ),
              h('div', { className: 'fx-big-side' },
                h('div', { className: 'fx-big-change ' + pctClass(heroChange) }, formatPct(heroChange)),
                h('div', { className: 'fx-row-gap', style: { justifyContent: 'flex-end', marginTop: '3px' } },
                  h('span', { className: 'fx-pill' }, t('trend') + ': ' + t(trend)),
                  detail.watched ? h('span', { className: 'fx-pill' }, t('watched')) : null,
                ),
              ),
            ),
            h('div', { className: 'fx-kv' },
              h('div', { className: 'fx-kv-item' }, h('div', { className: 'fx-kv-label' }, t('confirmed_nav')), h('div', { className: 'fx-kv-value' }, formatNav(detail.realtime?.last_nav ?? stats?.latest_nav))),
              h('div', { className: 'fx-kv-item' }, h('div', { className: 'fx-kv-label' }, t('nav_date')), h('div', { className: 'fx-kv-value' }, detail.realtime?.last_nav_date || stats?.latest_date || '--')),
              h('div', { className: 'fx-kv-item' }, h('div', { className: 'fx-kv-label' }, t('data_days')), h('div', { className: 'fx-kv-value' }, String(stats?.data_days ?? detail.history_days ?? 0))),
              h('div', { className: 'fx-kv-item' }, h('div', { className: 'fx-kv-label' }, t('estimate_time')), h('div', { className: 'fx-kv-value' }, shortTime(detail.realtime?.estimated_time))),
            ),
          ),

          h('div', { className: 'fx-panel' },
            h('div', { className: 'fx-panel-head' },
              h('h3', { className: 'fx-panel-title' }, h(Icon, { name: 'chart', size: 14 }), t('nav_chart')),
              h(Segmented, { options: rangeOptions, value: range, onChange: setRange, size: 'sm' }),
            ),
            h('div', { className: 'fx-panel-body' },
              historyState.loading && records.length === 0 ? h(Skeleton, { rows: 3 }) : null,
              historyState.error !== '' ? h(ErrorBox, { message: historyState.error, onRetry: reloadHistory, t }) : null,
              records.length === 0 && !historyState.loading ? h('div', { className: 'fx-chart-empty' }, t('empty')) : null,
              records.length > 0 ? h(NavChart, { records, t }) : null,
            ),
          ),

          h('div', { className: 'fx-panel' },
            h('div', { className: 'fx-panel-head' },
              h('h3', { className: 'fx-panel-title' }, h(Icon, { name: 'pick', size: 14 }), t('prediction')),
              predict?.confidence ? h('span', { className: 'fx-pill fx-pill-' + predict.confidence }, t('confidence') + ': ' + t(confidentKey(predict.confidence))) : null,
            ),
            h('div', { className: 'fx-panel-body' },
              predictState.loading && predict === null ? h(Skeleton, { rows: 2 }) : null,
              predictState.error !== '' ? h(ErrorBox, { message: predictState.error, t }) : null,
              predict === null || predict === undefined ? null : h('div', { className: 'fx-pred' },
                h('div', { className: 'fx-pred-bar' },
                  h('span', { className: 'fx-pred-up', style: { width: Math.max(0, Math.min(100, number(predict.up_probability))) + '%' } }),
                  h('span', { className: 'fx-pred-down', style: { width: Math.max(0, Math.min(100, number(predict.down_probability))) + '%' } }),
                ),
                h('div', { className: 'fx-pred-labels' },
                  h('span', { className: 'up' }, t('up') + ' ' + formatNumber(predict.up_probability, 1) + '%'),
                  h('span', { className: 'down' }, t('down') + ' ' + formatNumber(predict.down_probability, 1) + '%'),
                ),
                h('div', { className: 'fx-stat-grid' },
                  h('div', { className: 'fx-stat' }, h('div', { className: 'fx-stat-label' }, t('composite')), h('div', { className: 'fx-stat-value' }, formatNumber(predict.signals?.composite_score, 1))),
                  h('div', { className: 'fx-stat' }, h('div', { className: 'fx-stat-label' }, t('daily_win_rate')), h('div', { className: 'fx-stat-value' }, formatNumber(predict.signals?.daily_win_rate, 1) + '%')),
                  h('div', { className: 'fx-stat' }, h('div', { className: 'fx-stat-label' }, t('rsi')), h('div', { className: 'fx-stat-value' }, formatNumber(predict.signals?.rsi, 1))),
                  h('div', { className: 'fx-stat' }, h('div', { className: 'fx-stat-label' }, t('acceleration')), h('div', { className: 'fx-stat-value' }, formatNumber(predict.signals?.acceleration, 2))),
                  h('div', { className: 'fx-stat' }, h('div', { className: 'fx-stat-label' }, t('momentum')), h('div', { className: 'fx-stat-value' }, formatNumber(predict.signals?.momentum_score, 1))),
                  h('div', { className: 'fx-stat' }, h('div', { className: 'fx-stat-label' }, t('trend')), h('div', { className: 'fx-stat-value' }, t(trendKey(predict.signals?.trend_signal)))),
                ),
              ),
            ),
          ),

          stats === null || stats === undefined ? null : h('div', { className: 'fx-panel' },
            h('div', { className: 'fx-panel-head' }, h('h3', { className: 'fx-panel-title' }, h(Icon, { name: 'chart', size: 14 }), t('detail_overview'))),
            h('div', { className: 'fx-panel-body' },
              h('div', { className: 'fx-stat-grid' },
                ...stats.returns.map(item => h('div', { key: item.period, className: 'fx-stat' },
                  h('div', { className: 'fx-stat-label' }, returnLabel(item.period)),
                  h('div', { className: 'fx-stat-value ' + pctClass(item.return_pct) }, formatPct(item.return_pct)),
                )),
              ),
            ),
          ),

          stats === null || stats === undefined ? null : h('div', { className: 'fx-panel' },
            h('div', { className: 'fx-panel-head' }, h('h3', { className: 'fx-panel-title' }, h(Icon, { name: 'ranking', size: 14 }), t('ma_signal'))),
            h('div', { className: 'fx-panel-body' },
              h('div', { className: 'fx-ma-list' },
                ...stats.moving_averages.map(ma => h('div', { key: ma.period, className: 'fx-ma-row' },
                  h('span', { className: 'fx-ma-label' }, maLabel(ma.period)),
                  h('span', { className: 'fx-ma-value' }, formatNav(ma.value)),
                  h('span', { className: 'fx-ma-side ' + (ma.above_ma ? 'up' : 'down') }, ma.above_ma ? t('above') : t('below')),
                )),
              ),
            ),
          ),

          stats === null || stats === undefined ? null : h('div', { className: 'fx-panel' },
            h('div', { className: 'fx-panel-head' }, h('h3', { className: 'fx-panel-title' }, h(Icon, { name: 'fund', size: 14 }), t('risk'))),
            h('div', { className: 'fx-panel-body' },
              h('div', { className: 'fx-stat-grid' },
                h('div', { className: 'fx-stat' }, h('div', { className: 'fx-stat-label' }, t('volatility_1y')), h('div', { className: 'fx-stat-value' }, formatNumber(stats.volatility_1y) + '%')),
                h('div', { className: 'fx-stat' }, h('div', { className: 'fx-stat-label' }, t('volatility_3y')), h('div', { className: 'fx-stat-value' }, formatNumber(stats.volatility_3y) + '%')),
                h('div', { className: 'fx-stat' }, h('div', { className: 'fx-stat-label' }, t('sharpe_1y')), h('div', { className: 'fx-stat-value' }, formatNumber(stats.sharpe_1y))),
                h('div', { className: 'fx-stat' }, h('div', { className: 'fx-stat-label' }, t('sharpe_3y')), h('div', { className: 'fx-stat-value' }, formatNumber(stats.sharpe_3y))),
                h('div', { className: 'fx-stat' }, h('div', { className: 'fx-stat-label' }, t('max_drawdown_1y')), h('div', { className: 'fx-stat-value ' + (number(stats.drawdown_1y?.max_drawdown_pct) > 0 ? 'fx-down' : '') }, drawdownText(stats.drawdown_1y?.max_drawdown_pct))),
                h('div', { className: 'fx-stat' }, h('div', { className: 'fx-stat-label' }, t('max_drawdown_3y')), h('div', { className: 'fx-stat-value ' + (number(stats.drawdown_3y?.max_drawdown_pct) > 0 ? 'fx-down' : '') }, drawdownText(stats.drawdown_3y?.max_drawdown_pct))),
              ),
              h('p', { className: 'fx-note', style: { marginTop: '8px' } },
                t('max_drawdown_1y') + ': ' + (stats.drawdown_1y?.peak_date || '--') + ' → ' + (stats.drawdown_1y?.trough_date || '--') +
                ' · ' + t('recovery_days') + ': ' + (stats.drawdown_1y?.recovery_days >= 0 ? String(stats.drawdown_1y.recovery_days) : t('not_recovered'))),
            ),
          ),

          detail.positions !== undefined && detail.positions.length > 0 ? h('div', { className: 'fx-panel' },
            h('div', { className: 'fx-panel-head' },
              h('h3', { className: 'fx-panel-title' }, h(Icon, { name: 'fund', size: 14 }), t('positions')),
              h('span', { className: 'fx-dim', style: { fontSize: '11px' } }, detail.positions[0]?.report_date ?? ''),
            ),
            h('div', { className: 'fx-panel-body' },
              h('div', { className: 'fx-positions' },
                ...detail.positions.slice(0, 10).map(position => h('div', { key: position.stock_code, className: 'fx-position-row' },
                  h('span', { className: 'fx-position-name' }, position.stock_name, h('span', { className: 'fx-position-code' }, position.stock_code)),
                  h('span', { className: 'fx-position-ratio' },
                    h('span', { className: 'fx-position-track' }, h('span', { style: { width: Math.max(0, Math.min(100, number(position.ratio))) + '%' } })),
                    h('span', { style: { fontSize: '10.5px', color: 'var(--fx-muted)', minWidth: '40px', textAlign: 'right' } }, formatNumber(position.ratio, 2) + '%'),
                  ),
                  h('span', { className: 'fx-position-count' }, ''),
                )),
              ),
            ),
          ) : null,

          detail.watched ? h('div', { className: 'fx-panel' },
            h('div', { className: 'fx-panel-head' }, h('h3', { className: 'fx-panel-title' }, h(Icon, { name: 'tag', size: 14 }), t('tags'))),
            h('div', { className: 'fx-panel-body' },
              h('div', { className: 'fx-tag-editor' },
                ...tags.map(tag => h('button', {
                  key: tag.id,
                  type: 'button',
                  className: 'fx-tag-toggle' + (draftTags.includes(tag.id) ? ' is-on' : ''),
                  onClick: () => toggleTag(tag.id),
                }, tag.name)),
              ),
              h('div', { className: 'fx-detail-footer', style: { marginTop: '10px' } },
                h('button', { type: 'button', className: 'fx-btn fx-btn-primary fx-btn-sm', onClick: saveTags, disabled: savingTags }, savingTags ? h(Spinner, { size: 13 }) : h(Icon, { name: 'check', size: 13 }), t('save_tags')),
                h('button', { type: 'button', className: 'fx-btn fx-btn-danger fx-btn-sm', onClick: remove }, h(Icon, { name: 'trash', size: 13 }), t('remove_from_watchlist')),
              ),
            ),
          ) : null,
        ),
      )
    }

    const TYPE_OPTIONS = t => [
      { value: 'stock', label: t('type_stock') },
      { value: 'mixed', label: t('type_mixed') },
      { value: 'index', label: t('type_index') },
      { value: 'bond', label: t('type_bond') },
    ]

    function rankingPeriods(t) {
      return [
        { value: 'week_return', label: t('period_1w') },
        { value: 'month_return', label: t('period_1m') },
        { value: 'quarter_return', label: t('period_3m') },
        { value: 'halfyear_return', label: t('period_6m') },
        { value: 'year_return', label: t('period_1y') },
        { value: 'threeyear_return', label: t('period_3y') },
      ]
    }

    function RankingPage({ t, tick, notify, onChanged }) {
      const [type, setType] = useState('stock')
      const [period, setPeriod] = useState('year_return')
      const [state, reload] = useAsync(() => api('/ranking?type=' + type), [type, tick])
      const [added, setAdded] = useState({})
      const data = state.data
      const items = useMemo(() => {
        const list = Array.isArray(data?.items) ? data.items.slice() : []
        return list.sort((a, b) => number(b[period]) - number(a[period]))
      }, [data, period])

      const add = async item => {
        try {
          await api('/funds', { method: 'POST', body: { code: item.code } })
          setAdded(current => ({ ...current, [item.code]: true }))
          notify(t('toast_added'), 'success')
          onChanged()
        } catch (error) {
          const message = String(error?.message ?? error)
          if (message.indexOf('already') >= 0) {
            setAdded(current => ({ ...current, [item.code]: true }))
            notify(t('watched'), 'info')
          } else {
            notify(t('toast_failed') + ': ' + message, 'error')
          }
        }
      }

      const isWatched = item => added[item.code] === true || item.watched === true
      const periods = rankingPeriods(t)

      return h('div', { className: 'fx-page' },
        h('div', { className: 'fx-page-head' },
          h('div', null,
            h('h1', { className: 'fx-page-title' }, t('ranking_title')),
            h('p', { className: 'fx-page-sub' }, t('ranking_sub')),
          ),
          h('div', { className: 'fx-page-actions' },
            data ? h('span', { className: 'fx-pill' }, data.source === 'upstream' ? t('source_upstream') : t('source_local')) : null,
            h('button', { type: 'button', className: 'fx-btn', onClick: reload, disabled: state.loading }, h(Icon, { name: 'refresh', size: 15 }), t('refresh')),
          ),
        ),
        h('div', { className: 'fx-toolbar' },
          h(Segmented, { options: TYPE_OPTIONS(t), value: type, onChange: setType }),
          h('span', { className: 'fx-toolbar-spacer' }),
          h(Segmented, { options: periods, value: period, onChange: setPeriod, size: 'sm' }),
        ),
        data?.warning ? h('p', { className: 'fx-note' }, data.warning) : null,
        state.loading && data === null ? h(Skeleton, { rows: 6 }) : null,
        state.error !== '' ? h(ErrorBox, { message: state.error, onRetry: reload, t }) : null,
        data !== null && items.length === 0 ? h(Empty, { text: t('ranking_empty'), icon: 'ranking' }) : null,
        items.length > 0 ? h('div', { className: 'fx-panel fx-wide-only' },
          h('table', { className: 'fx-data-table' },
            h('thead', null, h('tr', null,
              h('th', null, t('col_fund')),
              h('th', null, t('confirmed_nav')),
              h('th', null, t('col_change')),
              h('th', null, t('period_1w')),
              h('th', null, t('period_1m')),
              h('th', null, t('period_6m')),
              h('th', null, t('period_1y')),
              h('th', null, t('period_3y')),
              h('th', null, ''),
            )),
            h('tbody', null, ...items.map((item, index) => h('tr', { key: item.code },
              h('td', null,
                h('span', { className: 'fx-rank-main' },
                  h('span', { className: 'fx-rank-badge' + (index < 3 ? ' is-top' : '') }, String(index + 1)),
                  h('span', { className: 'fx-rank-name', title: item.name }, item.name),
                ),
                h('div', { className: 'fx-fund-meta' }, h('span', { className: 'fx-code' }, item.code)),
              ),
              h('td', null, formatNav(item.nav)),
              h('td', null, h(Pct, { value: item.daily_change })),
              h('td', null, h(Pct, { value: item.week_return })),
              h('td', null, h(Pct, { value: item.month_return })),
              h('td', null, h(Pct, { value: item.halfyear_return })),
              h('td', null, h(Pct, { value: item.year_return })),
              h('td', null, h(Pct, { value: item.threeyear_return })),
              h('td', null, isWatched(item)
                ? h('span', { className: 'fx-pill' }, t('watched'))
                : h('button', { type: 'button', className: 'fx-btn fx-btn-sm fx-btn-primary', onClick: () => void add(item) }, h(Icon, { name: 'plus', size: 12 }), t('add'))),
            ))),
          ),
        ) : null,
        items.length > 0 ? h('div', { className: 'fx-cards fx-narrow-only' }, ...items.map((item, index) => h('article', { key: item.code, className: 'fx-card' },
          h('div', { className: 'fx-card-top' },
            h('div', { style: { minWidth: 0 } },
              h('div', { className: 'fx-card-name' }, h('span', { className: 'fx-rank-badge' + (index < 3 ? ' is-top' : '') }, String(index + 1)), item.name),
              h('div', { className: 'fx-card-meta' }, h('span', { className: 'fx-code' }, item.code), h('span', null, t('period_1y') + ' ' + formatPct(item.year_return))),
            ),
            h('div', { className: 'fx-card-side' },
              h('div', { className: 'fx-card-change ' + pctClass(item[period]) }, formatPct(item[period])),
              h('div', { className: 'fx-card-sub' }, t('period_1w') + ' ' + formatPct(item.week_return)),
            ),
          ),
          h('div', { className: 'fx-card-metrics' },
            h('div', { className: 'fx-metric-mini' }, h('div', { className: 'fx-metric-mini-label' }, t('col_change')), h('div', { className: 'fx-metric-mini-value ' + pctClass(item.daily_change) }, formatPct(item.daily_change))),
            h('div', { className: 'fx-metric-mini' }, h('div', { className: 'fx-metric-mini-label' }, t('period_1m')), h('div', { className: 'fx-metric-mini-value ' + pctClass(item.month_return) }, formatPct(item.month_return))),
            h('div', { className: 'fx-metric-mini' }, h('div', { className: 'fx-metric-mini-label' }, t('period_6m')), h('div', { className: 'fx-metric-mini-value ' + pctClass(item.halfyear_return) }, formatPct(item.halfyear_return))),
            h('div', { className: 'fx-metric-mini' }, h('div', { className: 'fx-metric-mini-label' }, t('period_3y')), h('div', { className: 'fx-metric-mini-value ' + pctClass(item.threeyear_return) }, formatPct(item.threeyear_return))),
          ),
          h('div', { className: 'fx-reco-foot' },
            h('span', { className: 'fx-dim', style: { fontSize: '11px' } }, t('confirmed_nav') + ' ' + formatNav(item.nav)),
            isWatched(item)
              ? h('span', { className: 'fx-pill' }, t('watched'))
              : h('button', { type: 'button', className: 'fx-btn fx-btn-sm fx-btn-primary', onClick: () => void add(item) }, h(Icon, { name: 'plus', size: 12 }), t('add_to_watchlist')),
          ),
        ))) : null,
      )
    }

    const RECO_COMPONENTS = [
      { key: 'calmar_score', labelKey: 'calmar' },
      { key: 'momentum_score', labelKey: 'momentum' },
      { key: 'consistency_score', labelKey: 'consistency' },
      { key: 'drawdown_score', labelKey: 'drawdown' },
      { key: 'volatility_score', labelKey: 'volatility' },
      { key: 'trend_score', labelKey: 'trend_score' },
    ]

    function RecommendationPage({ t, tick, notify, onChanged }) {
      const [scope, setScope] = useState('watchlist')
      const [type, setType] = useState('stock')
      const [state, reload] = useAsync(() => api('/recommendation?scope=' + scope + '&type=' + type), [scope, type, tick])
      const [added, setAdded] = useState({})
      const data = state.data
      const items = Array.isArray(data?.items) ? data.items : []

      const add = async item => {
        try {
          await api('/funds', { method: 'POST', body: { code: item.fund_code } })
          setAdded(current => ({ ...current, [item.fund_code]: true }))
          notify(t('toast_added'), 'success')
          onChanged()
        } catch (error) {
          const message = String(error?.message ?? error)
          if (message.indexOf('already') >= 0) {
            setAdded(current => ({ ...current, [item.fund_code]: true }))
            notify(t('watched'), 'info')
          } else {
            notify(t('toast_failed') + ': ' + message, 'error')
          }
        }
      }
      const isWatched = item => added[item.fund_code] === true || item.watched === true

      return h('div', { className: 'fx-page' },
        h('div', { className: 'fx-page-head' },
          h('div', null,
            h('h1', { className: 'fx-page-title' }, t('recommend_title')),
            h('p', { className: 'fx-page-sub' }, t('recommend_sub')),
          ),
          h('div', { className: 'fx-page-actions' },
            data ? h('span', { className: 'fx-pill' }, data.source === 'upstream' ? t('source_upstream') : data.source === 'watchlist' ? t('source_watchlist') : data.source === 'mixed' ? t('source_mixed') : t('source_local')) : null,
            h('button', { type: 'button', className: 'fx-btn', onClick: reload, disabled: state.loading }, h(Icon, { name: 'refresh', size: 15 }), t('refresh')),
          ),
        ),
        h('div', { className: 'fx-toolbar' },
          h(Segmented, {
            options: [{ value: 'watchlist', label: t('scope_watchlist') }, { value: 'market', label: t('scope_market') }],
            value: scope,
            onChange: setScope,
          }),
          scope === 'market' ? h(Segmented, { options: TYPE_OPTIONS(t), value: type, onChange: setType, size: 'sm' }) : null,
        ),
        data?.warning ? h('p', { className: 'fx-note' }, data.warning) : null,
        state.loading && data === null ? h(Skeleton, { rows: 6 }) : null,
        state.error !== '' ? h(ErrorBox, { message: state.error, onRetry: reload, t }) : null,
        data !== null && items.length === 0 ? h(Empty, { text: t('recommend_empty'), icon: 'pick' }) : null,
        items.length > 0 ? h('div', { className: 'fx-reco-list' }, ...items.map((item, index) => h('article', { key: item.fund_code, className: 'fx-reco' },
          h('div', { className: 'fx-reco-top' },
            h('div', { className: 'fx-reco-score' }, formatNumber(item.composite_score, 0)),
            h('div', { className: 'fx-reco-main' },
              h('div', { className: 'fx-reco-name' }, h('span', { className: 'fx-rank-badge' + (index < 3 ? ' is-top' : '') }, String(index + 1)), item.fund_name || item.fund_code),
              h('div', { className: 'fx-reco-meta' },
                h('span', { className: 'fx-code' }, item.fund_code),
                h('span', null, t('return_180d') + ' ' + formatPct(item.return_6m)),
                h('span', null, t('return_1y') + ' ' + formatPct(item.return_1y)),
                h('span', null, t('max_drawdown_1y') + ' -' + formatNumber(item.max_dd_1y) + '%'),
                h('span', null, t('sharpe_1y') + ' ' + formatNumber(item.sharpe_1y)),
                h('span', null, t('data_days') + ' ' + String(item.data_days ?? 0)),
              ),
            ),
            h('div', { className: 'fx-card-side' },
              h('div', { className: 'fx-card-change ' + pctClass(item.return_1m) }, formatPct(item.return_1m)),
              h('div', { className: 'fx-card-sub' }, t('return_30d')),
            ),
          ),
          h('div', { className: 'fx-reco-comps' }, ...RECO_COMPONENTS.map(component => h('div', { key: component.key, className: 'fx-comp' },
            h('div', { className: 'fx-comp-head' }, h('span', null, t(component.labelKey)), h('span', null, formatNumber(item[component.key], 0))),
            h('div', { className: 'fx-comp-track' }, h('span', { style: { width: Math.max(0, Math.min(100, number(item[component.key]))) + '%' } })),
          ))),
          h('div', { className: 'fx-reco-foot' },
            h('span', { className: 'fx-dim', style: { fontSize: '11px' } }, t('trend') + ': ' + t(trendKey(item.trend_signal)) + ' · ' + t('daily_win_rate') + ' ' + formatNumber(item.daily_win_rate, 1) + '%'),
            isWatched(item)
              ? h('span', { className: 'fx-pill' }, t('watched'))
              : h('button', { type: 'button', className: 'fx-btn fx-btn-sm fx-btn-primary', onClick: () => void add(item) }, h(Icon, { name: 'plus', size: 12 }), t('add_to_watchlist')),
          ),
        ))) : null,
        h('p', { className: 'fx-note' }, t('recommend_note')),
      )
    }


    function TransactionForm({ t, notify, onDone }) {
      const [form, setForm] = useState({ code: '', name: '', type: 'buy', amount: '', nav: '', date: today() })
      const [busy, setBusy] = useState(false)
      const [looking, setLooking] = useState(false)
      const update = (key, value) => setForm(current => ({ ...current, [key]: value }))

      const lookupCode = async () => {
        if (!isFundCode(form.code)) return
        try {
          const result = await api('/search?q=' + form.code)
          const match = (result?.items ?? []).find(item => item.code === form.code)
          if (match) update('name', match.name)
        } catch {}
      }

      const lookupNav = async () => {
        if (!isFundCode(form.code) || form.date === '') return
        setLooking(true)
        try {
          const result = await api('/holdings/nav?code=' + form.code + '&date=' + form.date)
          if (result.is_trading_day === true) {
            update('nav', String(result.nav))
          } else if (Array.isArray(result.options) && result.options.length > 0) {
            update('nav', String(result.options[0].nav))
            notify(t('nav_lookup_failed'), 'info')
          } else {
            notify(t('nav_lookup_failed'), 'info')
          }
        } catch (error) {
          notify(t('nav_lookup_failed') + ': ' + String(error?.message ?? error), 'info')
        } finally {
          setLooking(false)
        }
      }

      const submit = async () => {
        if (!isFundCode(form.code) || !(Number(form.amount) > 0) || !(Number(form.nav) > 0) || form.date === '') {
          notify(t('form_required'), 'error')
          return
        }
        setBusy(true)
        try {
          await api('/holdings', {
            method: 'POST',
            body: {
              fund_code: form.code,
              fund_name: form.name,
              type: form.type,
              amount: Number(form.amount),
              nav: Number(form.nav),
              date: form.date,
            },
          })
          notify(t('toast_saved'), 'success')
          onDone()
        } catch (error) {
          notify(t('toast_failed') + ': ' + String(error?.message ?? error), 'error')
        } finally {
          setBusy(false)
        }
      }

      return h('div', { className: 'fx-form' },
        h('div', { className: 'fx-form-grid' },
          h('label', { className: 'fx-form-row' },
            h('span', { className: 'fx-form-label' }, t('fund_code')),
            h('input', { className: 'fx-input', value: form.code, inputMode: 'numeric', maxLength: 6, placeholder: '110022', onChange: event => update('code', event.target.value), onBlur: lookupCode }),
          ),
          h('label', { className: 'fx-form-row' },
            h('span', { className: 'fx-form-label' }, t('fund_name')),
            h('input', { className: 'fx-input', value: form.name, placeholder: t('holding_optional_name'), onChange: event => update('name', event.target.value) }),
          ),
          h('label', { className: 'fx-form-row' },
            h('span', { className: 'fx-form-label' }, t('transaction_type')),
            h('select', { className: 'fx-select', value: form.type, onChange: event => update('type', event.target.value) },
              h('option', { value: 'buy' }, t('type_buy')),
              h('option', { value: 'sell' }, t('type_sell')),
            ),
          ),
          h('label', { className: 'fx-form-row' },
            h('span', { className: 'fx-form-label' }, t('date')),
            h('input', { className: 'fx-input', type: 'date', value: form.date, onChange: event => update('date', event.target.value) }),
          ),
          h('label', { className: 'fx-form-row' },
            h('span', { className: 'fx-form-label' }, t('amount')),
            h('input', { className: 'fx-input', type: 'number', min: '0', step: '0.01', value: form.amount, placeholder: '10000.00', onChange: event => update('amount', event.target.value) }),
          ),
          h('label', { className: 'fx-form-row' },
            h('span', { className: 'fx-form-label' }, t('confirmed_nav')),
            h('div', { className: 'fx-row-gap' },
              h('input', { className: 'fx-input', type: 'number', min: '0', step: '0.0001', value: form.nav, placeholder: '1.0000', onChange: event => update('nav', event.target.value) }),
              h('button', { type: 'button', className: 'fx-btn fx-btn-sm', onClick: lookupNav, disabled: looking }, looking ? h(Spinner, { size: 12 }) : null, t('nav_lookup')),
            ),
          ),
        ),
        h('div', { className: 'fx-form-actions' },
          h('button', { type: 'button', className: 'fx-btn', onClick: onDone }, t('cancel')),
          h('button', { type: 'button', className: 'fx-btn fx-btn-primary', onClick: submit, disabled: busy }, busy ? h(Spinner, { size: 13 }) : h(Icon, { name: 'check', size: 13 }), t('save')),
        ),
      )
    }

    function HoldingsPage({ t, tick, notify, onChanged }) {
      const [state, reload] = useAsync(() => api('/holdings'), [tick])
      const [formOpen, setFormOpen] = useState(false)
      const data = state.data
      const items = Array.isArray(data?.items) ? data.items : []
      const summary = data?.summary ?? { funds: 0, total_invest: 0, current_value: 0, profit: 0, profit_pct: 0 }

      const removeTransaction = async id => {
        if (typeof window.confirm === 'function' && !window.confirm(t('delete') + '?')) return
        try {
          await api('/holdings/transactions/' + id, { method: 'DELETE' })
          notify(t('toast_removed'), 'success')
          reload()
          onChanged()
        } catch (error) {
          notify(t('toast_failed') + ': ' + String(error?.message ?? error), 'error')
        }
      }

      return h('div', { className: 'fx-page' },
        h('div', { className: 'fx-page-head' },
          h('div', null,
            h('h1', { className: 'fx-page-title' }, t('holdings_title')),
            h('p', { className: 'fx-page-sub' }, t('holdings_sub')),
          ),
          h('div', { className: 'fx-page-actions' },
            h('button', { type: 'button', className: 'fx-btn', onClick: reload, disabled: state.loading }, h(Icon, { name: 'refresh', size: 15 }), t('refresh')),
            h('button', { type: 'button', className: 'fx-btn fx-btn-primary', onClick: () => setFormOpen(true) }, h(Icon, { name: 'plus', size: 15 }), t('add_transaction')),
          ),
        ),
        h('div', { className: 'fx-summary' },
          h(StatTile, { label: t('total_invest'), value: formatMoney(summary.total_invest), hint: t('funds_count', { n: summary.funds }), icon: 'wallet' }),
          h(StatTile, { label: t('current_value'), value: formatMoney(summary.current_value), hint: t('estimate'), icon: 'chart' }),
          h(StatTile, { label: t('profit'), value: formatMoney(summary.profit), tone: summary.profit >= 0 ? 'up' : 'down', hint: t('profit'), icon: 'up' }),
          h(StatTile, { label: t('profit_pct'), value: formatPct(summary.profit_pct), tone: summary.profit_pct >= 0 ? 'up' : 'down', hint: t('profit_pct'), icon: 'chart' }),
        ),
        state.loading && data === null ? h(Skeleton, { rows: 4 }) : null,
        state.error !== '' ? h(ErrorBox, { message: state.error, onRetry: reload, t }) : null,
        data !== null && items.length === 0 ? h(Empty, { text: t('no_holdings'), icon: 'wallet' },
          h('button', { type: 'button', className: 'fx-btn fx-btn-primary fx-btn-sm', onClick: () => setFormOpen(true) }, h(Icon, { name: 'plus', size: 13 }), t('add_transaction')),
        ) : null,
        items.length > 0 ? h('div', { className: 'fx-cards' }, ...items.map(item => h('article', { key: item.fund_code, className: 'fx-holding' },
          h('div', { className: 'fx-holding-top' },
            h('div', { style: { minWidth: 0 } },
              h('div', { className: 'fx-card-name' }, item.fund_name || item.fund_code),
              h('div', { className: 'fx-card-meta' }, h('span', { className: 'fx-code' }, item.fund_code), h('span', null, t('shares') + ' ' + formatNumber(item.total_shares, 2))),
            ),
            h('div', { className: 'fx-card-side' },
              h('div', { className: 'fx-card-change ' + pctClass(item.profit_pct) }, formatPct(item.profit_pct)),
              h('div', { className: 'fx-card-sub' }, formatMoney(item.profit)),
            ),
          ),
          h('div', { className: 'fx-holding-grid' },
            h('div', { className: 'fx-metric-mini' }, h('div', { className: 'fx-metric-mini-label' }, t('total_invest')), h('div', { className: 'fx-metric-mini-value' }, formatMoney(item.total_invest))),
            h('div', { className: 'fx-metric-mini' }, h('div', { className: 'fx-metric-mini-label' }, t('current_value')), h('div', { className: 'fx-metric-mini-value' }, formatMoney(item.current_value))),
            h('div', { className: 'fx-metric-mini' }, h('div', { className: 'fx-metric-mini-label' }, t('avg_cost')), h('div', { className: 'fx-metric-mini-value' }, formatNav(item.avg_cost))),
            h('div', { className: 'fx-metric-mini' }, h('div', { className: 'fx-metric-mini-label' }, t('current_nav')), h('div', { className: 'fx-metric-mini-value' }, formatNav(item.estimated_nav !== null ? item.estimated_nav : item.current_nav))),
          ),
          item.transactions.length > 0 ? h('div', { className: 'fx-tx-list' },
            ...item.transactions.map(tx => h('div', { key: tx.id, className: 'fx-tx' },
              h('span', { className: 'fx-tx-type ' + tx.type }, tx.type === 'buy' ? t('type_buy') : t('type_sell')),
              h('span', { className: 'fx-tx-main' }, tx.traded_at + ' · ' + formatMoney(tx.amount) + ' · ' + formatNav(tx.nav)),
              h('span', null, formatNumber(tx.shares, 2)),
              h('button', { type: 'button', className: 'fx-icon-btn', title: t('delete'), onClick: () => void removeTransaction(tx.id) }, h(Icon, { name: 'trash', size: 12 })),
            )),
          ) : null,
        ))) : null,
        formOpen ? h(Sheet, { title: t('add_transaction'), onClose: () => setFormOpen(false) },
          h(TransactionForm, {
            t,
            notify,
            onDone: () => { setFormOpen(false); reload(); onChanged() },
          }),
        ) : null,
      )
    }

    function NewsPage({ t, tick, notify, onChanged }) {
      const [page, setPage] = useState(1)
      const [state, reload] = useAsync(() => api('/news?page=' + page + '&pageSize=20'), [page, tick])
      const [fetching, setFetching] = useState(false)
      const data = state.data
      const items = Array.isArray(data?.items) ? data.items : []
      const totalPages = Math.max(1, number(data?.totalPages, 1))

      const fetchNews = async () => {
        setFetching(true)
        try {
          const result = await api('/news/fetch', { method: 'POST' })
          notify(t('toast_news') + ' · +' + String(result.new_count ?? 0), 'success')
          setPage(1)
          reload()
          onChanged()
        } catch (error) {
          notify(t('toast_failed') + ': ' + String(error?.message ?? error), 'error')
        } finally {
          setFetching(false)
        }
      }

      return h('div', { className: 'fx-page' },
        h('div', { className: 'fx-page-head' },
          h('div', null,
            h('h1', { className: 'fx-page-title' }, t('news_title')),
            h('p', { className: 'fx-page-sub' }, t('news_sub')),
          ),
          h('div', { className: 'fx-page-actions' },
            data?.last_fetched ? h('span', { className: 'fx-dim', style: { fontSize: '11px' } }, t('last_fetched') + ' ' + shortTime(data.last_fetched)) : null,
            h('button', { type: 'button', className: 'fx-btn', onClick: () => void fetchNews(), disabled: fetching }, fetching ? h(Spinner, { size: 13 }) : h(Icon, { name: 'sync', size: 15 }), t('fetch_news')),
          ),
        ),
        state.loading && data === null ? h(Skeleton, { rows: 5 }) : null,
        state.error !== '' ? h(ErrorBox, { message: state.error, onRetry: reload, t }) : null,
        data !== null && items.length === 0 ? h(Empty, { text: t('news_empty'), icon: 'news' }) : null,
        items.length > 0 ? h('div', { className: 'fx-panel' },
          h('div', { className: 'fx-panel-body', style: { padding: '2px 14px' } },
            h('div', { className: 'fx-news-list' }, ...items.map(item => h('a', {
              key: item.link,
              className: 'fx-news-item',
              href: item.link,
              target: '_blank',
              rel: 'noreferrer noopener',
            },
            h('div', { className: 'fx-news-title' }, item.title),
            h('div', { className: 'fx-news-meta' },
              h('span', null, item.source || ''),
              h('span', null, item.publish_time || ''),
              h('span', { className: 'fx-toolbar-spacer' }),
              h(Icon, { name: 'external', size: 12 }),
            ),
            ))),
          ),
        ) : null,
        items.length > 0 ? h('div', { className: 'fx-pager' },
          h('button', { type: 'button', className: 'fx-btn fx-btn-sm', disabled: page <= 1, onClick: () => setPage(current => Math.max(1, current - 1)) }, t('previous')),
          h('span', { className: 'fx-pager-label' }, t('page_of', { page, total: totalPages })),
          h('button', { type: 'button', className: 'fx-btn fx-btn-sm', disabled: page >= totalPages, onClick: () => setPage(current => current + 1) }, t('next')),
        ) : null,
      )
    }


    function SettingsSheet({ t, snapshot, onClose, onSync, onComputeMetrics, onComputePredictions, auto, setAuto, sync }) {
      const storage = snapshot?.storage ?? {}
      const counts = snapshot?.counts ?? {}
      const versions = snapshot?.versions ?? {}
      const steps = [
        { key: 'realtime', label: t('step_realtime') },
        { key: 'history', label: t('step_history') },
        { key: 'metrics', label: t('step_metrics') },
        { key: 'predictions', label: t('step_predictions') },
        { key: 'news', label: t('step_news') },
      ]
      const running = sync?.running === true
      return h(Sheet, { title: t('settings_title'), subtitle: t('data_source'), onClose, wide: true },
        snapshot === null || snapshot === undefined ? h(Skeleton, { rows: 4 }) : h(React.Fragment, null,
          h('div', { className: 'fx-counts' },
            h('div', { className: 'fx-count' }, h('b', null, String(counts.watchlist ?? 0)), h('span', null, t('count_funds'))),
            h('div', { className: 'fx-count' }, h('b', null, String(counts.historyDays ?? 0)), h('span', null, t('count_history'))),
            h('div', { className: 'fx-count' }, h('b', null, String(counts.news ?? 0)), h('span', null, t('count_news'))),
            h('div', { className: 'fx-count' }, h('b', null, String(counts.positions ?? 0)), h('span', null, t('count_positions'))),
          ),
          h('div', { className: 'fx-panel' },
            h('div', { className: 'fx-panel-head' }, h('h3', { className: 'fx-panel-title' }, t('data_source'))),
            h('div', { className: 'fx-panel-body' },
              h('div', { className: 'fx-settings-list' },
                h('div', { className: 'fx-setting-row' }, h('span', { className: 'fx-setting-label' }, t('db_path')), h('span', { className: 'fx-setting-value', title: storage.db_path }, storage.db_path || '--')),
                h('div', { className: 'fx-setting-row' }, h('span', { className: 'fx-setting-label' }, t('tag_path')), h('span', { className: 'fx-setting-value', title: storage.tag_path }, storage.tag_path || '--')),
                h('div', { className: 'fx-setting-row' }, h('span', { className: 'fx-setting-label' }, t('about')), h('span', { className: 'fx-setting-value' }, storage.seeded === true ? t('data_seeded') : t('data_existing'))),
                h('div', { className: 'fx-setting-row' }, h('span', { className: 'fx-setting-label' }, t('versions')), h('span', { className: 'fx-setting-value' }, Object.keys(versions).map(key => key + ':' + versions[key]).join(' · '))),
                h('div', { className: 'fx-setting-row' }, h('span', { className: 'fx-setting-label' }, t('last_fetched')), h('span', { className: 'fx-setting-value' }, shortTime(snapshot.last_news_fetch))),
                h('div', { className: 'fx-setting-row' }, h('span', { className: 'fx-setting-label' }, t('updated_at')), h('span', { className: 'fx-setting-value' }, shortTime(snapshot.last_sync))),
              ),
            ),
          ),
          h('div', { className: 'fx-panel' },
            h('div', { className: 'fx-panel-head' }, h('h3', { className: 'fx-panel-title' }, t('actions'))),
            h('div', { className: 'fx-panel-body' },
              h('div', { className: 'fx-settings-actions' },
                h('button', { type: 'button', className: 'fx-btn fx-btn-primary', onClick: onSync, disabled: running },
                  running ? h(Spinner, { size: 13 }) : h(Icon, { name: 'sync', size: 14 }),
                  running ? t('syncing') : t('sync_now')),
                h('button', { type: 'button', className: 'fx-btn', onClick: onComputeMetrics }, h(Icon, { name: 'chart', size: 14 }), t('compute_metrics')),
                h('button', { type: 'button', className: 'fx-btn', onClick: onComputePredictions }, h(Icon, { name: 'pick', size: 14 }), t('compute_predictions')),
              ),
              h('div', { className: 'fx-setting-row', style: { marginTop: '8px' } },
                h('span', { className: 'fx-setting-label' }, t('auto')),
                h('label', { className: 'fx-switch' },
                  h('input', { type: 'checkbox', checked: auto, onChange: event => setAuto(event.target.checked), 'aria-label': t('auto') }),
                  h('span', null, auto ? 'ON' : 'OFF'),
                ),
              ),
              h('p', { className: 'fx-note', style: { marginTop: '8px' } }, t('auto_hint')),
              running ? h('div', { style: { marginTop: '8px' } },
                h('div', { className: 'fx-row-gap' },
                  h(Spinner, { size: 13 }),
                  h('span', { style: { fontSize: '12px' } }, t('syncing') + ' · ' + String(sync.step_index ?? 0) + '/' + String(sync.total_steps ?? steps.length) + ' · ' + (steps.find(step => step.key === sync.step)?.label ?? sync.step ?? '')),
                ),
                h('div', { className: 'fx-progress', style: { marginTop: '6px' } },
                  h('span', { className: 'fx-progress-fill', style: { width: Math.max(4, Math.min(100, number(sync.step_index) / Math.max(1, number(sync.total_steps)) * 100)) + '%' } }),
                ),
              ) : null,
            ),
          ),
          h('div', { className: 'fx-panel' },
            h('div', { className: 'fx-panel-head' }, h('h3', { className: 'fx-panel-title' }, t('tags'))),
            h('div', { className: 'fx-panel-body' },
              h('div', { className: 'fx-tag-editor' }, ...(Array.isArray(snapshot.tags) ? snapshot.tags : []).map(tag => h('span', { key: tag.id, className: 'fx-tag' }, tag.name))),
            ),
          ),
          h('div', { className: 'fx-panel' },
            h('div', { className: 'fx-panel-head' }, h('h3', { className: 'fx-panel-title' }, t('about'))),
            h('div', { className: 'fx-panel-body' }, h('p', { className: 'fx-note' }, t('about_text'))),
          ),
        ),
      )
    }

    const TABS = t => [
      { value: 'funds', label: t('nav_funds'), icon: 'fund' },
      { value: 'ranking', label: t('nav_ranking'), icon: 'ranking' },
      { value: 'recommend', label: t('nav_recommend'), icon: 'pick' },
      { value: 'holdings', label: t('nav_holdings'), icon: 'wallet' },
      { value: 'news', label: t('nav_news'), icon: 'news' },
    ]

    function App({ workbench, sessionId, actions, t }) {
      const [tab, setTab] = useState(() => {
        const stored = readStored('tab', 'funds')
        return ['funds', 'ranking', 'recommend', 'holdings', 'news'].includes(stored) ? stored : 'funds'
      })
      const [tick, setTick] = useState(0)
      const [stateTick, setStateTick] = useState(0)
      const [snapshotState, reloadSnapshot] = useAsync(() => api('/state'), [stateTick])
      const [auto, setAutoState] = useState(() => readStored('auto', 'on') !== 'off')
      const [detailCode, setDetailCode] = useState(null)
      const [settingsOpen, setSettingsOpen] = useState(false)
      const [toast, setToast] = useState(null)
      const [sync, setSync] = useState(null)

      const snapshot = snapshotState.data
      const tabs = TABS(t)
      const refreshAll = useCallback(() => { setTick(current => current + 1); setStateTick(current => current + 1) }, [])

      const notify = useCallback((message, kind = 'success') => {
        setToast({ message: String(message), kind, at: Date.now() })
      }, [])

      useEffect(() => {
        if (toast === null) return undefined
        const timer = setTimeout(() => setToast(null), 3200)
        return () => clearTimeout(timer)
      }, [toast])

      useEffect(() => {
        if (snapshot?.sync !== undefined && sync === null) setSync(snapshot.sync)
      }, [snapshot, sync])

      const setAuto = useCallback(value => {
        setAutoState(value)
        store('auto', value ? 'on' : 'off')
      }, [])

      useEffect(() => {
        const id = setInterval(() => setStateTick(current => current + 1), 60_000)
        return () => clearInterval(id)
      }, [])

      const marketInterval = number(snapshot?.market?.interval, 60)
      useEffect(() => {
        if (!auto) return undefined
        const id = setInterval(() => {
          if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
          setTick(current => current + 1)
        }, Math.max(10, marketInterval) * 1000)
        return () => clearInterval(id)
      }, [auto, marketInterval])

      useEffect(() => {
        if (sync?.running !== true) return undefined
        let alive = true
        const id = setInterval(() => {
          api('/sync/status').then(value => {
            if (!alive) return
            setSync(value)
            if (value.running !== true) {
              clearInterval(id)
              notify(value.error ? t('toast_failed') + ': ' + value.error : t('toast_synced'), value.error ? 'error' : 'success')
              refreshAll()
            }
          }).catch(() => {})
        }, 1500)
        return () => { alive = false; clearInterval(id) }
      }, [sync?.running, notify, refreshAll, t])

      const startSync = useCallback(async () => {
        try {
          const value = await api('/admin/sync', { method: 'POST' })
          setSync(value)
          notify(t('toast_sync_started'), 'info')
          setStateTick(current => current + 1)
        } catch (error) {
          notify(t('toast_failed') + ': ' + String(error?.message ?? error), 'error')
        }
      }, [notify, t])

      const computeMetrics = useCallback(async () => {
        try {
          await api('/admin/compute-metrics', { method: 'POST' })
          notify(t('toast_metrics'), 'success')
          refreshAll()
        } catch (error) {
          notify(t('toast_failed') + ': ' + String(error?.message ?? error), 'error')
        }
      }, [notify, refreshAll, t])

      const computePredictions = useCallback(async () => {
        try {
          await api('/admin/compute-prediction', { method: 'POST' })
          notify(t('toast_predictions'), 'success')
          refreshAll()
        } catch (error) {
          notify(t('toast_failed') + ': ' + String(error?.message ?? error), 'error')
        }
      }, [notify, refreshAll, t])

      const selectTab = value => {
        setTab(value)
        store('tab', value)
      }

      const openFund = code => setDetailCode(code)
      const tags = Array.isArray(snapshot?.tags) ? snapshot.tags : []
      const watchCount = number(snapshot?.counts?.watchlist)
      const syncing = sync?.running === true

      let page
      if (tab === 'funds') page = h(WatchlistPage, { t, tick, tags, notify, onOpen: openFund, onChanged: refreshAll })
      else if (tab === 'ranking') page = h(RankingPage, { t, tick, notify, onChanged: refreshAll })
      else if (tab === 'recommend') page = h(RecommendationPage, { t, tick, notify, onChanged: refreshAll })
      else if (tab === 'holdings') page = h(HoldingsPage, { t, tick, notify, onChanged: refreshAll })
      else page = h(NewsPage, { t, tick, notify, onChanged: refreshAll })

      const lastSync = snapshot?.last_sync ? shortTime(snapshot.last_sync) : (snapshot?.market?.date ?? '--')

      return h('div', { className: 'fx-app' },
        h('style', null, STYLES),
        h('header', { className: 'fx-top' },
          h('div', { className: 'fx-brand' },
            h('span', { className: 'fx-brand-mark' }, h(Icon, { name: 'fund', size: 17 })),
            h('span', { className: 'fx-brand-name' }, t('title')),
          ),
          h('div', { className: 'fx-market' },
            h('span', { className: 'fx-dot' + (snapshot?.market?.open === true ? ' is-open' : '') }),
            h('span', null, snapshot?.market?.open === true ? t('market_open') : t('market_closed')),
            h('span', { className: 'fx-market-time' }, snapshot?.market?.time ?? ''),
          ),
          h('span', { className: 'fx-top-spacer' }),
          h('div', { className: 'fx-top-actions' },
            h('span', { className: 'fx-lastsync' }, t('updated_at') + ' ' + lastSync),
            h('label', { className: 'fx-switch', title: t('auto_hint') },
              h('input', { type: 'checkbox', checked: auto, onChange: event => setAuto(event.target.checked), 'aria-label': t('auto') }),
              h('span', { className: 'fx-btn-label' }, t('auto')),
            ),
            h('button', { type: 'button', className: 'fx-btn', onClick: () => void startSync(), disabled: syncing, title: t('sync') },
              syncing ? h(Spinner, { size: 13 }) : h(Icon, { name: 'sync', size: 14 }),
              h('span', { className: 'fx-btn-label' }, syncing ? t('syncing') : t('sync')),
            ),
            h('button', { type: 'button', className: 'fx-icon-btn', onClick: refreshAll, title: t('refresh'), 'aria-label': t('refresh') }, h(Icon, { name: 'refresh', size: 16 })),
            h('button', { type: 'button', className: 'fx-icon-btn', onClick: () => setSettingsOpen(true), title: t('settings'), 'aria-label': t('settings') }, h(Icon, { name: 'settings', size: 16 })),
          ),
        ),
        snapshotState.error === '' ? null : h('div', { className: 'fx-error fx-banner', role: 'alert' },
          h(Icon, { name: 'close', size: 15 }),
          h('span', { className: 'fx-error-text' }, t('failed') + ': ' + snapshotState.error),
          h('button', { type: 'button', className: 'fx-btn fx-btn-sm', onClick: reloadSnapshot }, t('retry')),
        ),
        syncing ? h('div', { className: 'fx-syncbar' }, h('span', null)) : null,
        h('div', { className: 'fx-body' },
          h('aside', { className: 'fx-side' },
            h('nav', { className: 'fx-side-nav', 'aria-label': t('title') },
              ...tabs.map(item => h('button', {
                key: item.value,
                type: 'button',
                className: 'fx-navitem' + (tab === item.value ? ' is-active' : ''),
                onClick: () => selectTab(item.value),
              },
              h('span', { className: 'fx-navicon' }, h(Icon, { name: item.icon, size: 17 })),
              h('span', null, item.label),
              item.value === 'funds' && watchCount > 0 ? h('span', { className: 'fx-navcount' }, String(watchCount)) : null,
              )),
            ),
            h('div', { className: 'fx-side-foot' },
              h('div', null, h('strong', null, t('title')), ' · ', snapshot?.market?.timezone ?? 'Asia/Shanghai'),
              h('div', null, t('count_funds') + ' ' + String(snapshot?.counts?.watchlist ?? 0) + ' · ' + t('count_history') + ' ' + String(snapshot?.counts?.historyDays ?? 0)),
              h('div', null, snapshot?.storage?.seeded === true ? t('data_seeded') : t('data_existing')),
            ),
          ),
          h('main', { className: 'fx-main', id: 'fx-main-' + NS }, page),
        ),
        h('nav', { className: 'fx-bottom', 'aria-label': t('title') },
          ...tabs.map(item => h('button', {
            key: item.value,
            type: 'button',
            className: 'fx-bottom-item' + (tab === item.value ? ' is-active' : ''),
            onClick: () => selectTab(item.value),
          },
          h('span', { className: 'fx-navicon' }, h(Icon, { name: item.icon, size: 19 })),
          h('span', null, item.label),
          )),
        ),
        detailCode === null ? null : h(DetailSheet, {
          code: detailCode,
          onClose: () => setDetailCode(null),
          t,
          tags,
          notify,
          onChanged: refreshAll,
        }),
        settingsOpen ? h(SettingsSheet, {
          t,
          snapshot,
          onClose: () => setSettingsOpen(false),
          onSync: () => void startSync(),
          onComputeMetrics: () => void computeMetrics(),
          onComputePredictions: () => void computePredictions(),
          auto,
          setAuto,
          sync,
        }) : null,
        toast === null ? null : h('div', { className: 'fx-toast', role: 'status' },
          h(Icon, { name: toast.kind === 'error' ? 'close' : 'check', size: 14 }),
          h('span', null, toast.message),
        ),
      )
    }

    const WorkbenchIcon = props => h(Icon, { name: 'fund', size: props?.size ?? 18 })

    return {
      inject: ['workbenches', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-nx-funds: dictionaries')
        const t = ctx.locale.bind(NS)
        const Bound = props => App({ ...props, t })
        ctx.effect(() => ctx.workbenches.register({
          id: 'dsh-nx-funds',
          title: t('title'),
          panelTitle: t('panelTitle'),
          description: t('description'),
          icon: WorkbenchIcon,
          // The panel owns its layout; the frame keeps its header with the
          // conversation controls and gives the panel the remaining height.
          frame: 'body',
        }, Bound), 'dsh-nx-funds: workbench')
      },
    }
  },
})






