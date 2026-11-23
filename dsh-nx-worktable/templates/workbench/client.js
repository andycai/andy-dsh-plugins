/**
 * Browser half of __WORKBENCH_TITLE__.
 *
 * It registers one business app with the Worktable frame and renders it. The
 * frame decides where it runs — the workbench page or the right Sidebar beside a
 * conversation — and passes the same props either way, so this file never has to
 * know.
 *
 * Read `docs/AUTHORING.md` in dsh-nx-worktable for the contract.
 */

window.__ModuleLoader__.load({
  id: '__WORKBENCH_NAME__',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useMemo, useState } = React

    const NS = '__WORKBENCH_SLUG__'

    const zh = {
      title: '__WORKBENCH_TITLE__',
      panelTitle: '__WORKBENCH_PANEL_TITLE__',
      description: '__WORKBENCH_DESCRIPTION__',
      empty: '还没有内容。',
      addPlaceholder: '写下一条…',
      add: '添加',
      remove: '移除',
      sessions: '相关会话',
      startSession: '新建会话',
      open: '打开',
    }

    const en = {
      title: '__WORKBENCH_TITLE__',
      panelTitle: '__WORKBENCH_PANEL_TITLE__',
      description: '__WORKBENCH_DESCRIPTION__',
      empty: 'Nothing here yet.',
      addPlaceholder: 'Write an item…',
      add: 'Add',
      remove: 'Remove',
      sessions: 'Related conversations',
      startSession: 'New conversation',
      open: 'Open',
    }

    const STYLES = `
.@scope-root { display: flex; flex-direction: column; height: 100%; min-height: 0; overflow: auto; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); }
.@scope-inner { width: 100%; max-width: 900px; margin: 0 auto; padding: 20px clamp(14px, 3vw, 36px) 40px; box-sizing: border-box; display: grid; gap: 14px; }
.@scope-title { margin: 0; font-size: 19px; font-weight: 650; }
.@scope-sub { margin: 0; color: var(--dsw-alias-label-secondary); }
.@scope-card { border: 1px solid var(--dsw-alias-border-l1); border-radius: 13px; background: var(--dsw-alias-bg-layer-1); padding: 14px 16px; display: grid; gap: 10px; }
.@scope-row { display: flex; align-items: center; gap: 8px; padding: 7px 2px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.@scope-row:last-child { border-bottom: 0; }
.@scope-row-main { flex: 1 1 auto; min-width: 0; }
.@scope-btn { font: inherit; font-size: 13px; font-weight: 560; padding: 5px 11px; min-height: 30px; border-radius: 9px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); cursor: pointer; }
.@scope-btn:hover:not([disabled]) { border-color: var(--dsw-alias-brand-primary); }
.@scope-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.@scope-btn-primary { background: var(--dsw-alias-brand-primary); border-color: transparent; color: var(--dsw-alias-bg-base); }
.@scope-input { font: inherit; font-size: 13.5px; flex: 1 1 auto; min-width: 0; box-sizing: border-box; border-radius: 9px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); padding: 6px 10px; min-height: 32px; }
.@scope-input:focus-visible { outline: none; border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, transparent); }
.@scope-muted { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12.5px; }
`

    /**
     * The business panel.
     *
     * `workbench`, `sessionId`, `actions` and `t` come from the frame. Keep the
     * workbench's own state where you can persist it; the frame persists only
     * what it needs (which workbench is added, conversation ownership).
     */
    function Panel({ workbench, sessionId, actions, t }) {
      // Replace this with the workbench's real data model. Kept in component
      // state only so the template runs; a real workbench persists its data.
      const [items, setItems] = useState([])
      const [draft, setDraft] = useState('')

      const sessions = actions?.sessions ?? []
      const scoped = useMemo(() => STYLES.replaceAll('@scope', 'wb'), [])

      const add = () => {
        const text = draft.trim()
        if (text === '') return
        setItems(current => [...current, { id: `${String(Date.now())}`, text }])
        setDraft('')
      }

      return h('div', { className: 'wb-root' },
        h('style', null, scoped),
        h('div', { className: 'wb-inner' },
          h('header', null,
            h('h2', { className: 'wb-title' }, workbench?.panelTitle ?? t('panelTitle')),
            h('p', { className: 'wb-sub' }, workbench?.description ?? t('description')),
          ),
          h('section', { className: 'wb-card' },
            h('div', { className: 'wb-row' },
              h('input', {
                className: 'wb-input',
                value: draft,
                placeholder: t('addPlaceholder'),
                onChange: event => setDraft(event.target.value),
                onKeyDown: event => { if (event.key === 'Enter') add() },
              }),
              h('button', { type: 'button', className: 'wb-btn wb-btn-primary', onClick: add }, t('add')),
            ),
            items.length === 0
              ? h('p', { className: 'wb-muted' }, t('empty'))
              : items.map(item => h('div', { className: 'wb-row', key: item.id },
                h('span', { className: 'wb-row-main' }, item.text),
                h('button', {
                  type: 'button', className: 'wb-btn',
                  'aria-label': `${t('remove')} ${item.text}`,
                  onClick: () => setItems(current => current.filter(candidate => candidate.id !== item.id)),
                }, t('remove')),
              )),
          ),
          h('section', { className: 'wb-card' },
            h('div', { className: 'wb-row' },
              h('strong', null, t('sessions')),
              actions?.startSession === undefined
                ? null
                : h('button', {
                  type: 'button', className: 'wb-btn',
                  onClick: () => void actions.startSession(),
                }, t('startSession')),
            ),
            sessions.length === 0
              ? h('p', { className: 'wb-muted' }, t('empty'))
              : sessions.map(id => h('div', { className: 'wb-row', key: id },
                h('span', { className: 'wb-row-main' }, id),
                h('button', {
                  type: 'button', className: 'wb-btn',
                  onClick: () => actions?.openSession?.(id),
                }, t('open')),
              )),
            sessionId === undefined
              ? null
              : h('p', { className: 'wb-muted' }, `docked beside ${sessionId}`),
          ),
        ),
      )
    }

    return {
      inject: ['workbenches', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), '__WORKBENCH_SLUG__: dictionaries')
        const t = ctx.locale.bind(NS)
        // Close over the binding so the panel follows a language change without
        // re-registering the workbench.
        const Bound = props => Panel({ ...props, t })

        ctx.effect(() => ctx.workbenches.register({
          id: '__WORKBENCH_NAME__',
          title: t('title'),
          panelTitle: t('panelTitle'),
          description: t('description'),
          icon: 'grid',
          // 'card': the frame keeps its header, a card around the panel and the
          //   conversation list. Right for a panel that is part of a page.
          // 'body': the panel fills everything under the frame's header.
          // 'none': the panel owns the whole body, rail included, and the frame
          //   leaves one control to bring its navigation back.
          frame: 'card',
        }, Bound), '__WORKBENCH_SLUG__: workbench')
      },
    }
  },
})
