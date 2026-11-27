/**
 * Browser half of the files workbench.
 *
 * It registers one workbench with the Worktable frame and reads directories
 * through its own Host routes (`/api/nx-files/*`). It is deliberately
 * read-only: no create, rename, delete, upload or edit. A file *browser* that
 * can also write is a different product with a different review.
 *
 * The folder this browser starts in comes from the frame when the workbench has
 * a project folder, and otherwise from the last directory browsed in this
 * browser. Browsing never changes the workbench's folder; adopting the current
 * directory is a separate, explicit button.
 */

window.__ModuleLoader__.load({
  id: 'dsh-nx-files',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useState } = React

    const NS = 'dshNxFiles'
    /** Last directory browsed, per browser. The frame keeps the project folder. */
    const LAST_PATH_KEY = 'dsh.nx-files.lastPath.v1'
    /** Prefix of the routes this bundle's Host half owns. */
    const API = '/api/nx-files'

    const zh = {
      title: '文件',
      panelTitle: '文件',
      description: '只读地浏览本机目录，并把一个目录设为项目文件夹。',
      empty: '这个目录是空的。',
      hidden: '隐藏',
      parent: '上一级',
      refresh: '刷新',
      folder: '目录',
      file: '文件',
      startTitle: '选择一个目录开始',
      startBody: '可以直接输入绝对路径，也可以用宿主的目录选择器。浏览不等于修改项目文件夹。',
      pathPlaceholder: '/absolute/path',
      go: '打开',
      useProject: '使用项目文件夹',
      pick: '选择目录…',
      noPicker: '当前环境没有目录选择器，请直接输入绝对路径。',
      adopt: '设为项目文件夹',
      adopted: '已设为项目文件夹。',
      isProject: '这是项目文件夹',
      preview: '预览',
      closePreview: '关闭预览',
      loading: '正在读取…',
      tooLarge: '文件太大，无法预览。',
      binary: '这不是文本文件，无法预览。',
      notFound: '这个路径打不开，可能已被移动或删除。',
      refused: '这个路径不在允许的范围内。',
      failed: '读取失败。',
      selected: '已选中',
      size: '{size} 字节',
      truncated: '列表过长，只显示前一部分。',
      folderNow: '项目文件夹：{path}',
    }

    const en = {
      title: 'Files',
      panelTitle: 'Files',
      description: 'Browse local directories read-only, and adopt one as the project folder.',
      empty: 'This directory is empty.',
      hidden: 'hidden',
      parent: 'Up one level',
      refresh: 'Refresh',
      folder: 'Folder',
      file: 'File',
      startTitle: 'Choose a directory to start',
      startBody: 'Type an absolute path, or use the Host’s own picker. Browsing never changes the project folder by itself.',
      pathPlaceholder: '/absolute/path',
      go: 'Open',
      useProject: 'Use the project folder',
      pick: 'Choose a directory…',
      noPicker: 'This composition has no directory picker; type an absolute path instead.',
      adopt: 'Make this the project folder',
      adopted: 'Set as the project folder.',
      isProject: 'This is the project folder',
      preview: 'Preview',
      closePreview: 'Close the preview',
      loading: 'Reading…',
      tooLarge: 'That file is too large to preview.',
      binary: 'That is not a text file, so it cannot be previewed.',
      notFound: 'That path cannot be opened; it may have moved or been deleted.',
      refused: 'That path is outside the allowed roots.',
      failed: 'The read failed.',
      selected: 'Selected',
      size: '{size} bytes',
      truncated: 'The listing is long; only the beginning is shown.',
      folderNow: 'Project folder: {path}',
    }

    const STYLES = `
.nxf-root { display: flex; height: 100%; min-height: 0; overflow: hidden; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); font-size: 13.5px; }
.nxf-col { display: flex; flex-direction: column; min-width: 0; min-height: 0; flex: 1 1 320px; }
.nxf-col + .nxf-col { border-left: 1px solid var(--dsw-alias-border-l1); flex: 1 1 380px; }
.nxf-bar { flex: 0 0 auto; display: flex; align-items: center; gap: 6px; padding: 7px 9px; border-bottom: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); flex-wrap: wrap; }
.nxf-path { flex: 1 1 160px; min-width: 0; font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 12px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.nxf-btn { font: inherit; font-size: 12.5px; font-weight: 560; padding: 4px 9px; min-height: 27px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); cursor: pointer; white-space: nowrap; }
.nxf-btn:hover:not([disabled]) { border-color: var(--dsw-alias-brand-primary); }
.nxf-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.nxf-btn[disabled] { opacity: .5; cursor: default; }
.nxf-btn-primary { background: var(--dsw-alias-brand-primary); border-color: transparent; color: var(--dsw-alias-bg-base); }
.nxf-btn-ghost { background: transparent; border-color: transparent; color: var(--dsw-alias-label-secondary); }
.nxf-scroll { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 4px 0; }
.nxf-row { display: flex; align-items: center; gap: 8px; width: 100%; box-sizing: border-box; padding: 5px 10px; border: 0; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.nxf-row:hover { background: var(--dsw-alias-bg-layer-2); }
.nxf-row:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }
.nxf-row[aria-current="true"] { background: var(--dsw-alias-bg-layer-2); }
.nxf-name { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nxf-dot { flex: none; width: 14px; color: var(--dsw-alias-label-secondary); display: inline-grid; place-items: center; }
.nxf-tag { flex: none; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.nxf-preview { margin: 0; padding: 10px 12px; white-space: pre-wrap; overflow-wrap: anywhere; font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 12px; line-height: 1.55; }
.nxf-head { display: flex; align-items: center; gap: 8px; padding: 7px 9px; border-bottom: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }
.nxf-head-name { flex: 1 1 auto; min-width: 0; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nxf-start { display: grid; gap: 10px; padding: 18px; max-width: 620px; margin: 0 auto; }
.nxf-title { margin: 0; font-size: 16px; font-weight: 650; }
.nxf-muted { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12.5px; }
.nxf-error { margin: 0; color: var(--dsw-alias-state-error-primary); font-size: 12.5px; }
.nxf-input { font: inherit; font-size: 13px; flex: 1 1 200px; min-width: 0; box-sizing: border-box; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); padding: 5px 9px; min-height: 30px; font-family: var(--dsw-font-mono, ui-monospace, monospace); }
.nxf-input:focus-visible { outline: none; border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, transparent); }
.nxf-actions { display: flex; gap: 6px; flex-wrap: wrap; }
@media (max-width: 760px) { .nxf-root { flex-direction: column; } .nxf-col + .nxf-col { border-left: 0; border-top: 1px solid var(--dsw-alias-border-l1); } }
`

    /** The last directory this browser browsed, if any. */
    function readLastPath() {
      try {
        const value = localStorage.getItem(LAST_PATH_KEY)
        return typeof value === 'string' ? value : ''
      } catch {
        return ''
      }
    }

    /** Remember the directory, without letting storage failures break browsing. */
    function rememberPath(path) {
      try {
        localStorage.setItem(LAST_PATH_KEY, path)
      } catch {}
    }

    /** Parent of a path on either platform, without `node:path`. */
    function parentOf(path) {
      const trimmed = path.replace(/[\\/]+$/u, '')
      const at = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'))
      if (at <= 0) return trimmed
      const parent = trimmed.slice(0, at)
      // A drive root keeps its separator: C: is a drive, C:\ is the root.
      return /^[a-zA-Z]:$/u.test(parent) ? parent + '\\' : parent
    }

    /** Human-readable failure for one API answer. */
    function failureText(t, code) {
      if (code === 'outside-root') return t('refused')
      if (code === 'not-a-directory' || code === 'not-a-file' || code === 'ENOENT') return t('notFound')
      if (code === 'too-large') return t('tooLarge')
      if (code === 'binary') return t('binary')
      return t('failed')
    }

    /** One API call against this bundle's routes. */
    async function request(route, path) {
      const url = new URL(`${API}/${route}`, document.baseURI)
      url.searchParams.set('path', path)
      const response = await fetch(url.href, { credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json' } })
      let value = {}
      try {
        value = await response.json()
      } catch {}
      if (!response.ok || value.ok !== true) {
        throw Object.assign(new Error(value?.error?.message ?? `HTTP ${String(response.status)}`), {
          code: typeof value?.error?.code === 'string' ? value.error.code : 'failed',
        })
      }
      return value
    }

    /**
     * The business panel.
     *
     * `actions` is the frame's panel API: `folder` and `setFolder` are the
     * workbench's project folder, `pickFolder` asks the Host for a directory,
     * and `sessions` are the conversations this workbench owns.
     */
    function Panel({ workbench, sessionId, actions, t }) {
      const projectFolder = actions?.folder ?? ''
      const [path, setPath] = useState(() => readLastPath() || projectFolder)
      const [listing, setListing] = useState(null)
      const [error, setError] = useState('')
      const [busy, setBusy] = useState(false)
      const [preview, setPreview] = useState(null)
      const [notice, setNotice] = useState('')
      const [draft, setDraft] = useState('')

      const open = useCallback(async next => {
        if (next === '') return
        setBusy(true)
        setError('')
        setPreview(null)
        try {
          const value = await request('list', next)
          setListing(value)
          rememberPath(value.path)
        } catch (failure) {
          setError(failureText(t, failure.code))
        } finally {
          setBusy(false)
        }
      }, [t])

      useEffect(() => {
        if (path !== '') void open(path)
      }, [open, path])

      const readFile = useCallback(async entry => {
        setError('')
        try {
          const value = await request('read', entry.path)
          setPreview({ ...value, name: entry.name })
        } catch (failure) {
          setPreview(null)
          setError(failureText(t, failure.code))
        }
      }, [t])

      const pick = async () => {
        setError('')
        if (typeof actions?.pickFolder !== 'function') {
          setError(t('noPicker'))
          return
        }
        try {
          const picked = await actions.pickFolder()
          if (picked === null || picked === undefined) return
          setPath(picked)
        } catch (failure) {
          setError(failure instanceof Error && failure.message !== '' ? failure.message : t('failed'))
        }
      }

      const adopt = async () => {
        if (path === '' || typeof actions?.setFolder !== 'function') return
        try {
          await actions.setFolder(path)
          setNotice(t('adopted'))
        } catch {
          setError(t('failed'))
        }
      }

      const go = () => {
        const next = draft.trim()
        if (next === '') return
        setDraft('')
        setPath(next)
      }

      if (path === '') {
        return h('div', { className: 'nxf-root' },
          h('style', null, STYLES),
          h('div', { className: 'nxf-start' },
            h('h2', { className: 'nxf-title' }, t('startTitle')),
            h('p', { className: 'nxf-muted' }, t('startBody')),
            projectFolder === ''
              ? null
              : h('div', { className: 'nxf-actions' },
                h('button', { type: 'button', className: 'nxf-btn nxf-btn-primary', onClick: () => setPath(projectFolder) },
                  t('useProject'))),
            h('div', { className: 'nxf-actions' },
              h('input', {
                className: 'nxf-input', value: draft, placeholder: t('pathPlaceholder'), 'aria-label': t('pathPlaceholder'),
                onChange: event => setDraft(event.target.value),
                onKeyDown: event => { if (event.key === 'Enter') go() },
              }),
              h('button', { type: 'button', className: 'nxf-btn', onClick: go }, t('go')),
              h('button', { type: 'button', className: 'nxf-btn', onClick: () => void pick() }, t('pick')),
            ),
            error === '' ? null : h('p', { className: 'nxf-error', role: 'alert' }, error),
          ),
        )
      }

      const current = listing?.path ?? path
      const canAdopt = typeof actions?.setFolder === 'function' && projectFolder !== current
      return h('div', { className: 'nxf-root' },
        h('style', null, STYLES),
        h('div', { className: 'nxf-col' },
          h('div', { className: 'nxf-bar' },
            h('button', {
              type: 'button', className: 'nxf-btn nxf-btn-ghost',
              title: t('parent'), 'aria-label': t('parent'),
              disabled: listing?.parent === null || listing?.parent === undefined,
              onClick: () => setPath(listing?.parent ?? parentOf(current)),
            }, '↑'),
            h('button', { type: 'button', className: 'nxf-btn nxf-btn-ghost', onClick: () => void open(current) }, t('refresh')),
            h('span', { className: 'nxf-path', title: current }, current),
            canAdopt
              ? h('button', { type: 'button', className: 'nxf-btn', onClick: () => void adopt() }, t('adopt'))
              : h('span', { className: 'nxf-tag' }, t('isProject')),
          ),
          error === '' ? null : h('p', { className: 'nxf-error', role: 'alert', style: { padding: '6px 10px' } }, error),
          notice === '' ? null : h('p', { className: 'nxf-muted', role: 'status', style: { padding: '6px 10px' } }, notice),
          h('div', { className: 'nxf-scroll' },
            busy && listing === null ? h('p', { className: 'nxf-muted', style: { padding: '10px' } }, t('loading')) : null,
            listing === null
              ? null
              : listing.entries.length === 0
                ? h('p', { className: 'nxf-muted', style: { padding: '10px' } }, t('empty'))
                : listing.entries.map(entry => h('button', {
                  key: entry.path,
                  type: 'button',
                  className: 'nxf-row',
                  title: entry.path,
                  'aria-current': preview?.path === entry.path ? 'true' : 'false',
                  onClick: () => { if (entry.isDir) setPath(entry.path); else void readFile(entry) },
                },
                  h('span', { className: 'nxf-dot' }, entry.isDir ? '▸' : '·'),
                  h('span', { className: 'nxf-name' }, entry.name),
                  entry.hidden ? h('span', { className: 'nxf-tag' }, t('hidden')) : null,
                )),
            listing?.truncated === true ? h('p', { className: 'nxf-muted', style: { padding: '8px 10px' } }, t('truncated')) : null,
          ),
        ),
        preview === null
          ? null
          : h('div', { className: 'nxf-col' },
            h('div', { className: 'nxf-head' },
              h('span', { className: 'nxf-head-name', title: preview.path }, preview.name),
              h('span', { className: 'nxf-tag' }, t('size', { size: String(preview.size) })),
              h('button', { type: 'button', className: 'nxf-btn nxf-btn-ghost', onClick: () => setPreview(null) }, t('closePreview')),
            ),
            h('div', { className: 'nxf-scroll' }, h('pre', { className: 'nxf-preview' }, preview.text)),
          ),
      )
    }

    return {
      inject: ['workbenches', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-nx-files: dictionaries')
        const t = ctx.locale.bind(NS)
        // Close over the binding so a language change re-renders the panel
        // without re-registering the workbench.
        const Bound = props => Panel({ ...props, t })

        ctx.effect(() => ctx.workbenches.register({
          id: 'dsh-nx-files',
          title: t('title'),
          panelTitle: t('panelTitle'),
          description: t('description'),
          icon: 'folder',
          // The browser brings its own toolbar, so the frame keeps only its
          // header and gives the panel the height.
          frame: 'body',
        }, Bound), 'dsh-nx-files: workbench')
      },
    }
  },
})
