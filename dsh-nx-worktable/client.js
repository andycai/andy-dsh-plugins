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
    const API = '_nx-worktable/api'

    /** Copy for both baseline locales. */
    const zh = {
      panel: '工作台',
      title: '工作台',

      loading: '正在读取工作台…',
      loadFailed: '无法读取工作台状态。',
      retry: '重试',
      cancel: '取消',
      emptyTitle: '还没有可用的工作台',
      emptyBody: '工作台由插件注册：安装一个工作台插件后，它会出现在这里。它不是用户手动创建的记录。',
      emptyHint: '当前没有插件注册工作台，所以这里是空的。',


      add: '添加',
      remove: '从工作台移除',
      removeTitle: '移除工作台「{title}」？',
      removeBody: '它会从工作台列表中消失；它的会话归属、笔记和隐藏设置都会保留，重新添加即可恢复。',
      pin: '置顶',
      unpin: '取消置顶',
      pinned: '已置顶',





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



      addedLabel: '已添加',
      enabledLabel: '已启用',
      viewMarket: '市场',

      marketTitle: '工作台市场',
      marketEmpty: '这个版本没有内置任何工作台条目，也可以添加目录地址来列出已发布的工作台。',
      marketEmptyHint: '最快的办法是生成一个：模板已经包含可运行的工作台骨架。',
      marketUnavailable: '当前环境没有插件管理器，无法从这里安装工作台。',
      marketInstalled: '已安装 v{version}',
      marketInstalledPlain: '已安装',
      marketInstall: '安装',
      marketInstalling: '正在安装…',
      marketUpdate: '更新到 v{version}',
      marketUpdating: '正在更新…',
      marketRemove: '卸载',
      marketRemoving: '正在卸载…',
      marketAddToSidebar: '添加到工作台',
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
      diagnosticsBody: '注册或渲染失败的工作台不会出现在工作台列表里。把下面的原因交给开发助手即可定位。',
      diagnosticsHide: '收起',
      diagnosticsShow: '查看详情',
      stageRegister: '注册',
      stageRender: '渲染',
      bundleInstalled: '已安装 v{version}',
      bundleMissing: '包未安装',
      bundleNotLoaded: '包已安装，但加载失败',
      bundleUnknown: '无法读取安装信息',
      refreshFacts: '刷新安装信息',






      consoleIdle: '空闲',
      consoleBusy: '运行中',
      consoleNeed: '需要你',
      consoleDone: '本轮已结束',



      consoleAck: '确认',













      errNotOwner: '这段对话不属于这个工作台，不能把它的产物挂到这里。',
      errArtifactUri: '产物地址不是 http(s) 链接或本机路径，已拒绝。',
      embedDeep: '嵌套层级过深，框架不再渲染更深的嵌入。',
      splitClose: '关闭工作台',
      splitResize: '拖动调整宽度',
      missingWorkbench: '这个工作台没有加载：它可能已卸载，或注册失败。',

      drawerEmpty: '还没有工作台。去市场安装一个，或直接制作一个。',
      manageTitle: '工作台',

      manageClose: '返回会话',
      backToDsh: '返回 DSH',
      navMine: '我的工作台',
      navMarket: '市场',
      navInstalled: '已安装',
      navAuthor: '制作工作台',
      railList: '工作台列表',
      railListEmpty: '还没有工作台',
      railListCount: '{n} 个',
      railManage: '打开工作台列表',
      layoutSettings: '布局设置',
      layoutSide: '对话位置',
      layoutSideLeft: '左侧',
      layoutSideRight: '右侧',
      layoutDefaults: '打开工作台时',
      layoutWorkbenchOpen: '展开工作台',
      layoutWorkbenchClosed: '仅显示对话',
      layoutSession: '对话面板默认',
      layoutSessionOpen: '展开',
      layoutSessionCollapsed: '收起',
      layoutHint: '这些偏好保存在当前浏览器。',
      layoutDone: '完成',
      collapseSession: '收起对话',
      expandSession: '展开对话',
      openWorkbenchPane: '打开工作台',
      hideWorkbenchPane: '收起工作台',
      paneSelected: '已选择「{title}」',
      sectionMine: '已添加',
      sectionAvailable: '可以添加',
      sectionMarket: '市场',
      sectionInstalled: '已安装的包',
      availableHint: '这些工作台已经安装并注册，但不在工作台列表里。添加后它就会固定在左下角。',
      folderChange: '更改项目文件夹',
      runEndedHint: '本轮已结束，不代表任务成功',
      manageConsoleNote: '状态来自宿主快照的只读镜像，不调用模型。',
      drawerNoFolder: '未设置目录',
      drawerSessionCount: '{n} 个会话',
      drawerNeedFolder: '先给它选一个工作目录，会话才能落在那里。',
      drawerNeedSession: '这个目录下还没有会话。',


      marketAddSource: '添加来源…',
      marketAddSourceTitle: '添加一个安装来源',
      marketAddSourceBody: '可以加本机目录，也可以加一个 Git 仓库（必须固定到某个 commit）。写入前会先由宿主校验：不是工作台包、或 commit 不对，都会被拒绝。',
      marketSourceKind: '来源类型',
      marketSourceLocal: '本机目录',
      marketSourceGit: 'Git 仓库',
      marketSourcePath: '目录',
      marketSourcePathHint: '选择工作台包所在的目录',
      marketSourceUrl: '仓库地址',
      marketSourceCommit: 'Commit',
      marketSourceCommitHint: '完整 40 位，例如 git rev-parse HEAD 的结果；不接受分支名。',
      marketSourceSub: '子目录（可选）',
      marketSourceSubHint: '包在仓库子目录里时填写，如 packages/my-workbench',
      marketSourceAdd: '校验并添加',
      marketSourceAdding: '正在校验…',
      marketSourceAdded: '已添加。',
      marketSourceAddedNamed: '已添加 {name}。',
      marketSourcePreview: '已添加 {name} v{version}。',
      reload: '重新加载',
      reloading: '正在重新加载…',
      reloadHint: '检测到这个工作台的文件变了。重新构建后点这里，页面会加载新版本。',
      reloadNeedsRestart: '这个宿主不能原地重载，需要重启 Harness 才生效。',
      splitSessions: '这个目录下的会话',
      splitNew: '新建会话',
      splitNewHint: '在这个工作台的目录里新建一个会话',


      setupOpen: '打开工作台',

    }

    const en = {
      panel: 'Worktable',
      title: 'Worktable',

      loading: 'Loading worktables…',
      loadFailed: 'Could not read the worktable state.',
      retry: 'Retry',
      cancel: 'Cancel',
      emptyTitle: 'No workbench available',
      emptyBody: 'A workbench is registered by a plugin: install a workbench plugin and it appears here. It is not a record you create by hand.',
      emptyHint: 'No plugin has registered a workbench yet, so this list is empty.',


      add: 'Add',
      remove: 'Remove from the worktable',
      removeTitle: 'Remove the workbench “{title}”?',
      removeBody: 'It leaves the worktable list; its session ownership, notes and hidden settings are kept, so adding it again restores them.',
      pin: 'Pin',
      unpin: 'Unpin',
      pinned: 'Pinned',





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



      addedLabel: 'Added',
      enabledLabel: 'Enabled',
      viewMarket: 'Market',

      marketTitle: 'Workbench market',
      marketEmpty: 'This build ships no workbench entries. A catalog URL can list published ones.',
      marketEmptyHint: 'The quickest way is to generate one: the template is a runnable skeleton.',
      marketUnavailable: 'This environment has no plugin manager, so nothing can be installed from here.',
      marketInstalled: 'Installed v{version}',
      marketInstalledPlain: 'Installed',
      marketInstall: 'Install',
      marketInstalling: 'Installing…',
      marketUpdate: 'Update to v{version}',
      marketUpdating: 'Updating…',
      marketRemove: 'Uninstall',
      marketRemoving: 'Uninstalling…',
      marketAddToSidebar: 'Add to the worktable',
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
      diagnosticsBody: 'A workbench that failed to register or render is missing from the worktable list. Hand the reasons below to your development assistant.',
      diagnosticsHide: 'Hide',
      diagnosticsShow: 'Show details',
      stageRegister: 'Registration',
      stageRender: 'Rendering',
      bundleInstalled: 'Installed v{version}',
      bundleMissing: 'Package not installed',
      bundleNotLoaded: 'Package installed, but its layer failed to load',
      bundleUnknown: 'Installation facts unavailable',
      refreshFacts: 'Refresh installation facts',






      consoleIdle: 'Idle',
      consoleBusy: 'Working',
      consoleNeed: 'Needs you',
      consoleDone: 'Run ended',



      consoleAck: 'Mark seen',













      errNotOwner: 'That conversation does not belong to this workbench, so its artifact cannot land here.',
      errArtifactUri: 'The artifact address is neither an http(s) URL nor a local path, so it was refused.',
      embedDeep: 'Nested too deeply; the frame will not render another level.',
      splitClose: 'Close the workbench',
      splitResize: 'Drag to resize',
      missingWorkbench: 'That workbench is not loaded: it may have been removed, or it failed to register.',

      drawerEmpty: 'No workbench yet. Install one from the market, or make one.',
      manageTitle: 'Workbenches',

      manageClose: 'Back to the conversation',
      backToDsh: 'Back to DSH',
      navMine: 'My workbenches',
      navMarket: 'Market',
      navInstalled: 'Installed',
      navAuthor: 'Make a workbench',
      railList: 'Workbenches',
      railListEmpty: 'No workbenches yet',
      railListCount: '{n}',
      railManage: 'Open the workbench list',
      layoutSettings: 'Layout settings',
      layoutSide: 'Conversation side',
      layoutSideLeft: 'Left',
      layoutSideRight: 'Right',
      layoutDefaults: 'When opening a workbench',
      layoutWorkbenchOpen: 'Expand the workbench',
      layoutWorkbenchClosed: 'Show the conversation only',
      layoutSession: 'Conversation default',
      layoutSessionOpen: 'Expanded',
      layoutSessionCollapsed: 'Collapsed',
      layoutHint: 'These preferences are kept in this browser.',
      layoutDone: 'Done',
      collapseSession: 'Collapse the conversation',
      expandSession: 'Expand the conversation',
      openWorkbenchPane: 'Open the workbench',
      hideWorkbenchPane: 'Hide the workbench',
      paneSelected: '“{title}” is selected',
      sectionMine: 'Added',
      sectionAvailable: 'Available',
      sectionMarket: 'Market',
      sectionInstalled: 'Installed packages',
      availableHint: 'These are installed and registered but not in the worktable list. Adding one pins it to the bottom-left of the rail.',
      folderChange: 'Change the project folder',
      runEndedHint: 'run ended does not mean the task succeeded',
      manageConsoleNote: 'Status is a read-only mirror of the Host snapshots; it calls no model.',
      drawerNoFolder: 'No folder',
      drawerSessionCount: '{n} conversation(s)',
      drawerNeedFolder: 'Give it a working directory first, so conversations can land there.',
      drawerNeedSession: 'This folder has no conversation yet.',


      marketAddSource: 'Add a source…',
      marketAddSourceTitle: 'Add an install source',
      marketAddSourceBody: 'A directory on this machine, or a Git repository pinned to one commit. The Host inspects it first: a package that is not a workbench, or a commit that is missing, is refused.',
      marketSourceKind: 'Source kind',
      marketSourceLocal: 'Local folder',
      marketSourceGit: 'Git repository',
      marketSourcePath: 'Folder',
      marketSourcePathHint: 'The directory holding the workbench package',
      marketSourceUrl: 'Repository URL',
      marketSourceCommit: 'Commit',
      marketSourceCommitHint: 'The full 40 characters, such as the output of git rev-parse HEAD; a branch name is refused.',
      marketSourceSub: 'Subdirectory (optional)',
      marketSourceSubHint: 'When the package lives inside a monorepo, such as packages/my-workbench',
      marketSourceAdd: 'Check and add',
      marketSourceAdding: 'Checking…',
      marketSourceAdded: 'Added.',
      marketSourceAddedNamed: 'Added {name}.',
      marketSourcePreview: 'Added {name} v{version}.',
      reload: 'Reload',
      reloading: 'Reloading…',
      reloadHint: 'This workbench changed on disk. After you build it, click here and the page loads the new version.',
      reloadNeedsRestart: 'This Host cannot reload in place; restart Harness to apply it.',
      splitSessions: 'Conversations in this folder',
      splitNew: 'New conversation',
      splitNewHint: 'Start a conversation in this workbench’s folder',


      setupOpen: 'Open the workbench',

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
      bag: [
        ['path', { d: 'M8.5 12.5h15l-1.1 12.4a2 2 0 0 1-2 1.8h-8.8a2 2 0 0 1-2-1.8L8.5 12.5Z' }],
        ['path', { d: 'M12.4 14.5V10a3.6 3.6 0 0 1 7.2 0v4.5' }],
      ],
      book: [
        ['path', { d: 'M8 7.4h8.1a3 3 0 0 1 3 3v18.2a2.6 2.6 0 0 0-2.6-2.6H8V7.4Z' }],
        ['path', { d: 'M28 7.4h-5.9a3 3 0 0 0-3 3v18.2a2.6 2.6 0 0 1 2.6-2.6H28V7.4Z' }],
      ],
      compass: [
        ['circle', { cx: 16, cy: 16, r: 10.6 }],
        ['path', { d: 'm20.6 11.4-2.3 6.4-6.4 2.3 2.3-6.4 6.4-2.3Z' }],
      ],
      plus: [
        ['path', { d: 'M16 7.4v17.2' }],
        ['path', { d: 'M7.4 16h17.2' }],
      ],
      chevronLeft: [['path', { d: 'M19.4 8.6 12 16l7.4 7.4' }]],
      chevronRight: [['path', { d: 'M12.6 8.6 20 16l-7.4 7.4' }]],
      sliders: [
        ['path', { d: 'M6 10h20' }],
        ['path', { d: 'M6 16h20' }],
        ['path', { d: 'M6 22h20' }],
        ['circle', { cx: 12, cy: 10, r: 2.4 }],
        ['circle', { cx: 20, cy: 16, r: 2.4 }],
        ['circle', { cx: 15, cy: 22, r: 2.4 }],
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

    /* ---- the session runtime mirror ------------------------------------ */

    /**
     * The frame's window onto the Host's conversation runtime.
     *
     * Three separate services describe a conversation here, and none of them is
     * a "session status" API: `sessions.list` has the rows, `uiSession.
     * sessionStatus` has the live flags, and `uiConversation` has turn
     * timings. The control room needs all three at once, so they are folded into
     * one snapshot behind one subscription.
     *
     * Nothing here writes, opens or activates a conversation. A status read that
     * woke a cold session would turn a read-only dashboard into a model call,
     * which is the one thing the control room must never do.
     */
    const runtime = {
      /** `sessions.list` store, when the composition has one. */
      list: null,
      /** `uiSession.sessionStatus` store, when it exists. */
      status: null,
      /** `uiConversation`, read for turn timings only. */
      conversation: null,
      /** `workspaces`, read for path -> sessionIds. */
      workspaces: null,
      /** The folded snapshot, or null before the first read. */
      snapshot: null,
      listeners: new Set(),
      /** Sessions whose run the frame saw stop; cleared when one runs again. */
      stopped: new Set(),
      previousRunning: new Map(),
      subscribe(listener) {
        this.listeners.add(listener)
        return () => { this.listeners.delete(listener) }
      },
      notify() {
        for (const listener of [...this.listeners]) {
          try {
            listener()
          } catch (error) {
            console.warn('nx-worktable: runtime listener failed', error)
          }
        }
      },
      /** Re-read the sources and publish one folded snapshot. */
      refresh() {
        const list = this.list
        if (list === null || list === undefined || typeof list.getSnapshot !== 'function') {
          if (this.snapshot !== null) {
            this.snapshot = null
            this.notify()
          }
          return null
        }
        this.snapshot = foldSessions(list.getSnapshot(), readStatuses(this.status), this)
        this.notify()
        return this.snapshot
      },
      /** Whether a conversation still exists, or undefined when nothing is known. */
      has(sessionId) {
        if (this.snapshot === null) return undefined
        return this.snapshot.byId[sessionId] !== undefined
      },
    }

    /** The live status map, or null when this composition has none. */
    function readStatuses(store) {
      if (store === null || store === undefined || typeof store.getSnapshot !== 'function') return null
      return store.getSnapshot() ?? null
    }

    /** One session's live status, from a Map-shaped or plain-object store. */
    function statusOf(statuses, id) {
      if (statuses === null) return undefined
      return typeof statuses.get === 'function' ? statuses.get(id) : statuses[id]
    }

    /**
     * Fold the Host's session rows into the shape a card needs.
     *
     * The completion edge is the subtle part. `completionUnread` clears when the
     * user opens the main view, so a card that only read it would go dark the
     * moment its conversation was opened — before the artifact handshake ran.
     * A run the frame *witnessed* stopping is therefore remembered until that
     * session runs again. Ended still never means succeeded.
     */
    function foldSessions(raw, statuses, tracker) {
      const rows = raw !== null && typeof raw === 'object' && raw.byId !== null && typeof raw.byId === 'object' ? raw.byId : {}
      const byId = {}
      const childrenOf = {}
      for (const [id, row] of Object.entries(rows)) {
        if (row === null || typeof row !== 'object') continue
        const parent = typeof row.parentId === 'string' ? row.parentId : undefined
        if (parent !== undefined) {
          childrenOf[parent] = childrenOf[parent] ?? []
          childrenOf[parent].push(id)
        }
        const status = statusOf(statuses, id)
        const running = typeof status?.running === 'boolean' ? status.running : row.running === true
        if (running) tracker.stopped.delete(id)
        else if (tracker.previousRunning.get(id) === true) tracker.stopped.add(id)
        tracker.previousRunning.set(id, running)
        const completed = running !== true
          && (tracker.stopped.has(id) || status?.completionUnread === true || row.completed === true)
        // A job's start is the most honest clock the Host has: it belongs to the
        // run, not to when this browser happened to look.
        let jobStartedAt = null
        for (const job of Array.isArray(raw.jobsBySession?.[id]) ? raw.jobsBySession[id] : []) {
          if (job?.status !== 'running' || !Number.isFinite(job?.startedAt)) continue
          if (jobStartedAt === null || job.startedAt < jobStartedAt) jobStartedAt = job.startedAt
        }
        byId[id] = {
          id,
          title: typeof row.displayTitle === 'string' && row.displayTitle !== '' ? row.displayTitle : id,
          updatedAt: typeof row.updatedAt === 'number' ? row.updatedAt : null,
          // A conversation's directory is the fact that ties it to a workbench.
          // Without it "which conversations live in this folder" cannot be
          // answered at all, and the frame would have to invent ownership.
          cwd: typeof row.cwd === 'string' && row.cwd !== '' ? row.cwd : undefined,
          // The Host retains the conversation the main column is showing; this
          // is the only way a plugin can know which one is on screen, and the
          // split needs it to label its own conversation picker honestly.
          mainView: typeof row.retainedBy?.mainView === 'number' && row.retainedBy.mainView > 0,
          running,
          completed,
          jobStartedAt,
          pending: status !== undefined && Object.hasOwn(status ?? {}, 'pendingInteraction')
            ? status.pendingInteraction ?? null
            : row.pendingInteraction ?? null,
          children: [],
        }
      }
      for (const [id, entry] of Object.entries(byId)) {
        const catalog = raw?.subagentsByParent?.[id] ?? raw?.projectionsBySession?.[id]?.values?.subagentCatalog
        const extra = Array.isArray(catalog)
          ? catalog.map(row => row?.sessionId ?? row?.id).filter(child => typeof child === 'string' && child !== id)
          : []
        entry.children = [...new Set([...(childrenOf[id] ?? []), ...extra])]
      }
      // The conversation the main column currently holds, if the Host says.
      let current = typeof raw.current === 'string' ? raw.current : undefined
      if (current === undefined) {
        for (const [id, row] of Object.entries(byId)) {
          if (row.mainView === true) {
            current = id
            break
          }
        }
      }
      // A deleted conversation must not leave a stuck timer behind.
      if (raw.phase === 'ready') {
        for (const id of [...tracker.previousRunning.keys()]) {
          if (byId[id] === undefined) {
            tracker.previousRunning.delete(id)
            tracker.stopped.delete(id)
          }
        }
      }
      return { byId, current, phase: typeof raw.phase === 'string' ? raw.phase : undefined }
    }

    /**
     * The identity of the state a card is showing.
     *
     * `done` says a run ended. `need:…` names pending interactions by
     * (session, kind, opaque key), so a *replacement* question is a different
     * identity and lights up again — acknowledging one question must never
     * acknowledge the next. The identity never contains the question itself.
     */
    function ackIdentityOf(entry, byId) {
      if (entry === null || entry === undefined) return null
      const ids = [entry.id, ...(entry.children ?? [])]
      const seen = []
      let identified = false
      for (const id of ids) {
        const pending = byId[id]?.pending
        if (pending === null || pending === undefined) continue
        const key = typeof pending.key === 'string' ? pending.key : ''
        if (key !== '') identified = true
        seen.push(JSON.stringify([id, String(pending.kind ?? ''), key]))
      }
      if (seen.length > 0) return identified ? 'need:' + [...new Set(seen)].sort().join('|') : 'need'
      return entry.running !== true && entry.completed === true ? 'done' : null
    }

    /** Status precedence: a pending question outranks a run, which outranks an ended run. */
    function statusRank(status) {
      return status === 'need' ? 3 : status === 'busy' ? 2 : status === 'done' ? 1 : 0
    }

    /** One session's card status. Ended never means succeeded. */
    function sessionStatusOf(entry) {
      if (entry === null || entry === undefined) return 'idle'
      if (entry.pending !== null && entry.pending !== undefined) return 'need'
      if (entry.running === true) return 'busy'
      if (entry.completed === true) return 'done'
      return 'idle'
    }

    /** The pending interaction's own kind, for the card's one-line reason. */
    function pendingKindOf(entry, byId) {
      const ids = [entry?.id, ...(entry?.children ?? [])].filter(id => typeof id === 'string')
      for (const id of ids) {
        const pending = byId[id]?.pending
        if (pending !== null && pending !== undefined && typeof pending.kind === 'string' && pending.kind !== '') {
          return pending.kind
        }
      }
      return ''
    }

    /**
     * How long the current turn has been running, or null when unknown.
     *
     * Reads only what the Host already holds in memory — a job's start, or a
     * turn timing — and never opens the conversation to find out. An unknown
     * start is reported as unknown rather than invented.
     */
    function runtimeMsOf(sessionId, now) {
      const entry = runtime.snapshot?.byId?.[sessionId]
      if (entry === null || entry === undefined || entry.running !== true) return null
      if (typeof entry.jobStartedAt === 'number') return Math.max(0, now - entry.jobStartedAt)
      let timings
      try {
        timings = runtime.conversation?.binding?.(sessionId)?.target?.('chat')?.getSnapshot?.()?.legacy?.turnTimings
      } catch {
        timings = undefined
      }
      const turns = timings === null || timings === undefined ? [] : typeof timings.values === 'function' ? [...timings.values()] : Object.values(timings)
      let started = null
      for (const turn of turns) {
        if (turn?.endTime !== null && turn?.endTime !== undefined) continue
        if (!Number.isFinite(turn?.startTime)) continue
        if (started === null || turn.startTime > started) started = turn.startTime
      }
      return started === null ? null : Math.max(0, now - started)
    }

    /** A duration a person can read: 12s, 4m 05s, 1h 02m. */
    function durationText(ms) {
      const seconds = Math.max(0, Math.floor(ms / 1000))
      if (seconds < 60) return `${String(seconds)}s`
      const minutes = Math.floor(seconds / 60)
      if (minutes < 60) return `${String(minutes)}m ${String(seconds % 60).padStart(2, '0')}s`
      return `${String(Math.floor(minutes / 60))}h ${String(minutes % 60).padStart(2, '0')}m`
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
/* One workbench, one line: glyph, title and facts, then the actions at the far
   right. Without these two rules the row is a column of unstyled divs, which is
   exactly how it looked. */
.nxw-wrow { display: flex; align-items: center; gap: 10px; padding: 7px 8px; margin: 0 -8px; border-radius: 9px; min-width: 0; }
@media (hover: hover) { .nxw-wrow:hover { background: var(--dsw-alias-interactive-bg-hover); } }
.nxw-wrow:focus-within { background: var(--dsw-alias-interactive-bg-hover); }
.nxw-row-actions { flex: none; display: flex; align-items: center; gap: 4px; margin-left: auto; }
/* Ordering and removal are secondary: visible on hover, on keyboard focus, and
   always on a touch screen where there is no hover to reveal them. */
.nxw-row-actions .nxw-btn-ghost { opacity: 0; transition: opacity 120ms ease; }
.nxw-wrow:hover .nxw-btn-ghost, .nxw-wrow:focus-within .nxw-btn-ghost { opacity: 1; }
@media (hover: none) { .nxw-row-actions .nxw-btn-ghost { opacity: 1; } }
@media (prefers-reduced-motion: reduce) { .nxw-row-actions .nxw-btn-ghost { transition: none; } }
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
.nxw-grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(232px, 1fr)); }
.nxw-ccard { position: relative; display: grid; gap: 9px; padding: 14px 15px; border-radius: 13px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); min-width: 0; }
.nxw-ccard[data-status="busy"] { border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 46%, var(--dsw-alias-border-l1)); }
.nxw-ccard[data-status="need"] { border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 55%, var(--dsw-alias-border-l1)); }
/* Loud only when it is asking for the user; an ended run is quiet and neutral. */
.nxw-ccard[data-glow="true"][data-status="need"] { box-shadow: 0 0 0 1px color-mix(in srgb, var(--dsw-alias-state-warn-primary) 34%, transparent), 0 8px 26px color-mix(in srgb, var(--dsw-alias-state-warn-primary) 16%, transparent); }
.nxw-ccard[data-glow="true"][data-status="done"] { box-shadow: 0 0 0 1px color-mix(in srgb, var(--dsw-alias-state-done-primary) 30%, transparent), 0 6px 20px color-mix(in srgb, var(--dsw-alias-state-done-primary) 12%, transparent); }
.nxw-ccard-head { display: flex; align-items: center; gap: 8px; min-width: 0; }
.nxw-ccard-name { flex: 1 1 auto; min-width: 0; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nxw-ccard-meta { display: flex; flex-wrap: wrap; gap: 4px 10px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.nxw-ccard-reason { margin: 0; font-size: 12.5px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.nxw-ccard-actions { display: flex; gap: 6px; flex-wrap: wrap; }
.nxw-status { flex: none; display: inline-flex; align-items: center; gap: 5px; padding: 1px 8px; border-radius: 999px; font-size: 11.5px; font-weight: 560; border: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.nxw-dot { width: 7px; height: 7px; border-radius: 50%; background: currentColor; }
.nxw-status[data-status="busy"] { color: var(--dsw-alias-brand-primary); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 40%, transparent); }
.nxw-status[data-status="busy"] .nxw-dot { animation: nxw-breathe 1.6s ease-in-out infinite; }
.nxw-status[data-status="need"] { color: var(--dsw-alias-state-warn-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 45%, transparent); }
.nxw-status[data-status="done"] { color: var(--dsw-alias-state-done-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-done-primary) 40%, transparent); }
@keyframes nxw-breathe { 0%, 100% { opacity: 1 } 50% { opacity: .35 } }
@media (prefers-reduced-motion: reduce) { .nxw-status[data-status="busy"] .nxw-dot { animation: none } }
.nxw-path { font-size: 12.5px; overflow-wrap: anywhere; margin: 0; }
/*
 * The drawer is an item of the Host's footer row, and that row is a flex ROW
 * (footerActions has display: flex). Two consequences, both learned the hard
 * way:
 *
 * 1. It must claim its own width. A flex item sizes to its content on the main
 *    axis, so width: auto does not mean "the full sidebar" here.
 * 2. It must NOT set container-type: inline-size. That applies inline-size
 *    containment, which makes a flex item ignore its own content when sizing —
 *    and the width collapses to 0. Every container query then matches the
 *    narrowest branch, so the drawer rendered as a vertical rail inside a WIDE
 *    sidebar. Measured: 300px as a block child, 0px as a flex-row item.
 */
.nxw-drawer { display: grid; gap: 6px; padding: 6px 0 10px; min-width: 0; flex: 1 1 auto; width: 100%; box-sizing: border-box; }

.nxw-drawer-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 0 6px; min-width: 0; }
/* The title shrinks and ellipsises; it never disappears, because a section
   header without its heading is a row of unexplained glyphs. */
.nxw-drawer-title { margin: 0; min-width: 0; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; font-weight: 650; letter-spacing: .05em; text-transform: uppercase; color: var(--dsw-alias-label-secondary); }
.nxw-drawer-actions { display: flex; align-items: center; gap: 2px; margin-left: auto; }
/* Same box the Host's own section headers use: a 28px square, a small radius
   and a hover fill — so this row lines up with "Workspaces" above it instead of
   reading as a row of tiny text glyphs. */
.nxw-iconbtn { flex: none; display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; padding: 0; border: 0; border-radius: var(--dsw-radius-sm, 6px); background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; }
@media (hover: hover) { .nxw-iconbtn:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); } }
.nxw-iconbtn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }
/* The page shell: a header that owns the tabs, and one scrolling body. */
.nxw-page { display: flex; flex-direction: column; height: 100%; min-height: 0; overflow: hidden; }
.nxw-page-head { flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 12px clamp(14px, 3vw, 36px) 8px; }
.nxw-page-head .nxw-title { font-size: 17px; margin: 0; }
.nxw-tabs { flex: 0 0 auto; display: flex; align-items: flex-end; gap: 2px; min-width: 0; padding: 0 clamp(14px, 3vw, 36px); border-bottom: 1px solid var(--dsw-alias-border-l1); }
.nxw-tab { flex: none; font: inherit; font-size: 13px; font-weight: 540; color: var(--dsw-alias-label-secondary); background: none; border: 0; border-bottom: 2px solid transparent; padding: 7px 10px; margin-bottom: -1px; cursor: pointer; border-radius: var(--dsw-radius-sm, 6px) var(--dsw-radius-sm, 6px) 0 0; }
@media (hover: hover) { .nxw-tab:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); } }
.nxw-tab[aria-selected="true"] { color: var(--dsw-alias-label-primary); border-bottom-color: var(--dsw-alias-brand-primary); font-weight: 620; }
.nxw-tab:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }
.nxw-tab-author { margin-left: auto; flex: none; }
.nxw-empty-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
.nxw-drawer-empty { margin: 0; padding: 2px 7px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.nxw-drawer-list { display: grid; gap: 2px; padding: 0 6px; min-width: 0; }
.nxw-dcard { display: flex; align-items: center; gap: 8px; width: 100%; min-width: 0; padding: 6px 7px; border-radius: 9px; border: 1px solid transparent; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
@media (hover: hover) { .nxw-dcard:hover { background: var(--dsw-alias-bg-layer-2); } }
.nxw-dcard:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.nxw-dcard[data-active="true"] { background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l2); }
.nxw-dcard-icon { flex: none; display: grid; place-items: center; width: 20px; height: 20px; color: var(--dsw-alias-brand-primary); }
.nxw-dcard-body { flex: 1 1 auto; min-width: 0; display: grid; }
.nxw-dcard-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; font-weight: 560; }
.nxw-dcard-meta { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; color: var(--dsw-alias-label-secondary); }

.nxw-dot-status { flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--dsw-alias-label-secondary); }
.nxw-dot-status[data-status="busy"] { background: var(--dsw-alias-brand-primary); animation: nxw-breathe 1.6s ease-in-out infinite; }
.nxw-dot-status[data-status="need"] { background: var(--dsw-alias-state-warn-primary); }
.nxw-dot-status[data-status="done"] { background: var(--dsw-alias-state-done-primary); }

/*
 * The collapsed rail.
 *
 * Driven by the Host's own attribute, not by a width query. The Host already
 * decides whether its sidebar is collapsed and publishes that as
 * [data-sidebar-collapsed] on the frame; asking our own box how wide it is
 * was both a duplicate opinion AND actively broken (see the drawer rule
 * above: inline-size containment collapsed that box to 0px inside the
 * Host's flex row, so the narrow branch always won — in a wide sidebar).
 *
 * Rail geometry copies the Host's own rail controls: 36x36 boxes, 12px
 * rhythm, the md radius, all on one centre line. The heading is dropped,
 * following the Host, which sets max-width: 0 on its own collapsed labels:
 * WORKTABLE does not fit in 36px and clipping it to RKTABLE is worse.
 */
[data-sidebar-collapsed] .nxw-drawer { gap: 12px; }
[data-sidebar-collapsed] .nxw-drawer-head { flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 0; }
[data-sidebar-collapsed] .nxw-drawer-title { display: none; }
[data-sidebar-collapsed] .nxw-drawer-actions { flex-direction: column; align-items: center; margin-left: 0; margin-right: 0; gap: 12px; }
[data-sidebar-collapsed] .nxw-drawer-list { margin-top: 0; padding: 0; justify-items: center; gap: 12px; }
[data-sidebar-collapsed] .nxw-iconbtn { width: 36px; height: 36px; border-radius: var(--dsw-radius-md, 8px); }
[data-sidebar-collapsed] .nxw-dcard { width: 36px; height: 36px; padding: 0; justify-content: center; border-radius: var(--dsw-radius-md, 8px); }
[data-sidebar-collapsed] .nxw-dcard-body,
[data-sidebar-collapsed] .nxw-dcard-meta,
[data-sidebar-collapsed] .nxw-drawer-empty { display: none; }
.nxw-split { position: absolute; z-index: 2; display: flex; flex-direction: column; overflow: hidden; border-right: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); box-shadow: 2px 0 12px color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent); }
.nxw-split-head { flex: 0 0 auto; display: flex; align-items: center; gap: 8px; min-width: 0; padding: 5px 8px; border-bottom: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }
.nxw-split-name { flex: none; max-width: 40%; font-size: 12.5px; font-weight: 620; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nxw-split-folder { flex: 1 1 auto; min-width: 0; padding: 1px 5px; border: 1px solid transparent; border-radius: 6px; background: transparent; font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 11px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; direction: rtl; text-align: left; cursor: pointer; }
@media (hover: hover) { .nxw-split-folder:hover { border-color: var(--dsw-alias-border-l2); color: var(--dsw-alias-label-primary); } }
.nxw-split-folder:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.nxw-split-btn { flex: none; min-height: 24px; padding: 0 7px; font-size: 14px; line-height: 1; }
.nxw-split-reload { flex: none; min-height: 24px; padding: 0 9px; font-size: 12px; }
.nxw-split-pick { flex: 0 1 180px; min-width: 90px; min-height: 24px; padding: 1px 6px; font-size: 12px; }
.nxw-split-float { position: absolute; top: 8px; right: 8px; z-index: 3; display: grid; place-items: center; width: 26px; height: 26px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary); cursor: pointer; opacity: .6; }
.nxw-split-float:hover, .nxw-split-float:focus-visible { opacity: 1; border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-label-primary); }
.nxw-split-body { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
.nxw-split-body > * { flex: 1 1 auto; min-height: 0; }
.nxw-split-grip { position: absolute; top: 0; right: 0; bottom: 0; width: 6px; cursor: col-resize; background: transparent; }
.nxw-split-grip:hover, .nxw-split-grip:focus-visible { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, transparent); outline: none; }
@media (max-width: 720px) {
  .nxw-root { flex-direction: column; }
  .nxw-rail { flex: 0 0 auto; border-right: 0; border-bottom: 1px solid var(--dsw-alias-border-l1); }
  .nxw-rail-list { display: flex; overflow-x: auto; padding: 2px 8px 8px; }
  .nxw-rail-list .nxw-item { flex: 0 0 auto; width: auto; max-width: 220px; }
  .nxw-rail-foot { display: flex; border-top: 0; padding: 0 10px 10px; flex-wrap: wrap; }
}

/* ---- the full-screen worktable surface ------------------------------- */
.nxw-shell { position: absolute; inset: 0; z-index: 30; pointer-events: none !important; }
.nxw-shell--home { pointer-events: auto !important; background: var(--dsw-alias-bg-base); }
.nxw-srail { position: absolute; left: 0; top: 0; bottom: 0; z-index: 2; display: flex; flex-direction: column; width: auto; max-width: 44vw; min-width: 0; overflow: hidden; background: var(--dsw-alias-bg-layer-1); border-right: 1px solid var(--dsw-alias-border-l1); box-shadow: 2px 0 16px color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent); pointer-events: auto !important; }
.nxw-srail-top { flex: 0 0 auto; display: grid; gap: 9px; padding: 18px 12px 10px; }
.nxw-srail-brand { display: flex; align-items: center; gap: 10px; min-width: 0; padding: 0 6px 2px; }
.nxw-srail-logo { flex: none; display: grid; place-items: center; width: 30px; height: 30px; border-radius: 9px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-brand-primary); }
.nxw-srail-brandtext { min-width: 0; display: grid; line-height: 1.3; }
.nxw-srail-title { font-size: 14px; font-weight: 650; }
.nxw-srail-sub { font-size: 11px; color: var(--dsw-alias-label-secondary); }
.nxw-srail-back { display: flex; align-items: center; gap: 6px; width: 100%; padding: 7px 9px; border-radius: 8px; border: 1px solid transparent; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12.5px; text-align: left; cursor: pointer; }
@media (hover: hover) { .nxw-srail-back:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); } }
.nxw-srail-back:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.nxw-srail-nav { display: grid; gap: 2px; padding: 2px 0; }
.nxw-srail-item { display: flex; align-items: center; gap: 9px; width: 100%; padding: 8px 9px; border-radius: 9px; border: 1px solid transparent; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 13px; text-align: left; cursor: pointer; min-width: 0; }
@media (hover: hover) { .nxw-srail-item:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); } }
.nxw-srail-item[aria-current="page"] { background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l2); color: var(--dsw-alias-label-primary); font-weight: 580; }
.nxw-srail-item:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.nxw-srail-spacer { flex: 1 1 auto; min-height: 10px; }
.nxw-srail-bottom { flex: 0 1 auto; min-height: 0; max-height: 56%; display: flex; flex-direction: column; gap: 6px; padding: 10px 8px 12px; border-top: 1px solid var(--dsw-alias-border-l1); }
.nxw-srail-head { display: flex; align-items: center; gap: 6px; padding: 0 4px; min-width: 0; }
.nxw-srail-head-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11px; font-weight: 650; letter-spacing: .05em; text-transform: uppercase; color: var(--dsw-alias-label-secondary); }
.nxw-srail-count { flex: none; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.nxw-srail-head .nxw-iconbtn { margin-left: auto; }
.nxw-srail-list { flex: 1 1 auto; min-height: 0; overflow: auto; display: grid; gap: 2px; align-content: start; padding-right: 2px; }
.nxw-srail-wb { display: flex; align-items: center; gap: 8px; width: 100%; min-width: 0; padding: 7px 8px; border-radius: 9px; border: 1px solid transparent; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
@media (hover: hover) { .nxw-srail-wb:hover { background: var(--dsw-alias-bg-layer-2); } }
.nxw-srail-wb[data-active="true"] { background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l2); }
.nxw-srail-wb:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.nxw-srail-wb:disabled { opacity: .6; cursor: default; }
.nxw-srail-wb-icon { flex: none; display: grid; place-items: center; width: 20px; height: 20px; color: var(--dsw-alias-brand-primary); }
.nxw-srail-wb-body { flex: 1 1 auto; min-width: 0; display: grid; }
.nxw-srail-wb-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12.5px; font-weight: 560; }
.nxw-srail-wb-meta { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 10.5px; color: var(--dsw-alias-label-secondary); }
.nxw-srail-empty { margin: 0; padding: 4px 8px; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.nxw-srail-settings { flex: none; display: flex; align-items: center; gap: 8px; width: 100%; padding: 7px 9px; border-radius: 8px; border: 1px solid transparent; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12.5px; cursor: pointer; }
@media (hover: hover) { .nxw-srail-settings:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); } }
.nxw-srail-settings:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.nxw-home { position: absolute; left: 0; top: 0; right: 0; bottom: 0; margin-left: var(--nxw-rail-width, 260px); display: flex; flex-direction: column; overflow: hidden; background: var(--dsw-alias-bg-base); pointer-events: auto !important; }
.nxw-home-head { flex: 0 0 auto; display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; padding: 20px clamp(16px, 3vw, 40px) 10px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.nxw-home-heading { min-width: 0; display: grid; gap: 2px; }
.nxw-home-title { margin: 0; font-size: 20px; font-weight: 650; letter-spacing: -.01em; }
.nxw-home-sub { margin: 0; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.nxw-home-body { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
.nxw-home-body > .nxw-page { flex: 1 1 auto; min-height: 0; }
/* The home pages are a work surface, not a centred marketing column: start
   beside the rail and use the width the screen actually has. */
.nxw-home .nxw-inner { max-width: 1180px; margin-left: 0; }
.nxw-page--bare { height: 100%; }
.nxw-page--bare .nxw-scroll { flex: 1 1 auto; min-height: 0; }
.nxw-entry-hold { height: 100%; background: var(--dsw-alias-bg-base); }
.nxw-spane { position: absolute; z-index: 2; display: flex; flex-direction: column; overflow: hidden; background: var(--dsw-alias-bg-base); pointer-events: auto !important; }
.nxw-spane--right { border-left: 1px solid var(--dsw-alias-border-l1); box-shadow: -2px 0 16px color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent); }
.nxw-spane--left { border-right: 1px solid var(--dsw-alias-border-l1); box-shadow: 2px 0 16px color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent); }
.nxw-spane-head { flex: 0 0 auto; display: flex; align-items: center; gap: 8px; min-width: 0; padding: 5px 8px; border-bottom: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }
.nxw-spane-body { flex: 1 1 auto; min-height: 0; display: flex; flex-direction: column; overflow: hidden; }
.nxw-spane-body > * { flex: 1 1 auto; min-height: 0; }
.nxw-spane-grip { position: absolute; top: 0; bottom: 0; width: 8px; z-index: 3; cursor: col-resize; background: transparent; }
/* The pane clips its content, so the divider lives just inside its edge
   rather than hanging outside it where it would be ungrabbable. */
.nxw-spane--right .nxw-spane-grip { left: 0; }
.nxw-spane--left .nxw-spane-grip { right: 0; }
.nxw-spane-grip:hover, .nxw-spane-grip:focus-visible { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, transparent); outline: none; }
.nxw-spane-tools { position: absolute; top: 8px; right: 8px; z-index: 3; display: flex; align-items: center; gap: 6px; padding: 4px; border-radius: 10px; background: color-mix(in srgb, var(--dsw-alias-bg-overlay) 88%, transparent); border: 1px solid var(--dsw-alias-border-l1); }
.nxw-spane--bare .nxw-spane-tools { top: auto; bottom: 12px; right: 12px; }
.nxw-spane-tools .nxw-split-pick { flex: 0 1 200px; }
.nxw-shell-open { position: absolute; right: 20px; bottom: 20px; z-index: 3; display: inline-flex; align-items: center; gap: 7px; padding: 7px 13px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-overlay); color: var(--dsw-alias-label-primary); font: inherit; font-size: 12.5px; font-weight: 560; box-shadow: 0 6px 22px color-mix(in srgb, var(--dsw-alias-label-primary) 14%, transparent); cursor: pointer; pointer-events: auto !important; }
.nxw-shell-open:hover { border-color: var(--dsw-alias-brand-primary); }
.nxw-shell-open:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.nxw-layout-pop { position: absolute; left: calc(var(--nxw-rail-width, 260px) + 14px); top: 14px; z-index: 6; width: min(330px, calc(100vw - 40px)); display: grid; gap: 12px; padding: 16px; border-radius: 14px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-overlay); box-shadow: 0 18px 48px color-mix(in srgb, var(--dsw-alias-label-primary) 20%, transparent); pointer-events: auto !important; }
.nxw-layout-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.nxw-layout-title { margin: 0; font-size: 15px; font-weight: 650; }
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

    /** Longest artifact address accepted. */
    const MAX_ARTIFACT_URI = 2048

    /** How many artifacts one workbench may hold before the oldest is dropped. */
    const MAX_ARTIFACTS = 20

    /** How long an artifact stays claimable before it is considered stale. */
    const ARTIFACT_TTL = 15 * 60_000

    /** Deepest panel embedding allowed, so two workbenches cannot nest forever. */
    const MAX_EMBED_DEPTH = 2

    /**
     * Whether an artifact address is something a panel can open.
     *
     * A workbench may hand the frame a URL or a path, never a scheme that runs
     * in this page: `javascript:` in an anchor or an image source is the oldest
     * way to turn "here is my result" into code. Windows drive paths look like a
     * one-letter scheme, so they are recognised before the scheme test.
     *
     * @param {unknown} uri - the claimed address.
     * @returns {boolean} whether it may be routed.
     */
    function artifactUriOk(uri) {
      if (typeof uri !== 'string') return false
      const value = uri.trim()
      if (value === '' || value.length > MAX_ARTIFACT_URI) return false
      if (/[\u0000-\u001f]/u.test(value)) return false
      if (/^[a-zA-Z]:[\\/]/u.test(value)) return true
      const scheme = /^([a-zA-Z][a-zA-Z0-9+.-]*):/u.exec(value)
      if (scheme === null) return true
      const name = scheme[1].toLowerCase()
      return name === 'http' || name === 'https'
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
      // Artifacts are a hand-off, not a document: they live in memory, expire,
      // and are consumed once. A reload gives the panel a chance to rebuild them
      // from its own source, which is the only copy that matters.
      const artifacts = new Map()
      let artifactSeq = 0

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
        /** Has this workbench's build changed on disk since the page last looked? */
        async freshness(name) {
          const url = new URL(`${API}/freshness`, document.baseURI)
          url.searchParams.set('name', name)
          const response = await fetch(url.href, { credentials: 'same-origin', cache: 'no-store', headers: { accept: 'application/json' } })
          const value = await response.json().catch(() => ({}))
          if (!response.ok || value.ok !== true) {
            throw Object.assign(new Error(value?.error?.message ?? `HTTP ${String(response.status)}`), {
              code: typeof value?.error?.code === 'string' ? value.error.code : 'failed',
            })
          }
          return value.result
        },
        /** Dispose and re-evaluate one bundle, so the next refresh loads the new build. */
        reloadBundle(name) {
          return mutate('/reload', { method: 'POST', body: { name } })
        },

        /** Ask the Host what a spec would install, without installing it. */
        inspectSpec(spec) {
          return mutate('/catalog/inspect', { method: 'POST', body: { spec } })
        },
        /**
         * Add a source to the user's own catalog.
         *
         * The Host inspects it and takes the package identity from its own
         * answer, so this cannot register a name the source does not have.
         */
        addCatalogEntry(input) {
          return mutate('/catalog/entries', { method: 'POST', body: input })
        },
        /** Forget one entry the user added. */
        removeCatalogEntry(name) {
          return mutate(`/catalog/entries/${encodeURIComponent(name)}`, { method: 'DELETE', body: {} })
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

        /* ---- facts the Host keeps, read here ----------------------------- */

        /**
         * The project folder of a workbench, or '' when none is set.
         * It is the Host's fact because it decides where conversations start.
         */
        folderOf(id) {
          const folder = snapshot?.folders?.[id]
          return typeof folder === 'string' ? folder : ''
        },

        /** Set (or clear, with null) the project folder of a workbench. */
        setFolder(id, folder) {
          const clear = folder === null || folder === undefined || folder === ''
          return mutate(`/workbenches/${encodeURIComponent(id)}/folder`, {
            method: 'POST',
            body: clear ? { clear: true } : { folder },
          })
        },

        /** The acknowledgement identity the user last saw for one conversation. */
        ackFor(sessionId) {
          const identity = snapshot?.acks?.[sessionId]
          return typeof identity === 'string' ? identity : undefined
        },

        /** Mark one conversation as seen (or clear it with null). */
        setAck(sessionId, identity) {
          const clear = identity === null || identity === undefined || identity === ''
          return mutate(`/sessions/${encodeURIComponent(sessionId)}/ack`, {
            method: 'POST',
            body: clear ? { clear: true } : { identity },
          })
        },

        /* ---- the read-only runtime mirror --------------------------------- */

        /** The folded session runtime, for panels that want to show status. */
        get runtime() { return runtime },

        /* ---- artifacts ----------------------------------------------------- */

        /**
         * Hand one result from a conversation to the workbench that owns it.
         *
         * The ownership check is the whole point: a workbench may only mount
         * results produced by a conversation it owns, so a buggy or hostile panel
         * cannot pull someone else's work into its own surface. The address is
         * also refused unless it is an http(s) URL or a path.
         *
         * @param {{ workbenchId: string, sessionId: string, paneId?: string, kind?: string, uri: string, title?: string }} input - the claim.
         * @returns {object} the recorded artifact, delivered to the panel by the frame.
         */
        claimArtifact(input) {
          const workbenchId = typeof input?.workbenchId === 'string' ? input.workbenchId : ''
          if (!providers.some(entry => entry.id === workbenchId)) {
            throw Object.assign(new Error('nx-worktable: ' + (workbenchId === '' ? 'a workbench id is required' : workbenchId + ' is not a registered workbench')), { code: 'not-registered', status: 404 })
          }
          const sessionId = typeof input?.sessionId === 'string' ? input.sessionId : ''
          if (sessionId === '' || snapshot?.sessionBindings?.[sessionId] !== workbenchId) {
            throw Object.assign(new Error('nx-worktable: that conversation does not belong to this workbench'), { code: 'not-owner', status: 409 })
          }
          if (!artifactUriOk(input?.uri)) {
            throw Object.assign(new Error('nx-worktable: an artifact address must be an http(s) URL or a path'), { code: 'invalid-field', status: 400 })
          }
          artifactSeq += 1
          const now = Date.now()
          const item = {
            id: `artifact-${String(now)}-${String(artifactSeq)}`,
            workbenchId,
            sessionId,
            paneId: typeof input?.paneId === 'string' && input.paneId !== '' ? input.paneId : 'default',
            kind: typeof input?.kind === 'string' && input.kind !== '' ? input.kind : 'link',
            uri: input.uri.trim(),
            title: typeof input?.title === 'string' ? input.title.slice(0, 200) : '',
            at: now,
          }
          const kept = (artifacts.get(workbenchId) ?? []).filter(existing => now - existing.at < ARTIFACT_TTL)
          artifacts.set(workbenchId, [...kept, item].slice(-MAX_ARTIFACTS))
          notify()
          return item
        },

        /** Artifacts waiting for one workbench, oldest first. */
        artifactsOf(workbenchId, now = Date.now()) {
          const list = artifacts.get(workbenchId) ?? []
          const live = list.filter(item => now - item.at < ARTIFACT_TTL)
          if (live.length !== list.length) artifacts.set(workbenchId, live)
          return live.slice()
        },

        /** Take (and consume) artifacts for one pane, or for the whole workbench. */
        takeArtifacts(workbenchId, paneId) {
          const list = this.artifactsOf(workbenchId)
          const taken = paneId === undefined ? list : list.filter(item => item.paneId === paneId)
          const kept = paneId === undefined ? [] : list.filter(item => item.paneId !== paneId)
          artifacts.set(workbenchId, kept)
          if (taken.length > 0) notify()
          return taken
        },

        /** Forget one artifact the panel chose not to mount. */
        dropArtifact(id) {
          let removed = false
          for (const [owner, list] of artifacts) {
            const next = list.filter(item => item.id !== id)
            if (next.length === list.length) continue
            artifacts.set(owner, next)
            removed = true
          }
          if (removed) notify()
          return removed
        },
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
        /**
         * Registered workbenches the user has not added to the sidebar.
         *
         * This is the list that makes removal reversible. Without it, removing a
         * workbench from the drawer is a one-way door: the package is still
         * installed and still registered, but nothing on screen names it, so
         * there is nowhere to add it back from. That is exactly the bug this
         * method exists to fix.
         *
         * A provider whose package the profile no longer holds is included too —
         * it is still loaded, and it is the frame's only way to say "this one is
         * here, add it or remove the package".
         */
        availableWorkbenches() {
          const state = snapshot
          const added = new Set(state?.added ?? [])
          return providers
            .filter(entry => !added.has(entry.id))
            .map(entry => ({
              ...entry,
              installed: bundleFacts.bundles.some(bundle => bundle.name === entry.id),
            }))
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
        // Registered but not added. Without this the page cannot offer a removed
        // workbench back, and removal becomes a one-way door.
        available: service.availableWorkbenches(),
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
    function WorkbenchBody({ entry, service, sessionId, t, nav, fill = false, depth = 0 }) {
      const Panel = entry.Panel
      const sessions = service.sessionsOf(entry.id)
      const folder = service.folderOf(entry.id)
      const actions = useMemo(() => ({
        workbenchId: entry.id,
        note: entry.note,
        setNote: text => service.setNote(entry.id, text),
        sessions,
        sessionId,
        folder,
        setFolder: value => service.setFolder(entry.id, value),
        openSession: id => nav.openSession(id),
        startSession: options => nav.startWorkbenchSession(entry, options),
        bindSession: id => service.bindSession(id, entry.id),
        openFullPage: () => nav.openWorktable(),
        // The split is the only host now; "docked" keeps its published name
        // for panels built against the earlier API and means the same pane.
        openDocked: () => { void nav.openWorkbench(entry.id) },
        /**
         * Ask the Host for a directory.
         *
         * It returns a path and nothing else: adopting that path as the
         * workbench's project folder stays an explicit `setFolder` call, so a
         * picker that is merely browsed cannot silently move the project.
         */
        pickFolder: () => nav.pickDirectory(),
        /**
         * Hand a produced result to this workbench.
         *
         * The frame validates ownership (the conversation must belong to this
         * workbench) and the address (http(s) or a path), queues it, and
         * notifies every subscriber. A panel that is not mounted yet still gets
         * it on its next mount, because the queue outlives the component.
         */
        mountArtifact: input => service.claimArtifact({
          ...input,
          workbenchId: entry.id,
          sessionId: input?.sessionId ?? (typeof sessionId === 'string' ? sessionId : ''),
        }),
        artifacts: {
          claim: input => service.claimArtifact({ ...input, workbenchId: entry.id }),
          list: () => service.artifactsOf(entry.id),
          take: paneId => service.takeArtifacts(entry.id, paneId),
          drop: id => service.dropArtifact(id),
          subscribe: listener => service.subscribe(listener),
        },
        /**
         * Render another registered workbench inside this panel.
         *
         * This is how a workspace-shaped workbench (`frame: 'none'`) composes
         * the others instead of reimplementing them. Embedding is capped and a
         * panel can never embed itself, so two workbenches cannot nest forever.
         *
         * @returns {object | null} a React element, or null when the workbench is
         *   not registered, is this one, or the depth cap is reached.
         */
        embed: (id, options = {}) => {
          if (depth >= MAX_EMBED_DEPTH) return null
          if (typeof id !== 'string' || id === '' || id === entry.id) return null
          const target = service.provider(id)
          if (target === undefined) return null
          return h(WorkbenchBody, {
            entry: target,
            service,
            sessionId: options.sessionId,
            t,
            nav,
            fill: options.fill !== false,
            depth: depth + 1,
          })
        },
      }), [depth, entry, folder, nav, service, sessionId, sessions, t])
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

    /**
     * Which tab the workbenches page was last showing.
     *
     * Module scope on purpose: the page unmounts when the user opens a
     * conversation, and coming back to "market" should not mean walking back
     * to it.
     */
    let rememberedTab = 'mine'

    /** Status keys, so the card's label is translated rather than concatenated. */
    const STATUS_LABELS = {
      idle: 'consoleIdle', busy: 'consoleBusy', need: 'consoleNeed', done: 'consoleDone',
    }

    /** One workbench's status, aggregated over the conversations it owns. */
    function workbenchRuntimeOf(service, workbenchId, now) {
      const state = service.state
      const byId = runtime.snapshot?.byId ?? {}
      const sessionIds = Object.entries(state?.sessionBindings ?? {})
        .filter(([, owner]) => owner === workbenchId)
        .map(([id]) => id)
      const rows = sessionIds.map(id => byId[id]).filter(entry => entry !== undefined)
      let status = 'idle'
      let glow = false
      let focus = null
      for (const entry of rows) {
        const identity = ackIdentityOf(entry, byId)
        const acked = identity !== null && state?.acks?.[entry.id] === identity
        const next = sessionStatusOf(entry)
        // Acknowledging removes the call on the user's attention, not the fact:
        // the card still says "run ended", it just stops being loud about it.
        if (!acked && (next === 'need' || next === 'done')) glow = true
        if (statusRank(next) > statusRank(status)) status = next
        if (focus === null || statusRank(next) > statusRank(sessionStatusOf(focus))) focus = entry
      }
      // Which conversation the card speaks for: the one that needs attention,
      // else the one the workbench last opened, else the loudest one.
      const unacknowledged = rows.find((entry) => {
        const identity = ackIdentityOf(entry, byId)
        return identity !== null && state?.acks?.[entry.id] !== identity && sessionStatusOf(entry) !== 'idle'
      })
      const recentId = state?.recentSessions?.[workbenchId]
      const chosen = unacknowledged
        ?? (recentId === undefined ? undefined : byId[recentId])
        ?? focus
        ?? undefined
      const identity = chosen === undefined ? null : ackIdentityOf(chosen, byId)
      return {
        status,
        glow,
        focus: chosen,
        identity,
        acked: identity !== null && chosen !== undefined && state?.acks?.[chosen.id] === identity,
        pendingKind: chosen === undefined ? '' : pendingKindOf(chosen, byId),
        count: sessionIds.length,
        runtimeMs: chosen === undefined ? null : runtimeMsOf(chosen.id, now),
        children: chosen === undefined ? 0 : (chosen.children ?? []).length,
      }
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

    /**
     * Adding an install source to the user's own catalog.
     *
     * Three forms, one rule: the Host inspects the spec before anything is
     * written, so the market never records a source that cannot be installed.
     * A local directory and a Git repository are the two that make a workbench
     * reachable when it was never published.
     */
    function AddSourcePanel({ t, service, nav, onDone, onNotice }) {
      const [open, setOpen] = useState(false)
      const [mode, setMode] = useState('local')
      const [dir, setDir] = useState('')
      const [url, setUrl] = useState('')
      const [commit, setCommit] = useState('')
      const [sub, setSub] = useState('')
      const [busy, setBusy] = useState(false)
      const [failure, setFailure] = useState(null)
      const [preview, setPreview] = useState(null)

      if (!open) {
        return h('div', { className: 'nxw-actions', style: { marginBottom: 4 } },
          h('button', {
            type: 'button', className: 'nxw-btn nxw-btn-primary',
            onClick: () => { setOpen(true); setFailure(null); setPreview(null) },
          }, t('marketAddSource')),
        )
      }

      const pick = async () => {
        setFailure(null)
        try {
          const picked = await nav.pickDirectory()
          if (picked !== null && picked !== undefined) setDir(picked)
        } catch (error) {
          setFailure(error instanceof Error && error.message !== '' ? error.message : t('errGeneric'))
        }
      }

      const source = () => {
        if (mode === 'local') return { type: 'local', path: dir }
        if (mode === 'git') return {
          type: 'git',
          url: url.trim(),
          commit: commit.trim().toLowerCase(),
          ...(sub.trim() === '' ? {} : { path: sub.trim() }),
        }
        return null
      }

      const ready = mode === 'local' ? dir !== '' : url.trim() !== '' && /^[0-9a-f]{40}$/iu.test(commit.trim())

      const submit = async () => {
        setBusy(true)
        setFailure(null)
        try {
          const value = await service.addCatalogEntry({ source: source() })
          const entry = value.result?.entry
          setPreview(entry ?? null)
          setOpen(false)
          setDir('')
          setUrl('')
          setCommit('')
          setSub('')
          onNotice?.('ok', entry === undefined ? t('marketSourceAdded') : t('marketSourceAddedNamed', { name: entry.name }))
          onDone()
        } catch (error) {
          // The Host's refusals name the reason (not a bundle, commit missing,
          // package not found). Showing it is the difference between a usable
          // form and one that just says "failed".
          const message = typeof error?.message === 'string' && error.message !== '' ? error.message : errorText(t, error)
          setFailure(message)
        } finally {
          setBusy(false)
        }
      }

      return h('section', { className: 'nxw-card' },
        h('div', { className: 'nxw-card-head' },
          h('h2', { className: 'nxw-card-title' }, t('marketAddSourceTitle')),
          h('button', { type: 'button', className: 'nxw-btn nxw-btn-ghost', onClick: () => setOpen(false) }, t('cancel')),
        ),
        h('p', { className: 'nxw-muted nxw-small' }, t('marketAddSourceBody')),
        h('div', { className: 'nxw-actions', role: 'tablist', 'aria-label': t('marketSourceKind') },
          [['local', t('marketSourceLocal')], ['git', t('marketSourceGit')]].map(([id, label]) => h('button', {
            key: id,
            type: 'button',
            className: mode === id ? 'nxw-btn nxw-btn-primary' : 'nxw-btn',
            role: 'tab',
            'aria-selected': mode === id ? 'true' : 'false',
            onClick: () => { setMode(id); setFailure(null) },
          }, label)),
        ),
        mode === 'local'
          ? h('label', { className: 'nxw-field' },
            h('span', { className: 'nxw-label' }, t('marketSourcePath')),
            h('div', { className: 'nxw-actions' },
              h('input', {
                className: 'nxw-input', value: dir, readOnly: true, placeholder: t('marketSourcePathHint'),
                'aria-label': t('marketSourcePath'),
              }),
              h('button', { type: 'button', className: 'nxw-btn', onClick: () => void pick() }, t('authorPickDir')),
            ),
          )
          : h(React.Fragment, null,
            h('label', { className: 'nxw-field' },
              h('span', { className: 'nxw-label' }, t('marketSourceUrl')),
              h('input', {
                className: 'nxw-input', value: url, placeholder: 'https://github.com/owner/repo',
                onChange: event => setUrl(event.target.value),
              }),
            ),
            h('label', { className: 'nxw-field' },
              h('span', { className: 'nxw-label' }, t('marketSourceCommit')),
              h('input', {
                className: 'nxw-input', value: commit, placeholder: '40-character commit',
                onChange: event => setCommit(event.target.value),
              }),
              h('span', { className: 'nxw-muted nxw-small' }, t('marketSourceCommitHint')),
            ),
            h('label', { className: 'nxw-field' },
              h('span', { className: 'nxw-label' }, t('marketSourceSub')),
              h('input', {
                className: 'nxw-input', value: sub, placeholder: t('marketSourceSubHint'),
                onChange: event => setSub(event.target.value),
              }),
            ),
          ),
        failure === null ? null : h('p', { className: 'nxw-error', role: 'alert' }, failure),
        preview === null ? null : h('p', { className: 'nxw-note', role: 'status' }, t('marketSourcePreview', { name: preview.name, version: preview.version ?? '—' })),
        h('div', { className: 'nxw-actions' },
          h('button', {
            type: 'button', className: 'nxw-btn nxw-btn-primary',
            disabled: busy || !ready,
            onClick: () => void submit(),
          }, busy ? t('marketSourceAdding') : t('marketSourceAdd')),
        ),
      )
    }

    /** One catalog entry: install, update, remove, or add once installed. */
    function MarketEntry({ t, entry, busy, pending, onInstall, onRemove, onAdd, onOpen, added }) {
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
              entry.license ?? null,
            ].filter(part => part !== null && part !== '').join(' · ')),
          entry.error === undefined ? null : h('span', { className: 'nxw-error' }, entry.error),
        ),
        installed
          ? h(React.Fragment, null,
            // Installed says so once, and only claims a version when the profile
            // actually reported one: "已安装 v—" is a fact-shaped lie.
            h('span', { className: 'nxw-chip' },
              typeof entry.installedVersion === 'string' && entry.installedVersion !== ''
                ? t('marketInstalled', { version: entry.installedVersion })
                : t('marketInstalledPlain')),
            added
              ? h(React.Fragment, null,
                h('span', { className: 'nxw-chip' }, t('addedLabel')),
                // Installed *and* added: the useful action is opening it, not
                // reading its row. This is the "open" the market was missing.
                h('button', {
                  type: 'button', className: 'nxw-btn nxw-btn-primary', disabled: busy,
                  onClick: () => onOpen?.(entry.name),
                }, t('setupOpen')))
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
    function MarketView({ t, service, nav, onAdd, addedIds, onNotice, onAuthor }) {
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
        return h(React.Fragment, null,
          h('p', { className: 'nxw-error', role: 'alert' }, service.catalogFailure),
          h('button', { type: 'button', className: 'nxw-btn', onClick: () => { void service.loadCatalog() } }, t('retry')),
        )
      }
      if (catalog === null) {
        return h('div', { className: 'nxw-center' }, h('p', { className: 'nxw-muted' }, t('loading')))
      }

      return h(React.Fragment, null,
        // No page header: the tab already says "Market", and a second title here
        // collided with the page's own padding.
        catalog.description === '' ? null : h('p', { className: 'nxw-sub' }, catalog.description),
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
        h(AddSourcePanel, { t, service, nav, onDone: () => { void service.loadCatalog() }, onNotice }),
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
              onOpen: name => onOpen?.(name),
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

      return h(React.Fragment, null,
        // The tab is the title; the refresh is an action on this tab's facts.
        h('div', { className: 'nxw-actions' },
          h('button', {
            type: 'button', className: 'nxw-btn', disabled: busy,
            onClick: () => { setBusy(true); void service.loadBundles().finally(() => { setBusy(false) }) },
          }, t('refreshFacts')),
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
    function AuthorView({ t, service, nav, onNotice, onCreated }) {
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
            // Generating a workbench and then leaving the user to find it in a
            // list is where the old flow lost people. It is theirs now: add it
            // and open it, which is also the moment they pick its folder.
            const name = value.result?.name
            if (typeof name === 'string' && name !== '' && onCreated !== undefined) {
              await onCreated(name)
            }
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
      }, [created, onCreated, onNotice, service, t])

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

      return h(React.Fragment, null,
        // The intro sits in the same grid as the cards below it, so its text
        // starts on the card edge instead of running edge-to-edge above them.
        h('section', { className: 'nxw-card' },
          h('div', { className: 'nxw-card-head' },
            h('p', { className: 'nxw-sub' }, t('authorBody')),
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


    /* ---- the workbench drawer and the split workspace ------------------- */

    /**
     * Display preferences, kept in this browser on purpose.
     *
     * Drawer width, split width and whether the drawer is collapsed are not
     * *facts*: they describe this screen. Putting them in the Host document
     * would make two windows fight over one width, which is the opposite of
     * what a preference is. Nothing here decides where a conversation lives.
     */
    const UI_KEY = 'dsh.nx-worktable.ui.v1'

    /**
     * Display preferences, kept in this browser on purpose.
     *
     * - `splitWidth` is the workbench pane's share of the split.
     * - `side` is where the workbench sits relative to the conversation.
     * - `workbenchOpen` and `conversationCollapsed` are the defaults applied
     *   when a workbench is opened; the pane controls can still toggle them.
     *
     * They are not *facts* about a workbench, so they never enter the Host
     * document: two windows may reasonably disagree about them.
     */
    function readUiPrefs() {
      const fallback = { splitWidth: 0.55, side: 'left', workbenchOpen: true, conversationCollapsed: false }
      try {
        const raw = localStorage.getItem(UI_KEY)
        if (typeof raw !== 'string' || raw === '') return fallback
        const parsed = JSON.parse(raw)
        return {
          // A ratio, so a window resize keeps the same proportion.
          splitWidth: typeof parsed?.splitWidth === 'number' && parsed.splitWidth > 0.2 && parsed.splitWidth < 0.9
            ? parsed.splitWidth
            : fallback.splitWidth,
          side: parsed?.side === 'right' ? 'right' : 'left',
          workbenchOpen: parsed?.workbenchOpen !== false,
          conversationCollapsed: parsed?.conversationCollapsed === true,
        }
      } catch {
        return fallback
      }
    }

    function writeUiPrefs(patch) {
      try {
        localStorage.setItem(UI_KEY, JSON.stringify({ ...readUiPrefs(), ...patch }))
      } catch {}
    }

    /** The narrowest the worktable rail is allowed to be. */
    const RAIL_MIN = 260

    /**
     * The worktable surface is one state machine, not a page plus a drawer.
     *
     * - `closed` shows DSH exactly as it was;
     * - `home` is the full-screen worktable: rail, functions, and one content
     *   page;
     * - `workbench` keeps the rail, and shows the selected workbench beside the
     *   Host's own conversation.
     *
     * It is module scope rather than React state because two separate slots
     * (the main-panel entry and the frame-wide overlay) have to agree on it,
     * and the split engine outside React reads it as well.
     */
    const surface = {
      mode: 'closed',
      tab: rememberedTab,
      workbenchId: null,
      workbenchOpen: readUiPrefs().workbenchOpen,
      conversationCollapsed: readUiPrefs().conversationCollapsed,
      defaultWorkbenchOpen: readUiPrefs().workbenchOpen,
      defaultConversationCollapsed: readUiPrefs().conversationCollapsed,
      side: readUiPrefs().side,
      settingsOpen: false,
      notice: null,
      listeners: new Set(),
      subscribe(listener) {
        this.listeners.add(listener)
        return () => { this.listeners.delete(listener) }
      },
      notify() {
        for (const listener of [...this.listeners]) {
          try {
            listener()
          } catch (error) {
            console.warn('nx-worktable: surface listener failed', error)
          }
        }
      },
      /**
       * Apply a patch and publish it.
       * @param {object} patch - state members to change.
       */
      set(patch) {
        Object.assign(this, patch)
        this.notify()
      },
    }

    /** Subscribe a component to the surface state. */
    function useSurface() {
      const [, bump] = useState(0)
      useEffect(() => surface.subscribe(() => { bump(value => value + 1) }), [])
      return surface
    }

    /** A normalised path, for comparing what the Host reports with what the user chose. */
    function samePath(left, right) {
      if (typeof left !== 'string' || typeof right !== 'string') return false
      const norm = value => value.replace(/\\/gu, '/').replace(/\/+$/u, '').toLowerCase()
      return norm(left) === norm(right)
    }

    /**
     * The conversations that live in one directory.
     *
     * This is a *derivation*, not a stored binding: a workbench is its folder,
     * and every conversation created there belongs to it. Two sources have to
     * be merged because the Host keeps both:
     *
     * - a workspace's `sessionIds`, for conversations grouped under that path;
     * - each conversation's own `cwd`, for one created outside any workspace.
     *
     * A stored binding is still honoured, but only as a tie-break: the old
     * one-time claim must not hide a conversation that is genuinely in the
     * folder, nor drag in one that is not.
     *
     * @param {string} folder - the absolute project folder.
     * @returns {Array<object>} the rows, most recently updated first.
     */
    function sessionsInFolder(folder) {
      if (typeof folder !== 'string' || folder === '') return []
      const byId = runtime.snapshot?.byId ?? {}
      const found = new Set()
      let items = []
      try {
        items = runtime.workspaces?.list?.getSnapshot?.()?.items ?? []
      } catch {
        items = []
      }
      for (const item of Array.isArray(items) ? items : []) {
        if (!samePath(item?.path, folder)) continue
        for (const id of Array.isArray(item.sessionIds) ? item.sessionIds : []) {
          if (typeof id === 'string' && byId[id] !== undefined) found.add(id)
        }
      }
      for (const [id, row] of Object.entries(byId)) {
        if (samePath(row?.cwd, folder)) found.add(id)
      }
      return [...found]
        .map(id => byId[id])
        .filter(row => row !== undefined)
        .sort((left, right) => (right.updatedAt ?? 0) - (left.updatedAt ?? 0))
    }

    /**
     * The split workspace: a workbench on the left, the Host's own conversation
     * on the right.
     *
     * The Host gives a plugin one surface. It does not give a plugin a second
     * column, and the conversation is not a component a plugin can render. So
     * the only way to stand a workbench *beside* the conversation is to make
     * room for it: our panel renders in the frame-wide overlay, and the
     * conversation's own view area is moved out of the way with a margin.
     *
     * That is DOM surgery on the Host, and it is contained on purpose:
     *
     * - the anchor is found by a documented marker (`data-phase`), and its
     *   absence is not an error but a fallback (the docked right-Sidebar seat);
     * - every value we write is remembered and restored exactly, including the
     *   inline width variable the conversation publishes;
     * - a mutation of the style we wrote from outside closes the split instead
     *   of fighting for it, so two plugins cannot both squeeze the column.
     */
    /** A DOM observer constructor, whichever global carries it. */
    function observerCtor(name) {
      if (typeof globalThis?.[name] === 'function') return globalThis[name]
      const fromWindow = typeof window === 'undefined' ? undefined : window?.[name]
      return typeof fromWindow === 'function' ? fromWindow : null
    }

    const split = {
      active: false,
      /**
       * Bumped on every close.
       *
       * A split is anchored asynchronously — the conversation panel renders
       * after the call that asks for it — so an attempt can still be queued
       * when the user closes the pane. Without this, closing would be undone a
       * frame later by the attempt that was waiting.
       */
      epoch: 0,
      workbenchId: null,
      /** The workbench pane's width in pixels, resolved at anchor time. */
      width: 0,
      /** The workbench pane's share of the space right of the rail. */
      ratio: readUiPrefs().splitWidth,
      /** Geometry relative to the app frame: the rail ends at `left`, the pane at `right`. */
      geom: null,
      frame: null,
      frameLeft: 0,
      railWidth: RAIL_MIN,
      /** The current pane box, or null while the workbench pane is closed. */
      pane: null,
      root: null,
      header: null,
      viewArea: null,
      saved: {
        headerMarginLeft: '', headerMarginRight: '', viewMarginLeft: '', viewMarginRight: '',
        headerVisibility: '', viewVisibility: '', widthVar: '', hadWidthVar: false, rootInert: false,
      },
      /** True while this engine writes the styles it also observes. */
      writing: false,
      observers: { resize: null, mutation: null, yield: null },
      listeners: new Set(),

      subscribe(listener) {
        this.listeners.add(listener)
        return () => { this.listeners.delete(listener) }
      },
      notify() {
        for (const listener of [...this.listeners]) {
          try {
            listener()
          } catch (error) {
            console.warn('nx-worktable: split listener failed', error)
          }
        }
      },

      /** The Host's conversation frame, or null when this composition has none. */
      findRoot() {
        const nodes = [...document.querySelectorAll('[data-phase]')]
        let best = null
        let bestRank = Infinity
        for (const node of nodes) {
          if (node.tagName === 'TEXTAREA' || node.tagName === 'INPUT') continue
          // The conversation frame holds the header and the content: two
          // children. The composer's own phase marker does not.
          if (node.children.length < 2) continue
          if (node.parentElement?.closest('[data-phase]') !== null && node.parentElement?.closest('[data-phase]') !== undefined) continue
          const phase = node.dataset.phase
          const rank = phase === 'active' ? 0 : phase === 'hero' ? 1 : 2
          if (rank < bestRank) {
            bestRank = rank
            best = node
          }
        }
        return best
      },

      /** The app frame: where overlay coordinates start. */
      findFrame() {
        if (typeof document === 'undefined') return null
        const layer = document.querySelector('[data-shell-overlay]')
        if (layer?.parentElement) return layer.parentElement
        const root = this.findRoot()
        return root?.offsetParent ?? null
      },

      /** Measure the frame and the conversation children the margins belong on. */
      anchor() {
        const root = this.findRoot()
        const frameElement = this.findFrame()
        let frameRect = null
        if (frameElement !== null && frameElement !== undefined) {
          frameRect = frameElement.getBoundingClientRect()
          if ((frameRect.width ?? 0) <= 0 || (frameRect.height ?? 0) <= 0) frameRect = null
        }
        if (frameRect === null && root !== null) {
          // jsdom (and some embedded hosts) have no measured app frame: the
          // conversation root is then the only box to measure against.
          const rect = root.getBoundingClientRect()
          frameRect = { left: 0, top: 0, right: rect.right, bottom: rect.bottom, width: rect.right, height: rect.bottom }
        }
        if (frameRect === null) {
          this.root = null
          this.geom = null
          return false
        }
        this.frame = {
          left: frameRect.left ?? 0,
          top: frameRect.top ?? 0,
          right: frameRect.right ?? frameRect.width ?? 0,
          bottom: frameRect.bottom ?? frameRect.height ?? 0,
          width: frameRect.width ?? 0,
          height: frameRect.height ?? 0,
        }
        this.frameLeft = this.frame.left
        if (root === null) {
          // A composition without a conversation still gets a stage: the rail
          // covers the navigation column and the workbench fills the rest.
          this.root = null
          this.header = null
          this.viewArea = null
          this.railWidth = RAIL_MIN
          const frameWidth = this.frame.width || (RAIL_MIN + 320)
          this.geom = {
            left: RAIL_MIN,
            right: Math.max(RAIL_MIN + 320, frameWidth),
            top: 0,
            bottom: this.frame.height || 0,
            width: Math.max(320, frameWidth - RAIL_MIN),
          }
          return true
        }
        const header = root.children[0]
        const viewArea = root.children[1] ?? root.children[0]
        if (viewArea === undefined) return false
        const rect = root.getBoundingClientRect()
        this.root = root
        this.header = header ?? null
        this.viewArea = viewArea
        this.geom = {
          left: Math.max(0, rect.left - this.frame.left),
          right: Math.max(0, rect.right - this.frame.left),
          top: Math.max(0, rect.top - this.frame.top),
          bottom: Math.max(0, rect.bottom - this.frame.top),
          width: rect.width,
        }
        // The rail covers the Host's navigation column exactly when it is wide
        // enough; when that column is collapsed, the rail keeps its own minimum
        // and the conversation is pushed the rest of the way.
        this.railWidth = Math.max(RAIL_MIN, Math.round(this.geom.left))
        return true
      },

      /** The workbench pane box for the current state, or null when it is closed. */
      computePane() {
        if (this.geom === null) return null
        if (surface.workbenchOpen !== true) return null
        const available = Math.max(320, this.geom.right - this.railWidth)
        if (surface.conversationCollapsed === true) {
          return { left: this.railWidth, top: 0, width: available, height: this.geom.bottom }
        }
        // On a narrow frame neither side can keep 320px; split what is there.
        const minPane = available < 640 ? Math.max(160, Math.round(available * 0.4)) : 320
        const maxPane = Math.max(minPane, available - (available < 640 ? minPane : 320))
        const width = Math.round(Math.min(Math.max(minPane, available * this.ratio), maxPane))
        // `surface.side` is the conversation's side; the workbench takes the
        // opposite one. The default (conversation left) is therefore the
        // workbench on the right.
        const workbenchRight = surface.side !== 'right'
        const left = workbenchRight ? this.geom.right - width : this.railWidth
        this.width = width
        return { left, top: 0, width, height: this.geom.bottom }
      },

      /**
       * Make room: push the conversation away from the rail and, when it is
       * open, away from the workbench pane.
       *
       * Both children move, not just the content: a header that stayed at the
       * old edge while the messages shifted is the "almost working" look this
       * kind of surgery produces when it is done halfway.
       */
      apply() {
        const { viewArea, header, root, geom } = this
        if (geom === null) return
        this.writing = true
        this.pane = this.computePane()
        try {
          if (root === null || viewArea === null || viewArea === undefined) {
            this.notify()
            return
          }
          const base = Math.max(0, this.railWidth - geom.left)
          const gap = 10
          const collapsed = surface.workbenchOpen === true && surface.conversationCollapsed === true
          const pane = this.pane
          let left = base
          let right = 0
          if (pane !== null && !collapsed) {
            // The workbench is on the opposite side of the conversation.
            if (surface.side !== 'right') right = pane.width + gap
            else left = base + pane.width + gap
          }
          viewArea.style.marginLeft = left + 'px'
          viewArea.style.marginRight = right + 'px'
          viewArea.style.visibility = collapsed ? 'hidden' : ''
          this.applied = { left: left + 'px', right: right + 'px' }
          if (header !== null && header !== undefined) {
            header.style.marginLeft = left + 'px'
            header.style.marginRight = right + 'px'
            header.style.visibility = collapsed ? 'hidden' : ''
          }
          if (collapsed) root.setAttribute('inert', '')
          else root.removeAttribute('inert')
          // The conversation publishes its own content width and clamps it to a
          // minimum; without pinning it, a squeezed column overflows instead of
          // narrowing.
          const conversationWidth = Math.max(240, Math.round(geom.width - left - right))
          root.style.setProperty('--dsh-chat-user-width', conversationWidth + 'px')
        } finally {
          this.writing = false
        }
        this.notify()
      },

      /** Remember what was there before the first margin, once. */
      remember() {
        const { viewArea, header, root } = this
        this.saved = {
          headerMarginLeft: header?.style?.marginLeft ?? '',
          headerMarginRight: header?.style?.marginRight ?? '',
          viewMarginLeft: viewArea?.style?.marginLeft ?? '',
          viewMarginRight: viewArea?.style?.marginRight ?? '',
          headerVisibility: header?.style?.visibility ?? '',
          viewVisibility: viewArea?.style?.visibility ?? '',
          widthVar: root?.style?.getPropertyValue('--dsh-chat-user-width') ?? '',
          hadWidthVar: (root?.style?.getPropertyValue('--dsh-chat-user-width') ?? '') !== '',
          rootInert: root?.hasAttribute?.('inert') === true,
        }
      },

      /** Put the conversation back exactly where it was. */
      restore() {
        const { viewArea, header, root } = this
        if (viewArea !== null && viewArea !== undefined) {
          viewArea.style.marginLeft = this.saved.viewMarginLeft
          viewArea.style.marginRight = this.saved.viewMarginRight
          viewArea.style.visibility = this.saved.viewVisibility
        }
        if (header !== null && header !== undefined) {
          header.style.marginLeft = this.saved.headerMarginLeft
          header.style.marginRight = this.saved.headerMarginRight
          header.style.visibility = this.saved.headerVisibility
        }
        if (root !== null && root !== undefined) {
          if (this.saved.hadWidthVar) root.style.setProperty('--dsh-chat-user-width', this.saved.widthVar)
          else root.style.removeProperty('--dsh-chat-user-width')
          if (this.saved.rootInert) root.setAttribute('inert', '')
          else root.removeAttribute('inert')
        }
      },

      /**
       * Open the split for one workbench.
       * @param {string} workbenchId - the workbench to show.
       * @param {number} [ratio] - the pane's share of the space beside the rail.
       * @returns {boolean} whether there was a frame to anchor against.
       */
      open(workbenchId, ratio = readUiPrefs().splitWidth) {
        if (this.active && this.workbenchId === workbenchId) {
          this.apply()
          return true
        }
        if (this.active) this.close()
        this.ratio = ratio
        if (!this.anchor()) return false
        this.remember()
        this.workbenchId = workbenchId
        this.active = true
        this.apply()
        this.observe()
        this.notify()
        return true
      },

      /** Re-measure and re-apply without changing what is open. */
      refresh() {
        if (!this.active) return
        if (this.geom === null || (this.root !== null && !this.root.isConnected)) {
          if (!this.anchor()) {
            this.close()
            return
          }
        } else {
          this.anchor()
        }
        this.apply()
      },

      close() {
        this.epoch += 1
        if (!this.active) return
        this.active = false
        this.workbenchId = null
        this.unobserve()
        this.restore()
        this.root = null
        this.header = null
        this.viewArea = null
        this.geom = null
        this.pane = null
        this.notify()
      },

      /** Follow the conversation frame as it is replaced or resized. */
      observe() {
        this.unobserve()
        const onResize = () => {
          if (!this.active) return
          if (this.root === null || !this.root.isConnected) {
            // The session changed and the frame was replaced: re-anchor, do not
            // close. Switching conversations inside a workbench is the point.
            if (!this.anchor()) {
              this.close()
              return
            }
            this.apply()
            return
          }
          this.anchor()
          this.apply()
        }
        const onMutate = () => {
          if (!this.active) return
          if (this.root === null || !this.root.isConnected) {
            onResize()
            return
          }
          const header = this.root.children[0]
          const viewArea = this.root.children[1] ?? this.root.children[0]
          if (header !== this.header || viewArea !== this.viewArea) onResize()
        }
        // Someone else writing our margins means another surface owns the
        // column now; step aside rather than fight it. Our own writes set
        // `writing`, so they never count as somebody else.
        const onYield = () => {
          if (!this.active || this.writing || this.applied === undefined) return
          if (this.viewArea === null || this.viewArea === undefined) return
          if (this.viewArea.style.marginLeft !== this.applied.left
            || this.viewArea.style.marginRight !== this.applied.right) {
            this.close()
          }
        }
        // Both observers are optional: a composition (or a test DOM) without
        // them still gets a correct first anchor, and only loses the automatic
        // re-anchoring afterwards.
        const Resize = observerCtor('ResizeObserver')
        if (Resize !== null) {
          try {
            this.observers.resize = new Resize(onResize)
            if (this.root !== null) this.observers.resize.observe(this.root)
          } catch {
            this.observers.resize = null
          }
        }
        const Mutate = observerCtor('MutationObserver')
        if (Mutate !== null) {
          this.observers.mutation = new Mutate(onMutate)
          this.observers.mutation.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-phase'] })
          this.observers.yield = new Mutate(onYield)
          if (this.viewArea !== null && this.viewArea !== undefined) {
            this.observers.yield.observe(this.viewArea, { attributes: true, attributeFilter: ['style'] })
          }
        }
      },

      unobserve() {
        try { this.observers.resize?.disconnect() } catch {}
        try { this.observers.mutation?.disconnect() } catch {}
        try { this.observers.yield?.disconnect() } catch {}
        this.observers = { resize: null, mutation: null, yield: null }
      },

      /** Resize the pane, clamped to keep both sides usable. */
      setWidth(px) {
        if (!this.active || this.geom === null) return
        const available = Math.max(320, this.geom.right - this.railWidth)
        const minPane = available < 640 ? Math.max(160, Math.round(available * 0.4)) : 320
        const maxPane = Math.max(minPane, available - (available < 640 ? minPane : 320))
        this.width = Math.round(Math.min(Math.max(minPane, px), maxPane))
        this.ratio = this.width / available
        this.apply()
      },

      /**
       * Resize from a pointer position on the divider.
       * @param {number} clientX - the pointer's viewport x.
       */
      setWidthFromClient(clientX) {
        if (!this.active || this.geom === null) return
        const local = clientX - this.frameLeft
        // Conversation left means the workbench is on the right: its left edge
        // is the divider.
        if (surface.side !== 'right') this.setWidth(this.geom.right - local)
        else this.setWidth(local - this.railWidth)
      },

      /** Persist the split width for the next open. */
      commitWidth() {
        if (this.ratio > 0.15 && this.ratio < 0.9) writeUiPrefs({ splitWidth: this.ratio })
      },
    }

    /** Subscribe a component to the split engine's state. */
    function useSplit() {
      const [, bump] = useState(0)
      useEffect(() => split.subscribe(() => { bump(value => value + 1) }), [])
      return split
    }

    /**
     * The worktable rail: the one navigation column of the full-screen surface.
     *
     * Top: what the worktable can do (my workbenches, market, installed, make
     * one). Bottom, fixed: every workbench the user added, so the list never
     * scrolls away with the content. This replaces the sidebar drawer: one
     * entry in the Host's top-left panel list opens the surface, and the list
     * lives inside it rather than at the foot of the Host's sidebar.
     */
    function WorktableRail({ service, nav, t }) {
      useFrameStyles()
      const s = useSurface()
      const state = useSplit()
      const view = useWorktables(service)
      const [, bump] = useState(0)
      const [busy, setBusy] = useState(false)
      const [failure, setFailure] = useState(null)
      const [notice, setNotice] = useState(null)

      useEffect(() => {
        if (service.state === null) void service.load().catch(() => {})
        return () => {}
      }, [service])
      useEffect(() => runtime.subscribe(() => { bump(value => value + 1) }), [])

      const activeId = s.workbenchId ?? state.workbenchId
      const width = state.railWidth > 0 ? state.railWidth : RAIL_MIN
      const functions = [
        { id: 'mine', label: t('navMine'), glyph: 'grid' },
        { id: 'market', label: t('navMarket'), glyph: 'bag' },
        { id: 'installed', label: t('navInstalled'), glyph: 'layers' },
        { id: 'author', label: t('navAuthor'), glyph: 'spark' },
      ]

      const open = entry => {
        setFailure(null)
        setNotice(null)
        setBusy(true)
        void nav.openWorkbench(entry.id).then(result => {
          if (result === 'cancelled') setNotice(t('pickCancelled'))
          else if (result === 'no-folder' || result === 'needs-folder') setNotice(t('drawerNeedFolder'))
          else if (result === 'no-session') setNotice(t('drawerNeedSession'))
        }).catch(error => { setFailure(errorText(t, error)) })
          .finally(() => { setBusy(false) })
      }

      const row = entry => {
        const facts = workbenchRuntimeOf(service, entry.id, Date.now())
        const folder = service.folderOf(entry.id)
        const active = activeId === entry.id
        return h('button', {
          key: entry.id,
          type: 'button',
          className: 'nxw-srail-wb',
          'data-active': active ? 'true' : 'false',
          'aria-current': active ? 'page' : undefined,
          disabled: busy,
          title: (folder === '' ? t('drawerNoFolder') : folder) + '\n' + entry.panelTitle,
          onClick: () => open(entry),
        },
          h('span', { className: 'nxw-srail-wb-icon' }, h(WorkbenchIcon, { icon: entry.icon, size: 16 })),
          h('span', { className: 'nxw-srail-wb-body' },
            h('span', { className: 'nxw-srail-wb-name' }, entry.panelTitle),
            h('span', { className: 'nxw-srail-wb-meta' },
              folder === '' ? t('drawerNoFolder') : t('drawerSessionCount', { n: sessionsInFolder(folder).length })),
          ),
          facts.status === 'idle'
            ? null
            : h('span', { className: 'nxw-dot-status', 'data-status': facts.status, title: t(STATUS_LABELS[facts.status]) }),
        )
      }

      return h('aside', { className: 'nxw-srail', style: { width: width + 'px' }, 'aria-label': t('panel') },
        h('div', { className: 'nxw-srail-top' },
          h('div', { className: 'nxw-srail-brand' },
            h('span', { className: 'nxw-srail-logo' }, h(WorktableIcon, { size: 19 })),
            h('span', { className: 'nxw-srail-brandtext' },
              h('span', { className: 'nxw-srail-title' }, t('panel')),
              h('span', { className: 'nxw-srail-sub' }, t('title')),
            ),
          ),
          h('button', {
            type: 'button', className: 'nxw-srail-back',
            title: t('backToDsh'), 'aria-label': t('backToDsh'),
            onClick: () => nav.backToDsh(),
          }, h(Glyph, { name: 'chevronLeft', size: 15 }), h('span', null, t('backToDsh'))),
          h('nav', { className: 'nxw-srail-nav', 'aria-label': t('panel') },
            functions.map(item => h('button', {
              key: item.id,
              type: 'button',
              className: 'nxw-srail-item',
              'aria-current': s.mode === 'home' && s.tab === item.id ? 'page' : undefined,
              onClick: () => nav.openWorktableTab(item.id),
            },
              h(Glyph, { name: item.glyph, size: 17 }),
              h('span', null, item.label),
            )),
          ),
        ),
        h('div', { className: 'nxw-srail-spacer' }),
        h('section', { className: 'nxw-srail-bottom', 'aria-label': t('railList') },
          h('div', { className: 'nxw-srail-head' },
            h('span', { className: 'nxw-srail-head-title' }, t('railList')),
            h('span', { className: 'nxw-srail-count' }, t('railListCount', { n: view.added.length })),
            h('button', {
              type: 'button', className: 'nxw-iconbtn',
              title: t('navAuthor'), 'aria-label': t('navAuthor'),
              onClick: () => nav.openWorktableTab('author'),
            }, h(Glyph, { name: 'plus', size: 15 })),
          ),
          h('div', { className: 'nxw-srail-list' },
            view.added.length === 0
              ? h('p', { className: 'nxw-srail-empty' }, t('railListEmpty'))
              : view.added.map(row),
          ),
          failure === null ? null : h('p', { className: 'nxw-error nxw-small' }, failure),
          notice === null ? null : h('p', { className: 'nxw-muted nxw-small' }, notice),
          h('button', {
            type: 'button', className: 'nxw-srail-settings',
            onClick: () => nav.toggleLayoutSettings(),
          }, h(Glyph, { name: 'sliders', size: 15 }), h('span', null, t('layoutSettings'))),
        ),
      )
    }

    /** The layout preferences popover: side, and the defaults for opening. */
    function LayoutSettings({ nav, t }) {
      const s = useSurface()
      const close = () => nav.toggleLayoutSettings()
      return h('div', {
        className: 'nxw-layout-pop',
        role: 'dialog',
        'aria-label': t('layoutSettings'),
      },
        h('div', { className: 'nxw-layout-head' },
          h('h2', { className: 'nxw-layout-title' }, t('layoutSettings')),
          h('button', {
            type: 'button', className: 'nxw-btn nxw-btn-ghost nxw-split-btn',
            title: t('layoutDone'), 'aria-label': t('layoutDone'), onClick: close,
          }, '×'),
        ),
        h('label', { className: 'nxw-field' },
          h('span', { className: 'nxw-label' }, t('layoutSide')),
          h('select', {
            className: 'nxw-select',
            value: s.side,
            onChange: event => nav.setLayoutSide(event.target.value),
          },
            h('option', { value: 'left' }, t('layoutSideLeft')),
            h('option', { value: 'right' }, t('layoutSideRight')),
          ),
        ),
        h('label', { className: 'nxw-field' },
          h('span', { className: 'nxw-label' }, t('layoutDefaults')),
          h('select', {
            className: 'nxw-select',
            value: s.defaultWorkbenchOpen ? 'open' : 'closed',
            onChange: event => nav.setLayoutDefault('workbenchOpen', event.target.value === 'open'),
          },
            h('option', { value: 'open' }, t('layoutWorkbenchOpen')),
            h('option', { value: 'closed' }, t('layoutWorkbenchClosed')),
          ),
        ),
        h('label', { className: 'nxw-field' },
          h('span', { className: 'nxw-label' }, t('layoutSession')),
          h('select', {
            className: 'nxw-select',
            value: s.defaultConversationCollapsed ? 'collapsed' : 'open',
            onChange: event => nav.setLayoutDefault('conversationCollapsed', event.target.value === 'collapsed'),
          },
            h('option', { value: 'open' }, t('layoutSessionOpen')),
            h('option', { value: 'collapsed' }, t('layoutSessionCollapsed')),
          ),
        ),
        h('p', { className: 'nxw-muted nxw-small' }, t('layoutHint')),
      )
    }

    /** The home page of the full-screen surface: one function at a time. */
    function WorktableHome({ service, nav, t }) {
      const s = useSurface()
      const labels = {
        mine: t('navMine'),
        market: t('navMarket'),
        installed: t('navInstalled'),
        author: t('navAuthor'),
      }
      return h('div', { className: 'nxw-home' },
        h('header', { className: 'nxw-home-head' },
          h('div', { className: 'nxw-home-heading' },
            h('h1', { className: 'nxw-home-title' }, labels[s.tab] ?? t('title')),
            h('p', { className: 'nxw-home-sub' }, t('title')),
          ),
          h('button', {
            type: 'button', className: 'nxw-btn nxw-btn-ghost',
            onClick: () => nav.backToDsh(),
          }, t('backToDsh')),
        ),
        h('div', { className: 'nxw-home-body' },
          h(WorkbenchesPage, { service, nav, t, tab: s.tab, chrome: false }),
        ),
      )
    }

    /**
     * The full-screen surface, mounted in the frame-wide overlay.
     *
     * It is the single place that decides between the management pages and a
     * workbench beside its conversation. The overlay layer is click-through, so
     * only the rail and the workbench pane take pointer events; the Host's
     * conversation between them stays interactive, exactly as it was.
     */
    function WorktableSurface({ service, nav, t }) {
      useFrameStyles()
      const s = useSurface()
      const state = useSplit()
      // One subscription keeps the pane geometry in step with preferences;
      // every component subscribing would re-measure once per listener.
      useEffect(() => surface.subscribe(() => { split.refresh() }), [])
      const live = state.active || s.mode === 'workbench'
      if (s.mode === 'closed' && !live) return null
      const home = s.mode === 'home'
      const railWidth = state.railWidth > 0 ? state.railWidth : RAIL_MIN
      return h('div', {
        className: 'nxw-shell' + (home ? ' nxw-shell--home' : ''),
        'data-mode': home ? 'home' : 'workbench',
        style: { '--nxw-rail-width': `min(${String(railWidth)}px, 44vw)` },
      },
        h(WorktableRail, { service, nav, t }),
        home
          ? h(WorktableHome, { service, nav, t })
          : h(WorkbenchPane, { service, nav, t }),
        !home && s.workbenchOpen !== true
          ? h('button', {
            type: 'button',
            className: 'nxw-shell-open',
            title: t('openWorkbenchPane'),
            onClick: () => nav.toggleWorkbenchPane(),
          }, h(WorktableIcon, { size: 15 }), h('span', null, t('openWorkbenchPane')))
          : null,
        s.settingsOpen ? h(LayoutSettings, { nav, t }) : null,
      )
    }

    /**
     * The main-panel entry. Selecting the sidebar icon mounts this, and the
     * full-screen surface takes over; the entry itself only records the mode,
     * because the overlay cannot be opened from the main column alone.
     */
    function WorktableEntry({ service, nav, t }) {
      useFrameStyles()
      useEffect(() => {
        nav.openWorktableSurface()
        // The main entry and the overlay are two slots: if the overlay is ever
        // closed while this entry is still the selected panel, re-raise it
        // rather than leaving a blank main column. The check is deferred one
        // frame so "back to DSH" (which clears the panel in the same turn) is
        // not mistaken for a stuck state.
        let cancelled = false
        const off = surface.subscribe(() => {
          if (surface.mode !== 'closed') return
          const schedule = typeof requestAnimationFrame === 'function'
            ? requestAnimationFrame
            : callback => setTimeout(callback, 0)
          schedule(() => {
            if (cancelled) return
            if (surface.mode === 'closed' && nav.worktablePanelActive()) nav.openWorktableSurface()
          })
        })
        return () => {
          cancelled = true
          off()
        }
      }, [])
      return h('div', { className: 'nxw-entry-hold', 'aria-hidden': 'true' })
    }

    /**
     * The workbench pane: the business panel beside the DSH conversation.
     *
     * It is positioned by the split engine, which also moves the conversation
     * out of its way. The pane owns only its own chrome; the conversation is
     * still the Host's, untouched except for the margins that make room.
     */
    function WorkbenchPane({ service, nav, t }) {
      useFrameStyles()
      const s = useSurface()
      const state = useSplit()
      useWorktables(service)
      // Every hook runs before the early return below: a component that returns
      // early on one render and later re-renders with more hooks is a React
      // error, and this one is mounted and unmounted constantly as the split
      // opens and closes.
      const [stale, setStale] = useState(false)
      const [reloading, setReloading] = useState(false)
      const [reloadError, setReloadError] = useState(null)
      const workbenchId = s.workbenchId ?? state.workbenchId

      /*
       * Watch the build while this workbench is the one on screen.
       *
       * The question is one stat of three files, and it stops when the split
       * closes: a page that polls for every installed workbench forever is how a
       * "live" feature becomes a background cost.
       */
      useEffect(() => {
        if (workbenchId === null) return undefined
        let signature = null
        let cancelled = false
        const check = async () => {
          try {
            const facts = await service.freshness(workbenchId)
            if (cancelled) return
            if (signature === null) signature = facts.signature
            else if (signature !== facts.signature) setStale(true)
          } catch {
            // A workbench installed from a registry has no directory to watch;
            // that is not an error the user needs to see.
          }
        }
        void check()
        const timer = setInterval(() => { void check() }, 2000)
        return () => {
          cancelled = true
          clearInterval(timer)
        }
      }, [service, workbenchId])

      if (!state.active || state.pane === null) return null
      const pane = state.pane
      const entry = service.provider(workbenchId)
      const folder = service.folderOf(workbenchId)

      // The conversations this workbench owns: the ones in its folder.
      const candidates = sessionsInFolder(folder)
      const currentId = runtime.snapshot?.current

      const reload = async () => {
        setReloading(true)
        setReloadError(null)
        try {
          const value = await service.reloadBundle(workbenchId)
          // The Host half is live again; the browser still holds the old client
          // bundle, so a reload is what actually shows the new build.
          if (value.result?.restartRequired === true) setReloadError(t('reloadNeedsRestart'))
          else location.reload()
        } catch (error) {
          setReloadError(errorText(t, error))
        } finally {
          setReloading(false)
        }
      }

      const startDrag = event => {
        event.preventDefault()
        const move = moveEvent => split.setWidthFromClient(moveEvent.clientX)
        const stop = () => {
          window.removeEventListener('mousemove', move)
          window.removeEventListener('mouseup', stop)
          split.commitWidth()
        }
        window.addEventListener('mousemove', move)
        window.addEventListener('mouseup', stop)
      }
      // A 'none' panel is a whole application: it draws its own header, so the
      // split keeps no title bar either — only floating controls, because close
      // and reload have to stay reachable.
      const bare = entry?.frame === 'none'
      // The configured side names where the conversation sits; the workbench
      // takes the other one.
      const wbSide = s.side === 'right' ? 'left' : 'right'
      return h('div', {
        className: 'nxw-spane nxw-spane--' + wbSide + (bare ? ' nxw-spane--bare' : ''),
        'data-workbench': workbenchId,
        'data-side': wbSide,
        style: {
          left: pane.left + 'px',
          top: pane.top + 'px',
          width: pane.width + 'px',
          height: Math.max(120, pane.height) + 'px',
        },
        role: 'region',
        'aria-label': entry?.panelTitle ?? t('panel'),
      },
        bare ? null : h('div', { className: 'nxw-spane-head' },
          h('span', { className: 'nxw-item-glyph' }, h(WorkbenchIcon, { icon: entry?.icon ?? 'grid', size: 16 })),
          h('span', { className: 'nxw-split-name', title: entry?.panelTitle ?? '' }, entry?.panelTitle ?? workbenchId),
          /*
           * The conversation picker lives here, not in the management page.
           *
           * The split is the surface where a conversation matters, so this is
           * the one place that switches it; everywhere else that used to open a
           * conversation now calls the same function or does not exist.
           */
          candidates.length === 0
            ? h('button', {
              type: 'button', className: 'nxw-btn nxw-split-pick',
              title: t('splitNewHint'),
              onClick: async () => {
                const created = await nav.startWorkbenchSession(entry, {})
                if (created !== 'cancelled') await nav.showSession(workbenchId, created)
              },
            }, t('splitNew'))
            : h('select', {
              className: 'nxw-select nxw-split-pick',
              value: candidates.some(row => row.id === currentId) ? currentId : candidates[0].id,
              'aria-label': t('splitSessions'),
              title: t('splitSessions'),
              onChange: event => { void nav.showSession(workbenchId, event.target.value) },
            },
              ...candidates.map(row => h('option', { key: row.id, value: row.id },
                (row.title === '' ? row.id : row.title) + (row.id === currentId ? ' ·' : ''))),
            ),
          // The folder is shown where it is used, and changing it is a click on
          // it: a workbench that moved projects should not need a settings page
          // to say so, and a separate "change folder" button in every list row
          // was clutter the other way.
          folder === ''
            ? null
            : h('button', {
              type: 'button', className: 'nxw-split-folder', title: t('folderChange'),
              onClick: async () => {
                let picked
                try {
                  picked = await nav.pickDirectory()
                } catch {
                  return
                }
                if (picked === null || picked === undefined) return
                try {
                  await service.setFolder(workbenchId, picked)
                } catch {}
              },
            }, folder),
          stale
            ? h('button', {
              type: 'button', className: 'nxw-btn nxw-btn-primary nxw-split-reload',
              disabled: reloading,
              title: t('reloadHint'),
              onClick: () => void reload(),
            }, reloading ? t('reloading') : t('reload'))
            : null,
          h('button', {
            type: 'button', className: 'nxw-btn nxw-btn-ghost nxw-split-btn',
            title: s.conversationCollapsed ? t('expandSession') : t('collapseSession'),
            'aria-label': s.conversationCollapsed ? t('expandSession') : t('collapseSession'),
            onClick: () => nav.toggleConversation(),
          }, s.conversationCollapsed ? '⟨' : '⟩'),
          h('button', {
            type: 'button', className: 'nxw-btn nxw-btn-ghost nxw-split-btn',
            title: t('hideWorkbenchPane'), 'aria-label': t('hideWorkbenchPane'),
            onClick: () => nav.toggleWorkbenchPane(),
          }, '▤'),
          h('button', {
            type: 'button', className: 'nxw-btn nxw-btn-ghost nxw-split-btn',
            title: t('layoutSettings'), 'aria-label': t('layoutSettings'),
            onClick: () => nav.toggleLayoutSettings(),
          }, '⚙'),
          h('button', {
            type: 'button', className: 'nxw-btn nxw-btn-ghost nxw-split-btn',
            title: t('splitClose'), 'aria-label': t('splitClose'),
            onClick: () => nav.backToDsh(),
          }, '×'),
        ),
        reloadError === null ? null : h('p', { className: 'nxw-error nxw-small', style: { padding: '4px 8px', margin: 0 } }, reloadError),
        // A bare panel draws its own chrome, so the only control the split keeps
        // is a floating way out — losing it would strand the user in a page
        // whose navigation no longer exists.
        bare
          ? h('div', { className: 'nxw-spane-tools' },
            // A whole-app workbench draws its own chrome, so the pane keeps no
            // title bar — but the controls that make the split usable must stay
            // reachable, including which conversation is beside it.
            candidates.length === 0
              ? h('button', {
                type: 'button', className: 'nxw-btn nxw-split-pick',
                title: t('splitNewHint'),
                onClick: async () => {
                  const created = await nav.startWorkbenchSession(entry, {})
                  if (created !== 'cancelled') await nav.showSession(workbenchId, created)
                },
              }, t('splitNew'))
              : h('select', {
                className: 'nxw-select nxw-split-pick',
                value: candidates.some(row => row.id === currentId) ? currentId : candidates[0].id,
                'aria-label': t('splitSessions'),
                title: t('splitSessions'),
                onChange: event => { void nav.showSession(workbenchId, event.target.value) },
              },
                ...candidates.map(row => h('option', { key: row.id, value: row.id },
                  (row.title === '' ? row.id : row.title) + (row.id === currentId ? ' ·' : ''))),
              ),
            stale
              ? h('button', {
                type: 'button', className: 'nxw-btn nxw-btn-primary nxw-split-reload',
                disabled: reloading, title: t('reloadHint'), onClick: () => void reload(),
              }, reloading ? t('reloading') : t('reload'))
              : null,
            h('button', {
              type: 'button', className: 'nxw-btn nxw-btn-ghost nxw-split-btn',
              title: s.conversationCollapsed ? t('expandSession') : t('collapseSession'),
              'aria-label': s.conversationCollapsed ? t('expandSession') : t('collapseSession'),
              onClick: () => nav.toggleConversation(),
            }, s.conversationCollapsed ? '⟨' : '⟩'),
            h('button', {
              type: 'button', className: 'nxw-btn nxw-btn-ghost nxw-split-btn',
              title: t('hideWorkbenchPane'), 'aria-label': t('hideWorkbenchPane'),
              onClick: () => nav.toggleWorkbenchPane(),
            }, '▤'),
            h('button', {
              type: 'button', className: 'nxw-btn nxw-btn-ghost nxw-split-btn',
              title: t('layoutSettings'), 'aria-label': t('layoutSettings'),
              onClick: () => nav.toggleLayoutSettings(),
            }, '⚙'),
            h('button', {
              type: 'button', className: 'nxw-btn nxw-btn-ghost nxw-split-btn',
              title: t('splitClose'), 'aria-label': t('splitClose'),
              onClick: () => nav.backToDsh(),
            }, '×'),
          )
          : null,
        h('div', { className: 'nxw-spane-body' },
          entry === undefined
            ? h('div', { className: 'nxw-center' },
              h('div', { className: 'nxw-center-card' },
                h('p', { className: 'nxw-muted' }, t('missingWorkbench')),
                h('button', {
                  type: 'button', className: 'nxw-btn',
                  onClick: () => { split.close(); nav.openWorkbenches('market') },
                }, t('viewMarket')),
              ),
            )
            : h(WorkbenchBody, { entry, service, sessionId: undefined, t, nav, fill: true }),
        ),
        h('div', {
          className: 'nxw-spane-grip',
          role: 'separator',
          tabIndex: 0,
          'aria-orientation': 'vertical',
          'aria-label': t('splitResize'),
          onMouseDown: startDrag,
          onKeyDown: event => {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
            event.preventDefault()
            const step = event.key === 'ArrowLeft' ? -32 : 32
            split.setWidth(pane.width + (wbSide === 'right' ? -step : step))
            split.commitWidth()
          },
        }),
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
    /**
     * The management page: everything that is not "open my workbench".
     *
     * One page, because the alternative was a rail with five entries where three
     * described the same thing (installed packages, the market, the control
     * room) and one duplicated the sidebar under a different name ("my
     * workbenches"). The drawer is the list of what you have; this page is where
     * you add, install, watch and make.
     *
     * It never hosts a business panel. A panel runs in the split beside its
     * conversation — one host, one gesture.
     */
    /**
     * The workbenches page.
     *
     * Three tabs, because there are three questions a person has about a
     * workbench: which ones are mine, what can I install, and what is actually
     * on disk. They used to be three entries in a navigation rail and then one
     * long page; tabs are the shape that keeps each answer on its own screen
     * without a second navigation column competing with the Host's.
     */
    function WorkbenchesPage({ service, nav, t, tab: controlledTab, chrome = true }) {
      useFrameStyles()
      const [localTab, setLocalTab] = useState(rememberedTab)
      const tab = controlledTab ?? localTab
      const view = useWorktables(service)
      const [, bump] = useState(0)
      const [busy, setBusy] = useState(false)
      const [failure, setFailure] = useState(null)
      const [notices, setNotices] = useState([])
      const [confirmRemove, setConfirmRemove] = useState(null)
      const [refreshing, setRefreshing] = useState(false)

      const notify = useCallback((tone, text) => {
        setNotices(current => [{ id: `${String(Date.now())}-${Math.random()}`, tone, text }, ...current].slice(0, 3))
      }, [])

      useEffect(() => { void service.load().catch(() => {}) }, [service])
      useEffect(() => runtime.subscribe(() => { bump(value => value + 1) }), [])
      useEffect(() => { runtime.refresh() }, [])

      const providerIds = view.providers.map(entry => entry.id).join(',')
      useEffect(() => { void service.loadBundles() }, [service, providerIds])

      const refreshFacts = useCallback(() => {
        setRefreshing(true)
        void service.loadBundles().finally(() => { setRefreshing(false) })
      }, [service])

      const choose = useCallback(next => {
        rememberedTab = next
        setLocalTab(next)
      }, [])

      const state = view.state
      const added = view.added
      const available = view.available

      const run = useCallback(async operation => {
        setBusy(true)
        setFailure(null)
        try {
          await operation()
        } catch (error) {
          setFailure(errorText(t, error))
        } finally {
          setBusy(false)
        }
      }, [t])

      const openWorkbench = useCallback(id => {
        void run(async () => {
          const result = await nav.openWorkbench(id)
          if (result === 'cancelled') notify('ok', t('pickCancelled'))
          else if (result === 'needs-folder') notify('error', t('drawerNeedFolder'))
        })
      }, [nav, notify, run, t])

      const diagnostics = service.diagnostics
      const pageNotices = () => h(React.Fragment, null,
        notices.map(note => h('p', {
          key: note.id,
          className: note.tone === 'error' ? 'nxw-error' : 'nxw-note',
          role: note.tone === 'error' ? 'alert' : 'status',
        }, note.text)),
        failure === null ? null : h('p', { className: 'nxw-error', role: 'alert' }, failure),
        h(DiagnosticBanner, { t, diagnostics, service, onRefresh: refreshFacts, refreshing }),
      )

      /** First paint: a skeleton, because the page knows the shape it will draw. */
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
          h('div', { className: 'nxw-sk-card' }, bar('58%', '12px'), bar('92%', '10px'), bar('74%', '10px')),
          h('div', { className: 'nxw-sk-card' }, bar('36%', '12px'), bar('86%', '10px')),
        )
      }

      /**
       * One workbench, with what it is doing and the one action that applies.
       *
       * Status belongs on the row it describes. It used to be a separate grid of
       * cards that duplicated every workbench to answer a question that only
       * makes sense beside the thing it is about.
       */
      const workbenchRow = (entry, isAdded) => {
        const facts = isAdded ? workbenchRuntimeOf(service, entry.id, Date.now()) : null
        const folder = service.folderOf(entry.id)
        const count = folder === '' ? 0 : sessionsInFolder(folder).length
        const unacknowledged = facts !== null && facts.identity !== null && !facts.acked
        return h('div', { className: 'nxw-wrow', key: entry.id, 'data-status': facts?.status ?? 'idle' },
          h('span', { className: 'nxw-item-glyph' }, h(WorkbenchIcon, { icon: entry.icon, size: 19 })),
          h('div', { className: 'nxw-row-main' },
            h('div', { className: 'nxw-row-title-row' },
              h('span', { className: 'nxw-row-title' }, entry.panelTitle ?? entry.title),
              isAdded && entry.pinned ? h('span', { className: 'nxw-chip' }, t('pinned')) : null,
              facts === null || facts.status === 'idle'
                ? null
                : h('span', { className: 'nxw-status', 'data-status': facts.status },
                  h('span', { className: 'nxw-dot' }),
                  t(STATUS_LABELS[facts.status])),
            ),
            h('span', { className: 'nxw-row-meta' },
              [
                folder === '' ? t('drawerNoFolder') : `${t('drawerSessionCount', { n: count })} · ${folder}`,
                entry.description === undefined || entry.description === '' ? null : entry.description,
                facts?.status === 'done' ? t('runEndedHint') : null,
              ].filter(part => part !== null).join(' — ')),
          ),
          h('div', { className: 'nxw-row-actions' },
            unacknowledged && facts.status === 'need'
              ? h('button', {
                type: 'button', className: 'nxw-btn nxw-btn-ghost', disabled: busy,
                onClick: () => void run(() => service.setAck(facts.focus.id, facts.identity)),
              }, t('consoleAck'))
              : null,
            isAdded
              ? h('button', {
                type: 'button', className: 'nxw-btn nxw-btn-primary', disabled: busy,
                onClick: () => openWorkbench(entry.id),
              }, t('setupOpen'))
              : h('button', {
                type: 'button', className: 'nxw-btn', disabled: busy,
                onClick: () => void run(async () => {
                  await service.add(entry.id)
                  openWorkbench(entry.id)
                }),
              }, t('add')),
            isAdded
              ? h('button', {
                type: 'button', className: 'nxw-btn nxw-btn-ghost', disabled: busy,
                title: entry.pinned ? t('unpin') : t('pin'),
                'aria-label': entry.pinned ? t('unpin') : t('pin'),
                onClick: () => void run(() => service.setPinned(entry.id, !entry.pinned)),
              }, entry.pinned ? t('unpin') : t('pin'))
              : null,
            isAdded
              ? h('button', {
                type: 'button', className: 'nxw-btn nxw-btn-ghost nxw-btn-danger', disabled: busy,
                onClick: () => setConfirmRemove(entry),
              }, t('remove'))
              : null,
          ),
        )
      }

      const mineTab = () => h(React.Fragment, null,
        h('section', { className: 'nxw-card' },
          h('div', { className: 'nxw-card-head' },
            h('h2', { className: 'nxw-card-title' }, t('sectionMine')),
            h('span', { className: 'nxw-muted nxw-small' }, t('manageConsoleNote')),
          ),
          view.providers.length === 0
            ? h('div', { className: 'nxw-banner' },
              h('h2', { className: 'nxw-banner-title' }, t('emptyTitle')),
              h('p', { className: 'nxw-muted' }, t('emptyBody')),
              h('p', { className: 'nxw-muted nxw-small' }, t('emptyHint')),
            )
            : null,
          view.providers.length !== 0 && added.length === 0
            ? h('div', { className: 'nxw-empty-row' },
              h('p', { className: 'nxw-muted' }, t('drawerEmpty')),
              h('button', { type: 'button', className: 'nxw-btn', onClick: () => choose('market') }, t('sectionMarket')))
            : null,
          added.length === 0
            ? null
            : h('div', { className: 'nxw-list' }, added.map(entry => workbenchRow(entry, true))),
        ),
        // Registered but not added: the list that makes removal reversible.
        available.length === 0
          ? null
          : h('section', { className: 'nxw-card' },
            h('div', { className: 'nxw-card-head' },
              h('h2', { className: 'nxw-card-title' }, t('sectionAvailable')),
              h('span', { className: 'nxw-muted nxw-small' }, String(available.length)),
            ),
            h('p', { className: 'nxw-muted nxw-small' }, t('availableHint')),
            h('div', { className: 'nxw-list' }, available.map(entry => workbenchRow(entry, false))),
          ),
      )

      if (state === null) return loading()

      const tabs = [
        { id: 'mine', label: t('sectionMine') },
        { id: 'market', label: t('sectionMarket') },
        { id: 'installed', label: t('sectionInstalled') },
      ]

      const content = h('div', { className: 'nxw-scroll' },
        h('div', { className: 'nxw-inner' },
          pageNotices(),
          tab === 'mine'
            ? mineTab()
            : tab === 'market'
              ? h(MarketView, {
                t,
                service,
                nav,
                addedIds: added.map(entry => entry.id),
                onAdd: id => void run(async () => { await service.add(id) }),
                onOpen: id => openWorkbench(id),
                onNotice: notify,
                onAuthor: () => nav.openWorktableTab('author'),
              })
              : tab === 'author'
                ? h(AuthorView, {
                  t,
                  service,
                  nav,
                  onNotice: notify,
                  onCreated: async name => {
                    await service.add(name)
                    const result = await nav.openWorkbench(name)
                    if (result === 'cancelled') notify('ok', t('pickCancelled'))
                    else if (result === 'needs-folder' || result === 'no-folder') notify('error', t('drawerNeedFolder'))
                  },
                })
                : h(InstalledView, { t, service }),
        ),
      )
      const dialog = confirmRemove === null
        ? null
        : h(ConfirmDialog, {
          t,
          title: t('removeTitle', { title: confirmRemove.panelTitle ?? confirmRemove.title }),
          body: t('removeBody'),
          confirmLabel: t('remove'),
          destructive: true,
          busy,
          failure,
          onCancel: () => { setConfirmRemove(null); setFailure(null) },
          onConfirm: () => void run(async () => {
            await service.remove(confirmRemove.id)
            setConfirmRemove(null)
          }),
        })
      // Inside the full-screen surface the rail already owns the title and the
      // navigation, so the page contributes only its content.
      if (!chrome) {
        return h('div', { className: 'nxw-page nxw-page--bare' }, content, dialog)
      }
      return h('div', { className: 'nxw-page' },
        // Two rows, because one row made three different controls look alike:
        // the title, the way out, and the tabs all sat on the same line at the
        // same weight, and "back to the conversation" read as another tab.
        h('header', { className: 'nxw-page-head' },
          h('h1', { className: 'nxw-title' }, t('manageTitle')),
          h('button', {
            type: 'button', className: 'nxw-btn nxw-btn-ghost', onClick: () => nav.closeManagement(),
          }, t('manageClose')),
        ),
        h('div', { className: 'nxw-tabs', role: 'tablist', 'aria-label': t('manageTitle') },
          tabs.map(entry => h('button', {
            key: entry.id,
            type: 'button',
            role: 'tab',
            className: 'nxw-tab',
            'aria-selected': tab === entry.id ? 'true' : 'false',
            onClick: () => choose(entry.id),
          }, entry.label)),
        ),
        content,
        dialog,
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
      // The split engine and the folder derivation are the two pieces that can
      // silently do the wrong thing (a margin that never restores, a
      // conversation filed under the wrong directory). They are exported for
      // the test suite; the Host reads only `inject` and `apply`.
      __test: {
        split, surface, sessionsInFolder, readUiPrefs, samePath,
        // The page's tab lives in module scope, as it does in the browser; this
        // is how a harness puts the page on a tab without a click.
        setTab: value => { rememberedTab = value; surface.tab = value },
        getTab: () => rememberedTab,
        // The surface is module state: a harness can open a mode directly.
        setSurface: patch => { surface.set(patch) },
        resetSurface: () => {
          split.close()
          surface.set({
            mode: 'closed', tab: rememberedTab, workbenchId: null,
            workbenchOpen: true, conversationCollapsed: false, side: 'left',
            defaultWorkbenchOpen: true, defaultConversationCollapsed: false,
            settingsOpen: false, notice: null,
          })
        },
      },
      // `locale` is a service too: Cordis throws when a plugin reads a service
      // it did not declare, so both are listed even though one is a store of
      // dictionaries and the other a slot registry.
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'nx-worktable: dictionaries')
        const tt = makeT(ctx.locale.bind(NS))

        const service = createService(ctx)
        ctx.effect(() => ctx.reflect.provide('workbenches', service), 'nx-worktable: workbenches service')

        /*
         * Live conversation state, when the composition provides it.
         *
         * Each source is optional and independent: without any of them the frame
         * still registers, still hosts panels, and the control room says it
         * cannot read status. That is the same degradation rule the docked seat
         * follows, and it is why none of these three is in `inject`.
         */
        ctx.inject(['sessions'], scoped => {
          const list = scoped.sessions?.list
          if (list === undefined || list === null || typeof list.getSnapshot !== 'function') return
          runtime.list = list
          scoped.effect(() => {
            const dispose = typeof list.subscribe === 'function' ? list.subscribe(() => { runtime.refresh() }) : () => {}
            runtime.refresh()
            return () => {
              dispose()
              if (runtime.list === list) runtime.list = null
            }
          }, 'nx-worktable: session rows')
        })
        ctx.inject(['uiSession'], scoped => {
          const status = scoped.uiSession?.sessionStatus
          if (status === undefined || status === null || typeof status.getSnapshot !== 'function') return
          runtime.status = status
          scoped.effect(() => {
            const dispose = typeof status.subscribe === 'function' ? status.subscribe(() => { runtime.refresh() }) : () => {}
            runtime.refresh()
            return () => {
              dispose()
              if (runtime.status === status) runtime.status = null
            }
          }, 'nx-worktable: session status')
        })
        // Workspace navigation is a service, not a global. Capturing it here
        // (rather than reading ctx.get on every click) is what makes
        // "open this conversation" actually switch the main column.
        let workspaceUi = null
        ctx.inject(['uiWorkspace'], scoped => {
          workspaceUi = scoped.uiWorkspace
          scoped.effect(() => () => {
            if (workspaceUi === scoped.uiWorkspace) workspaceUi = null
          }, 'nx-worktable: workspace navigation')
        })
        let workspaceRegistry = null
        ctx.inject(['workspaces'], scoped => {
          workspaceRegistry = scoped.workspaces
          runtime.workspaces = scoped.workspaces
          scoped.effect(() => {
            const list = scoped.workspaces?.list
            const dispose = list !== undefined && typeof list.subscribe === 'function'
              ? list.subscribe(() => { runtime.refresh() })
              : () => {}
            runtime.refresh()
            return () => {
              dispose()
              if (runtime.workspaces === scoped.workspaces) runtime.workspaces = null
              if (workspaceRegistry === scoped.workspaces) workspaceRegistry = null
            }
          }, 'nx-worktable: workspace registry')
        })

        // Timings only, read on demand: subscribing to it would make the frame
        // follow every turn, and a status board does not need that.
        ctx.inject(['uiConversation'], scoped => {
          const conversation = scoped.uiConversation
          if (conversation === undefined || conversation === null || typeof conversation.binding !== 'function') return
          runtime.conversation = conversation
          scoped.effect(() => () => {
            if (runtime.conversation === conversation) runtime.conversation = null
          }, 'nx-worktable: turn timings')
        })

        /**
         * Navigation and workspace access the frame offers to business panels.
         * Every member is resolved lazily, so a composition without one client
         * package still renders the panels and only the affected action reports
         * the gap.
         */
        const nav = {
          openSession(sessionId) {
            const ui = workspaceUi ?? ctx.get('uiWorkspace')
            if (ui === undefined || ui === null || typeof ui.openSession !== 'function') return false
            ui.openSession(sessionId)
            return true
          },
          /** Select the worktable from a menu or a panel row: the home surface. */
          openWorktable() {
            return nav.openWorktableTab(rememberedTab)
          },
          /**
           * The main-panel entry was just selected. It does not select a panel
           * again (that would loop): it only raises the full-screen surface,
           * which covers the whole frame including the Host's own sidebar.
           */
          openWorktableSurface() {
            if (surface.mode === 'workbench') split.close()
            surface.set({
              mode: 'home',
              tab: rememberedTab,
              workbenchId: null,
              settingsOpen: false,
              notice: null,
            })
          },
          /**
           * Open one worktable function page on the full-screen surface.
           * @param {'mine' | 'market' | 'installed' | 'author'} [tab] - which page.
           */
          openWorktableTab(tab) {
            if (typeof tab === 'string') rememberedTab = tab
            surface.set({
              mode: 'home',
              tab: rememberedTab,
              workbenchId: null,
              settingsOpen: false,
              notice: null,
            })
            split.close()
            const layout = ctx.get('layout')
            if (layout !== undefined && typeof layout.selectPanel === 'function') {
              try { layout.selectPanel(PANEL_ID) } catch {}
            }
            return true
          },
          /** Backwards-compatible name used by the page and the market. */
          openWorkbenches(tab) {
            return nav.openWorktableTab(tab ?? rememberedTab)
          },
          /** Open the make-a-workbench page. */
          openAuthor() {
            return nav.openWorktableTab('author')
          },
          /** Whether the Worktable panel is the selected main panel. */
          worktablePanelActive() {
            const layout = ctx.get('layout')
            const info = layout?.panelInfo
            if (info === undefined || typeof info.getSnapshot !== 'function') return false
            return info.getSnapshot()?.activePanelId === PANEL_ID
          },
          /** Leave the worktable surface and show DSH again, as it was. */
          backToDsh() {
            surface.set({ mode: 'closed', workbenchId: null, settingsOpen: false, notice: null })
            split.close()
            const layout = ctx.get('layout')
            if (layout !== undefined && typeof layout.selectPanel === 'function') {
              try { layout.selectPanel(null) } catch {}
            }
            return true
          },
          /** Backwards-compatible name used by the page's own header. */
          closeManagement() {
            return nav.backToDsh()
          },
          toggleLayoutSettings() {
            surface.set({ settingsOpen: !surface.settingsOpen })
          },
          setLayoutSide(side) {
            const next = side === 'right' ? 'right' : 'left'
            writeUiPrefs({ side: next })
            surface.set({ side: next })
          },
          setLayoutDefault(key, value) {
            if (key !== 'workbenchOpen' && key !== 'conversationCollapsed') return
            writeUiPrefs({ [key]: value === true })
            surface.set(key === 'workbenchOpen'
              ? { defaultWorkbenchOpen: value === true }
              : { defaultConversationCollapsed: value === true })
          },
          toggleConversation() {
            surface.set({ conversationCollapsed: !surface.conversationCollapsed })
          },
          toggleWorkbenchPane() {
            const open = surface.workbenchOpen !== true
            surface.set({ workbenchOpen: open, conversationCollapsed: open ? surface.conversationCollapsed : false })
          },
          /**
           * Raise the workbench mode for one selected workbench. Selection and
           * the conversation are separate: the Host must own which conversation
           * is in front before there is a frame to stand beside.
           */
          openWorkbenchSurface(workbenchId) {
            const prefs = readUiPrefs()
            surface.set({
              mode: 'workbench',
              workbenchId,
              side: prefs.side,
              workbenchOpen: prefs.workbenchOpen,
              conversationCollapsed: prefs.workbenchOpen ? prefs.conversationCollapsed : false,
              settingsOpen: false,
              notice: null,
            })
            const layout = ctx.get('layout')
            if (layout !== undefined && typeof layout.selectPanel === 'function') {
              try { layout.selectPanel(null) } catch {}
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
            const ui = workspaceUi ?? ctx.get('uiWorkspace')
            if (ui === undefined || ui === null || typeof ui.pickDirectory !== 'function') return null
            return await ui.pickDirectory()
          },
          workspaces() {
            const ui = workspaceUi ?? ctx.get('uiWorkspace')
            const registry = workspaceRegistry ?? ctx.get('workspaces')
            if (ui === undefined || registry === undefined) return undefined
            if (typeof ui.connectWorkspace !== 'function' || typeof registry.create !== 'function') return undefined
            return { ui, registry }
          },
          /**
           * Open one workbench the way the product promises: its panel on the
           * beside the conversation that lives in its folder (right of it by
           * default, left when the user configured that).
           *
           * The order matters. The folder is decided first, because it is what
           * selects the conversation; the conversation is opened next, because
           * the Host owns which one is in front; only then is there a frame to
           * make room beside, and only then can the split anchor.
           *
           * @param {string} workbenchId - the workbench to open.
           * @returns {Promise<'ok' | 'cancelled' | 'no-folder' | 'no-session' | 'needs-folder'>} the outcome.
           */
          async openWorkbench(workbenchId) {
            const entry = service.provider(workbenchId)
            if (entry === undefined) return 'no-session'
            // Opening a workbench is also selecting it: the drawer's cards and
            // the frame's own "active" mean the same thing.
            try {
              await service.activate(workbenchId)
            } catch {}
            let folder = service.folderOf(workbenchId)
            if (folder === '') {
              let picked
              try {
                picked = await nav.pickDirectory()
              } catch {
                return 'needs-folder'
              }
              if (picked === null || picked === undefined) return 'cancelled'
              try {
                await service.setFolder(workbenchId, picked)
              } catch {
                return 'needs-folder'
              }
              folder = picked
            }
            const candidates = sessionsInFolder(folder)
            if (candidates.length > 0) return await nav.showSession(workbenchId)
            // A folder with no conversation is a dead end unless the frame can
            // make one, and making one is exactly what a workbench is for.
            const created = await nav.startWorkbenchSession(entry, {})
            if (created === 'cancelled') return 'cancelled'
            return await nav.showSession(workbenchId, created)
          },
          /**
           * Anchor the split now, or as soon as the conversation frame exists.
           *
           * A bounded retry rather than a promise the caller awaits: the user
           * sees the conversation immediately, and the panel arrives a frame
           * later. When no conversation frame ever appears, the engine still
           * anchors against the app frame, so the surface does not dead-end.
           */
          attachSplit(workbenchId, timeoutMs = 1500) {
            if (split.open(workbenchId)) return
            const started = Date.now()
            // Captured so a close while this is waiting calls the whole attempt
            // off, instead of re-opening what the user just dismissed.
            const epoch = split.epoch
            const attempt = () => {
              if (split.epoch !== epoch) return
              if (split.open(workbenchId)) return
              if (Date.now() - started >= timeoutMs) return
              setTimeout(attempt, 60)
            }
            setTimeout(attempt, 60)
          },
          /**
           * Put a conversation on screen beside a workbench — the one gesture.
           *
           * Every way of getting a workbench in front of a conversation goes
           * through here. Having several ways ("open beside", the page's own
           * Open buttons, the drawer, the created-workbench flow) is how a
           * product ends up with four buttons doing four different things, which
           * is exactly what this replaced.
           *
           * @param {string} workbenchId - the workbench to show.
           * @param {string | null} [sessionId] - the conversation, or null for "whichever is newest in the folder".
           * @returns {Promise<string>} 'ok' | 'no-workbench' | 'no-session'.
           */
          async showSession(workbenchId, sessionId = null) {
            const entry = service.provider(workbenchId)
            if (entry === undefined) return 'no-workbench'
            let target = sessionId
            if (target === null) {
              const folder = service.folderOf(workbenchId)
              const candidates = sessionsInFolder(folder)
              const recent = service.state?.recentSessions?.[workbenchId]
              target = (candidates.find(row => row.id === recent) ?? candidates[0])?.id ?? null
            }
            if (target === null) return 'no-session'
            try {
              await service.activate(workbenchId)
            } catch {}
            // The conversation must be the main column's panel before there is a
            // frame to stand beside, so the workbench surface steps in and the
            // management page steps aside.
            nav.openWorkbenchSurface(workbenchId)
            nav.openSession(target)
            nav.attachSplit(workbenchId)
            try {
              await service.setRecentSession(workbenchId, target)
            } catch {}
            return 'ok'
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
            const resolveWorkspace = async path => {
              const known = options.workspaces?.items?.find(item => item.path === path)
              return known === undefined ? (await registry.create({ path })).workspaceId : known.workspaceId
            }
            let workspaceId = options.workspaceId
            let picked
            // A workbench that already has a folder starts there: asking again
            // every time would make the folder a decoration. Asking for another
            // one is an explicit action (`pick: true`), not the default.
            const folder = service.folderOf(entry.id)
            if (workspaceId === undefined && options.pick !== true && folder !== '') {
              workspaceId = await resolveWorkspace(folder)
            }
            if (workspaceId === undefined) {
              if (typeof ui.pickDirectory !== 'function') throw Object.assign(new Error(t('noWorkspace')), { code: 'invalid-field' })
              picked = await ui.pickDirectory()
              if (picked === null || picked === undefined) return 'cancelled'
              workspaceId = await resolveWorkspace(picked)
            }
            const sessionId = await ui.connectWorkspace(workspaceId)
            await service.bindSession(sessionId, entry.id)
            // The first folder a workbench gets is the one the user chose here;
            // after that it is only ever changed by hand.
            if (picked !== undefined && service.folderOf(entry.id) === '') {
              await service.setFolder(entry.id, picked)
            }
            nav.openSession(sessionId)
            return sessionId
          },
        }

        /*
         * Keep the surface and the Host's main-panel selection in agreement.
         *
         * The sidebar owns selection and reports it through `layout.panelInfo`;
         * the surface owns the overlay. Without this link, leaving the worktable
         * through any other panel would leave the overlay covering the app.
         */
        ctx.inject(['layout'], scoped => scoped.effect(() => {
          const info = scoped.layout?.panelInfo
          if (info === undefined || typeof info.getSnapshot !== 'function' || typeof info.subscribe !== 'function') return
          const read = () => info.getSnapshot()?.activePanelId ?? null
          const dispose = info.subscribe(() => {
            if (surface.mode === 'closed') return
            const id = read()
            if (surface.mode === 'home') {
              if (id === PANEL_ID) return
              surface.set({ mode: 'closed', workbenchId: null, settingsOpen: false })
              return
            }
            // Workbench mode keeps its surface while the conversation is simply
            // another session (null selection); only another panel leaves it.
            if (id === null) return
            if (id === PANEL_ID) {
              surface.set({ mode: 'home', tab: rememberedTab, workbenchId: null, settingsOpen: false })
              split.close()
              return
            }
            surface.set({ mode: 'closed', workbenchId: null, settingsOpen: false })
            split.close()
          })
          return () => dispose?.()
        }, 'nx-worktable: surface follows the main panel'))

        /*
         * One entry in the Host's top-left panel list is the whole front door.
         *
         * Selecting it mounts the main-panel entry, which only records the mode:
         * the surface itself renders in the frame-wide overlay so it can cover
         * the Host's own sidebar too. There is deliberately no second list in
         * the sidebar foot and no right-Sidebar tab: both were the same product
         * in different places.
         */
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          inject: () => ({ service, nav, t: tt }),
        }, WorktableEntry))

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 8,
          locale: NS,
          label: () => tt('panel'),
        }, WorktableIcon))

        // The full-screen surface: the rail and the management pages, or the
        // workbench beside the Host's own conversation.
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'nx-worktable-surface',
          order: 100,
          inject: () => ({ service, nav, t: tt }),
        }, WorktableSurface))

        ctx.slots.inject('sidebar.session.row.trailing', () => ctx.slots.register({
          name: 'sidebar.session.row.trailing',
          id: PANEL_ID,
          order: 5,
          inject: () => ({ service, t: tt }),
        }, SessionWorkbenchMark))
      },
    }
  },
})
