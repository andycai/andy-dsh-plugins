/**
 * Browser half of the Worktable bundle.
 *
 * This follows DSH Desktop's workbench model rather than inventing a second
 * one:
 *
 * - A **workbench is a business app registered by a plugin**, not a record the
 *   user creates. A plugin calls `ctx.workbenches.register(descriptor, Panel)`
 *   and the Worktable frame hosts that panel — full page, or docked beside the
 *   native conversation.
 * - **Session ownership is a one-time claim.** A conversation that belongs to a
 *   workbench keeps that owner; the Host refuses to adopt or rebind an ordinary
 *   conversation.
 * - **Per-workbench state the plugins cannot derive** (added, pinned, favorites,
 *   active, recent session, notes, hidden workspaces) is persisted by the Host.
 *
 * Two surfaces stand in for Desktop's two layouts, because the Web GUI has no
 * `desktop.workbench.frame`:
 *
 *   1. the main panel — business full page, usable with no conversation;
 *   2. a dockable right-Sidebar tab — business panel beside the native
 *      conversation, the structural counterpart of the standard split.
 *
 * The sidebar's session list cannot be filtered from a plugin here, so
 * ownership shows as a row mark and in each workbench's own conversation list;
 * no session is ever hidden from the Host's list.
 */

window.__ModuleLoader__.load({
  id: 'dsh-nx-worktable',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    // react-dom is part of the browser module baseline, so a dialog can be
    // portalled to `document.body` and escape a transformed Host ancestor.
    let createPortal = null
    try {
      const reactDom = require('react-dom')
      if (typeof reactDom?.createPortal === 'function') createPortal = reactDom.createPortal
    } catch {}

    const NS = 'nxWorktable'
    const PANEL_ID = 'nx-worktable'
    const TAB_ID = 'nx-worktable'
    const TAB_KIND = 'nx-worktable.workbench'
    const API = '_nx-worktable/api'

    /** Copy for both baseline locales. */
    const zh = {
      panel: '工作台',
      title: '工作台',
      subtitle: '业务界面可以和原生对话并存；没有会话时业务功能照样可用。',
      loading: '正在读取工作台…',
      loadFailed: '无法读取工作台状态。',
      retry: '重试',
      cancel: '取消',
      emptyTitle: '还没有可用的工作台',
      emptyBody: '工作台由插件注册：安装一个工作台插件后，它会出现在这里。它不是用户手动创建的记录。',
      emptyHint: '当前没有插件注册工作台，所以这里是空的。',
      noneAddedTitle: '尚未添加工作台',
      noneAddedBody: '已注册的工作台：{names}。添加到侧栏后才能在会话旁打开。',
      add: '添加',
      remove: '从侧栏移除',
      removeTitle: '移除工作台「{title}」？',
      removeBody: '它会从侧栏消失；它的会话归属、笔记和隐藏设置都会保留，重新添加即可恢复。',
      pin: '置顶',
      unpin: '取消置顶',
      pinned: '已置顶',
      favorite: '收藏',
      unfavorite: '取消收藏',
      openPage: '整页打开',
      openDock: '在会话旁打开',
      openDockHint: '在右侧面板打开，左侧保持原生会话——这是 Web 端对应标准分栏的方式。',
      dockNeedsSession: '需要先打开或新建一个会话，右侧面板才有归属的会话。',
      switcher: '切换工作台',
      sessions: '工作台会话',
      sessionsEmpty: '这个工作台还没有会话。会话一旦归属某个工作台，就不会被改到别处。',
      sessionsUnfiltered: '插件无法筛选侧栏会话列表，所以归属只在这里和会话行标记上体现。',
      open: '打开',
      lastOpened: '最近打开',
      startSession: '新建会话',
      pickCancelled: '未选择文件夹，没有创建任何内容。',
      noWorkspace: '当前运行环境没有提供工作区服务，暂时不能从工作台新建会话。',
      minutesAgo: '{n} 分钟前',
      hoursAgo: '{n} 小时前',
      daysAgo: '{n} 天前',
      justNow: '刚刚',
      errInvalidField: '输入的内容不完整或不合法，请检查后重试。',
      errNotFound: '这一项不存在，可能已在别处移除。',
      errNotAdded: '这个工作台还没有添加。',
      errOwnership: '这个会话已经属于另一个工作台，归属不可更改。',
      errNetwork: '无法连接 DSH，请检查后重试。',
      errGeneric: '操作未完成，请重试。',
      sessionMark: '属于工作台',
      ownedBy: '属于工作台「{title}」',
      panelFailed: '「{title}」没有渲染成功',
      panelFailedBody: '业务面板抛出了错误，已隔离，框架的其他部分仍可用。修复插件后点重试，或先移除这个工作台。',
      viewWorkspaces: '我的工作台',
      backToFrame: '显示工作台导航',
      hideFrameChrome: '隐藏工作台导航',
      addedLabel: '已添加',
      enabledLabel: '已启用',
      viewMarket: '市场',
      viewInstalled: '已安装',
      marketTitle: '工作台市场',
      marketEmpty: '这个版本没有内置任何工作台条目，也可以添加目录地址来列出已发布的工作台。',
      marketEmptyHint: '最快的办法是生成一个：模板已经包含可运行的工作台骨架。',
      marketUnavailable: '当前环境没有插件管理器，无法从这里安装工作台。',
      marketInstalled: '已安装 v{version}',
      marketInstall: '安装',
      marketInstalling: '正在安装…',
      marketUpdate: '更新到 v{version}',
      marketUpdating: '正在更新…',
      marketRemove: '卸载',
      marketRemoving: '正在卸载…',
      marketAddToSidebar: '添加到侧栏',
      marketWebNative: 'Web 版',
      marketLocal: '本机目录',
      marketRegistry: '软件包',
      marketVersion: 'v{version}',
      marketNeedRestart: '安装完成，需要重启 Harness 才生效。',
      marketApplied: '已安装并启用。',
      marketFailed: '安装没有完成。',
      marketRemoved: '已卸载；它的笔记、会话归属与设置仍保留。',
      marketRemoveTitle: '卸载工作台「{title}」？',
      marketRemoveBody: '会从 profile 移除这个包。工作台自己的数据留在浏览器里，框架记录的笔记与会话归属也保留。',
      marketBuildApprovals: '以下组件需要运行安装脚本：',
      marketBuildApprove: '允许并继续',
      installedTitle: '已安装的工作台',
      installedEmpty: '还没有安装任何工作台。去市场看看。',
      installedGoMarket: '去市场',
      authorTitle: '做一个工作台',
      authorBody: '生成一个可运行的工作台包，然后在本地安装试用；满意后再上架。整个过程不会上传任何代码。',
      authorGuide: '阅读开发规范',
      authorGuideHide: '收起规范',
      authorGuideLoading: '正在读取规范…',
      authorNew: '新建工作台包',
      authorName: '包名',
      authorNameHint: '小写字母与连字符，例如 my-workbench',
      authorTitleField: '名称',
      authorDescField: '说明（可选）',
      authorPickDir: '选择保存位置…',
      authorCreate: '生成包',
      authorCreating: '正在生成…',
      authorCreated: '已生成到 {dir}，下一步可在本地安装。',
      authorInstall: '安装这个目录',
      authorInstalling: '正在安装…',
      authorInstalled: '已安装并启用。回到「我的工作台」添加它。',
      authorNeedDir: '请先选择保存位置。',
      authorPickCancelled: '未选择位置，没有生成任何文件。',
      authorExists: '该位置已经存在文件，请换一个空目录或新文件夹。',
      authorNotWorkbench: '这个目录不是工作台包（缺少 package.json 里的 dsh.bundle.patch）。',
      checkTitle: '体检',
      checkRun: '检查这个目录',
      checking: '正在检查…',
      checkPass: '没有发现问题。',
      checkFail: '{n} 个错误需要修',
      checkWarn: '{n} 条提醒',
      checkError: '错误',
      checkWarning: '提醒',
      installUnknown: '暂时无法确认安装结果，请刷新后查看已安装列表。',
      diagnosticsTitle: '{n} 个工作台有问题',
      diagnosticsBody: '注册或渲染失败的工作台不会出现在侧栏切换里。把下面的原因交给开发助手即可定位。',
      diagnosticsHide: '收起',
      diagnosticsShow: '查看详情',
      stageRegister: '注册',
      stageRender: '渲染',
      bundleInstalled: '已安装 v{version}',
      bundleMissing: '包未安装',
      bundleNotLoaded: '包已安装，但加载失败',
      bundleUnknown: '无法读取安装信息',
      refreshFacts: '刷新安装信息',
    }

    const en = {
      panel: 'Worktable',
      title: 'Worktable',
      subtitle: 'Business panels sit beside the native conversation, and the business side works without one.',
      loading: 'Loading worktables…',
      loadFailed: 'Could not read the worktable state.',
      retry: 'Retry',
      cancel: 'Cancel',
      emptyTitle: 'No workbench available',
      emptyBody: 'A workbench is registered by a plugin: install a workbench plugin and it appears here. It is not a record you create by hand.',
      emptyHint: 'No plugin has registered a workbench yet, so this list is empty.',
      noneAddedTitle: 'No workbench added yet',
      noneAddedBody: 'Registered workbenches: {names}. Add one to open it beside a conversation.',
      add: 'Add',
      remove: 'Remove from sidebar',
      removeTitle: 'Remove the workbench “{title}”?',
      removeBody: 'It leaves the sidebar; its session ownership, notes and hidden settings are kept, so adding it again restores them.',
      pin: 'Pin',
      unpin: 'Unpin',
      pinned: 'Pinned',
      favorite: 'Favorite',
      unfavorite: 'Unfavorite',
      openPage: 'Open full page',
      openDock: 'Open beside conversation',
      openDockHint: 'Opens in the right panel and leaves the native conversation in place — the Web counterpart of the standard split.',
      dockNeedsSession: 'Open or start a conversation first; the right panel docks beside one.',
      switcher: 'Switch workbench',
      sessions: 'Workbench conversations',
      sessionsEmpty: 'No conversation yet. Once a conversation belongs to a workbench it is never moved to another.',
      sessionsUnfiltered: 'A plugin cannot filter the sidebar list here, so ownership shows in this list and on the conversation row.',
      open: 'Open',
      lastOpened: 'Last opened',
      startSession: 'New conversation',
      pickCancelled: 'No folder was chosen, so nothing was created.',
      noWorkspace: 'This runtime provides no workspace service, so a conversation cannot be started here.',
      minutesAgo: '{n} min ago',
      hoursAgo: '{n} h ago',
      daysAgo: '{n} d ago',
      justNow: 'just now',
      errInvalidField: 'The input is incomplete or not valid. Please check it and try again.',
      errNotFound: 'That item does not exist; it may have been removed elsewhere.',
      errNotAdded: 'This workbench has not been added.',
      errOwnership: 'This conversation already belongs to another workbench; ownership cannot change.',
      errNetwork: 'Could not reach DSH. Please check the connection and try again.',
      errGeneric: 'That did not finish. Please try again.',
      sessionMark: 'In a workbench',
      ownedBy: 'In the workbench “{title}”',
      panelFailed: '“{title}” did not render',
      panelFailedBody: 'The business panel threw, so it was isolated; the rest of the frame still works. Fix the plugin and retry, or remove this workbench.',
      viewWorkspaces: 'My workbenches',
      backToFrame: 'Show the workbench navigation',
      hideFrameChrome: 'Hide the workbench navigation',
      addedLabel: 'Added',
      enabledLabel: 'Enabled',
      viewMarket: 'Market',
      viewInstalled: 'Installed',
      marketTitle: 'Workbench market',
      marketEmpty: 'This build ships no workbench entries. A catalog URL can list published ones.',
      marketEmptyHint: 'The quickest way is to generate one: the template is a runnable skeleton.',
      marketUnavailable: 'This environment has no plugin manager, so nothing can be installed from here.',
      marketInstalled: 'Installed v{version}',
      marketInstall: 'Install',
      marketInstalling: 'Installing…',
      marketUpdate: 'Update to v{version}',
      marketUpdating: 'Updating…',
      marketRemove: 'Uninstall',
      marketRemoving: 'Uninstalling…',
      marketAddToSidebar: 'Add to sidebar',
      marketWebNative: 'Web',
      marketLocal: 'Local folder',
      marketRegistry: 'Package',
      marketVersion: 'v{version}',
      marketNeedRestart: 'Installed. Restart Harness to apply it.',
      marketApplied: 'Installed and enabled.',
      marketFailed: 'The installation did not finish.',
      marketRemoved: 'Uninstalled; its notes, conversation ownership and settings are kept.',
      marketRemoveTitle: 'Uninstall the workbench “{title}”?',
      marketRemoveBody: 'This removes the package from the profile. The workbench’s own data stays in this browser, and the frame keeps its notes and conversation ownership.',
      marketBuildApprovals: 'These packages need to run install scripts:',
      marketBuildApprove: 'Allow and continue',
      installedTitle: 'Installed workbenches',
      installedEmpty: 'No workbench is installed yet. Visit the market.',
      installedGoMarket: 'Go to the market',
      authorTitle: 'Make a workbench',
      authorBody: 'Generate a runnable workbench package, install it locally to try it, and publish it once you are happy. Nothing is uploaded.',
      authorGuide: 'Read the authoring guide',
      authorGuideHide: 'Hide the guide',
      authorGuideLoading: 'Loading the guide…',
      authorNew: 'New workbench package',
      authorName: 'Package name',
      authorNameHint: 'Lowercase letters and hyphens, such as my-workbench',
      authorTitleField: 'Title',
      authorDescField: 'Description (optional)',
      authorPickDir: 'Choose where to save…',
      authorCreate: 'Generate package',
      authorCreating: 'Generating…',
      authorCreated: 'Created in {dir}. You can install it locally next.',
      authorInstall: 'Install this folder',
      authorInstalling: 'Installing…',
      authorInstalled: 'Installed and enabled. Add it from My workbenches.',
      authorNeedDir: 'Choose where to save it first.',
      authorPickCancelled: 'No location was chosen, so nothing was created.',
      authorExists: 'That location already has files. Choose an empty folder or a new one.',
      authorNotWorkbench: 'That folder is not a workbench package: its package.json has no dsh.bundle.patch.',
      checkTitle: 'Check',
      checkRun: 'Check this folder',
      checking: 'Checking…',
      checkPass: 'No problems found.',
      checkFail: '{n} error(s) to fix',
      checkWarn: '{n} warning(s)',
      checkError: 'Error',
      checkWarning: 'Warning',
      installUnknown: 'The installation result is unconfirmed. Refresh and check Installed.',
      diagnosticsTitle: '{n} workbench problem(s)',
      diagnosticsBody: 'A workbench that failed to register or render is missing from the sidebar switcher. Hand the reasons below to your development assistant.',
      diagnosticsHide: 'Hide',
      diagnosticsShow: 'Show details',
      stageRegister: 'Registration',
      stageRender: 'Rendering',
      bundleInstalled: 'Installed v{version}',
      bundleMissing: 'Package not installed',
      bundleNotLoaded: 'Package installed, but its layer failed to load',
      bundleUnknown: 'Installation facts unavailable',
      refreshFacts: 'Refresh installation facts',
    }

    /* ---- the plugin's stylesheet --------------------------------------- */

    /** Identifies this plugin's sheet in `document.head`. */
    const STYLE_ID = 'nx-worktable: styles'

    /** Live mounts that need the sheet; it leaves with the last one. */
    let styleUsers = 0

    /**
     * Install the stylesheet in `document.head`, once.
     *
     * Every surface used to render its own `<style>` child: three copies of the
     * same 9 KB sheet, a full style recalculation whenever the page changed
     * views, and — for the session row mark — no styles at all unless the page
     * happened to be open. One sheet in the head fixes all three: it is there
     * whichever surface mounts first, and it never moves.
     */
    function installStyles() {
      if (typeof document === 'undefined') return () => {}
      styleUsers += 1
      let element = document.querySelector(`style[data-nxw="${STYLE_ID}"]`)
      if (element === null) {
        element = document.createElement('style')
        element.setAttribute('data-nxw', STYLE_ID)
        element.textContent = STYLES
        document.head.appendChild(element)
      }
      let released = false
      return () => {
        if (released) return
        released = true
        styleUsers -= 1
        if (styleUsers <= 0) {
          element.remove()
          styleUsers = 0
        }
      }
    }

    /** Keep the stylesheet installed for this component's lifetime. */
    function useFrameStyles() {
      useEffect(() => installStyles(), [])
    }

    /**
     * How much of the page a workbench's panel gets.
     *
     * - `card` (default): the frame keeps its title header, a card around the
     *   panel and the conversation list below it. Right for a panel that is a
     *   piece of a bigger page.
     * - `body`: the panel fills everything under the frame's header. No card,
     *   no conversation list unless the user asks for it.
     * - `none`: the panel owns the entire body, including where the rail would
     *   be. One floating control stays on screen, because navigation must never
     *   be unreachable — a rule this frame has already broken once.
     */
    const FRAMES = ['card', 'body', 'none']

    /**
     * Resolve a descriptor's frame, honouring the boolean this API shipped with.
     * @param {object} descriptor - the workbench descriptor.
     * @returns {'card' | 'body' | 'none'} the frame.
     */
    function frameOf(descriptor) {
      if (descriptor.frame !== undefined) return descriptor.frame
      // `customFrame: true` meant "own the body" before the frame had a name.
      return descriptor.customFrame === true ? 'body' : 'card'
    }

    /** Glyphs a descriptor may name by string; a provider may also pass a component. */
    const GLYPHS = {
      grid: [
        ['rect', { x: 5.5, y: 5.5, width: 9, height: 9, rx: 2 }],
        ['rect', { x: 17.5, y: 5.5, width: 9, height: 9, rx: 2 }],
        ['rect', { x: 5.5, y: 17.5, width: 9, height: 9, rx: 2 }],
        ['rect', { x: 17.5, y: 17.5, width: 9, height: 9, rx: 2 }],
      ],
      layers: [
        ['path', { d: 'M16 6.5 26.5 12 16 17.5 5.5 12 16 6.5Z' }],
        ['path', { d: 'M6.6 17.2 16 22 25.4 17.2' }],
        ['path', { d: 'M6.6 22.2 16 27 25.4 22.2' }],
      ],
      folder: [
        ['path', { d: 'M5.5 11.5a2.5 2.5 0 0 1 2.5-2.5h5l2.4 2.6H28a2.5 2.5 0 0 1 2.5 2.5v9.4a2.5 2.5 0 0 1-2.5 2.5H8a2.5 2.5 0 0 1-2.5-2.5V11.5Z' }],
      ],
      spark: [['path', { d: 'M16 5.6 18.9 13 26.4 16 18.9 19 16 26.4 13.1 19 5.6 16 13.1 13 16 5.6Z' }]],
      book: [
        ['path', { d: 'M8 7.4h8.1a3 3 0 0 1 3 3v18.2a2.6 2.6 0 0 0-2.6-2.6H8V7.4Z' }],
        ['path', { d: 'M28 7.4h-5.9a3 3 0 0 0-3 3v18.2a2.6 2.6 0 0 1 2.6-2.6H28V7.4Z' }],
      ],
      compass: [
        ['circle', { cx: 16, cy: 16, r: 10.6 }],
        ['path', { d: 'm20.6 11.4-2.3 6.4-6.4 2.3 2.3-6.4 6.4-2.3Z' }],
      ],
    }

    /** Draw one workbench glyph. */
    function Glyph({ name, size = 16, strokeWidth = 1.9 }) {
      const shapes = GLYPHS[name] ?? GLYPHS.grid
      return h('svg', {
        viewBox: '0 0 32 32', width: size, height: size, fill: 'none',
        stroke: 'currentColor', strokeWidth, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true, focusable: 'false',
      }, shapes.map(([tag, attributes], index) => h(tag, { key: index, ...attributes })))
    }

    /** Draw a descriptor's icon, which may be a glyph name or a component. */
    function WorkbenchIcon({ icon, size }) {
      return typeof icon === 'function' ? h(icon, { size }) : h(Glyph, { name: icon, size })
    }

    const STYLES = `
.nxw-root { display: flex; height: 100%; min-height: 0; overflow: hidden; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); font-size: 14px; line-height: 1.55; }
.nxw-rail { flex: 0 0 clamp(186px, 24%, 248px); min-width: 0; display: flex; flex-direction: column; border-right: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }
.nxw-rail-head { padding: 16px 14px 8px; display: grid; gap: 4px; }
.nxw-rail-title { margin: 0; font-size: 13px; font-weight: 650; letter-spacing: .04em; text-transform: uppercase; color: var(--dsw-alias-label-secondary); }
.nxw-rail-sub { margin: 0; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.nxw-rail-list { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 2px 8px 8px; display: grid; gap: 2px; align-content: start; }
.nxw-rail-foot { padding: 8px 10px 14px; display: grid; gap: 6px; border-top: 1px solid var(--dsw-alias-border-l1); }
.nxw-item { display: flex; align-items: center; gap: 9px; width: 100%; padding: 7px 9px; border-radius: 9px; border: 1px solid transparent; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; min-width: 0; }
.nxw-item:hover { background: var(--dsw-alias-bg-layer-2); }
.nxw-item:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.nxw-item[aria-current="true"] { background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l2); }
.nxw-item-glyph { flex: none; display: grid; place-items: center; width: 22px; height: 22px; border-radius: 6px; color: var(--dsw-alias-brand-primary); }
.nxw-item-body { min-width: 0; flex: 1 1 auto; display: grid; }
.nxw-item-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 560; }
.nxw-item-meta { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.nxw-pin { flex: none; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.nxw-main { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; overflow: hidden; }
.nxw-sk { flex: 1 1 auto; min-height: 0; display: grid; gap: 12px; align-content: start; padding: 20px clamp(14px, 3vw, 36px); }
.nxw-sk-bar { display: block; border-radius: 6px; background: var(--dsw-alias-bg-layer-2); animation: nxw-sk-pulse 1.6s ease-in-out infinite; }
.nxw-sk-card { display: grid; gap: 9px; padding: 16px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 13px; background: var(--dsw-alias-bg-layer-1); }
@keyframes nxw-sk-pulse { 0%, 100% { opacity: 1 } 50% { opacity: .45 } }
@media (prefers-reduced-motion: reduce) { .nxw-sk-bar { animation: none } }
.nxw-pane { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
.nxw-pane[hidden] { display: none; }
.nxw-scroll { flex: 1 1 auto; min-height: 0; overflow: auto; }
.nxw-inner { width: 100%; max-width: 980px; margin: 0 auto; padding: 20px clamp(14px, 3vw, 36px) 48px; box-sizing: border-box; display: grid; gap: 16px; }
.nxw-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; flex-wrap: wrap; }
.nxw-head-main { min-width: 0; display: grid; gap: 4px; }
.nxw-head-row { display: flex; align-items: center; gap: 9px; min-width: 0; flex-wrap: wrap; }
.nxw-title { margin: 0; font-size: 21px; font-weight: 650; letter-spacing: -.01em; overflow-wrap: anywhere; }
.nxw-sub { margin: 0; color: var(--dsw-alias-label-secondary); max-width: 64ch; overflow-wrap: anywhere; }
.nxw-meta { display: flex; gap: 12px; flex-wrap: wrap; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.nxw-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.nxw-btn { font: inherit; font-size: 13px; font-weight: 560; padding: 6px 12px; border-radius: 9px; min-height: 32px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); cursor: pointer; white-space: nowrap; display: inline-flex; align-items: center; gap: 6px; }
.nxw-btn:hover:not([disabled]) { border-color: var(--dsw-alias-brand-primary); }
.nxw-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.nxw-btn[disabled] { opacity: .55; cursor: default; }
.nxw-btn-primary { background: var(--dsw-alias-brand-primary); border-color: transparent; color: var(--dsw-alias-bg-base); }
.nxw-btn-danger { color: var(--dsw-alias-state-error-primary); }
.nxw-btn-ghost { background: transparent; border-color: transparent; color: var(--dsw-alias-label-secondary); }
.nxw-btn-ghost:hover:not([disabled]) { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.nxw-banner { border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); padding: 14px 16px; display: grid; gap: 10px; }
.nxw-banner-title { margin: 0; font-size: 14.5px; font-weight: 620; }
.nxw-card { border: 1px solid var(--dsw-alias-border-l1); border-radius: 13px; background: var(--dsw-alias-bg-layer-1); padding: 15px 17px; display: grid; gap: 11px; min-width: 0; }
.nxw-card-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.nxw-card-title { margin: 0; font-size: 14.5px; font-weight: 620; }
.nxw-muted { color: var(--dsw-alias-label-secondary); margin: 0; }
.nxw-small { font-size: 12.5px; }
.nxw-note { padding: 10px 12px; border-radius: 10px; font-size: 12.5px; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); margin: 0; }
.nxw-list { display: grid; gap: 2px; }
.nxw-row { display: flex; align-items: center; gap: 9px; min-width: 0; padding: 8px 4px; border-bottom: 1px solid var(--dsw-alias-border-l1); flex-wrap: wrap; }
.nxw-row:last-child { border-bottom: 0; }
.nxw-row-main { flex: 1 1 150px; min-width: 0; display: grid; gap: 1px; }
.nxw-row-title { font-weight: 560; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nxw-row-meta { font-size: 12px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nxw-chip { flex: none; display: inline-flex; align-items: center; gap: 5px; padding: 1px 8px; border-radius: 999px; font-size: 11.5px; font-weight: 560; border: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-2); white-space: nowrap; }
.nxw-field { display: grid; gap: 5px; min-width: 0; }
.nxw-label { font-size: 12.5px; font-weight: 600; color: var(--dsw-alias-label-secondary); }
.nxw-input, .nxw-select { font: inherit; font-size: 13.5px; width: 100%; box-sizing: border-box; border-radius: 9px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); padding: 7px 10px; min-height: 34px; }
.nxw-input:focus-visible, .nxw-select:focus-visible { outline: none; border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, transparent); }
.nxw-error { color: var(--dsw-alias-state-error-primary); font-size: 12.5px; margin: 0; }
.nxw-dock { position: fixed; inset: 0; z-index: 60; display: grid; place-items: center; padding: 20px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 55%, transparent); }
.nxw-dialog { width: min(440px, 100%); max-height: min(84vh, 700px); overflow: auto; border-radius: 15px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-overlay); padding: 20px; box-shadow: 0 18px 48px color-mix(in srgb, var(--dsw-alias-label-primary) 18%, transparent); display: grid; gap: 13px; }
.nxw-dialog-title { margin: 0; font-size: 16.5px; font-weight: 650; }
.nxw-dialog-actions { display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }
.nxw-center { display: grid; place-items: center; height: 100%; padding: 24px; text-align: center; }
.nxw-center-card { display: grid; gap: 9px; justify-items: center; max-width: 480px; }
.nxw-tabpane { min-height: 0; display: flex; flex-direction: column; overflow: hidden; height: 100%; }
.nxw-tabpane-scroll { flex: 1 1 auto; min-height: 0; overflow: auto; }
.nxw-tabpane-head { display: flex; align-items: flex-end; gap: 8px; padding: 8px 10px; border-bottom: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); flex-wrap: wrap; }
.nxw-tabpane-head .nxw-field { flex: 1 1 140px; }
.nxw-badge { display: inline-grid; place-items: center; color: var(--dsw-alias-label-secondary); }
.nxw-provider-body { min-width: 0; min-height: 0; }
.nxw-provider-body--fill { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; }
.nxw-provider-body--fill > * { flex: 1 1 auto; min-height: 0; }
.nxw-frame-head { flex: 0 0 auto; }
.nxw-frame-extras { flex: 0 0 auto; max-height: 38vh; overflow: auto; padding: 12px clamp(14px, 3vw, 36px) 0; box-sizing: border-box; }
.nxw-frame-body { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
.nxw-exit { position: absolute; right: 14px; bottom: 14px; z-index: 20; display: inline-flex; align-items: center; justify-content: center; width: 34px; height: 34px; padding: 0; border-radius: 10px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary); box-shadow: 0 2px 10px color-mix(in srgb, var(--dsw-alias-label-primary) 12%, transparent); cursor: pointer; opacity: .55; }
.nxw-exit:hover, .nxw-exit:focus-visible { opacity: 1; border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-label-primary); }
.nxw-exit:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
@media (max-width: 720px) {
  .nxw-root { flex-direction: column; }
  .nxw-rail { flex: 0 0 auto; border-right: 0; border-bottom: 1px solid var(--dsw-alias-border-l1); }
  .nxw-rail-list { display: flex; overflow-x: auto; padding: 2px 8px 8px; }
  .nxw-rail-list .nxw-item { flex: 0 0 auto; width: auto; max-width: 220px; }
  .nxw-rail-foot { display: flex; border-top: 0; padding: 0 10px 10px; flex-wrap: wrap; }
}
`

    /**
     * Turn a Host failure into a sentence the user can act on. Only the stable
     * codes are localized; the Host's own messages are developer-facing.
     */
    function errorText(t, error) {
      const code = typeof error?.code === 'string' ? error.code : ''
      const status = typeof error?.status === 'number' ? error.status : 0
      if (code === 'ownership-immutable' || code === 'not-owner') return t('errOwnership')
      if (code === 'invalid-field' || code === 'invalid-json' || code === 'invalid-state' || code === 'body-too-large') return t('errInvalidField')
      if (code === 'not-added') return t('errNotAdded')
      if (code === 'not-found' || status === 404) return t('errNotFound')
      if (status === 0 || status >= 500) return t('errNetwork')
      return t('errGeneric')
    }

    /** A translator over the Host dictionary, with `{name}` substitution. */
    function makeT(bind) {
      return (key, params) => {
        let text = bind(key)
        if (typeof text !== 'string') text = String(key)
        if (params !== undefined) text = text.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match))
        return text
      }
    }

    /** Relative time for an epoch value. */
    function relative(t, at) {
      if (typeof at !== 'number' || !Number.isFinite(at)) return ''
      const minutes = Math.floor((Date.now() - at) / 60_000)
      if (minutes < 1) return t('justNow')
      if (minutes < 60) return t('minutesAgo', { n: minutes })
      const hours = Math.floor(minutes / 60)
      if (hours < 24) return t('hoursAgo', { n: hours })
      return t('daysAgo', { n: Math.floor(hours / 24) })
    }

    /**
     * Validate one registration. `id` is the registering plugin's package name:
     * unlike Desktop, a browser module cannot see its caller, so identity is
     * declared rather than derived, and the persisted document keys on it.
     */
    function validateDescriptor(descriptor) {
      if (descriptor === null || typeof descriptor !== 'object') throw new TypeError('nx-worktable: descriptor is required')
      if (typeof descriptor.id !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:@/-]{0,199}$/u.test(descriptor.id)) {
        throw new TypeError('nx-worktable: descriptor.id must be the registering plugin\'s package name')
      }
      if (typeof descriptor.title !== 'string' || descriptor.title.trim() === '') {
        throw new TypeError('nx-worktable: descriptor.title is required')
      }
      const layout = descriptor.layout
      if (layout !== undefined) {
        if (layout === null || typeof layout !== 'object') throw new TypeError('nx-worktable: descriptor.layout must be an object')
        if (layout.businessSide !== undefined && !['left', 'right'].includes(layout.businessSide)) {
          throw new TypeError('nx-worktable: layout.businessSide must be "left" or "right"')
        }
        if (layout.businessWidth !== undefined
          && (!Number.isFinite(layout.businessWidth) || layout.businessWidth < 0.25 || layout.businessWidth > 0.7)) {
          throw new TypeError('nx-worktable: layout.businessWidth must be between 0.25 and 0.7')
        }
      }
      if (descriptor.frame !== undefined && !FRAMES.includes(descriptor.frame)) {
        throw new TypeError(`nx-worktable: descriptor.frame must be one of ${FRAMES.join(', ')}`)
      }
      if (descriptor.customFrame !== undefined && typeof descriptor.customFrame !== 'boolean') {
        throw new TypeError('nx-worktable: descriptor.customFrame must be a boolean')
      }
      if (descriptor.icon !== undefined && typeof descriptor.icon !== 'string' && typeof descriptor.icon !== 'function') {
        throw new TypeError('nx-worktable: descriptor.icon must be a glyph name or a component')
      }
      for (const field of ['description', 'panelTitle', 'audience', 'requirements']) {
        if (descriptor[field] !== undefined && typeof descriptor[field] !== 'string') {
          throw new TypeError(`nx-worktable: descriptor.${field} must be a string`)
        }
      }
    }

    /**
     * The workbench service: registered business panels, the persisted document,
     * and the operations the frame and other plugins use. It is the counterpart
     * of Desktop's `desktopWorkbenches` face, reduced to what a plugin can
     * reach on the Web.
     */
    function createService() {
      let snapshot = null
      let failure = null
      let pending = false
      let inflight = null
      let bundleFacts = { available: false, bundles: [] }
      let catalogListing = null
      let catalogFailure = null
      const providers = []
      // Registration refusals and render crashes, keyed by workbench. A plugin
      // that fails in its own `apply` leaves no trace anywhere else, so this is
      // the only place the page can learn about it.
      const diagnostics = new Map()
      const listeners = new Set()

      const notify = () => {
        for (const listener of [...listeners]) {
          try {
            listener()
          } catch (error) {
            console.warn('nx-worktable: listener failed', error)
          }
        }
      }

      async function request(suffix, options = {}) {
        const response = await fetch(new URL(`${API}${suffix}`, document.baseURI).href, {
          method: options.method ?? 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: {
            accept: 'application/json',
            ...(options.body === undefined ? {} : { 'content-type': 'application/json' }),
          },
          body: options.body === undefined ? undefined : JSON.stringify(options.body),
        })
        const text = await response.text()
        let value = {}
        try {
          value = text === '' ? {} : JSON.parse(text)
        } catch {
          value = {}
        }
        if (!response.ok || value.ok === false) {
          const message = value?.error?.message ?? `HTTP ${String(response.status)}`
          const code = value?.error?.code ?? 'request-failed'
          throw Object.assign(new Error(message), { code, status: response.status })
        }
        if (value.state !== undefined) {
          snapshot = value.state
          failure = null
          notify()
        }
        return value
      }

      async function mutate(suffix, options) {
        pending = true
        notify()
        try {
          return await request(suffix, options)
        } catch (error) {
          failure = error instanceof Error ? error.message : String(error)
          notify()
          throw error
        } finally {
          pending = false
          notify()
        }
      }

      const service = {
        /** Registered workbenches, in registration order. */
        get providers() { return providers.slice() },
        /** The persisted document, or null before the first read. */
        get state() { return snapshot },
        get failure() { return failure },
        get pending() { return pending },
        /** What the profile installed, last read; `available: false` without a plugin manager. */
        get bundles() { return bundleFacts },
        /** Every recorded workbench failure, most recent first. */
        get diagnostics() { return [...diagnostics.values()].sort((left, right) => right.at - left.at) },
        /** Record one stage failure for a workbench. */
        recordDiagnostic(id, stage, reason) {
          diagnostics.set(`${id}:${stage}`, {
            id,
            stage,
            reason: typeof reason === 'string' && reason.trim() !== '' ? reason.trim() : 'unknown error',
            at: Date.now(),
          })
          notify()
        },
        /** Forget one workbench's recorded failures, e.g. after a successful retry. */
        clearDiagnostic(id) {
          let removed = false
          for (const key of [...diagnostics.keys()]) {
            if (key.startsWith(`${id}:`)) {
              diagnostics.delete(key)
              removed = true
            }
          }
          if (removed) notify()
        },
        /** Read the profile's installed bundles once. */
        async loadBundles() {
          try {
            const value = await request('/bundles')
            bundleFacts = { available: value.available === true, bundles: value.bundles ?? [], ...(value.error === undefined ? {} : { error: value.error }) }
          } catch (error) {
            bundleFacts = { available: false, bundles: [], error: error instanceof Error ? error.message : String(error) }
          }
          notify()
          return bundleFacts
        },
        /** The installed package behind one workbench, when the profile reports it. */
        bundleOf(id) {
          return bundleFacts.bundles.find(entry => entry.name === id)
        },
        /** The catalog this build ships, or null before the first read. */
        get catalog() { return catalogListing },
        /** Read the catalog with its install facts. */
        async loadCatalog() {
          catalogFailure = null
          try {
            const value = await request('/catalog')
            catalogListing = value.catalog
          } catch (error) {
            catalogFailure = error instanceof Error ? error.message : String(error)
            catalogListing = null
          }
          notify()
          return catalogListing
        },
        get catalogFailure() { return catalogFailure },
        /**
         * Install one catalog entry. The body names the entry; the Host owns the
         * spec, so this cannot install something the catalog does not list.
         */
        install(name, options) {
          return mutate('/market/install', { method: 'POST', body: { name, ...(options ?? {}) } })
        },
        /** Remove one installed bundle. */
        removeBundle(name) {
          return mutate('/market/remove', { method: 'POST', body: { name } })
        },
        /** Read the authoring guide this build ships. */
        async readGuide() {
          const response = await fetch(new URL(`${API}/docs/authoring`, document.baseURI).href, {
            credentials: 'same-origin',
            cache: 'no-store',
            headers: { accept: 'text/markdown' },
          })
          if (!response.ok) throw new Error(`HTTP ${String(response.status)}`)
          return await response.text()
        },
        /** Create a workbench package in a directory the user picked. */
        createWorkbench(input) {
          return mutate('/author/create', { method: 'POST', body: input })
        },
        /** Install a workbench package from a directory the user picked. */
        installFromDirectory(dir, options) {
          return mutate('/author/install', { method: 'POST', body: { dir, ...(options ?? {}) } })
        },
        /** Inspect a workbench package without installing it. */
        checkWorkbench(dir, knownIds) {
          return mutate('/author/check', {
            method: 'POST',
            body: { dir, knownWorkbenchIds: Array.isArray(knownIds) ? knownIds : [] },
          })
        },
        subscribe(listener) {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        /** Read the document; concurrent callers share one request. */
        load() {
          if (inflight !== null) return inflight
          inflight = request('/state').catch((error) => {
            failure = error instanceof Error ? error.message : String(error)
            notify()
            throw error
          }).finally(() => { inflight = null })
          return inflight
        },
        /**
         * Register a workbench.
         * @param {{ id: string, title: string, description?: string, panelTitle?: string, icon?: string | Function, audience?: string, requirements?: string, layout?: { businessSide?: 'left' | 'right', businessWidth?: number }, customFrame?: boolean }} descriptor - the workbench.
         * @param {Function} Panel - its business panel component.
         * @returns {() => void} disposer.
         */
        register(descriptor, Panel) {
          // A refusal is recorded before it is thrown: the plugin sees its own
          // error, and the page can still explain what was rejected and why.
          const attempted = typeof descriptor?.id === 'string' && descriptor.id !== '' ? descriptor.id : '(missing id)'
          try {
            validateDescriptor(descriptor)
            if (typeof Panel !== 'function') throw new TypeError('nx-worktable: a panel component is required')
            if (providers.some(entry => entry.id === descriptor.id)) {
              throw new Error(`nx-worktable: a workbench with id ${descriptor.id} is already registered`)
            }
          } catch (error) {
            service.recordDiagnostic(attempted, 'register', error instanceof Error ? error.message : String(error))
            throw error
          }
          const entry = {
            id: descriptor.id,
            title: descriptor.title.trim(),
            description: descriptor.description ?? '',
            panelTitle: descriptor.panelTitle?.trim() || descriptor.title.trim(),
            icon: descriptor.icon ?? 'grid',
            audience: descriptor.audience ?? '',
            requirements: descriptor.requirements ?? '',
            layout: {
              businessSide: descriptor.layout?.businessSide ?? 'right',
              businessWidth: descriptor.layout?.businessWidth ?? 0.36,
            },
            frame: frameOf(descriptor),
            Panel,
          }
          providers.push(entry)
          notify()
          let disposed = false
          return () => {
            if (disposed) return
            disposed = true
            const index = providers.indexOf(entry)
            if (index >= 0) providers.splice(index, 1)
            notify()
          }
        },
        provider(id) { return providers.find(entry => entry.id === id) },
        /** The workbench in front, if its plugin is still loaded. */
        get active() {
          const id = snapshot?.active ?? null
          return id === null ? undefined : providers.find(entry => entry.id === id)
        },
        /** The workbench that owns one conversation, if any. */
        workbenchOf(sessionId) {
          const owner = snapshot?.sessionBindings?.[sessionId]
          return owner === undefined ? undefined : providers.find(entry => entry.id === owner)
        },
        /** Added workbenches in the order the frame shows them: pinned first, then add order. */
        addedWorkbenches() {
          const state = snapshot
          if (state === null) return []
          return state.added
            .map((id) => {
              const entry = providers.find(provider => provider.id === id)
              if (entry === undefined) return undefined
              return {
                ...entry,
                pinned: state.pinned.includes(id),
                favorite: state.favorites.includes(id),
                note: state.notes[id] ?? '',
                hiddenWorkspaces: state.hiddenWorkspaces[id] ?? [],
                recentSessionId: state.recentSessions[id],
              }
            })
            .filter(entry => entry !== undefined)
            .sort((left, right) => {
              if (left.pinned !== right.pinned) return left.pinned ? -1 : 1
              return state.added.indexOf(left.id) - state.added.indexOf(right.id)
            })
        },
        /** Conversations that belong to one workbench, its most recent first. */
        sessionsOf(workbenchId) {
          const state = snapshot
          if (state === null) return []
          const recent = state.recentSessions[workbenchId]
          const ids = Object.entries(state.sessionBindings)
            .filter(([, owner]) => owner === workbenchId)
            .map(([sessionId]) => sessionId)
          return ids.sort((left, right) => (left === recent ? -1 : right === recent ? 1 : 0))
        },
        add(id, options) { return mutate(`/workbenches/${encodeURIComponent(id)}`, { method: 'POST', body: options ?? {} }) },
        remove(id) { return mutate(`/workbenches/${encodeURIComponent(id)}/remove`, { method: 'POST', body: {} }) },
        setPinned(id, pinned) { return mutate(`/workbenches/${encodeURIComponent(id)}/pin`, { method: 'POST', body: { pinned } }) },
        setFavorite(id, favorite) { return mutate(`/workbenches/${encodeURIComponent(id)}/favorite`, { method: 'POST', body: { favorite } }) },
        activate(id) {
          return id === null || id === undefined
            ? mutate('/active', { method: 'POST', body: {} })
            : mutate(`/workbenches/${encodeURIComponent(id)}/activate`, { method: 'POST', body: {} })
        },
        bindSession(sessionId, workbenchId) {
          return mutate('/sessions/bind', { method: 'POST', body: { sessionId, workbenchId } })
        },
        setRecentSession(workbenchId, sessionId) {
          return mutate(`/workbenches/${encodeURIComponent(workbenchId)}/recent`, { method: 'POST', body: { sessionId } })
        },
        setNote(workbenchId, note) {
          return mutate(`/workbenches/${encodeURIComponent(workbenchId)}/note`, { method: 'POST', body: { note } })
        },
        setWorkspaceHidden(workbenchId, workspaceId, hidden) {
          return mutate(`/workbenches/${encodeURIComponent(workbenchId)}/workspaces`, {
            method: 'POST', body: { workspaceId, hidden },
          })
        },
      }
      return service
    }

    /** Subscribe a component to the service snapshot. */
    function useWorktables(service) {
      const [, bump] = useState(0)
      useEffect(() => service.subscribe(() => { bump(value => value + 1) }), [service])
      return {
        state: service.state,
        failure: service.failure,
        pending: service.pending,
        providers: service.providers,
        added: service.addedWorkbenches(),
      }
    }

    /**
     * One dialog that owns focus: `initialFocus` (or its own box) receives focus
     * on open, Escape closes, Tab stays inside, and focus returns afterwards.
     */
    function Dialog({ title, onClose, children, initialFocus }) {
      const backdrop = useRef(null)
      const box = useRef(null)
      const restore = useRef(null)
      const close = useRef(onClose)
      close.current = onClose

      useEffect(() => {
        restore.current = document.activeElement
        const element = box.current
        const timer = setTimeout(() => { (initialFocus?.current ?? element)?.focus?.({ preventScroll: true }) }, 0)
        const onKey = event => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            close.current()
            return
          }
          if (event.key !== 'Tab' || element === null) return
          const focusables = [...element.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
            .filter(node => node.disabled !== true && node.offsetParent !== null)
          if (focusables.length === 0) {
            event.preventDefault()
            element.focus({ preventScroll: true })
            return
          }
          const first = focusables[0]
          const last = focusables.at(-1)
          const active = document.activeElement
          if (!element.contains(active)) {
            event.preventDefault()
            first.focus()
          } else if (event.shiftKey && (active === first || active === element)) {
            event.preventDefault()
            last.focus()
          } else if (!event.shiftKey && active === last) {
            event.preventDefault()
            first.focus()
          }
        }
        document.addEventListener('keydown', onKey, true)
        return () => {
          clearTimeout(timer)
          document.removeEventListener('keydown', onKey, true)
          const previous = restore.current
          if (previous !== null && typeof previous?.focus === 'function' && previous.isConnected !== false) {
            previous.focus({ preventScroll: true })
          }
        }
      }, [initialFocus])

      const content = h('div', {
        className: 'nxw-dock',
        ref: backdrop,
        onMouseDown: event => { if (event.target === backdrop.current) onClose() },
      },
        h('div', {
          className: 'nxw-dialog', ref: box, role: 'dialog', 'aria-modal': 'true',
          'aria-labelledby': 'nxw-dialog-title', tabIndex: -1,
        },
          h('h2', { className: 'nxw-dialog-title', id: 'nxw-dialog-title' }, title),
          children,
        ),
      )
      return createPortal === null ? content : createPortal(content, document.body)
    }

    /** Confirmation for a destructive action: its own error, focus starts on Cancel. */
    function ConfirmDialog({ t, title, body, confirmLabel, destructive, busy, failure, onCancel, onConfirm }) {
      const close = useCallback(() => onCancel(), [onCancel])
      const ref = useRef(null)
      return h(Dialog, { title, onClose: close, initialFocus: ref },
        h('p', { className: 'nxw-muted' }, body),
        failure === null || failure === undefined ? null : h('p', { className: 'nxw-error', role: 'alert' }, failure),
        h('div', { className: 'nxw-dialog-actions' },
          h('button', { type: 'button', className: 'nxw-btn', onClick: close, ref }, t('cancel')),
          h('button', {
            type: 'button',
            className: destructive === true ? 'nxw-btn nxw-btn-danger' : 'nxw-btn nxw-btn-primary',
            disabled: busy === true,
            onClick: onConfirm,
          }, confirmLabel),
        ),
      )
    }

    /**
     * Keeps one broken workbench panel from blanking the frame.
     *
     * A throwing panel would otherwise take down the whole slot entry, so the
     * user sees an empty area with no explanation. The boundary reports the
     * reason to the frame's diagnostics and offers a remount, which is what a
     * fixed plugin needs.
     */
    class PanelBoundary extends React.Component {
      constructor(props) {
        super(props)
        this.state = { error: null }
        this.retry = this.retry.bind(this)
      }

      static getDerivedStateFromError(error) {
        return { error }
      }

      componentDidCatch(error) {
        this.props.onError(error)
      }

      retry() {
        this.props.onRetry()
        this.setState({ error: null })
      }

      render() {
        if (this.state.error === null) return this.props.children
        return this.props.fallback(this.state.error, this.retry)
      }
    }

    /**
     * The business panel of one workbench. A provider's component receives the
     * same inputs on both surfaces, so it never needs to know where it runs.
     */
    function WorkbenchBody({ entry, service, sessionId, t, nav, fill = false }) {
      const Panel = entry.Panel
      const sessions = service.sessionsOf(entry.id)
      const actions = useMemo(() => ({
        workbenchId: entry.id,
        note: entry.note,
        setNote: text => service.setNote(entry.id, text),
        sessions,
        sessionId,
        openSession: id => nav.openSession(id),
        startSession: options => nav.startWorkbenchSession(entry, options),
        bindSession: id => service.bindSession(id, entry.id),
        openFullPage: () => nav.openWorktable(),
        openDocked: () => nav.openDock(),
      }), [entry, nav, service, sessionId, sessions])
      return h('div', {
        className: fill ? 'nxw-provider-body nxw-provider-body--fill' : 'nxw-provider-body',
        'data-workbench': entry.id,
      },
        h(PanelBoundary, {
          // Remounting on a workbench switch must not keep a stale error.
          key: entry.id,
          onError: error => service.recordDiagnostic(entry.id, 'render', error instanceof Error ? error.message : String(error)),
          onRetry: () => service.clearDiagnostic(entry.id),
          fallback: (error, retry) => h('div', { className: 'nxw-center' },
            h('div', { className: 'nxw-center-card' },
              h('p', { className: 'nxw-title' }, t('panelFailed', { title: entry.panelTitle })),
              h('p', { className: 'nxw-error', role: 'alert' }, t('panelFailedBody')),
              h('p', { className: 'nxw-muted nxw-small' }, error instanceof Error ? error.message : String(error)),
              h('button', { type: 'button', className: 'nxw-btn', onClick: retry }, t('retry')),
            ),
          ),
        }, h(Panel, { workbench: entry, sessionId, actions, service, t })),
      )
    }

    /** The switcher rail, shared by the page and (in compact form) the docked tab. */
    function Switcher({ t, added, activeId, busy, onSelect, onPin, onUnpin, onRemove, view = 'workbench', onView }) {
      const active = added.find(entry => entry.id === activeId)
      const views = [
        { id: 'workbench', label: t('viewWorkspaces') },
        { id: 'market', label: t('viewMarket') },
        { id: 'installed', label: t('viewInstalled') },
        { id: 'author', label: t('authorTitle') },
      ]
      return h('nav', { className: 'nxw-rail', 'aria-label': t('switcher') },
        h('div', { className: 'nxw-rail-head' },
          h('h1', { className: 'nxw-rail-title' }, t('title')),
          h('p', { className: 'nxw-rail-sub' }, t('subtitle')),
        ),
        h('div', { className: 'nxw-rail-list', role: 'tablist', 'aria-label': t('switcher') },
          views.map(entry => h('button', {
            key: entry.id,
            type: 'button',
            className: 'nxw-item',
            role: 'tab',
            'aria-selected': view === entry.id ? 'true' : 'false',
            onClick: () => onView(entry.id),
          }, h('span', { className: 'nxw-item-body' }, h('span', { className: 'nxw-item-name' }, entry.label)))),
        ),
        view === 'workbench' ? h('div', { className: 'nxw-rail-list' },
          added.map(entry => h('button', {
            key: entry.id,
            type: 'button',
            className: 'nxw-item',
            'aria-current': entry.id === activeId ? 'true' : 'false',
            onClick: () => onSelect(entry.id),
            title: entry.description === '' ? entry.panelTitle : entry.description,
          },
            h('span', { className: 'nxw-item-glyph' }, h(WorkbenchIcon, { icon: entry.icon, size: 17 })),
            h('span', { className: 'nxw-item-body' },
              h('span', { className: 'nxw-item-name' }, entry.panelTitle),
              h('span', { className: 'nxw-item-meta' }, entry.pinned ? t('pinned') : entry.description),
            ),
            entry.pinned ? h('span', { className: 'nxw-pin', 'aria-label': t('pinned') }, '★') : null,
          )),
        ) : null,
        view !== 'workbench' || active === undefined
          ? null
          : h('div', { className: 'nxw-rail-foot' },
            h('button', {
              type: 'button', className: 'nxw-btn nxw-btn-ghost', disabled: busy,
              onClick: () => (active.pinned ? onUnpin(active.id) : onPin(active.id)),
            }, active.pinned ? t('unpin') : t('pin')),
            h('button', {
              type: 'button', className: 'nxw-btn nxw-btn-ghost nxw-btn-danger', disabled: busy,
              onClick: () => onRemove(active.id),
            }, t('remove')),
          ),
      )
    }

    /**
     * What went wrong with the workbenches that are not in the switcher.
     *
     * The frame can only show panels that registered, so a refused
     * registration or a crashing panel would otherwise be invisible: the user
     * installed something and nothing happened. The reasons are shown here,
     * together with what the profile reports about the package, because "the
     * package is installed and enabled but registers nothing" is usually the
     * answer for a workbench built for DSH Desktop.
     */
    function DiagnosticBanner({ t, diagnostics, service, onRefresh, refreshing }) {
      const [open, setOpen] = useState(false)
      if (diagnostics.length === 0) return null
      return h('section', { className: 'nxw-banner', 'data-tone': 'warn' },
        h('div', { className: 'nxw-card-head' },
          h('h2', { className: 'nxw-banner-title' }, t('diagnosticsTitle', { n: diagnostics.length })),
          h('div', { className: 'nxw-actions' },
            h('button', {
              type: 'button', className: 'nxw-btn',
              'aria-expanded': open ? 'true' : 'false',
              onClick: () => setOpen(value => !value),
            }, open ? t('diagnosticsHide') : t('diagnosticsShow')),
            h('button', {
              type: 'button', className: 'nxw-btn nxw-btn-ghost', disabled: refreshing,
              onClick: () => onRefresh(),
            }, t('refreshFacts')),
          ),
        ),
        open ? h(React.Fragment, null,
          h('p', { className: 'nxw-muted nxw-small' }, t('diagnosticsBody')),
          h('div', { className: 'nxw-list' }, diagnostics.map(entry => {
            const bundle = service.bundleOf(entry.id)
            const facts = bundle === undefined
              ? service.bundles.available ? t('bundleMissing') : t('bundleUnknown')
              : bundle.error !== undefined
                ? t('bundleNotLoaded')
                : t('bundleInstalled', { version: bundle.version ?? '—' })
            return h('div', { className: 'nxw-row', key: `${entry.id}:${entry.stage}` },
              h('div', { className: 'nxw-row-main' },
                h('span', { className: 'nxw-row-title' }, entry.id),
                h('span', { className: 'nxw-row-meta' },
                  `${entry.stage === 'register' ? t('stageRegister') : t('stageRender')} · ${facts}`),
                h('span', { className: 'nxw-row-meta', style: { whiteSpace: 'normal' } }, entry.reason),
              ),
            )
          })),
        ) : null,
      )
    }

    /** One catalog entry: install, update, remove, or add once installed. */
    function MarketEntry({ t, entry, busy, pending, onInstall, onRemove, onAdd, added }) {
      const installed = entry.installed === true
      const canInstall = entry.installable === true
      const label = pending === 'install'
        ? installed
          ? t('marketUpdating')
          : t('marketInstalling')
        : entry.updateAvailable && installed
          ? t('marketUpdate', { version: entry.version ?? '' })
          : t('marketInstall')
      return h('div', { className: 'nxw-row' },
        h('div', { className: 'nxw-row-main' },
          h('span', { className: 'nxw-row-title' }, entry.title),
          h('span', { className: 'nxw-row-meta', style: { whiteSpace: 'normal' } }, entry.description),
          h('span', { className: 'nxw-row-meta' },
            [
              entry.version === undefined ? null : t('marketVersion', { version: entry.version }),
              entry.webNative === true ? t('marketWebNative') : null,
              entry.source === 'local' ? t('marketLocal') : t('marketRegistry'),
              installed ? t('marketInstalled', { version: entry.installedVersion ?? '—' }) : null,
              entry.license ?? null,
            ].filter(part => part !== null && part !== '').join(' · ')),
          entry.error === undefined ? null : h('span', { className: 'nxw-error' }, entry.error),
        ),
        installed
          ? h(React.Fragment, null,
            h('span', { className: 'nxw-chip' }, t('marketInstalled', { version: entry.installedVersion ?? '—' })),
            added
              ? h('span', { className: 'nxw-chip' }, t('addedLabel'))
              : h('button', {
                type: 'button', className: 'nxw-btn', disabled: busy,
                onClick: () => onAdd(entry.name),
              }, t('marketAddToSidebar')),
            entry.removable === false
              ? null
              : h('button', {
                type: 'button', className: 'nxw-btn nxw-btn-ghost nxw-btn-danger', disabled: busy,
                'aria-label': `${t('marketRemove')} ${entry.title}`,
                onClick: () => onRemove(entry),
              }, pending === 'remove' ? t('marketRemoving') : t('marketRemove')),
          )
          : h('button', {
            type: 'button', className: 'nxw-btn nxw-btn-primary',
            disabled: busy || !canInstall,
            'aria-label': `${label} ${entry.title}`,
            onClick: () => onInstall(entry),
          }, label),
      )
    }

    /**
     * The market: what this build ships, and the one place a workbench package
     * is installed from.
     *
     * Installing runs third-party code, so every install starts with a click and
     * shows its own progress and outcome. A change that needs a restart says so;
     * it never claims to be live when the Host said `restart-required`.
     */
    function MarketView({ t, service, onAdd, addedIds, onNotice, onAuthor }) {
      const view = useWorktables(service)
      const catalog = service.catalog
      const [busy, setBusy] = useState(null)
      const [failure, setFailure] = useState(null)
      const [pendingBuilds, setPendingBuilds] = useState(null)
      const [confirmRemove, setConfirmRemove] = useState(null)

      useEffect(() => { void service.loadCatalog() }, [service])

      const run = useCallback(async (name, action, operation) => {
        setBusy({ name, action })
        setFailure(null)
        try {
          await operation()
        } catch (error) {
          setFailure(errorText(t, error))
        } finally {
          setBusy(null)
        }
      }, [t])

      /** Report a change the way the Host classified it. */
      const report = useCallback(change => {
        if (change === undefined) {
          onNotice('error', t('installUnknown'))
          return
        }
        if (change.application === 'applied') onNotice('ok', t('marketApplied'))
        else if (change.application === 'restart-required') onNotice('warn', t('marketNeedRestart'))
        else if (change.application === 'failed') onNotice('error', t('marketFailed'))
        else onNotice('warn', t('installUnknown'))
      }, [onNotice, t])

      const install = useCallback(async (entry, options = {}) => {
        await run(entry.name, 'install', async () => {
          const value = await service.install(entry.name, options)
          const change = value.result?.change
          // A blocked installation answers with the scripts it needs; ask, then
          // retry with exactly those names.
          const builds = Array.isArray(change?.pendingBuilds) ? change.pendingBuilds : []
          if (builds.length > 0 && options.approvedBuilds === undefined) {
            setPendingBuilds({ name: entry.name, builds })
            return
          }
          setPendingBuilds(null)
          await service.loadCatalog()
          await service.loadBundles()
          report(change)
        })
      }, [report, run, service])

      const remove = useCallback(async entry => {
        await run(entry.name, 'remove', async () => {
          const value = await service.removeBundle(entry.name)
          setConfirmRemove(null)
          await service.loadCatalog()
          await service.loadBundles()
          if (value.result?.change?.application === 'failed') setFailure(t('marketFailed'))
          else onNotice('ok', t('marketRemoved'))
        })
      }, [onNotice, run, service, t])

      if (service.catalogFailure !== null) {
        return h('div', { className: 'nxw-inner' },
          h('h2', { className: 'nxw-title' }, t('marketTitle')),
          h('p', { className: 'nxw-error', role: 'alert' }, service.catalogFailure),
          h('button', { type: 'button', className: 'nxw-btn', onClick: () => { void service.loadCatalog() } }, t('retry')),
        )
      }
      if (catalog === null) {
        return h('div', { className: 'nxw-center' }, h('p', { className: 'nxw-muted' }, t('loading')))
      }

      return h('div', { className: 'nxw-inner' },
        h('header', { className: 'nxw-head' },
          h('div', { className: 'nxw-head-main' },
            h('h2', { className: 'nxw-title' }, catalog.title === '' ? t('marketTitle') : catalog.title),
            catalog.description === '' ? null : h('p', { className: 'nxw-sub' }, catalog.description),
          ),
        ),
        catalog.manager === false
          ? h('p', { className: 'nxw-note' }, t('marketUnavailable'))
          : null,
        failure === null ? null : h('p', { className: 'nxw-error', role: 'alert' }, failure),
        pendingBuilds === null
          ? null
          : h('div', { className: 'nxw-banner' },
            h('p', { className: 'nxw-banner-title' }, t('marketBuildApprovals')),
            h('div', { className: 'nxw-list' }, pendingBuilds.builds.map(name => h('div', { className: 'nxw-row', key: name },
              h('span', { className: 'nxw-row-main' }, h('span', { className: 'nxw-row-title' }, name)),
            ))),
            h('button', {
              type: 'button', className: 'nxw-btn nxw-btn-primary',
              disabled: busy !== null,
              onClick: () => {
                const entry = catalog.entries.find(candidate => candidate.name === pendingBuilds.name)
                if (entry !== undefined) void install(entry, { approvedBuilds: pendingBuilds.builds })
              },
            }, t('marketBuildApprove')),
          ),
        catalog.entries.length === 0
          ? h('section', { className: 'nxw-card' },
            h('p', { className: 'nxw-muted' }, t('marketEmpty')),
            h('p', { className: 'nxw-muted nxw-small' }, t('marketEmptyHint')),
            h('div', { className: 'nxw-actions' },
              h('button', {
                type: 'button', className: 'nxw-btn nxw-btn-primary',
                onClick: () => onAuthor?.(),
              }, t('authorTitle')),
            ),
          )
          : h('section', { className: 'nxw-card' },
            h('div', { className: 'nxw-card-head' },
              h('h2', { className: 'nxw-card-title' }, t('marketTitle')),
              h('span', { className: 'nxw-muted nxw-small' }, `${String(catalog.entries.length)}`),
            ),
            h('div', { className: 'nxw-list' }, catalog.entries.map(entry => h(MarketEntry, {
              key: entry.name,
              t,
              entry,
              busy: busy !== null,
              pending: busy?.name === entry.name ? busy.action : undefined,
              added: addedIds.includes(entry.name),
              onInstall: target => void install(target),
              onRemove: target => setConfirmRemove(target),
              onAdd: name => onAdd(name),
            }))),
          ),
        view.failure === null ? null : h('p', { className: 'nxw-error' }, view.failure),
        confirmRemove === null
          ? null
          : h(ConfirmDialog, {
            t,
            title: t('marketRemoveTitle', { title: confirmRemove.title }),
            body: t('marketRemoveBody'),
            confirmLabel: t('marketRemove'),
            destructive: true,
            busy: busy !== null,
            failure,
            onCancel: () => { setConfirmRemove(null); setFailure(null) },
            onConfirm: () => void remove(confirmRemove),
          }),
      )
    }

    /** The installed list: what the profile holds, whether or not it registered. */
    function InstalledView({ t, service }) {
      const view = useWorktables(service)
      const bundles = service.bundles
      const [busy, setBusy] = useState(false)
      useEffect(() => {
        setBusy(true)
        void service.loadBundles().finally(() => { setBusy(false) })
      }, [service])

      // Only bundles that register a workbench are listed here; the rest are
      // ordinary plugins and belong to the Plugins page.
      const registered = new Set(view.providers.map(entry => entry.id))
      const families = bundles.bundles.filter(entry => registered.has(entry.name)
        || /worktable|workbench/i.test(entry.name))

      return h('div', { className: 'nxw-inner' },
        h('header', { className: 'nxw-head' },
          h('div', { className: 'nxw-head-main' }, h('h2', { className: 'nxw-title' }, t('installedTitle'))),
          h('div', { className: 'nxw-actions' },
            h('button', {
              type: 'button', className: 'nxw-btn', disabled: busy,
              onClick: () => { setBusy(true); void service.loadBundles().finally(() => { setBusy(false) }) },
            }, t('refreshFacts')),
          ),
        ),
        bundles.available === false
          ? h('p', { className: 'nxw-note' }, t('marketUnavailable'))
          : null,
        families.length === 0
          ? h('section', { className: 'nxw-card' },
            h('p', { className: 'nxw-muted' }, t('installedEmpty')),
            h('p', { className: 'nxw-muted nxw-small' }, t('installedGoMarket')),
          )
          : h('section', { className: 'nxw-card' },
            h('div', { className: 'nxw-list' }, families.map(entry => h('div', { className: 'nxw-row', key: entry.name },
              h('div', { className: 'nxw-row-main' },
                h('span', { className: 'nxw-row-title' }, entry.name),
                h('span', { className: 'nxw-row-meta' },
                  [
                    entry.version === undefined ? null : `v${entry.version}`,
                    entry.enabled ? t('enabledLabel') : null,
                    registered.has(entry.name) ? null : t('bundleNotLoaded'),
                  ].filter(part => part !== null).join(' · ')),
              ),
              entry.error === undefined ? null : h('span', { className: 'nxw-error' }, entry.error.code),
            ))),
          ),
      )
    }

    /**
     * Making a workbench: read the guide, generate a package into a directory the
     * user picks, then install that directory to try it.
     *
     * Creating files is a real side effect, so nothing happens until the user
     * chooses a location through the Host's own picker, and an occupied
     * directory is refused instead of written into.
     */
    function AuthorView({ t, service, nav, onNotice }) {
      const view = useWorktables(service)
      const [name, setName] = useState('')
      const [title, setTitle] = useState('')
      const [description, setDescription] = useState('')
      const [targetDir, setTargetDir] = useState(null)
      const [created, setCreated] = useState(null)
      const [busy, setBusy] = useState(null)
      const [failure, setFailure] = useState(null)
      const [guide, setGuide] = useState(null)
      const [showGuide, setShowGuide] = useState(false)
      const [notice, setNoticeLocal] = useState(null)
      const [report, setReport] = useState(null)

      const pick = useCallback(async () => {
        setFailure(null)
        setNoticeLocal(null)
        let picked
        try {
          picked = await nav.pickDirectory()
        } catch (error) {
          // A picker that failed is not a cancellation, and its own message
          // says more than any generic line: "picker unavailable" is something
          // the user can act on, "the request failed" is not.
          setFailure(error instanceof Error && error.message.trim() !== '' ? error.message : errorText(t, error))
          return
        }
        if (picked === null || picked === undefined) {
          setNoticeLocal(t('authorPickCancelled'))
          return
        }
        setTargetDir(picked)
      }, [nav, t])

      const create = useCallback(async () => {
        if (targetDir === null) {
          setFailure(t('authorNeedDir'))
          return
        }
        setBusy('create')
        setFailure(null)
        setCreated(null)
        try {
          const value = await service.createWorkbench({ targetDir, name, title, description })
          setCreated(value.result?.dir ?? targetDir)
          setNoticeLocal(t('authorCreated', { dir: value.result?.dir ?? targetDir }))
        } catch (error) {
          setFailure(error?.code === 'target-exists' ? t('authorExists') : errorText(t, error))
        } finally {
          setBusy(null)
        }
      }, [description, name, service, t, targetDir, title])

      const install = useCallback(async () => {
        if (created === null) return
        setBusy('install')
        setFailure(null)
        try {
          const value = await service.installFromDirectory(created)
          await service.loadBundles()
          await service.loadCatalog()
          const application = value.result?.change?.application
          if (application === 'applied') {
            setNoticeLocal(t('authorInstalled'))
            onNotice?.('ok', t('authorInstalled'))
          } else if (application === 'restart-required') {
            setNoticeLocal(t('marketNeedRestart'))
          } else {
            setFailure(t('marketFailed'))
          }
        } catch (error) {
          setFailure(error?.code === 'not-a-workbench' ? t('authorNotWorkbench') : errorText(t, error))
        } finally {
          setBusy(null)
        }
      }, [created, onNotice, service, t])

      /**
       * Check the package without installing it. This is the step that catches
       * an undeclared service read — the defect that makes a plugin's whole
       * client half disappear with no trace in the plugin list.
       */
      const check = useCallback(async () => {
        const dir = targetDir ?? created
        if (dir === null) {
          setFailure(t('authorNeedDir'))
          return
        }
        setBusy('check')
        setFailure(null)
        setReport(null)
        try {
          const value = await service.checkWorkbench(dir, service.providers.map(entry => entry.id))
          setReport(value.result)
        } catch (error) {
          setFailure(errorText(t, error))
        } finally {
          setBusy(null)
        }
      }, [created, service, t, targetDir])

      const toggleGuide = useCallback(async () => {
        if (showGuide) {
          setShowGuide(false)
          return
        }
        setShowGuide(true)
        if (guide !== null) return
        try {
          setGuide(await service.readGuide())
        } catch (error) {
          setFailure(errorText(t, error))
        }
      }, [guide, service, showGuide, t])

      return h('div', { className: 'nxw-inner' },
        h('header', { className: 'nxw-head' },
          h('div', { className: 'nxw-head-main' },
            h('h2', { className: 'nxw-title' }, t('authorTitle')),
            h('p', { className: 'nxw-sub' }, t('authorBody')),
          ),
          h('div', { className: 'nxw-actions' },
            h('button', {
              type: 'button', className: 'nxw-btn',
              'aria-expanded': showGuide ? 'true' : 'false',
              onClick: () => void toggleGuide(),
            }, showGuide ? t('authorGuideHide') : t('authorGuide')),
          ),
        ),
        failure === null ? null : h('p', { className: 'nxw-error', role: 'alert' }, failure),
        notice === null ? null : h('p', { className: 'nxw-note', role: 'status' }, notice),
        showGuide
          ? h('section', { className: 'nxw-card' },
            guide === null
              ? h('p', { className: 'nxw-muted' }, t('authorGuideLoading'))
              : h('pre', {
                className: 'nxw-guide',
                style: { margin: 0, whiteSpace: 'pre-wrap', font: 'inherit', fontSize: '12.5px', lineHeight: 1.6 },
              }, guide),
          )
          : null,
        h('section', { className: 'nxw-card' },
          h('div', { className: 'nxw-card-head' }, h('h2', { className: 'nxw-card-title' }, t('authorNew'))),
          h('label', { className: 'nxw-field' },
            h('span', { className: 'nxw-label' }, t('authorName')),
            h('input', {
              className: 'nxw-input', value: name, placeholder: 'my-workbench', maxLength: 120,
              onChange: event => setName(event.target.value),
            }),
            h('span', { className: 'nxw-muted nxw-small' }, t('authorNameHint')),
          ),
          h('label', { className: 'nxw-field' },
            h('span', { className: 'nxw-label' }, t('authorTitleField')),
            h('input', {
              className: 'nxw-input', value: title, maxLength: 60,
              onChange: event => setTitle(event.target.value),
            }),
          ),
          h('label', { className: 'nxw-field' },
            h('span', { className: 'nxw-label' }, t('authorDescField')),
            h('input', {
              className: 'nxw-input', value: description, maxLength: 280,
              onChange: event => setDescription(event.target.value),
            }),
          ),
          h('div', { className: 'nxw-actions' },
            h('button', { type: 'button', className: 'nxw-btn', disabled: busy !== null, onClick: () => void pick() },
              t('authorPickDir')),
            targetDir === null
              ? null
              : h('span', { className: 'nxw-muted nxw-small', style: { wordBreak: 'break-all' } }, targetDir),
          ),
          h('div', { className: 'nxw-actions' },
            h('button', {
              type: 'button', className: 'nxw-btn nxw-btn-primary',
              disabled: busy !== null || name.trim() === '' || title.trim() === '' || targetDir === null,
              onClick: () => void create(),
            }, busy === 'create' ? t('authorCreating') : t('authorCreate')),
            created === null
              ? null
              : h('button', {
                type: 'button', className: 'nxw-btn', disabled: busy !== null,
                onClick: () => void install(),
              }, busy === 'install' ? t('authorInstalling') : t('authorInstall')),
          ),
        ),
        h('section', { className: 'nxw-card' },
          h('div', { className: 'nxw-card-head' },
            h('h2', { className: 'nxw-card-title' }, t('checkTitle')),
            h('button', {
              type: 'button', className: 'nxw-btn',
              disabled: busy !== null || (targetDir === null && created === null),
              onClick: () => void check(),
            }, busy === 'check' ? t('checking') : t('checkRun')),
          ),
          report === null
            ? null
            : h(React.Fragment, null,
              h('p', {
                className: report.ok ? 'nxw-note' : 'nxw-error',
                role: report.ok ? 'status' : 'alert',
              }, (() => {
                const errors = report.findings.filter(entry => entry.level === 'error').length
                const warnings = report.findings.length - errors
                const parts = []
                if (errors > 0) parts.push(t('checkFail', { n: errors }))
                if (warnings > 0) parts.push(t('checkWarn', { n: warnings }))
                return parts.length === 0 ? t('checkPass') : parts.join(' · ')
              })()),
              report.findings.length === 0
                ? null
                : h('div', { className: 'nxw-list' }, report.findings.map((entry, index) => h('div', {
                  className: 'nxw-row',
                  key: `${entry.code}-${String(index)}`,
                },
                  h('div', { className: 'nxw-row-main' },
                    h('span', { className: 'nxw-row-title' },
                      `${entry.level === 'error' ? t('checkError') : t('checkWarning')} · ${entry.code}`),
                    h('span', { className: 'nxw-row-meta', style: { whiteSpace: 'normal' } }, entry.message),
                  ),
                ))),
            ),
        ),
        view.failure === null ? null : h('p', { className: 'nxw-error' }, view.failure),
      )
    }

    /**
     * The main-panel page: the business full page. It works with no
     * conversation, and offering the docked layout is an explicit action.
     */
    /**
     * The view the page was last showing. Module scope on purpose: the page
     * unmounts whenever the user opens a conversation, and coming back to the
     * market should not mean walking back to the market.
     */
    let rememberedPane = 'workbench'

    function WorktablePage({ service, nav, t, initialPane, useSessions, useWorkspaces }) {
      useFrameStyles()
      const view = useWorktables(service)
      const sessionsList = useSessions(list => list)
      const workspaceState = useWorkspaces(list => list)
      const [busy, setBusy] = useState(false)
      const [failure, setFailure] = useState(null)
      const [notice, setNotice] = useState(null)
      const [confirmRemove, setConfirmRemove] = useState(false)
      // A full-frame workbench gives its whole body to the business app, so the
      // frame's own conversation list sits behind this toggle instead of taking
      // space the app asked for.
      const [showExtras, setShowExtras] = useState(false)
      // Which of the page's three views is in front. The rail switches it; the
      // docked seat always shows a workbench.
      const [pane, setPane] = useState(initialPane ?? rememberedPane)
      // A view that has been shown stays mounted and is hidden instead. Switching
      // views must not throw away a panel's own state, and a business panel can
      // be expensive to build. Nothing mounts before its first visit, so this
      // costs no request the user did not ask for.
      const [visited, setVisited] = useState(() => new Set([initialPane ?? rememberedPane]))
      const [notices, setNotices] = useState([])
      // A `none` frame hides the rail so the panel owns the page. This is the
      // user's way back to the frame's own navigation, and it is a toggle
      // rather than a one-way door.
      const [chromeOpen, setChromeOpen] = useState(false)
      const notify = useCallback((tone, text) => {
        setNotices(current => [{ id: `${String(Date.now())}-${Math.random()}`, tone, text }, ...current].slice(0, 3))
      }, [])

      useEffect(() => { void service.load().catch(() => {}) }, [service])
      // Read what the profile installed whenever the registration set changes:
      // that is when "installed but not registered" can first be said.
      const providerIds = view.providers.map(entry => entry.id).join(',')
      useEffect(() => {
        void service.loadBundles()
      }, [service, providerIds])

      const diagnostics = service.diagnostics
      const [refreshing, setRefreshing] = useState(false)
      const refreshFacts = useCallback(() => {
        setRefreshing(true)
        void service.loadBundles().finally(() => { setRefreshing(false) })
      }, [service])

      const state = view.state
      const added = view.added
      const active = added.find(entry => entry.id === (state?.active ?? null)) ?? added[0]

      const run = useCallback(async operation => {
        setBusy(true)
        setFailure(null)
        setNotice(null)
        try {
          await operation()
        } catch (error) {
          setFailure(errorText(t, error))
        } finally {
          setBusy(false)
        }
      }, [t])

      const bound = useMemo(() => {
        if (active === undefined || state === null) return []
        return Object.entries(state.sessionBindings)
          .filter(([, owner]) => owner === active.id)
          .map(([sessionId]) => {
            const summary = sessionsList?.byId?.[sessionId]
            return {
              sessionId,
              title: summary?.displayTitle ?? sessionId,
              updatedAt: summary?.updatedAt ?? null,
              recent: state.recentSessions[active.id] === sessionId,
            }
          })
          .sort((left, right) => (left.recent !== right.recent ? (left.recent ? -1 : 1) : (right.updatedAt ?? 0) - (left.updatedAt ?? 0)))
      }, [active, sessionsList, state])

      /**
       * Switch views and remember the choice: leaving the page for a
       * conversation and coming back should land where the user was.
       */
      const choosePane = useCallback(next => {
        rememberedPane = next
        setPane(next)
        setVisited(current => (current.has(next) ? current : new Set([...current, next])))
      }, [])

      // The chrome toggle belongs to the `none` panel in front; switching away
      // from it must not leave the rail in a state that panel chose.
      useEffect(() => {
        if (active?.frame !== 'none') setChromeOpen(false)
      }, [active?.id, active?.frame])

      /* ---- shared chrome -------------------------------------------------- */

      const rail = () => h(Switcher, {
        t,
        added,
        activeId: active?.id ?? null,
        busy,
        view: pane,
        onView: choosePane,
        onSelect: id => void run(() => service.activate(id)),
        onPin: id => void run(() => service.setPinned(id, true)),
        onUnpin: id => void run(() => service.setPinned(id, false)),
        onRemove: () => setConfirmRemove(true),
      })

      const pageNotices = () => h(React.Fragment, null,
        notices.map(note => h('p', {
          key: note.id,
          className: note.tone === 'error' ? 'nxw-error' : 'nxw-note',
          role: note.tone === 'error' ? 'alert' : 'status',
        }, note.text)),
        failure === null ? null : h('p', { className: 'nxw-error', role: 'alert' }, failure),
        notice === null ? null : h('p', { className: 'nxw-note', role: 'status' }, notice),
        h(DiagnosticBanner, { t, diagnostics, service, onRefresh: refreshFacts, refreshing }),
      )

      /**
       * First paint, before the document arrives.
       *
       * A skeleton rather than one line of text: the frame knows the shape it is
       * about to draw, so the page does not jump when it does.
       */
      const loading = () => {
        if (view.failure !== null) {
          return h('div', { className: 'nxw-center' },
            h('div', { className: 'nxw-center-card' },
              h('h1', { className: 'nxw-title' }, t('title')),
              h('p', { className: 'nxw-error' }, t('loadFailed')),
              h('p', { className: 'nxw-muted nxw-small' }, view.failure),
              h('button', { type: 'button', className: 'nxw-btn', onClick: () => { void service.load().catch(() => {}) } }, t('retry')),
            ),
          )
        }
        const bar = (width, height) => h('span', { className: 'nxw-sk-bar', style: { width, height } })
        return h('div', { className: 'nxw-sk', 'aria-busy': 'true', 'role': 'status', 'aria-label': t('loading') },
          bar('42%', '13px'),
          h('div', { className: 'nxw-sk-card' },
            bar('58%', '12px'),
            bar('92%', '10px'),
            bar('74%', '10px'),
          ),
          h('div', { className: 'nxw-sk-card' },
            bar('36%', '12px'),
            bar('86%', '10px'),
          ),
        )
      }

      /* ---- the other views ------------------------------------------------ */

      /** Market, Installed and Make a workbench. */
      const otherPane = which => h('div', { className: 'nxw-scroll' },
        h('div', { style: { padding: '12px clamp(14px, 3vw, 36px) 0', display: 'grid', gap: 8 } }, pageNotices()),
        which === 'market'
          ? h(MarketView, {
            t,
            service,
            addedIds: added.map(entry => entry.id),
            // Adding from the market is an invitation to go and use it, so the
            // page follows through instead of leaving the user on a list.
            onAdd: id => void run(async () => {
              await service.add(id)
              choosePane('workbench')
            }),
            onNotice: notify,
            onAuthor: () => choosePane('author'),
          })
          : which === 'installed'
            ? h(InstalledView, { t, service })
            : h(AuthorView, { t, service, nav, onNotice: notify }),
      )

      /* ---- the workbench view --------------------------------------------- */

      const sessionsCard = () => h('section', { className: 'nxw-card' },
        h('div', { className: 'nxw-card-head' },
          h('h2', { className: 'nxw-card-title' }, t('sessions')),
          h('button', {
            type: 'button', className: 'nxw-btn', disabled: busy,
            onClick: () => void run(async () => {
              const result = await nav.startWorkbenchSession(active, { workspaces: workspaceState })
              if (result === 'cancelled') setNotice(t('pickCancelled'))
            }),
          }, t('startSession')),
        ),
        h('p', { className: 'nxw-muted nxw-small' }, t('sessionsUnfiltered')),
        bound.length === 0
          ? h('p', { className: 'nxw-muted nxw-small' }, t('sessionsEmpty'))
          : h('div', { className: 'nxw-list' }, bound.map(session => h('div', { className: 'nxw-row', key: session.sessionId },
            h('div', { className: 'nxw-row-main' },
              h('span', { className: 'nxw-row-title' }, session.title),
              h('span', { className: 'nxw-row-meta' }, relative(t, session.updatedAt)),
            ),
            session.recent ? h('span', { className: 'nxw-chip' }, t('lastOpened')) : null,
            h('button', {
              type: 'button', className: 'nxw-btn', disabled: busy,
              'aria-label': `${t('open')} ${session.title}`,
              onClick: () => void run(async () => {
                await service.setRecentSession(active.id, session.sessionId)
                nav.openSession(session.sessionId)
              }),
            }, t('open')),
          ))),
      )

      /** Title and actions for the workbench in front. */
      const header = () => h('header', { className: 'nxw-head' },
        h('div', { className: 'nxw-head-main' },
          h('div', { className: 'nxw-head-row' },
            h('span', { className: 'nxw-item-glyph' }, h(WorkbenchIcon, { icon: active.icon, size: 22 })),
            h('h2', { className: 'nxw-title' }, active.panelTitle),
            active.pinned ? h('span', { className: 'nxw-chip' }, t('pinned')) : null,
            active.favorite ? h('span', { className: 'nxw-chip' }, t('favorite')) : null,
          ),
          active.description === '' ? null : h('p', { className: 'nxw-sub' }, active.description),
          h('div', { className: 'nxw-meta' },
            h('span', null, `${String(bound.length)} · ${t('sessions')}`),
            active.audience === '' ? null : h('span', null, active.audience),
          ),
        ),
        h('div', { className: 'nxw-actions' },
          h('button', {
            type: 'button', className: 'nxw-btn nxw-btn-primary', disabled: busy,
            title: t('openDockHint'),
            onClick: () => void run(async () => {
              if (nav.openDock() !== true) setFailure(t('dockNeedsSession'))
            }),
          }, t('openDock')),
          h('button', {
            type: 'button', className: 'nxw-btn', disabled: busy,
            onClick: () => void run(() => service.setFavorite(active.id, !active.favorite)),
          }, active.favorite ? t('unfavorite') : t('favorite')),
          active.frame !== 'card'
            ? h('button', {
              type: 'button', className: 'nxw-btn nxw-btn-ghost', disabled: busy,
              'aria-expanded': showExtras ? 'true' : 'false',
              onClick: () => setShowExtras(value => !value),
            }, `${t('sessions')} (${String(bound.length)})`)
            : null,
        ),
      )

      /** The business panel of the active workbench, with or without a frame. */
      const activeBody = () => {
        // `none`: the panel is a whole application with its own chrome, so the
        // frame keeps nothing but a control back to its own views. The control
        // is not decoration — without it the market and the installed list have
        // no way in, which is exactly the dead end this page shipped once.
        if (active.frame === 'none') {
          return h(React.Fragment, null,
            h('div', { className: 'nxw-frame-body' },
              h(WorkbenchBody, { entry: active, service, sessionId: undefined, t, nav, fill: true }),
            ),
            h('button', {
              type: 'button',
              className: 'nxw-exit',
              title: chromeOpen ? t('hideFrameChrome') : t('backToFrame'),
              'aria-label': chromeOpen ? t('hideFrameChrome') : t('backToFrame'),
              'aria-expanded': chromeOpen ? 'true' : 'false',
              onClick: () => setChromeOpen(value => !value),
            }, h(WorktableIcon, { size: 15 })),
          )
        }
        // `body`: the panel fills everything under the frame's header. The
        // header stays because it carries the frame's own actions, not the
        // business app's title.
        if (active.frame === 'body') {
          return h(React.Fragment, null,
            h('div', { className: 'nxw-frame-head', style: { padding: '14px clamp(14px, 3vw, 36px) 8px' } }, pageNotices(), header()),
            showExtras ? h('div', { className: 'nxw-frame-extras' }, sessionsCard()) : null,
            h('div', { className: 'nxw-frame-body' },
              h(WorkbenchBody, { entry: active, service, sessionId: undefined, t, nav, fill: true }),
            ),
          )
        }
        return h('div', { className: 'nxw-scroll' },
          h('div', { className: 'nxw-inner' },
            pageNotices(),
            header(),
            h('section', { className: 'nxw-card' },
              h('div', { className: 'nxw-card-head' },
                h('h2', { className: 'nxw-card-title' }, active.panelTitle),
                active.requirements === '' ? null : h('span', { className: 'nxw-muted nxw-small' }, active.requirements),
              ),
              h(WorkbenchBody, { entry: active, service, sessionId: undefined, t, nav }),
            ),
            sessionsCard(),
          ),
        )
      }

      const workbenchPane = () => {
        if (state === null) return loading()
        // A frame with no workbench plugin at all is a different state from
        // "registered but not added", and the copy has to say which one this is.
        //
        // The notices belong here most of all: "I installed a workbench and
        // nothing appeared" usually means a plugin that failed to register, and
        // this is the state that has to explain it rather than hide it.
        if (view.providers.length === 0) {
          return h('div', { className: 'nxw-scroll' },
            h('div', { className: 'nxw-inner' },
              pageNotices(),
              h('section', { className: 'nxw-banner' },
                h('h2', { className: 'nxw-banner-title' }, t('emptyTitle')),
                h('p', { className: 'nxw-muted' }, t('emptyBody')),
                h('p', { className: 'nxw-muted nxw-small' }, t('emptyHint')),
                h('div', { className: 'nxw-actions' },
                  h('button', { type: 'button', className: 'nxw-btn nxw-btn-primary', onClick: () => choosePane('market') }, t('viewMarket')),
                  h('button', { type: 'button', className: 'nxw-btn', onClick: () => choosePane('author') }, t('authorTitle')),
                ),
              ),
            ),
          )
        }
        if (active !== undefined) return activeBody()
        return h('div', { className: 'nxw-scroll' },
          h('div', { className: 'nxw-inner' },
            pageNotices(),
            h('section', { className: 'nxw-banner' },
              h('h2', { className: 'nxw-banner-title' }, added.length === 0 ? t('noneAddedTitle') : t('emptyTitle')),
              added.length === 0
                ? h('p', { className: 'nxw-muted' },
                  t('noneAddedBody', { names: view.providers.map(entry => entry.title).join('、') }))
                : h('p', { className: 'nxw-muted' }, t('emptyBody')),
              h('div', { className: 'nxw-list' }, view.providers.map(entry => h('div', { className: 'nxw-row', key: entry.id },
                h('span', { className: 'nxw-item-glyph' }, h(WorkbenchIcon, { icon: entry.icon, size: 17 })),
                h('div', { className: 'nxw-row-main' },
                  h('span', { className: 'nxw-row-title' }, entry.title),
                  h('span', { className: 'nxw-row-meta' }, entry.description),
                ),
                h('button', {
                  type: 'button', className: 'nxw-btn nxw-btn-primary', disabled: busy,
                  onClick: () => void run(() => service.add(entry.id)),
                }, t('add')),
              ))),
            ),
          ),
        )
      }

      /*
       * The rail is part of the page in *every* state, and the view is decided
       * only inside the body. Making the rail conditional — or returning a
       * full-frame panel before the view branch — left the market, the installed
       * list and the authoring guide permanently unreachable whenever a
       * `customFrame` workbench was active, and unreachable at all in the empty
       * and no-plugin states. The buttons still highlighted, so it read as a
       * dead UI rather than a missing branch.
       */
      // A `none` frame hides the rail while a workbench is in front, so the
      // panel gets the whole page; the view still has to win over the panel, so
      // the rail comes back for the market and the authoring guide.
      const railHidden = pane === 'workbench' && active?.frame === 'none' && !chromeOpen

      return h('div', { className: 'nxw-root' },
        railHidden ? null : rail(),
        h('div', { className: 'nxw-main' },
          [...visited].map(which => h('div', {
            key: which,
            className: 'nxw-pane',
            // `hidden` keeps a stale view out of the tab order and off the
            // accessibility tree; the stylesheet makes sure it also leaves the
            // layout, since a class that sets `display` would otherwise win.
            hidden: which !== pane,
          }, which === 'workbench' ? workbenchPane() : otherPane(which))),
        ),
        confirmRemove && active !== undefined
          ? h(ConfirmDialog, {
            t,
            title: t('removeTitle', { title: active.panelTitle }),
            body: t('removeBody'),
            confirmLabel: t('remove'),
            destructive: true,
            busy,
            failure,
            onCancel: () => { setConfirmRemove(false); setFailure(null) },
            onConfirm: () => void run(async () => {
              await service.remove(active.id)
              setConfirmRemove(false)
            }),
          })
          : null,
      )
    }

    /**
     * The docked seat: the same business panel in the right Sidebar beside the
     * native conversation — the Web counterpart of Desktop's standard split.
     * The conversation column stays the Host's own.
     */
    function WorkbenchTab({ service, nav, t, sessionId }) {
      useFrameStyles()
      const view = useWorktables(service)
      useEffect(() => { void service.load().catch(() => {}) }, [service])
      const state = view.state
      const added = view.added

      // A conversation that already belongs to a workbench shows that one; an
      // unrelated conversation shows whichever the user last worked in.
      const owned = sessionId === undefined ? undefined : state?.sessionBindings?.[sessionId]
      const preferred = owned ?? state?.active ?? null
      const active = added.find(entry => entry.id === preferred) ?? added[0]

      if (state === null) {
        return h('div', { className: 'nxw-tabpane' },
          h('div', { className: 'nxw-center' }, h('p', { className: 'nxw-muted' }, t('loading'))),
        )
      }
      if (active === undefined) {
        return h('div', { className: 'nxw-tabpane' },
          h('div', { className: 'nxw-center' },
            h('div', { className: 'nxw-center-card' },
              h('p', { className: 'nxw-muted' }, t('emptyBody')),
              h('button', { type: 'button', className: 'nxw-btn', onClick: () => nav.openWorktable() }, t('openPage')),
            ),
          ),
        )
      }
      return h('div', { className: 'nxw-tabpane' },
        h('div', { className: 'nxw-tabpane-head' },
          h('label', { className: 'nxw-field' },
            h('span', { className: 'nxw-label' }, t('switcher')),
            h('select', {
              className: 'nxw-select',
              value: active.id,
              onChange: event => { void service.activate(event.target.value) },
            }, added.map(entry => h('option', { key: entry.id, value: entry.id }, entry.panelTitle))),
          ),
          h('button', { type: 'button', className: 'nxw-btn nxw-btn-ghost', onClick: () => nav.openWorktable() }, t('openPage')),
        ),
        h('div', { className: 'nxw-tabpane-scroll' },
          h('div', { className: 'nxw-inner', style: { padding: '14px 14px 28px' } },
            h(DiagnosticBanner, {
              t, diagnostics: service.diagnostics, service,
              onRefresh: () => { void service.loadBundles() }, refreshing: false,
            }),
            h(WorkbenchBody, { entry: active, service, sessionId, t, nav, fill: true }),
          ),
        ),
      )
    }

    /** The sidebar glyph: a workbench frame with a business pane. */
    function WorktableIcon({ size }) {
      return h('svg', {
        viewBox: '0 0 32 32', width: size, height: size, fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.9, strokeLinejoin: 'round', strokeLinecap: 'round',
        'aria-hidden': true, focusable: 'false',
      },
        h('rect', { x: 3.6, y: 5.6, width: 24.8, height: 20.8, rx: 4 }),
        h('path', { d: 'M12.4 5.9v20.2' }),
        h('path', { d: 'M12.7 15.6h15.4' }),
        h('rect', { x: 15.6, y: 18.2, width: 9.2, height: 5.2, rx: 1.8, fill: 'currentColor', stroke: 'none' }),
      )
    }

    /** The owner mark on a conversation row; an unowned row renders nothing. */
    function SessionWorkbenchMark({ service, sessionId, t }) {
      // The badge is styled by the shared sheet; nothing else on this surface
      // installs it, and the page may not be mounted at all.
      useFrameStyles()
      useWorktables(service)
      useEffect(() => {
        if (service.state === null) void service.load().catch(() => {})
      }, [service])
      const owner = service.state?.sessionBindings?.[sessionId]
      if (owner === undefined) return null
      const provider = service.provider(owner)
      const label = provider === undefined ? t('sessionMark') : t('ownedBy', { title: provider.panelTitle })
      return h('span', { className: 'nxw-badge', title: label, 'aria-label': label, role: 'img' },
        h(WorkbenchIcon, { icon: provider?.icon ?? 'grid', size: 12 }),
      )
    }

    return {
      // `locale` is a service too: Cordis throws when a plugin reads a service
      // it did not declare, so both are listed even though one is a store of
      // dictionaries and the other a slot registry.
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'nx-worktable: dictionaries')
        const tt = makeT(ctx.locale.bind(NS))

        const service = createService(ctx)
        ctx.effect(() => ctx.reflect.provide('workbenches', service), 'nx-worktable: workbenches service')

        /**
         * Navigation and workspace access the frame offers to business panels.
         * Every member is resolved lazily, so a composition without one client
         * package still renders the panels and only the affected action reports
         * the gap.
         */
        const nav = {
          openSession(sessionId) {
            const ui = ctx.get('uiWorkspace')
            if (ui === undefined || typeof ui.openSession !== 'function') return false
            ui.openSession(sessionId)
            return true
          },
          openWorktable() {
            const layout = ctx.get('layout')
            if (layout === undefined || typeof layout.selectPanel !== 'function') return false
            layout.selectPanel(PANEL_ID)
            return true
          },
          openDock() {
            const side = ctx.get('sidebarRight')
            if (side === undefined || typeof side.openTab !== 'function') return false
            try {
              side.openTab(TAB_KIND)
              return true
            } catch {
              return false
            }
          },
          /**
           * The Host's own directory picker.
           *
           * Returns null when this composition has no picker, which the authoring
           * view reports rather than guessing a path. The picker itself throws on
           * failure, so the rejection is left to the caller to show — silently
           * returning null would look like the user cancelled.
           */
          async pickDirectory() {
            const ui = ctx.get('uiWorkspace')
            if (ui === undefined || typeof ui.pickDirectory !== 'function') return null
            return await ui.pickDirectory()
          },
          workspaces() {
            const ui = ctx.get('uiWorkspace')
            const registry = ctx.get('workspaces')
            if (ui === undefined || registry === undefined) return undefined
            if (typeof ui.connectWorkspace !== 'function' || typeof registry.create !== 'function') return undefined
            return { ui, registry }
          },
          /**
           * Create (or reuse) a blank conversation in a workspace the user
           * chooses, claim it for the workbench, then open it. A cancelled
           * picker leaves no workspace, conversation or claim behind.
           * @returns {Promise<'cancelled' | string>} the session id, or 'cancelled'.
           */
          async startWorkbenchSession(entry, options = {}) {
            const access = nav.workspaces()
            if (access === undefined) throw Object.assign(new Error(t('noWorkspace')), { code: 'invalid-field' })
            const { ui, registry } = access
            let workspaceId = options.workspaceId
            if (workspaceId === undefined) {
              if (typeof ui.pickDirectory !== 'function') throw Object.assign(new Error(t('noWorkspace')), { code: 'invalid-field' })
              const picked = await ui.pickDirectory()
              if (picked === null || picked === undefined) return 'cancelled'
              const known = options.workspaces?.items?.find(item => item.path === picked)
              workspaceId = known === undefined
                ? (await registry.create({ path: picked })).workspaceId
                : known.workspaceId
            }
            const sessionId = await ui.connectWorkspace(workspaceId)
            await service.bindSession(sessionId, entry.id)
            nav.openSession(sessionId)
            return sessionId
          },
        }

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 6,
          label: () => tt('panel'),
        }, WorktableIcon))

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          inject: () => ({ service, nav, t: tt }),
        }, WorktablePage))

        ctx.slots.inject('sidebar.session.row.trailing', () => ctx.slots.register({
          name: 'sidebar.session.row.trailing',
          id: PANEL_ID,
          order: 5,
          inject: () => ({ service, t: tt }),
        }, SessionWorkbenchMark))

        // The docked surface is optional: it needs the right Sidebar's tab
        // registry. `ctx.inject` keeps this scope inactive in a composition
        // without that package, while the full page above keeps working.
        ctx.inject(['sidebarRightTabs'], scoped => scoped.effect(() => {
          const disposeType = scoped.sidebarRightTabs.register({
            id: TAB_ID,
            kind: TAB_KIND,
            title: () => tt('panel'),
          })
          const disposeSeat = scoped.slots.inject('sidebar.right.pane.tab', () => scoped.slots.register({
            name: 'sidebar.right.pane.tab',
            key: TAB_ID,
            inject: sessionId => ({ service, nav, t: tt, sessionId }),
          }, WorkbenchTab))
          return () => {
            disposeSeat?.()
            disposeType?.()
          }
        }, 'nx-worktable: docked surface'))
      },
    }
  },
})
