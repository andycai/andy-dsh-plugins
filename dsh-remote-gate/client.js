/**
 * Browser half of the remote-access gate: the sidebar entry and the page that
 * sets the access password, shows the addresses phones and other computers can
 * open, and lists or revokes verified devices.
 *
 * The page talks to the Host half over `/_remote-gate/api`, which DSH's own
 * browser authentication fences. It ships its own markup and styles, uses only
 * `--dsw-alias-*` theme tokens, and imports no Harness Client package.
 */

window.__ModuleLoader__.load({
  id: '@local/dsh-remote-gate',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const NS = 'remoteGate'
    const PANEL_ID = 'remote-gate'
    const API = '_remote-gate/api'

    /** Panel and page copy for both baseline locales. */
    const zh = {
      panel: '远程访问',
      title: '远程访问',
      subtitle: '让局域网或私有网络里的手机和其他电脑通过密码访问这个 DSH。',
      loading: '正在读取状态…',
      unreachable: '无法读取远程访问状态。',
      retry: '重试',
      statusOn: '正在运行',
      statusOff: '未运行',
      statusError: '启动失败',
      listenAddress: '监听地址',
      noAddress: '尚未监听。',
      copy: '复制',
      copied: '已复制',
      addressesHint: '在手机或其他电脑上打开上面的地址，输入访问密码后即可完整使用 DSH。',
      proxyHint: '这些地址只开放登录页，未通过验证的请求不会到达 DSH 本体。',
      addressConflict: '这些地址没有响应本插件，可能是别的程序占用了这个端口，或该网卡无法在本机回环访问：',
      reasonAnotherProgram: '这个地址由其他程序占用',
      reasonAnotherGate: '这个地址已由另一个远程访问门卫占用',
      reasonTimeout: '没有响应',
      reasonReset: '连接被重置',
      reasonUnreachable: '无法连接',
      addressConflictHint: '如果本机地址被占用，请在插件配置里换一个 bindPort；其余地址仍可正常使用。',
      extraHint: '通过节点小宝、Tailscale 等组网软件访问时，请把它的内网地址加进插件配置的 extraUrls，这里就会显示并自动检测。',
      localOnly: '只在这台电脑上可用',
      passwordTitle: '访问密码',
      passwordSet: '已设置访问密码。',
      passwordUnset: '还没有设置访问密码，远程设备无法通过验证。',
      passwordLabel: '新密码',
      passwordConfirm: '确认密码',
      passwordPlaceholder: '至少 {n} 位',
      passwordMismatch: '两次输入的密码不一致。',
      passwordShort: '密码至少需要 {n} 位。',
      setPassword: '保存密码',
      changePassword: '更换密码',
      cancel: '取消',
      saving: '正在保存…',
      passwordChanged: '密码已更新，之前验证过的设备都需要重新验证。',
      passwordRule: '请使用 8 位以上、不易被猜到的密码。',
      idleTitle: '验证有效期',
      idleHint: '在这段时间内没有访问，就需要重新输入密码。任何访问都会重新计时。',
      idleUnit: '天',
      idleSave: '保存',
      idleSaved: '有效期已更新。',
      idleInvalid: '请输入 1 到 365 之间的天数。',
      portTitle: '监听端口',
      portHint: '远程设备用这个端口访问。改了之后要用新的地址；已通过验证的设备不用重新验证。',
      portLabel: '端口',
      portSave: '更换端口',
      portSaved: '端口已更新，地址列表已刷新。',
      portInvalid: '请输入 1024 到 65535 之间的端口。',
      portBusy: '这个端口被占用，或者无法监听，已保留原来的端口。',
      portCurrent: '当前端口',
      portNote: '低于 1024 的端口需要管理员权限，这里不允许。改端口不影响本机面板。',
      sessionsTitle: '已验证的设备',
      sessionsEmpty: '还没有设备通过验证。',
      sessionUnknown: '未知设备',
      sessionIp: '地址',
      sessionLastSeen: '最近访问',
      sessionCreated: '验证时间',
      revoke: '退出',
      revokeAll: '全部退出',
      revoked: '该设备需要重新验证。',
      revokedAll: '所有设备都需要重新验证。',
      never: '刚刚',
      minutesAgo: '{n} 分钟前',
      hoursAgo: '{n} 小时前',
      daysAgo: '{n} 天前',
      actionFailed: '操作失败，请重试。',
      securityTitle: '安全说明',
      securityNote: '密码只以校验值的形式保存在这台电脑上，登录状态也只在内存里。DSH 自己的访问凭证不会发给远程设备。',
      detailRecord: '保存在 DSH 凭据库的记录',
      setupStep1: '设置一个访问密码。',
      setupStep2: '把上面的地址发到手机或其他电脑。',
      setupStep3: '打开地址、输入密码，之后 7 天内免验证。',
    }
    const en = {
      panel: 'Remote access',
      title: 'Remote access',
      subtitle: 'Let phones and other computers on your LAN or private network open this DSH with a password.',
      loading: 'Reading the gate status…',
      unreachable: 'The remote-access status could not be read.',
      retry: 'Retry',
      statusOn: 'Running',
      statusOff: 'Not running',
      statusError: 'Failed to start',
      listenAddress: 'Addresses',
      noAddress: 'Not listening yet.',
      copy: 'Copy',
      copied: 'Copied',
      addressesHint: 'Open one of these addresses on a phone or another computer, enter the access password, and DSH opens fully.',
      proxyHint: 'Only the sign-in page is served until a device verifies; unverified requests never reach DSH itself.',
      addressConflict: 'These addresses did not answer as this plugin — another program may hold the port, or the interface refuses local loopback access:',
      reasonAnotherProgram: 'another program answers on this address',
      reasonAnotherGate: 'another remote-access gate already holds this address',
      reasonTimeout: 'no answer',
      reasonReset: 'the connection was dropped',
      reasonUnreachable: 'unreachable',
      addressConflictHint: 'If a local address is taken, choose another bindPort in the plugin configuration; the remaining addresses keep working.',
      extraHint: 'To reach this host through a private-network tool (Node Xiaobao, Tailscale, …), add its address to extraUrls in the plugin configuration; it then appears here and is checked automatically.',
      localOnly: 'this computer only',
      passwordTitle: 'Access password',
      passwordSet: 'An access password is set.',
      passwordUnset: 'No access password is set, so remote devices cannot verify.',
      passwordLabel: 'New password',
      passwordConfirm: 'Confirm password',
      passwordPlaceholder: 'At least {n} characters',
      passwordMismatch: 'The two passwords do not match.',
      passwordShort: 'The password needs at least {n} characters.',
      setPassword: 'Save password',
      changePassword: 'Change password',
      cancel: 'Cancel',
      saving: 'Saving…',
      passwordChanged: 'Password updated; every previously verified device must verify again.',
      passwordRule: 'Use at least 8 characters and avoid an easy-to-guess phrase.',
      idleTitle: 'Verification lifetime',
      idleHint: 'A device with no visit for this long must enter the password again. Any visit restarts the clock.',
      idleUnit: 'days',
      idleSave: 'Save',
      idleSaved: 'Lifetime updated.',
      idleInvalid: 'Enter a number of days between 1 and 365.',
      portTitle: 'Listening port',
      portHint: 'Remote devices reach the gate on this port. Changing it changes their address; already verified devices stay signed in.',
      portLabel: 'Port',
      portSave: 'Change port',
      portSaved: 'Port updated; the address list was refreshed.',
      portInvalid: 'Enter a port between 1024 and 65535.',
      portBusy: 'That port is taken or cannot be bound, so the previous port is still in use.',
      portCurrent: 'Current port',
      portNote: 'Ports below 1024 need administrator rights, so they are not allowed. The panel itself is unaffected.',
      sessionsTitle: 'Verified devices',
      sessionsEmpty: 'No device has verified yet.',
      sessionUnknown: 'Unknown device',
      sessionIp: 'Address',
      sessionLastSeen: 'Last visit',
      sessionCreated: 'Verified',
      revoke: 'Sign out',
      revokeAll: 'Sign out all',
      revoked: 'That device must verify again.',
      revokedAll: 'Every device must verify again.',
      never: 'just now',
      minutesAgo: '{n} min ago',
      hoursAgo: '{n} h ago',
      daysAgo: '{n} d ago',
      actionFailed: 'The action failed. Try again.',
      securityTitle: 'Security',
      securityNote: 'Only a verifier of the password is stored on this computer, and sessions live in memory. DSH’s own access credential never reaches a remote device.',
      detailRecord: 'Record in the DSH credential store',
      setupStep1: 'Set an access password.',
      setupStep2: 'Send one of the addresses above to the phone or other computer.',
      setupStep3: 'Open it, enter the password, and skip verification for the next 7 days.',
    }

    const STYLE_ID = 'dsh-remote-gate-styles'
    const STYLES = `
.rg-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow: auto;
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-base);
  font-size: 14px;
  line-height: 1.6;
}
.rg-inner {
  width: 100%;
  max-width: 880px;
  margin: 0 auto;
  padding: 28px clamp(20px, 4vw, 48px) 56px;
  box-sizing: border-box;
  display: grid;
  gap: 20px;
}
.rg-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
.rg-title { margin: 0; font-size: 22px; font-weight: 650; letter-spacing: -.01em; }
.rg-sub { margin: 4px 0 0; color: var(--dsw-alias-label-secondary); max-width: 60ch; }
.rg-card {
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 14px;
  background: var(--dsw-alias-bg-layer-1);
  padding: 19px 20px;
  display: grid;
  gap: 14px;
  min-width: 0;
}
.rg-card-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.rg-card-title { margin: 0; font-size: 15px; font-weight: 620; }
.rg-muted { color: var(--dsw-alias-label-secondary); margin: 0; }
.rg-small { font-size: 12.5px; }
.rg-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.rg-badge {
  display: inline-flex; align-items: center; gap: 6px;
  max-width: 100%;
  padding: 2px 9px; border-radius: 999px;
  font-size: 12px; font-weight: 600;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
}
.rg-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--dsw-alias-state-idle-primary); }
.rg-badge[data-tone="on"] .rg-dot { background: var(--dsw-alias-state-success-primary); }
.rg-badge[data-tone="error"] .rg-dot { background: var(--dsw-alias-state-error-primary); }
.rg-urls { display: grid; gap: 8px; }
.rg-url {
  display: flex; align-items: center; justify-content: space-between; gap: 10px;
  padding: 9px 12px; border-radius: 10px;
  background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l1);
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 13px;
  word-break: break-all;
}
.rg-url a { color: var(--dsw-alias-brand-primary); text-decoration: none; }
.rg-url a:hover { text-decoration: underline; }
.rg-tag {
  flex: none;
  padding: 1px 7px;
  border-radius: 999px;
  font-family: inherit;
  font-size: 11.5px;
  color: var(--dsw-alias-label-secondary);
  border: 1px solid var(--dsw-alias-border-l1);
}
.rg-warn {
  padding: 11px 13px;
  border-radius: 11px;
  border: 1px solid var(--dsw-alias-state-warning-border, var(--dsw-alias-border-l1));
  background: var(--dsw-alias-bg-layer-2);
  display: grid;
  gap: 7px;
}
.rg-warn-title { margin: 0; font-size: 13px; font-weight: 620; color: var(--dsw-alias-label-primary); }
.rg-warn-list { margin: 0; padding-left: 18px; display: grid; gap: 4px; font-size: 12.5px; color: var(--dsw-alias-label-secondary); }
.rg-warn-list code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; word-break: break-all; }
.rg-btn {
  font: inherit; font-size: 13px; font-weight: 600;
  padding: 6px 13px; border-radius: 9px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  cursor: pointer;
  white-space: nowrap;
}
.rg-btn:hover { border-color: var(--dsw-alias-brand-primary); }
.rg-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.rg-btn[disabled] { opacity: .55; cursor: default; }
.rg-btn-primary { background: var(--dsw-alias-brand-primary); border-color: transparent; color: var(--dsw-alias-bg-base); }
.rg-btn-primary:hover { filter: brightness(1.06); }
.rg-btn-danger { color: var(--dsw-alias-state-error-primary); }
.rg-form { display: grid; gap: 10px; max-width: 380px; }
.rg-field { display: grid; gap: 5px; }
.rg-label { font-size: 12.5px; font-weight: 600; color: var(--dsw-alias-label-secondary); }
.rg-input {
  font: inherit; font-size: 14px;
  height: 36px; padding: 0 11px;
  border-radius: 9px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  box-sizing: border-box;
}
.rg-input:focus-visible { outline: none; border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 22%, transparent); }
.rg-error { color: var(--dsw-alias-state-error-primary); font-size: 12.5px; margin: 0; }
.rg-ok { color: var(--dsw-alias-state-success-primary); font-size: 12.5px; margin: 0; }
.rg-table { display: grid; gap: 2px; }
.rg-tr {
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr) auto auto;
  gap: 12px; align-items: center;
  padding: 9px 4px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  font-size: 13px;
}
.rg-tr:last-child { border-bottom: 0; }
.rg-th { font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-secondary); }
.rg-device { min-width: 0; }
.rg-device-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.rg-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.rg-steps { margin: 0; padding-left: 20px; display: grid; gap: 4px; color: var(--dsw-alias-label-secondary); }
.rg-note {
  padding: 12px 14px; border-radius: 11px;
  background: var(--dsw-alias-bg-layer-2);
  border: 1px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-secondary);
  font-size: 12.5px;
}
.rg-idle { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.rg-idle .rg-input { width: 104px; }
.rg-details { font-size: 12.5px; color: var(--dsw-alias-label-secondary); }
.rg-details summary { cursor: pointer; }
.rg-details code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
@media (max-width: 640px) {
  .rg-tr { grid-template-columns: minmax(0, 1fr) auto; row-gap: 4px; }
  .rg-tr > .rg-th-optional { display: none; }
}
`

    /** Localized text with its replacement parameters. */
    function makeT(bind) {
      return (key, params) => {
        let text = bind(key)
        if (params !== undefined) text = text.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match))
        return text
      }
    }

    /** Human label for a stored user agent string. */
    function deviceName(userAgent) {
      if (typeof userAgent !== 'string' || userAgent.trim() === '') return ''
      const ua = userAgent
      if (/iPhone|iPad|iPod/i.test(ua)) return /iPad/i.test(ua) ? 'iPad' : 'iPhone'
      if (/Android/i.test(ua)) return 'Android'
      if (/Macintosh|Mac OS X/i.test(ua)) return /Edg\//.test(ua) ? 'Mac · Edge' : /Chrome\//.test(ua) ? 'Mac · Chrome' : /Safari\//.test(ua) ? 'Mac · Safari' : 'Mac'
      if (/Windows/i.test(ua)) return /Edg\//.test(ua) ? 'Windows · Edge' : 'Windows'
      if (/Linux/i.test(ua)) return 'Linux'
      return ua.slice(0, 48)
    }

    /** Relative description of a timestamp. */
    function relative(t, at) {
      if (typeof at !== 'number' || !Number.isFinite(at)) return t('never')
      const minutes = Math.floor((Date.now() - at) / 60_000)
      if (minutes < 1) return t('never')
      if (minutes < 60) return t('minutesAgo', { n: minutes })
      const hours = Math.floor(minutes / 60)
      if (hours < 24) return t('hoursAgo', { n: hours })
      return t('daysAgo', { n: Math.floor(hours / 24) })
    }

    /** Small copy button that reports its own success. */
    function CopyButton({ t, text }) {
      const [copied, setCopied] = useState(false)
      const timer = useRef(null)
      useEffect(() => () => { if (timer.current !== null) clearTimeout(timer.current) }, [])
      return h('button', {
        type: 'button',
        className: 'rg-btn',
        onClick: () => {
          const write = navigator.clipboard?.writeText?.(text)
          if (write === undefined) return
          void write.then(() => {
            setCopied(true)
            timer.current = setTimeout(() => { setCopied(false) }, 1600)
          }).catch(() => {})
        },
      }, copied ? t('copied') : t('copy'))
    }

    /** Loopback hosts: \`127.0.0.0/8\` and \`::1\`. */
    const LOOPBACK = /^(?:https?:\/\/)?(?:127\.|\[::1\])/u

    /** Copy key for one probe verdict. */
    const REASON_KEYS = {
      'another-program': 'reasonAnotherProgram',
      'another-gate': 'reasonAnotherGate',
      timeout: 'reasonTimeout',
      reset: 'reasonReset',
      unreachable: 'reasonUnreachable',
    }

    /** The gate card: status, addresses, and the three setup steps. */
    function StatusCard({ t, state, onRetry }) {
      const status = state?.status ?? {}
      const tone = status.listening ? 'on' : status.error ? 'error' : 'idle'
      const label = status.listening ? t('statusOn') : status.error ? t('statusError') : t('statusOff')
      // An address that answers with something else is worse than one that is
      // simply down: the phone gets a stranger's page and the panel looks fine.
      const conflicts = status.addresses?.unreachable ?? []
      return h('section', { className: 'rg-card', 'aria-labelledby': 'rg-status-title' },
        h('div', { className: 'rg-card-head' },
          h('h2', { className: 'rg-card-title', id: 'rg-status-title' }, t('listenAddress')),
          h('span', { className: 'rg-badge', 'data-tone': tone },
            h('span', { className: 'rg-dot', 'aria-hidden': true }), label),
        ),
        status.error !== undefined
          ? h('p', { className: 'rg-error' }, status.error)
          : null,
        (state?.urls ?? []).length === 0
          ? h('p', { className: 'rg-muted', style: { margin: 0 } }, t('noAddress'))
          : h('div', { className: 'rg-urls' },
            state.urls.map(url => h('div', { className: 'rg-url', key: url },
              h('a', { href: url, target: '_blank', rel: 'noreferrer' }, url),
              // A phone that opens 127.0.0.1 reaches itself, so say which
              // addresses only work on this machine.
              LOOPBACK.test(url) ? h('span', { className: 'rg-tag' }, t('localOnly')) : null,
              h(CopyButton, { t, text: url }),
            )),
          ),
        conflicts.length > 0
          ? h('div', { className: 'rg-warn', role: 'status' },
            h('p', { className: 'rg-warn-title' }, t('addressConflict')),
            h('ul', { className: 'rg-warn-list' },
              conflicts.map(entry => h('li', { key: entry.url },
                h('code', null, entry.url), ' — ',
                t(REASON_KEYS[entry.reason] ?? 'reasonUnreachable'))),
            ),
            h('p', { className: 'rg-small' }, t('addressConflictHint')),
          )
          : null,
        h('p', { className: 'rg-muted' }, t('addressesHint')),
        h('p', { className: 'rg-muted rg-small' }, t('extraHint')),
        h('ol', { className: 'rg-steps' },
          h('li', null, t('setupStep1')),
          h('li', null, t('setupStep2')),
          h('li', null, t('setupStep3')),
        ),
        h('p', { className: 'rg-muted rg-small' }, t('proxyHint')),
        status.error !== undefined && onRetry !== undefined
          ? h('div', { className: 'rg-row' }, h('button', { type: 'button', className: 'rg-btn', onClick: onRetry }, t('retry')))
          : null,
      )
    }

    /** Password form and its state. */
    function PasswordCard({ t, state, mutate }) {
      const [open, setOpen] = useState(false)
      const [password, setPassword] = useState('')
      const [confirm, setConfirm] = useState('')
      const [error, setError] = useState(null)
      const [notice, setNotice] = useState(null)
      const [busy, setBusy] = useState(false)
      const configured = state?.configured === true
      const reset = () => { setPassword(''); setConfirm(''); setError(null) }
      const submit = (event) => {
        event.preventDefault()
        if (password.length < 8) { setError(t('passwordShort', { n: 8 })); return }
        if (password !== confirm) { setError(t('passwordMismatch')); return }
        setBusy(true)
        setError(null)
        void mutate({ action: 'password', password })
          .then((outcome) => {
            if (outcome.ok) {
              setNotice(t('passwordChanged'))
              setOpen(false)
              reset()
            } else setError(outcome.error === 'password-too-short' ? t('passwordShort', { n: 8 }) : t('actionFailed'))
          })
          .finally(() => { setBusy(false) })
      }
      return h('section', { className: 'rg-card', 'aria-labelledby': 'rg-password-title' },
        h('div', { className: 'rg-card-head' },
          h('h2', { className: 'rg-card-title', id: 'rg-password-title' }, t('passwordTitle')),
          h('span', {
            className: 'rg-badge rg-badge-wrap', 'data-tone': configured ? 'on' : 'idle',
            style: { whiteSpace: 'normal', textAlign: 'left' },
          },
          h('span', { className: 'rg-dot', 'aria-hidden': true }),
          configured ? t('passwordSet') : t('passwordUnset')),
        ),
        configured && !open
          ? h('p', { className: 'rg-muted' }, t('passwordRule'))
          : null,
        notice !== null
          ? h('p', { className: 'rg-ok', role: 'status' }, notice)
          : null,
        open
          ? h('form', { className: 'rg-form', onSubmit: submit },
            h('div', { className: 'rg-field' },
              h('label', { className: 'rg-label', htmlFor: 'rg-password' }, t('passwordLabel')),
              h('input', {
                id: 'rg-password', className: 'rg-input', type: 'password', autoComplete: 'new-password',
                placeholder: t('passwordPlaceholder', { n: 8 }), value: password,
                onChange: event => { setPassword(event.target.value); setError(null) },
              }),
            ),
            h('div', { className: 'rg-field' },
              h('label', { className: 'rg-label', htmlFor: 'rg-password-confirm' }, t('passwordConfirm')),
              h('input', {
                id: 'rg-password-confirm', className: 'rg-input', type: 'password', autoComplete: 'new-password',
                value: confirm, onChange: event => { setConfirm(event.target.value); setError(null) },
              }),
            ),
            error !== null ? h('p', { className: 'rg-error', role: 'alert' }, error) : null,
            h('div', { className: 'rg-row' },
              h('button', { className: 'rg-btn rg-btn-primary', type: 'submit', disabled: busy }, busy ? t('saving') : t('setPassword')),
              h('button', {
                className: 'rg-btn', type: 'button', onClick: () => { setOpen(false); reset() },
              }, t('cancel')),
            ),
          )
          : h('div', { className: 'rg-row' },
            h('button', {
              className: 'rg-btn rg-btn-primary', type: 'button', onClick: () => { setOpen(true); setNotice(null) },
            }, configured ? t('changePassword') : t('setPassword')),
          ),
        h('details', { className: 'rg-details' },
          h('summary', null, t('securityTitle')),
          h('p', { style: { margin: '8px 0 0' } }, t('securityNote')),
          h('p', { style: { margin: '6px 0 0' } },
            t('detailRecord'), ': ', h('code', null, state?.recordKey ?? 'dsh-remote-gate/settings')),
        ),
      )
    }

    /** Idle-window control. */
    function IdleCard({ t, state, mutate }) {
      const [days, setDays] = useState(String(state?.idleDays ?? 7))
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState(null)
      const [notice, setNotice] = useState(null)
      useEffect(() => { setDays(String(state?.idleDays ?? 7)) }, [state?.idleDays])
      const save = () => {
        const value = Number(days)
        if (!Number.isFinite(value) || value < 1 || value > 365) { setError(t('idleInvalid')); return }
        setBusy(true)
        setError(null)
        void mutate({ action: 'settings', idleDays: Math.round(value) })
          .then((outcome) => {
            if (outcome.ok) setNotice(t('idleSaved'))
            else setError(t('idleInvalid'))
          })
          .finally(() => { setBusy(false) })
      }
      return h('section', { className: 'rg-card', 'aria-labelledby': 'rg-idle-title' },
        h('h2', { className: 'rg-card-title', id: 'rg-idle-title' }, t('idleTitle')),
        h('p', { className: 'rg-muted' }, t('idleHint')),
        h('div', { className: 'rg-idle' },
          h('label', { className: 'rg-label', htmlFor: 'rg-idle-days', style: { margin: 0 } }, t('idleTitle')),
          h('input', {
            id: 'rg-idle-days', className: 'rg-input', type: 'number', min: 1, max: 365, inputMode: 'numeric',
            value: days, onChange: event => { setDays(event.target.value); setError(null) },
          }),
          h('span', { className: 'rg-muted' }, t('idleUnit')),
          h('button', { className: 'rg-btn', type: 'button', disabled: busy, onClick: save }, busy ? t('saving') : t('idleSave')),
        ),
        error !== null ? h('p', { className: 'rg-error', role: 'alert' }, error) : null,
        notice !== null ? h('p', { className: 'rg-ok', role: 'status' }, notice) : null,
      )
    }

    /** Listening-port control: the fix for a port another program holds. */
    function PortCard({ t, state, mutate }) {
      const limits = state?.limits ?? {}
      const min = limits.minPort ?? 1024
      const max = limits.maxPort ?? 65535
      const current = state?.status?.port
      const [port, setPort] = useState(current === undefined ? '' : String(current))
      const [busy, setBusy] = useState(false)
      const [error, setError] = useState(null)
      const [notice, setNotice] = useState(null)
      useEffect(() => { setPort(current === undefined ? '' : String(current)) }, [current])
      const save = () => {
        const value = Number(port)
        if (!Number.isInteger(value) || value < min || value > max) { setError(t('portInvalid')); return }
        setBusy(true)
        setError(null)
        setNotice(null)
        void mutate({ action: 'settings', bindPort: value })
          .then((outcome) => {
            if (outcome.ok) setNotice(t('portSaved'))
            else setError(outcome.error === 'bind-failed' ? t('portBusy') : t('portInvalid'))
          })
          .finally(() => { setBusy(false) })
      }
      return h('section', { className: 'rg-card', 'aria-labelledby': 'rg-port-title' },
        h('div', { className: 'rg-card-head' },
          h('h2', { className: 'rg-card-title', id: 'rg-port-title' }, t('portTitle')),
          current === undefined
            ? null
            : h('span', { className: 'rg-badge', 'data-tone': 'on' },
              h('span', { className: 'rg-dot', 'aria-hidden': true }),
              `${t('portCurrent')}: ${current}`),
        ),
        h('p', { className: 'rg-muted' }, t('portHint')),
        h('div', { className: 'rg-idle' },
          h('label', { className: 'rg-label', htmlFor: 'rg-port', style: { margin: 0 } }, t('portLabel')),
          h('input', {
            id: 'rg-port', className: 'rg-input', type: 'number', min, max, inputMode: 'numeric',
            value: port, onChange: (event) => { setPort(event.target.value); setError(null); setNotice(null) },
          }),
          h('button', { className: 'rg-btn', type: 'button', disabled: busy, onClick: save },
            busy ? t('saving') : t('portSave')),
        ),
        h('p', { className: 'rg-muted rg-small' }, t('portNote')),
        error !== null ? h('p', { className: 'rg-error', role: 'alert' }, error) : null,
        notice !== null ? h('p', { className: 'rg-ok', role: 'status' }, notice) : null,
      )
    }

    /** Verified devices with revoke actions. */
    function SessionsCard({ t, state, mutate }) {
      const [notice, setNotice] = useState(null)
      const sessions = state?.sessions ?? []
      const revoke = (id) => {
        void mutate({ action: 'revoke', id }).then((outcome) => { if (outcome.ok) setNotice(t('revoked')) })
      }
      const revokeAll = () => {
        void mutate({ action: 'revoke-all' }).then((outcome) => { if (outcome.ok) setNotice(t('revokedAll')) })
      }
      return h('section', { className: 'rg-card', 'aria-labelledby': 'rg-sessions-title' },
        h('div', { className: 'rg-card-head' },
          h('h2', { className: 'rg-card-title', id: 'rg-sessions-title' }, t('sessionsTitle')),
          sessions.length > 0
            ? h('button', { className: 'rg-btn rg-btn-danger', type: 'button', onClick: revokeAll }, t('revokeAll'))
            : null,
        ),
        notice !== null ? h('p', { className: 'rg-ok', role: 'status' }, notice) : null,
        sessions.length === 0
          ? h('p', { className: 'rg-muted', style: { margin: 0 } }, t('sessionsEmpty'))
          : h('div', { className: 'rg-table', role: 'table' },
            h('div', { className: 'rg-tr rg-th', role: 'row' },
              h('span', { role: 'columnheader' }, ''),
              h('span', { role: 'columnheader' }, t('sessionIp')),
              h('span', { className: 'rg-th-optional', role: 'columnheader' }, t('sessionLastSeen')),
              h('span', null, ''),
            ),
            sessions.map(session => h('div', { className: 'rg-tr', role: 'row', key: session.id },
              h('span', { className: 'rg-device', role: 'cell' },
                h('div', { className: 'rg-device-name' }, deviceName(session.userAgent) || t('sessionUnknown')),
                h('div', { className: 'rg-mono' }, new Date(session.createdAt).toLocaleString()),
              ),
              h('span', { className: 'rg-mono', role: 'cell' }, session.ip),
              h('span', { className: 'rg-muted rg-small rg-th-optional', role: 'cell' }, relative(t, session.lastSeenAt)),
              h('span', { role: 'cell' },
                h('button', { className: 'rg-btn rg-btn-danger', type: 'button', onClick: () => { revoke(session.id) } }, t('revoke')),
              ),
            )),
          ),
      )
    }

    /** The Remote access page. */
    function RemoteGatePage(props) {
      const t = useMemo(() => makeT(props.t ?? ((key) => key)), [props.t])
      const [state, setState] = useState(null)
      const [failure, setFailure] = useState(null)
      const mounted = useRef(true)
      useEffect(() => () => { mounted.current = false }, [])

      const load = useCallback(() => {
        setFailure(null)
        return fetch(new URL(`${API}/state`, document.baseURI).href, {
          credentials: 'same-origin',
          headers: { accept: 'application/json' },
          cache: 'no-store',
        })
          .then(async (response) => {
            if (!response.ok) throw new Error(`status ${String(response.status)}`)
            const value = await response.json()
            if (mounted.current) setState(value)
            return value
          })
          .catch((error) => { if (mounted.current) setFailure(error instanceof Error ? error.message : String(error)) })
      }, [])

      useEffect(() => { void load() }, [load])

      // Another device can verify or leave at any time, and its session can
      // expire on its own: refresh when this tab regains focus and every 20s
      // while it is visible.
      useEffect(() => {
        const refresh = () => { if (document.visibilityState !== 'hidden') void load() }
        window.addEventListener('focus', refresh)
        document.addEventListener('visibilitychange', refresh)
        const timer = setInterval(refresh, 20_000)
        return () => {
          window.removeEventListener('focus', refresh)
          document.removeEventListener('visibilitychange', refresh)
          clearInterval(timer)
        }
      }, [load])

      const mutate = useCallback(async (body) => {
        try {
          const response = await fetch(new URL(`${API}/${body.action}`, document.baseURI).href, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify(body),
          })
          const value = await response.json().catch(() => ({}))
          if (!response.ok) {
            if (value.error === 'unauthenticated') return { ok: false, error: 'unauthenticated' }
            return { ok: false, error: typeof value.error === 'string' ? value.error : 'failed' }
          }
          if (mounted.current) setState(value)
          return { ok: true }
        } catch {
          return { ok: false, error: 'failed' }
        }
      }, [])

      const body = failure !== null
        ? h('section', { className: 'rg-card' },
          h('p', { className: 'rg-error', role: 'alert' }, t('unreachable')),
          h('p', { className: 'rg-muted rg-small' }, failure),
          h('button', { className: 'rg-btn', type: 'button', onClick: () => { void load() } }, t('retry')),
        )
        : state === null
          ? h('p', { className: 'rg-muted' }, t('loading'))
          : [
            h(StatusCard, { key: 'status', t, state, onRetry: () => { void load() } }),
            h(PasswordCard, { key: 'password', t, state, mutate }),
            h(IdleCard, { key: 'idle', t, state, mutate }),
            h(PortCard, { key: 'port', t, state, mutate }),
            h(SessionsCard, { key: 'sessions', t, state, mutate }),
          ]

      return h(React.Fragment, null,
        h('style', { key: 'styles' }, STYLES),
        h('div', { className: 'rg-page', 'data-gate-style': STYLE_ID },
          h('div', { className: 'rg-inner' },
            h('header', { className: 'rg-head' },
              h('div', null,
                h('h1', { className: 'rg-title' }, t('title')),
                h('p', { className: 'rg-sub' }, t('subtitle')),
              ),
              state !== null
                ? h('span', { className: 'rg-badge', 'data-tone': state.status?.listening ? 'on' : 'idle' },
                  h('span', { className: 'rg-dot', 'aria-hidden': true }),
                  state.status?.listening ? t('statusOn') : t('statusOff'))
                : null,
            ),
            body,
          ),
        ),
      )
    }

    /** The sidebar glyph: a shield with a keyhole. */
    function GateIcon({ size }) {
      return h('svg', {
        viewBox: '0 0 24 24', width: size, height: size, fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true, focusable: 'false',
      },
        h('path', { d: 'M12 2.6 19 5.6v5.2c0 4.5-3 8.5-7 9.8-4-1.3-7-5.3-7-9.8V5.6l7-3Z' }),
        h('circle', { cx: 12, cy: 9.6, r: 1.45 }),
        h('path', { d: 'M12 11.1v2.6' }),
      )
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'remote-gate: dictionaries')
        const t = ctx.locale.bind(NS)
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 5,
          label: () => t('panel'),
          locale: NS,
        }, GateIcon))
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          locale: NS,
        }, RemoteGatePage))
      },
    }
  },
})
