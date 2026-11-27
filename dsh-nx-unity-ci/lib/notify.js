/**
 * Build notifications for WeCom / DingTalk / Feishu group robots.
 *
 * The PRD's rules are implemented literally: failures always notify and carry
 * the project, platform, branch, commit, the first failure line and a deep link
 * to the log; successes notify only for prod and scheduled builds by default;
 * a scheduled failure mentions the on-call people while a manual one mentions
 * the person who triggered it.
 *
 * Delivery is off until the user enables it, so installing the plugin never
 * posts to a network endpoint by itself.
 */

import { formatDuration } from './simulate.js'

const PLATFORM_NAMES = {
  Android: 'Android',
  iOS: 'iOS',
  StandaloneWindows64: 'Windows',
  WebGL: 'WebGL',
}

const CATEGORY_NAMES = {
  compile: '编译错误',
  import: '资源导入失败',
  signing: '签名或证书',
  license: '许可证',
  disk: '磁盘不足',
  upload: '上传失败',
  timeout: '超时',
  unknown: '其他',
}

/** One JSON POST with a hard timeout. */
async function postJson(url, payload) {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(5_000),
  })
  const text = await response.text().catch(() => '')
  if (!response.ok) throw new Error(`HTTP ${String(response.status)} ${text.slice(0, 120)}`.trim())
  return text
}

/** Wrap a message for the project's robot type. */
function payloadFor(channel, title, body, mention) {
  const text = `${title}\n${body}${mention ? `\n${mention}` : ''}`
  if (channel === 'dingtalk') {
    return { msgtype: 'markdown', markdown: { title, text: `${title}\n\n${body}${mention ? `\n\n${mention}` : ''}` } }
  }
  if (channel === 'feishu') {
    return { msg_type: 'text', content: { text } }
  }
  return { msgtype: 'markdown', markdown: { content: `${title}\n${body}${mention ? `\n${mention}` : ''}` } }
}

/** Compose the notification record and deliver it when allowed. */
export class Notifier {
  /**
   * @param {{ store: import('./store.js').Store, origin: () => string, config: object, logger: object, onChanged?: () => void }} options - runtime seams.
   */
  constructor(options) {
    this.store = options.store
    this.origin = options.origin
    this.config = options.config ?? {}
    this.logger = options.logger
    this.onChanged = options.onChanged ?? (() => {})
  }

  /** Whether a successful build should notify under the current policy. */
  wantsSuccess(build) {
    const policy = this.store.state.settings.successPolicy
    if (policy === 'off') return false
    if (policy === 'all') return true
    return build.env === 'prod' || build.trigger?.kind === 'schedule'
  }

  /** Build the record and kick off delivery. */
  notifyFinished(build) {
    const project = this.store.state.projects.find(candidate => candidate.id === build.projectId)
    if (project === undefined) return undefined
    const failed = build.status === 'failed'
    if (!failed && !this.wantsSuccess(build)) return undefined

    const notify = project.notify ?? { channel: 'none', webhookUrl: '', onCall: [] }
    const channel = notify.channel ?? 'none'
    const kind = failed ? 'failure' : 'success'
    const title = failed
      ? `❌ 构建失败 · ${project.name} / ${build.profileName}`
      : `✅ 构建成功 · ${project.name} / ${build.profileName}`
    const link = `${this.origin()}/#unity-ci/build/${build.id}`
    const sizeMB = build.artifact ? (build.artifact.sizeBytes / 1024 / 1024).toFixed(1) : '—'
    const summary = failed
      ? (build.failure?.firstLine ?? '构建失败')
      : `${build.version} · ${sizeMB} MB · 可在后台下载或扫码安装`

    const onCall = Array.isArray(notify.onCall) ? notify.onCall.filter(Boolean) : []
    const mentionNames = failed
      ? (build.trigger?.kind === 'schedule' ? onCall : [build.trigger?.by].filter(Boolean))
      : []
    const mention = mentionNames.map(name => `@${name}`).join(' ')

    const lines = [
      `- 项目：${project.name}`,
      `- 方案：${build.profileName}`,
      `- 平台：${PLATFORM_NAMES[build.platform] ?? build.platform} · 环境：${build.env}`,
      `- 分支：${build.branch} · commit：${build.commit}`,
      failed
        ? `- 失败原因：${build.failure?.firstLine ?? '未知'}（${CATEGORY_NAMES[build.failure?.category] ?? '其他'}）`
        : `- 版本：${build.version} · 包体：${sizeMB} MB`,
      `- 触发：${build.trigger?.kind === 'schedule' ? '定时任务' : build.trigger?.kind === 'rerun' ? `重跑（${build.trigger?.by}）` : `手动（${build.trigger?.by}）`}`,
      `- 耗时：${build.durationMs ? formatDuration(build.durationMs) : '—'} · 构建机：${build.machineName ?? '—'}`,
      `- 日志：${link}`,
    ]
    const body = lines.join('\n')

    const record = {
      id: `ntf_${build.id.replace(/^bld_/, '')}_${String(Date.now())}`,
      at: Date.now(),
      buildId: build.id,
      kind,
      channel,
      title,
      summary,
      mention,
      delivered: 'skipped',
      reason: '',
    }
    this.store.state.notifications.unshift(record)
    this.store.state.notifications = this.store.state.notifications.slice(0, 100)
    this.store.saveSoon()
    this.onChanged()

    const deliveryAllowed = this.store.state.settings.deliverWebhooks && this.config.deliverWebhooks !== false
    if (channel === 'none') {
      record.reason = '项目未配置通知渠道'
    } else if (typeof notify.webhookUrl !== 'string' || notify.webhookUrl.trim() === '') {
      record.reason = '未配置 Webhook URL'
    } else if (!deliveryAllowed) {
      record.reason = '发送开关未开启（设置 → 通知）'
    } else if (!/^https?:\/\//i.test(notify.webhookUrl.trim())) {
      record.reason = 'Webhook URL 不是 http(s) 地址'
    } else {
      record.delivered = 'pending'
      record.reason = ''
      void this.deliver(record, notify.webhookUrl.trim(), channel, title, body, mention)
    }
    return record
  }

  /** POST one notification and persist the outcome. */
  async deliver(record, url, channel, title, body, mention) {
    try {
      await postJson(url, payloadFor(channel, title, body, mention))
      record.delivered = 'sent'
      record.reason = '已发送'
    } catch (error) {
      record.delivered = 'failed'
      record.reason = error instanceof Error ? error.message : String(error)
      this.logger?.warn?.(`dsh-nx-unity-ci: notification ${record.id} failed: ${record.reason}`)
    }
    this.store.saveSoon()
    this.onChanged()
    return record
  }

  /** Try an existing record again, for the settings page. */
  async resend(recordId) {
    const record = this.store.state.notifications.find(candidate => candidate.id === recordId)
    if (record === undefined) return undefined
    const build = this.store.state.builds.find(candidate => candidate.id === record.buildId)
    const project = build ? this.store.state.projects.find(candidate => candidate.id === build.projectId) : undefined
    const url = project?.notify?.webhookUrl?.trim()
    if (record.channel === 'none' || project === undefined) {
      record.delivered = 'skipped'
      record.reason = '项目未配置通知渠道'
      this.store.saveSoon()
      return record
    }
    if (!url || !/^https?:\/\//i.test(url)) {
      record.delivered = 'skipped'
      record.reason = '未配置有效的 Webhook URL'
      this.store.saveSoon()
      return record
    }
    if (!this.store.state.settings.deliverWebhooks || this.config.deliverWebhooks === false) {
      record.delivered = 'skipped'
      record.reason = '发送开关未开启（设置 → 通知）'
      this.store.saveSoon()
      return record
    }
    const body = `- 重发通知 · 构建 ${build ? `#${String(build.number)}` : record.buildId}\n- 日志：${this.origin()}/#unity-ci/build/${record.buildId}`
    record.delivered = 'pending'
    return await this.deliver(record, url, record.channel, record.title, body, record.mention)
  }
}

export { PLATFORM_NAMES, CATEGORY_NAMES }
