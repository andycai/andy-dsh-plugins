/**
 * Browser half of the renovation workbench.
 *
 * It is a *workbench plugin* for the Worktable frame: it registers one business
 * app through `ctx.workbenches.register` and renders the vendored renovation
 * page. Nothing here knows how the frame lays it out, and the frame knows
 * nothing about renovation — that separation is the whole point of the model.
 *
 * The page is fetched from this plugin's own Host route and rendered with
 * `srcDoc` into a sandboxed frame. The frame keeps `allow-same-origin` so the
 * page's localStorage works (an opaque origin would throw), which also means
 * the page shares this origin; it is vendored MIT code kept unchanged, and the
 * notice beside it records exactly what was and was not modified.
 */

window.__ModuleLoader__.load({
  id: 'dsh-nx-worktable-reno',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useEffect, useState } = React

    const NS = 'nxWorktableReno'
    const WORKBENCH_ID = 'dsh-nx-worktable-reno'
    const PAGE = '_nx-worktable-reno/workbench.html'

    const zh = {
      title: '装修工作台',
      panelTitle: '装修规划',
      description: '施工进度、待办、预算明细与灵感墙集中在一个界面里；需要讨论方案时，在右侧会话旁打开。',
      audience: '自住装修业主',
      requirements: '数据保存在这台设备的浏览器里，不上传。',
      loading: '正在载入装修工作台…',
      loadFailed: '装修工作台页面没有载入成功。',
      retry: '重试',
      hint: '数据保存在本机浏览器；整理资料或换设备前，请用页面里的「数据备份」导出。',
    }

    const en = {
      title: 'Renovation workbench',
      panelTitle: 'Renovation plan',
      description: 'Construction progress, tasks, budget detail and an inspiration wall in one place; open it beside a conversation when you want to discuss a plan.',
      audience: 'Homeowners renovating their own home',
      requirements: 'Data stays in this device’s browser storage and is never uploaded.',
      loading: 'Loading the renovation workbench…',
      loadFailed: 'The renovation workbench page did not load.',
      retry: 'Retry',
      hint: 'Data lives in this browser. Before switching devices, export it from the page’s own backup section.',
    }

    /** The page is fetched once per page load and shared by every mount. */
    let cached = null
    function loadPage() {
      if (cached === null) {
        cached = fetch(new URL(PAGE, document.baseURI).href, {
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { accept: 'text/html' },
        }).then((response) => {
          if (!response.ok) throw new Error(`HTTP ${String(response.status)}`)
          return response.text()
        }).catch((error) => {
          // Let the next mount try again rather than caching a failure forever.
          cached = null
          throw error
        })
      }
      return cached
    }

    const STYLES = `
.nxr-root { display: flex; flex-direction: column; height: 100%; min-height: 0; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); }
.nxr-frame { flex: 1 1 auto; min-height: 0; width: 100%; border: 0; display: block; background: var(--dsw-alias-bg-base); }
.nxr-center { flex: 1 1 auto; display: grid; place-items: center; padding: 24px; text-align: center; }
.nxr-card { display: grid; gap: 10px; justify-items: center; max-width: 460px; }
.nxr-title { margin: 0; font-size: 15.5px; font-weight: 620; }
.nxr-muted { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 1.6; }
.nxr-error { margin: 0; color: var(--dsw-alias-state-error-primary); font-size: 13px; }
.nxr-btn { font: inherit; font-size: 13px; font-weight: 560; padding: 6px 12px; min-height: 32px; border-radius: 9px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); cursor: pointer; }
.nxr-btn:hover { border-color: var(--dsw-alias-brand-primary); }
.nxr-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.nxr-hint { flex: 0 0 auto; margin: 0; padding: 7px 12px; border-top: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary); font-size: 12px; line-height: 1.5; }
`

    /** A renovation glyph: a house outline with a paint roller's stripe. */
    function Icon({ size = 18 }) {
      return h('svg', {
        viewBox: '0 0 32 32', width: size, height: size, fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.9, strokeLinejoin: 'round', strokeLinecap: 'round',
        'aria-hidden': true, focusable: 'false',
      },
        h('path', { d: 'M5 15.4 16 5.6l11 9.8' }),
        h('path', { d: 'M7.6 14.2v11.4a.9.9 0 0 0 .9.9h15a.9.9 0 0 0 .9-.9V14.2' }),
        h('path', { d: 'M13 26.3v-6.1h6v6.1' }),
      )
    }

    /**
     * The business panel. It takes the frame's standard inputs and uses only
     * what it needs; the frame decides whether this runs as a full page or in
     * the docked seat.
     */
    function RenovationPanel({ workbench, t }) {
      const [html, setHtml] = useState(null)
      const [failure, setFailure] = useState(null)
      const [attempt, setAttempt] = useState(0)

      useEffect(() => {
        let live = true
        setFailure(null)
        loadPage().then((value) => {
          if (live) setHtml(value)
        }).catch((error) => {
          if (live) setFailure(error instanceof Error ? error.message : String(error))
        })
        return () => { live = false }
      }, [attempt])

      if (failure !== null) {
        return h('div', { className: 'nxr-root' },
          h('style', null, STYLES),
          h('div', { className: 'nxr-center' },
            h('div', { className: 'nxr-card' },
              h('p', { className: 'nxr-title' }, workbench?.panelTitle ?? t('panelTitle')),
              h('p', { className: 'nxr-error', role: 'alert' }, t('loadFailed')),
              h('p', { className: 'nxr-muted' }, failure),
              h('button', {
                type: 'button', className: 'nxr-btn',
                onClick: () => setAttempt(value => value + 1),
              }, t('retry')),
            ),
          ),
        )
      }

      if (html === null) {
        return h('div', { className: 'nxr-root' },
          h('style', null, STYLES),
          h('div', { className: 'nxr-center' },
            h('p', { className: 'nxr-muted', role: 'status' }, t('loading')),
          ),
        )
      }

      return h('div', { className: 'nxr-root' },
        h('style', null, STYLES),
        h('iframe', {
          className: 'nxr-frame',
          title: workbench?.panelTitle ?? t('panelTitle'),
          srcDoc: html,
          // allow-same-origin is required: without it the page gets an opaque
          // origin and its localStorage access throws. Downloads and modals are
          // what the page's own CSV/JSON export and confirmations use.
          sandbox: 'allow-scripts allow-same-origin allow-downloads allow-modals allow-popups',
          referrerPolicy: 'no-referrer',
        }),
        h('p', { className: 'nxr-hint' }, t('hint')),
      )
    }

    return {
      inject: ['workbenches', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'nx-worktable-reno: dictionaries')
        const t = ctx.locale.bind(NS)

        // The panel closes over this binding, so the workbench copy follows the
        // active locale without re-registering.
        const Panel = props => RenovationPanel({ ...props, t })

        ctx.effect(() => ctx.workbenches.register({
          id: WORKBENCH_ID,
          title: t('title'),
          panelTitle: t('panelTitle'),
          description: t('description'),
          audience: t('audience'),
          requirements: t('requirements'),
          icon: Icon,
          customFrame: true,
          layout: { businessSide: 'right', businessWidth: 0.36 },
        }, Panel), 'nx-worktable-reno: workbench')
      },
    }
  },
})
