/**
 * Browser half of the Worktable bundle.
 *
 * It adds a **Worktable** entry to the sidebar, the page behind it, and a small
 * badge on Session rows whose conversation belongs to a worktable. The page is
 * a business container: worktables on a rail, projects, bound conversations and
 * an activity feed. A conversation is opened only when the user asks for one,
 * through the Host's own navigation, so the worktable is usable with no Session
 * at all.
 *
 * The page also exposes `ctx.worktables.register()`, so another plugin can
 * contribute a business panel as an extra tab of every worktable without
 * copying this container's chrome.
 *
 * State lives in the Host half under `/_nx-worktable/api`; this module never
 * touches the state file, imports no Harness Client package, and styles only
 * with `--dsw-alias-*` theme tokens.
 */

window.__ModuleLoader__.load({
  id: 'dsh-nx-worktable',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    // react-dom is part of the browser module baseline, so a dialog can be
    // portalled to `document.body` and escape any transformed Host ancestor.
    // A composition without it still works: the dialog renders in place.
    let createPortal = null
    try {
      const reactDom = require('react-dom')
      if (typeof reactDom?.createPortal === 'function') createPortal = reactDom.createPortal
    } catch {}
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const NS = 'nxWorktable'
    const PANEL_ID = 'nx-worktable'
    const API = '_nx-worktable/api'

    /** Copy for both baseline locales. */
    const zh = {
      panel: '工作台',
      title: '工作台',
      loading: '正在读取工作台…',
      loadFailed: '无法读取工作台。',
      retry: '重试',
      emptyTitle: '还没有工作台',
      emptyBody: '工作台是一个容器：容纳多个项目，并把和它们相关的对话收在一起。先建一个，之后随时补充。',
      emptyHint: '没有工作台时，左侧栏的普通会话不受影响。',
      create: '新建工作台',
      createFirst: '建第一个工作台',
      nameLabel: '名称',
      namePlaceholder: '例如：客户项目、本月研发',
      descLabel: '说明（可选）',
      descPlaceholder: '一句话说明这个工作台用来做什么',
      iconLabel: '图标',
      colorLabel: '颜色',
      iconGrid: '方格',
      iconLayers: '分层',
      iconFolder: '文件夹',
      iconSpark: '灵感',
      iconBook: '手册',
      iconCompass: '指南针',
      colorBlue: '蓝色',
      colorGreen: '绿色',
      colorOrange: '橙色',
      colorRed: '红色',
      colorNeutral: '中性色',
      colorGrey: '灰色',
      createSubmit: '创建',
      editSubmit: '保存',
      cancel: '取消',
      saving: '正在保存…',
      edit: '编辑',
      delete: '删除',
      deleteTitle: '删除工作台「{title}」？',
      deleteBody: '「{title}」里的项目和活动记录会一并删除，相关会话本身保留在侧栏。',
      deleteConfirm: '删除',
      deleting: '正在删除…',
      pin: '置顶',
      unpin: '取消置顶',
      pinned: '已置顶',
      countProjects: '{n} 个项目',
      countSessions: '{n} 个会话',
      tabOverview: '概览',
      tabProjects: '项目',
      tabSessions: '会话',
      statProjects: '项目',
      statSessions: '绑定会话',
      statActive: '进行中',
      statActivity: '最近活动',
      projectsTitle: '项目',
      projectsEmpty: '这个工作台还没有项目。项目是工作台里的业务条目，不要求是文件夹。',
      addProject: '添加项目',
      projectName: '项目名称',
      projectNamePlaceholder: '例如：官网改版',
      projectNote: '备注（可选）',
      projectStatus: '状态',
      statusActive: '进行中',
      statusPaused: '暂停',
      statusDone: '已完成',
      noNote: '暂无备注',
      remove: '移除',
      removeProjectTitle: '移除项目「{name}」？',
      removeProjectBody: '只删除工作台里的这条记录，不删除任何文件或会话。',
      sessionsTitle: '会话',
      sessionsEmpty: '还没有绑定会话。工作台不要求先有会话，需要 AI 协助时再新建。',
      sessionsHint: '绑定只记录归属；会话本身始终留在侧栏，随时可以继续。',
      bindTitle: '添加已有会话',
      bindHint: '把侧栏里已有的会话加入这个工作台：只记录归属，会话内容和位置不变。',
      bindEmpty: '侧栏里的会话都已归属工作台，或暂时没有会话。',
      bindAction: '添加',
      open: '打开',
      unbind: '解绑',
      bound: '已绑定',
      startTitle: '开始一段工作台对话',
      startBody: '选择资料位置后，会话会归到这个工作台；也可以先只记项目，稍后再开会话。',
      workspaceLabel: '资料位置',
      pickFolder: '选择文件夹…',
      startSession: '新建会话',
      starting: '正在创建会话…',
      startFailed: '无法创建会话，请重试。',
      pickCancelled: '未选择文件夹，没有创建任何内容。',
      noWorkspaceBody: '会话需要有资料位置。先选择一个文件夹创建工作区，或先在侧栏创建工作区。',
      chooseFolder: '选择文件夹并新建会话',
      activityTitle: '最近活动',
      activityEmpty: '还没有活动记录。',
      activityWorktableCreated: '创建了工作台「{title}」',
      activityWorktableRenamed: '把工作台从「{from}」改名为「{to}」',
      activityProjectAdded: '添加了项目「{name}」',
      activityProjectRenamed: '把项目「{from}」改名为「{to}」',
      activityProjectStatus: '把项目「{name}」标记为「{status}」',
      activityProjectRemoved: '移除了项目「{name}」',
      activitySessionBound: '绑定了会话「{title}」',
      activitySessionMoved: '把会话「{title}」移入本工作台',
      activitySessionUnbound: '解绑了会话「{title}」',
      untitledSession: '未命名会话',
      justNow: '刚刚',
      minutesAgo: '{n} 分钟前',
      hoursAgo: '{n} 小时前',
      daysAgo: '{n} 天前',
      badgeLabel: '属于工作台「{title}」',
      badgeUnknown: '属于工作台',
      tabsLabel: '工作台内容',
      removing: '正在移除…',
      errInvalidField: '输入的内容不完整或不合法，请检查后重试。',
      errNotFound: '这一项已经不存在，可能已在别处删除。',
      errLimit: '数量已达到上限，请先清理一些记录。',
      errNetwork: '无法连接 DSH，请检查后重试。',
      errGeneric: '操作未完成，请重试。',
      serviceUnavailable: '当前运行环境没有提供工作区服务，暂时不能从工作台新建会话。',
    }

    const en = {
      panel: 'Worktable',
      title: 'Worktable',
      loading: 'Loading worktables…',
      loadFailed: 'Could not load worktables.',
      retry: 'Retry',
      emptyTitle: 'No worktables yet',
      emptyBody: 'A worktable is a container: it holds several projects and gathers the conversations about them. Create one now and add to it later.',
      emptyHint: 'Ordinary conversations in the sidebar are untouched while no worktable exists.',
      create: 'New worktable',
      createFirst: 'Create the first worktable',
      nameLabel: 'Name',
      namePlaceholder: 'For example: client work, this month’s roadmap',
      descLabel: 'Description (optional)',
      descPlaceholder: 'One line about what this worktable is for',
      iconLabel: 'Icon',
      colorLabel: 'Colour',
      iconGrid: 'Grid',
      iconLayers: 'Layers',
      iconFolder: 'Folder',
      iconSpark: 'Spark',
      iconBook: 'Book',
      iconCompass: 'Compass',
      colorBlue: 'Blue',
      colorGreen: 'Green',
      colorOrange: 'Orange',
      colorRed: 'Red',
      colorNeutral: 'Neutral',
      colorGrey: 'Grey',
      createSubmit: 'Create',
      editSubmit: 'Save',
      cancel: 'Cancel',
      saving: 'Saving…',
      edit: 'Edit',
      delete: 'Delete',
      deleteTitle: 'Delete the worktable “{title}”?',
      deleteBody: '“{title}” loses its projects and activity. The conversations themselves stay in the sidebar.',
      deleteConfirm: 'Delete',
      deleting: 'Deleting…',
      pin: 'Pin',
      unpin: 'Unpin',
      pinned: 'Pinned',
      countProjects: '{n} projects',
      countSessions: '{n} conversations',
      tabOverview: 'Overview',
      tabProjects: 'Projects',
      tabSessions: 'Conversations',
      statProjects: 'Projects',
      statSessions: 'Bound conversations',
      statActive: 'In progress',
      statActivity: 'Recent activity',
      projectsTitle: 'Projects',
      projectsEmpty: 'No projects yet. A project is a business entry in the worktable; it need not be a folder.',
      addProject: 'Add project',
      projectName: 'Project name',
      projectNamePlaceholder: 'For example: website refresh',
      projectNote: 'Note (optional)',
      projectStatus: 'Status',
      statusActive: 'In progress',
      statusPaused: 'Paused',
      statusDone: 'Done',
      noNote: 'No note',
      remove: 'Remove',
      removeProjectTitle: 'Remove the project “{name}”?',
      removeProjectBody: 'Only this record is removed; no files or conversations are touched.',
      sessionsTitle: 'Conversations',
      sessionsEmpty: 'No bound conversations. A worktable needs none; start one when you want AI help.',
      sessionsHint: 'Binding records ownership only; the conversation stays in the sidebar and can always continue.',
      bindTitle: 'Add an existing conversation',
      bindHint: 'Attach a conversation that already exists in the sidebar. Only its ownership is recorded; its content and position do not change.',
      bindEmpty: 'Every conversation already belongs to a worktable, or there are none yet.',
      bindAction: 'Add',
      open: 'Open',
      unbind: 'Unbind',
      bound: 'Bound',
      startTitle: 'Start a worktable conversation',
      startBody: 'Pick where its files live and the conversation will belong to this worktable. You can also just record projects and start a conversation later.',
      workspaceLabel: 'Files location',
      pickFolder: 'Choose a folder…',
      startSession: 'New conversation',
      starting: 'Creating the conversation…',
      startFailed: 'Could not create the conversation. Please try again.',
      pickCancelled: 'No folder was chosen, so nothing was created.',
      noWorkspaceBody: 'A conversation needs a files location. Choose a folder to create a workspace, or create a workspace in the sidebar first.',
      chooseFolder: 'Choose a folder and start a conversation',
      activityTitle: 'Recent activity',
      activityEmpty: 'No activity yet.',
      activityWorktableCreated: 'Created the worktable “{title}”',
      activityWorktableRenamed: 'Renamed the worktable from “{from}” to “{to}”',
      activityProjectAdded: 'Added the project “{name}”',
      activityProjectRenamed: 'Renamed the project from “{from}” to “{to}”',
      activityProjectStatus: 'Marked the project “{name}” as “{status}”',
      activityProjectRemoved: 'Removed the project “{name}”',
      activitySessionBound: 'Bound the conversation “{title}”',
      activitySessionMoved: 'Moved the conversation “{title}” into this worktable',
      activitySessionUnbound: 'Unbound the conversation “{title}”',
      untitledSession: 'Untitled conversation',
      justNow: 'just now',
      minutesAgo: '{n} min ago',
      hoursAgo: '{n} h ago',
      daysAgo: '{n} d ago',
      badgeLabel: 'Belongs to the worktable “{title}”',
      badgeUnknown: 'Belongs to a worktable',
      tabsLabel: 'Worktable content',
      removing: 'Removing…',
      errInvalidField: 'The input is incomplete or not valid. Please check it and try again.',
      errNotFound: 'That item no longer exists; it may have been removed elsewhere.',
      errLimit: 'The limit was reached. Remove some records first.',
      errNetwork: 'Could not reach DSH. Please check the connection and try again.',
      errGeneric: 'That did not finish. Please try again.',
      serviceUnavailable: 'This runtime does not provide the workspace service, so a conversation cannot be started from here.',
    }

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
      spark: [
        ['path', { d: 'M16 5.6 18.9 13 26.4 16 18.9 19 16 26.4 13.1 19 5.6 16 13.1 13 16 5.6Z' }],
      ],
      book: [
        ['path', { d: 'M8 7.4h8.1a3 3 0 0 1 3 3v18.2a2.6 2.6 0 0 0-2.6-2.6H8V7.4Z' }],
        ['path', { d: 'M28 7.4h-5.9a3 3 0 0 0-3 3v18.2a2.6 2.6 0 0 1 2.6-2.6H28V7.4Z' }],
      ],
      compass: [
        ['circle', { cx: 16, cy: 16, r: 10.6 }],
        ['path', { d: 'm20.6 11.4-2.3 6.4-6.4 2.3 2.3-6.4 6.4-2.3Z' }],
      ],
    }

    /** Dictionary keys naming each icon and colour choice. */
    const ICON_LABEL_KEYS = {
      grid: 'iconGrid',
      layers: 'iconLayers',
      folder: 'iconFolder',
      spark: 'iconSpark',
      book: 'iconBook',
      compass: 'iconCompass',
    }
    const COLOR_LABEL_KEYS = ['colorBlue', 'colorGreen', 'colorOrange', 'colorRed', 'colorNeutral', 'colorGrey']

    /** Draw one worktable glyph. */
    function Glyph({ name, size = 16, strokeWidth = 1.9 }) {
      const shapes = GLYPHS[name] ?? GLYPHS.grid
      return h('svg', {
        viewBox: '0 0 32 32', width: size, height: size, fill: 'none',
        stroke: 'currentColor', strokeWidth, strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true, focusable: 'false',
      }, shapes.map(([tag, attributes], index) => h(tag, { key: index, ...attributes })))
    }

    const STYLES = `
.nxw-page {
  display: flex; height: 100%; min-height: 0; overflow: hidden;
  color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base);
  font-size: 14px; line-height: 1.55;
}
.nxw-rail {
  flex: 0 0 236px; min-width: 0; display: flex; flex-direction: column;
  border-right: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
}
.nxw-rail-head { padding: 18px 16px 10px; display: grid; gap: 10px; }
.nxw-rail-title { margin: 0; font-size: 13px; font-weight: 650; letter-spacing: .04em; text-transform: uppercase; color: var(--dsw-alias-label-secondary); }
.nxw-rail-list { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 4px 8px 12px; display: grid; gap: 2px; align-content: start; }
.nxw-rail-foot { padding: 10px 12px 14px; border-top: 1px solid var(--dsw-alias-border-l1); }
.nxw-item {
  display: flex; align-items: center; gap: 9px; width: 100%;
  padding: 8px 9px; border-radius: 9px; border: 1px solid transparent;
  background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer;
  min-width: 0;
}
.nxw-item:hover { background: var(--dsw-alias-bg-layer-2); }
.nxw-item:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.nxw-item[aria-current="true"] {
  background: var(--dsw-alias-bg-layer-2);
  border-color: var(--dsw-alias-border-l2);
}
.nxw-item-glyph { flex: none; display: grid; place-items: center; width: 22px; height: 22px; border-radius: 6px; color: var(--dsw-alias-brand-primary); }
.nxw-accent-0 { color: var(--dsw-alias-brand-primary); }
.nxw-accent-1 { color: var(--dsw-alias-state-success-primary); }
.nxw-accent-2 { color: var(--dsw-alias-state-warn-primary); }
.nxw-accent-3 { color: var(--dsw-alias-state-error-primary); }
.nxw-accent-4 { color: var(--dsw-alias-label-primary); }
.nxw-accent-5 { color: var(--dsw-alias-state-idle-primary); }
.nxw-item-body { min-width: 0; flex: 1 1 auto; display: grid; }
.nxw-item-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 560; }
.nxw-item-meta { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.nxw-pin { flex: none; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.nxw-main { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; overflow: hidden; }
.nxw-main-scroll { flex: 1 1 auto; min-height: 0; overflow: auto; }
.nxw-inner { width: 100%; max-width: 940px; margin: 0 auto; padding: 22px clamp(16px, 3.6vw, 40px) 56px; box-sizing: border-box; display: grid; gap: 18px; }
.nxw-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 14px; flex-wrap: wrap; }
.nxw-head-main { min-width: 0; display: grid; gap: 4px; }
.nxw-head-row { display: flex; align-items: center; gap: 9px; min-width: 0; }
.nxw-title { margin: 0; font-size: 21px; font-weight: 650; letter-spacing: -.01em; overflow-wrap: anywhere; }
.nxw-sub { margin: 0; color: var(--dsw-alias-label-secondary); max-width: 64ch; overflow-wrap: anywhere; }
.nxw-meta { display: flex; gap: 12px; flex-wrap: wrap; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.nxw-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.nxw-btn {
  font: inherit; font-size: 13px; font-weight: 560;
  padding: 6px 12px; border-radius: 9px; min-height: 32px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary);
  cursor: pointer; white-space: nowrap; display: inline-flex; align-items: center; gap: 6px;
}
.nxw-btn:hover:not([disabled]) { border-color: var(--dsw-alias-brand-primary); }
.nxw-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.nxw-btn[disabled] { opacity: .55; cursor: default; }
.nxw-btn-primary { background: var(--dsw-alias-brand-primary); border-color: transparent; color: var(--dsw-alias-bg-base); }
.nxw-btn-danger { color: var(--dsw-alias-state-error-primary); }
.nxw-btn-ghost { background: transparent; border-color: transparent; color: var(--dsw-alias-label-secondary); }
.nxw-btn-ghost:hover:not([disabled]) { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.nxw-tabs { display: flex; align-items: center; gap: 2px; border-bottom: 1px solid var(--dsw-alias-border-l1); overflow-x: auto; }
.nxw-tab {
  font: inherit; font-size: 13.5px; font-weight: 560;
  padding: 8px 12px; border: 0; border-bottom: 2px solid transparent; border-radius: 8px 8px 0 0;
  background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; white-space: nowrap;
}
.nxw-tab:hover { color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1); }
.nxw-tab:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }
.nxw-tab[aria-selected="true"] { color: var(--dsw-alias-label-primary); border-bottom-color: var(--dsw-alias-brand-primary); }
.nxw-tabpanel { display: grid; gap: 18px; min-width: 0; }
.nxw-card {
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 13px;
  background: var(--dsw-alias-bg-layer-1); padding: 16px 18px; display: grid; gap: 12px; min-width: 0;
}
.nxw-card-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }
.nxw-card-title { margin: 0; font-size: 14.5px; font-weight: 620; }
.nxw-stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(128px, 1fr)); gap: 10px; }
.nxw-stat {
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1); padding: 11px 13px; display: grid; gap: 1px; min-width: 0;
}
.nxw-stat-value { font-size: 21px; font-weight: 650; font-variant-numeric: tabular-nums; }
.nxw-stat-label { font-size: 12px; color: var(--dsw-alias-label-secondary); }
.nxw-muted { color: var(--dsw-alias-label-secondary); margin: 0; }
.nxw-small { font-size: 12.5px; }
.nxw-empty { display: grid; gap: 8px; justify-items: start; padding: 6px 0; }
.nxw-empty-title { margin: 0; font-size: 14.5px; font-weight: 620; }
.nxw-list { display: grid; gap: 2px; }
.nxw-row {
  display: flex; align-items: center; gap: 10px; min-width: 0;
  padding: 9px 4px; border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.nxw-row:last-child { border-bottom: 0; }
.nxw-row-main { flex: 1 1 auto; min-width: 0; display: grid; gap: 1px; }
.nxw-row-title { font-weight: 560; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nxw-row-meta { font-size: 12px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nxw-chip {
  flex: none; display: inline-flex; align-items: center; gap: 5px;
  padding: 1px 8px; border-radius: 999px; font-size: 11.5px; font-weight: 560;
  border: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary);
  background: var(--dsw-alias-bg-layer-2); white-space: nowrap;
}
.nxw-chip[data-tone="active"] { color: var(--dsw-alias-state-success-primary); }
.nxw-chip[data-tone="paused"] { color: var(--dsw-alias-state-warn-primary); }
.nxw-chip[data-tone="done"] { color: var(--dsw-alias-label-secondary); }
.nxw-form { display: grid; gap: 10px; }
.nxw-field { display: grid; gap: 5px; min-width: 0; }
.nxw-label { font-size: 12.5px; font-weight: 600; color: var(--dsw-alias-label-secondary); }
.nxw-input, .nxw-textarea, .nxw-select {
  font: inherit; font-size: 13.5px; width: 100%; box-sizing: border-box;
  border-radius: 9px; border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary);
  padding: 7px 10px; min-height: 34px;
}
.nxw-textarea { min-height: 66px; resize: vertical; line-height: 1.5; }
.nxw-input:focus-visible, .nxw-textarea:focus-visible, .nxw-select:focus-visible {
  outline: none; border-color: var(--dsw-alias-brand-primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, transparent);
}
.nxw-field-row { display: flex; align-items: flex-end; gap: 10px; flex-wrap: wrap; }
.nxw-swatches { display: flex; gap: 7px; flex-wrap: wrap; }
.nxw-swatch {
  width: 24px; height: 24px; border-radius: 50%; cursor: pointer; padding: 0;
  border: 2px solid transparent; background: none; display: grid; place-items: center;
}
.nxw-swatch-dot { width: 16px; height: 16px; border-radius: 50%; display: block; background: currentColor; }
.nxw-swatch[aria-pressed="true"] { border-color: var(--dsw-alias-label-primary); }
.nxw-swatch:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.nxw-icon-choice {
  width: 32px; height: 32px; border-radius: 8px; cursor: pointer;
  border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary); display: grid; place-items: center; padding: 0;
}
.nxw-icon-choice[aria-pressed="true"] { color: var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); }
.nxw-icon-choice:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.nxw-error { color: var(--dsw-alias-state-error-primary); font-size: 12.5px; margin: 0; }
.nxw-note {
  padding: 11px 13px; border-radius: 11px; font-size: 12.5px;
  background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-secondary);
}
.nxw-activity { display: grid; gap: 0; }
.nxw-activity-row { display: flex; gap: 10px; align-items: baseline; padding: 7px 0; border-bottom: 1px solid var(--dsw-alias-border-l1); font-size: 13px; }
.nxw-activity-row:last-child { border-bottom: 0; }
.nxw-activity-text { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }
.nxw-activity-time { flex: none; font-size: 11.5px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.nxw-dialog-backdrop {
  position: fixed; inset: 0; z-index: 60; display: grid; place-items: center;
  padding: 20px; background: color-mix(in srgb, var(--dsw-alias-bg-base) 55%, transparent);
}
.nxw-dialog {
  width: min(460px, 100%); max-height: min(84vh, 720px); overflow: auto;
  border-radius: 15px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-overlay); padding: 20px;
  box-shadow: 0 18px 48px color-mix(in srgb, var(--dsw-alias-label-primary) 18%, transparent);
  display: grid; gap: 14px;
}
.nxw-dialog-title { margin: 0; font-size: 16.5px; font-weight: 650; }
.nxw-dialog-actions { display: flex; align-items: center; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }
.nxw-spin { display: inline-flex; gap: 8px; align-items: center; color: var(--dsw-alias-label-secondary); font-size: 13px; }
.nxw-center { display: grid; place-items: center; height: 100%; padding: 24px; text-align: center; }
.nxw-center-card { display: grid; gap: 10px; justify-items: center; max-width: 460px; }
.nxw-badge-glyph { display: inline-grid; place-items: center; color: var(--dsw-alias-label-secondary); }
@media (max-width: 760px) {
  .nxw-page { flex-direction: column; }
  .nxw-rail { flex: 0 0 auto; border-right: 0; border-bottom: 1px solid var(--dsw-alias-border-l1); }
  .nxw-rail-list { display: flex; overflow-x: auto; padding: 4px 8px 10px; }
  .nxw-rail-list .nxw-item { flex: 0 0 auto; width: auto; max-width: 220px; }
  .nxw-rail-head { padding: 14px 14px 6px; }
  .nxw-rail-foot { border-top: 0; padding: 0 14px 12px; }
}
`

    /**
     * A translator over the Host dictionary. The Host's `bind()` returns the
     * raw string, so `{name}` substitution happens here; every parameterized
     * label goes through this function rather than the slot's own `t`.
     * @param {(key: string) => string} bind - the locale binding for this namespace.
     * @returns {(key: string, params?: Record<string, string | number>) => string} the translator.
     */
    function makeT(bind) {
      return (key, params) => {
        let text = bind(key)
        if (typeof text !== 'string') text = String(key)
        if (params !== undefined) {
          text = text.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match))
        }
        return text
      }
    }

    /**
     * Turn a Host failure into a sentence the user can act on. The Host's own
     * messages are developer-facing English, so only the stable codes are shown
     * in the user's language and everything else falls back to one generic line.
     * @param {(key: string, params?: object) => string} t - translator.
     * @param {unknown} error - the rejected value.
     * @returns {string} user-facing text.
     */
    function errorText(t, error) {
      const code = typeof error?.code === 'string' ? error.code : ''
      const status = typeof error?.status === 'number' ? error.status : 0
      if (code === 'invalid-field' || code === 'invalid-json' || code === 'body-too-large') return t('errInvalidField')
      if (code === 'not-found' || status === 404) return t('errNotFound')
      if (code === 'limit-reached') return t('errLimit')
      if (status === 0 || status >= 500) return t('errNetwork')
      return t('errGeneric')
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
     * The worktable service: one shared snapshot of the Host document, a
     * subscription for React, and the registry of contributed business panels.
     * It holds no durable state of its own -- the Host file is the source.
     */
    function createService(ctx) {
      let snapshot = null
      let failure = null
      let pending = false
      let inflight = null
      const panels = []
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

      const url = path => new URL(`${API}${path}`, document.baseURI).href

      async function request(path, options = {}) {
        const response = await fetch(url(path), {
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

      async function mutate(path, options) {
        pending = true
        notify()
        try {
          return await request(path, options)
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
        get state() { return snapshot },
        get failure() { return failure },
        get pending() { return pending },
        get panels() { return panels.slice() },
        subscribe(listener) {
          listeners.add(listener)
          return () => { listeners.delete(listener) }
        },
        /**
         * Read the whole document. The page calls this on mount and on Retry,
         * and a Session-row badge calls it when it mounts with no snapshot;
         * concurrent callers share one request.
         */
        load() {
          if (inflight !== null) return inflight
          inflight = request('/state').catch(error => {
            failure = error instanceof Error ? error.message : String(error)
            notify()
            throw error
          }).finally(() => { inflight = null })
          return inflight
        },
        create(input) { return mutate('/worktables', { method: 'POST', body: input }) },
        update(id, input) { return mutate(`/worktables/${encodeURIComponent(id)}`, { method: 'PATCH', body: input }) },
        remove(id) { return mutate(`/worktables/${encodeURIComponent(id)}`, { method: 'DELETE' }) },
        select(id) { return mutate(`/worktables/${encodeURIComponent(id)}/select`, { method: 'POST', body: {} }) },
        addProject(id, input) { return mutate(`/worktables/${encodeURIComponent(id)}/projects`, { method: 'POST', body: input }) },
        updateProject(id, input) { return mutate(`/projects/${encodeURIComponent(id)}`, { method: 'PATCH', body: input }) },
        removeProject(id) { return mutate(`/projects/${encodeURIComponent(id)}`, { method: 'DELETE' }) },
        bind(input) { return mutate('/sessions/bind', { method: 'POST', body: input }) },
        unbind(sessionId) { return mutate('/sessions/unbind', { method: 'POST', body: { sessionId } }) },
        touch(sessionId) { return mutate('/sessions/touch', { method: 'POST', body: { sessionId } }) },
        /**
         * Contribute a business panel to every worktable. The panel receives
         * `{ worktable, projects, sessions, t, actions }`; it never needs the
         * state file, and its tab disappears when the disposer runs.
         * @param {{ title: string, description?: string }} descriptor - tab metadata.
         * @param {Function} Component - React component for the tab body.
         * @returns {() => void} disposer.
         */
        register(descriptor, Component) {
          if (descriptor === null || typeof descriptor !== 'object') throw new TypeError('nx-worktable: descriptor is required')
          if (typeof descriptor.title !== 'string' || descriptor.title.trim() === '') throw new TypeError('nx-worktable: descriptor.title is required')
          if (typeof Component !== 'function') throw new TypeError('nx-worktable: a panel component is required')
          const entry = {
            id: `panel-${String(panels.length + 1)}-${Math.random().toString(36).slice(2, 8)}`,
            title: descriptor.title.trim(),
            description: typeof descriptor.description === 'string' ? descriptor.description : '',
            Component,
          }
          panels.push(entry)
          notify()
          let disposed = false
          return () => {
            if (disposed) return
            disposed = true
            const index = panels.indexOf(entry)
            if (index >= 0) panels.splice(index, 1)
            notify()
          }
        },
      }
      return service
    }

    /** Subscribe a component to the service snapshot. */
    function useWorktables(service) {
      const [version, setVersion] = useState(0)
      useEffect(() => service.subscribe(() => { setVersion(value => value + 1) }), [service])
      return {
        state: service.state,
        failure: service.failure,
        pending: service.pending,
        panels: service.panels,
        version,
      }
    }

    /**
     * One dialog frame. It owns focus: the `initialFocus` element (or the dialog
     * box itself) receives focus on open, Escape closes, Tab stays inside, and
     * focus returns to whatever opened it. Mounted in a portal so no Host
     * ancestor's transform can anchor the backdrop.
     */
    function Dialog({ title, onClose, children, labelledBy, initialFocus }) {
      const headingId = labelledBy ?? 'nxw-dialog-title'
      const backdrop = useRef(null)
      const box = useRef(null)
      const restore = useRef(null)
      const handleClose = useRef(onClose)
      handleClose.current = onClose

      useEffect(() => {
        restore.current = document.activeElement
        const box_ = box.current
        const timer = setTimeout(() => {
          const target = initialFocus?.current ?? box_
          target?.focus?.({ preventScroll: true })
        }, 0)

        const onKey = event => {
          if (event.key === 'Escape') {
            event.stopPropagation()
            handleClose.current()
            return
          }
          if (event.key !== 'Tab' || box_ === null) return
          const focusables = [...box_.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
            .filter(element => element.disabled !== true && element.offsetParent !== null)
          if (focusables.length === 0) {
            event.preventDefault()
            box_.focus({ preventScroll: true })
            return
          }
          const first = focusables[0]
          const last = focusables.at(-1)
          const active = document.activeElement
          if (!box_.contains(active)) {
            event.preventDefault()
            first.focus()
          } else if (event.shiftKey && (active === first || active === box_)) {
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
        className: 'nxw-dialog-backdrop',
        ref: backdrop,
        onMouseDown: event => { if (event.target === backdrop.current) onClose() },
      },
        h('div', {
          className: 'nxw-dialog',
          ref: box,
          role: 'dialog',
          'aria-modal': 'true',
          'aria-labelledby': headingId,
          tabIndex: -1,
        },
          h('h2', { className: 'nxw-dialog-title', id: headingId }, title),
          children,
        ),
      )
      return createPortal === null ? content : createPortal(content, document.body)
    }

    /** Create or edit dialog for one worktable. */
    function WorktableDialog({ t, initial, onCancel, onSubmit, saving, failure }) {
      const [title, setTitle] = useState(initial?.title ?? '')
      const [description, setDescription] = useState(initial?.description ?? '')
      const [icon, setIcon] = useState(initial?.icon ?? 'grid')
      const [color, setColor] = useState(initial?.color ?? 0)
      const close = useCallback(() => onCancel(), [onCancel])
      const ref = useRef(null)
      const submit = event => {
        event.preventDefault()
        if (saving) return
        onSubmit({ title, description, icon, color })
      }
      return h(Dialog, { title: initial === undefined ? t('create') : t('edit'), onClose: close, initialFocus: ref },
        h('form', { className: 'nxw-form', onSubmit: submit },
          h('label', { className: 'nxw-field' },
            h('span', { className: 'nxw-label' }, t('nameLabel')),
            h('input', {
              className: 'nxw-input', value: title, maxLength: 60, required: true,
              placeholder: t('namePlaceholder'), ref,
              onChange: event => setTitle(event.target.value),
            }),
          ),
          h('label', { className: 'nxw-field' },
            h('span', { className: 'nxw-label' }, t('descLabel')),
            h('textarea', {
              className: 'nxw-textarea', value: description, maxLength: 280,
              placeholder: t('descPlaceholder'),
              onChange: event => setDescription(event.target.value),
            }),
          ),
          h('div', { className: 'nxw-field' },
            h('span', { className: 'nxw-label' }, t('iconLabel')),
            h('div', { className: 'nxw-swatches', role: 'group', 'aria-label': t('iconLabel') },
              Object.keys(GLYPHS).map(name => h('button', {
                key: name, type: 'button', className: 'nxw-icon-choice',
                'aria-pressed': icon === name ? 'true' : 'false',
                'aria-label': t(ICON_LABEL_KEYS[name]),
                title: t(ICON_LABEL_KEYS[name]),
                onClick: () => setIcon(name),
              }, h(Glyph, { name, size: 18 }))),
            ),
          ),
          h('div', { className: 'nxw-field' },
            h('span', { className: 'nxw-label' }, t('colorLabel')),
            h('div', { className: 'nxw-swatches', role: 'group', 'aria-label': t('colorLabel') },
              [0, 1, 2, 3, 4, 5].map(index => h('button', {
                key: index, type: 'button', className: 'nxw-swatch',
                'aria-pressed': color === index ? 'true' : 'false',
                'aria-label': t(COLOR_LABEL_KEYS[index]),
                title: t(COLOR_LABEL_KEYS[index]),
                onClick: () => setColor(index),
              }, h('span', { className: `nxw-swatch-dot nxw-accent-${String(index)}` }))),
            ),
          ),
          failure === null || failure === undefined ? null : h('p', { className: 'nxw-error', role: 'alert' }, failure),
          h('div', { className: 'nxw-dialog-actions' },
            h('button', { type: 'button', className: 'nxw-btn', onClick: close }, t('cancel')),
            h('button', { type: 'submit', className: 'nxw-btn nxw-btn-primary', disabled: saving || title.trim() === '' },
              saving ? t('saving') : initial === undefined ? t('createSubmit') : t('editSubmit')),
          ),
        ),
      )
    }

    /** Create or edit dialog for one project. */
    function ProjectDialog({ t, initial, onCancel, onSubmit, saving, failure }) {
      const [name, setName] = useState(initial?.name ?? '')
      const [note, setNote] = useState(initial?.note ?? '')
      const [status, setStatus] = useState(initial?.status ?? 'active')
      const close = useCallback(() => onCancel(), [onCancel])
      const ref = useRef(null)
      const submit = event => {
        event.preventDefault()
        if (saving) return
        onSubmit({ name, note, status })
      }
      return h(Dialog, { title: initial === undefined ? t('addProject') : t('edit'), onClose: close, initialFocus: ref },
        h('form', { className: 'nxw-form', onSubmit: submit },
          h('label', { className: 'nxw-field' },
            h('span', { className: 'nxw-label' }, t('projectName')),
            h('input', {
              className: 'nxw-input', value: name, maxLength: 80, required: true, ref,
              placeholder: t('projectNamePlaceholder'),
              onChange: event => setName(event.target.value),
            }),
          ),
          h('label', { className: 'nxw-field' },
            h('span', { className: 'nxw-label' }, t('projectNote')),
            h('textarea', {
              className: 'nxw-textarea', value: note, maxLength: 500,
              onChange: event => setNote(event.target.value),
            }),
          ),
          h('label', { className: 'nxw-field' },
            h('span', { className: 'nxw-label' }, t('projectStatus')),
            h('select', {
              className: 'nxw-select', value: status,
              onChange: event => setStatus(event.target.value),
            },
              h('option', { value: 'active' }, t('statusActive')),
              h('option', { value: 'paused' }, t('statusPaused')),
              h('option', { value: 'done' }, t('statusDone')),
            ),
          ),
          failure === null || failure === undefined ? null : h('p', { className: 'nxw-error', role: 'alert' }, failure),
          h('div', { className: 'nxw-dialog-actions' },
            h('button', { type: 'button', className: 'nxw-btn', onClick: close }, t('cancel')),
            h('button', { type: 'submit', className: 'nxw-btn nxw-btn-primary', disabled: saving || name.trim() === '' },
              saving ? t('saving') : initial === undefined ? t('addProject') : t('editSubmit')),
          ),
        ),
      )
    }

    /**
     * A confirmation dialog for destructive actions. Its own failure stays in
     * the dialog: an error behind the backdrop would look like a lost click.
     * Focus starts on Cancel, not on the destructive button.
     */
    function ConfirmDialog({ t, title, body, confirmLabel, busyLabel, destructive, onCancel, onConfirm, busy, failure }) {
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
          }, busy === true ? (busyLabel ?? t('deleting')) : confirmLabel),
        ),
      )
    }

    /** Status chip for a project. */
    function StatusChip({ t, status }) {
      const label = status === 'paused' ? t('statusPaused') : status === 'done' ? t('statusDone') : t('statusActive')
      return h('span', { className: 'nxw-chip', 'data-tone': status }, label)
    }

    /** Activity sentence for one stored row. */
    function activityText(t, row) {
      const params = row.params ?? {}
      const map = {
        'worktable-created': () => t('activityWorktableCreated', { title: params.title ?? '' }),
        'worktable-renamed': () => t('activityWorktableRenamed', { from: params.from ?? '', to: params.to ?? '' }),
        'project-added': () => t('activityProjectAdded', { name: params.name ?? '' }),
        'project-renamed': () => t('activityProjectRenamed', { from: params.from ?? '', to: params.to ?? '' }),
        'project-status': () => t('activityProjectStatus', { name: params.name ?? '', status: params.status ?? '' }),
        'project-removed': () => t('activityProjectRemoved', { name: params.name ?? '' }),
        'session-bound': () => t('activitySessionBound', { title: params.title === '' || params.title === undefined ? t('untitledSession') : params.title }),
        'session-moved': () => t('activitySessionMoved', { title: params.title === '' || params.title === undefined ? t('untitledSession') : params.title }),
        'session-unbound': () => t('activitySessionUnbound', { title: params.title === '' || params.title === undefined ? t('untitledSession') : params.title }),
      }
      return map[row.kind]?.() ?? row.kind
    }

    /** The overview tab: counters, projects summary and activity. */
    function OverviewTab({ t, state, worktable, projects, sessions }) {
      const active = projects.filter(project => project.status === 'active').length
      const activity = state.activities.filter(row => row.worktableId === worktable.id).slice(0, 8)
      return h(React.Fragment, null,
        h('div', { className: 'nxw-stats' },
          h('div', { className: 'nxw-stat' }, h('div', { className: 'nxw-stat-value' }, String(projects.length)), h('div', { className: 'nxw-stat-label' }, t('statProjects'))),
          h('div', { className: 'nxw-stat' }, h('div', { className: 'nxw-stat-value' }, String(active)), h('div', { className: 'nxw-stat-label' }, t('statActive'))),
          h('div', { className: 'nxw-stat' }, h('div', { className: 'nxw-stat-value' }, String(sessions.length)), h('div', { className: 'nxw-stat-label' }, t('statSessions'))),
          h('div', { className: 'nxw-stat' }, h('div', { className: 'nxw-stat-value' }, String(state.activities.filter(row => row.worktableId === worktable.id).length)), h('div', { className: 'nxw-stat-label' }, t('statActivity'))),
        ),
        h('section', { className: 'nxw-card', 'aria-label': t('activityTitle') },
          h('div', { className: 'nxw-card-head' }, h('h2', { className: 'nxw-card-title' }, t('activityTitle'))),
          activity.length === 0
            ? h('p', { className: 'nxw-muted nxw-small' }, t('activityEmpty'))
            : h('div', { className: 'nxw-activity' }, activity.map(row => h('div', { className: 'nxw-activity-row', key: row.id },
              h('span', { className: 'nxw-activity-text' }, activityText(t, row)),
              h('span', { className: 'nxw-activity-time' }, relative(t, row.at)),
            ))),
        ),
      )
    }

    /** The projects tab: list plus add/edit/remove. */
    function ProjectsTab({ t, projects, onAdd, onEdit, onRemove, busy }) {
      return h('section', { className: 'nxw-card' },
        h('div', { className: 'nxw-card-head' },
          h('h2', { className: 'nxw-card-title' }, t('projectsTitle')),
          h('button', { type: 'button', className: 'nxw-btn', onClick: onAdd, disabled: busy }, t('addProject')),
        ),
        projects.length === 0
          ? h('p', { className: 'nxw-muted nxw-small' }, t('projectsEmpty'))
          : h('div', { className: 'nxw-list' }, projects.map(project => h('div', { className: 'nxw-row', key: project.id },
            h('div', { className: 'nxw-row-main' },
              h('span', { className: 'nxw-row-title' }, project.name),
              h('span', { className: 'nxw-row-meta' }, project.note === '' ? t('noNote') : project.note),
            ),
            h(StatusChip, { t, status: project.status }),
            h('button', {
              type: 'button', className: 'nxw-btn nxw-btn-ghost', disabled: busy,
              'aria-label': `${t('edit')} ${project.name}`,
              onClick: () => onEdit(project),
            }, t('edit')),
            h('button', {
              type: 'button', className: 'nxw-btn nxw-btn-ghost nxw-btn-danger', disabled: busy,
              'aria-label': `${t('remove')} ${project.name}`,
              onClick: () => onRemove(project),
            }, t('remove')),
          ))),
      )
    }

    /**
     * The conversations tab: the bound conversation list plus the only place
     * that creates one. Nothing here runs on mount, and a workspace (a files
     * location) is always chosen by the user.
     */
    function SessionsTab({ t, worktable, sessions, workspaces, candidates, onOpen, onUnbind, onBind, onStart, busy, startFailure, startNotice }) {
      const [workspaceId, setWorkspaceId] = useState('')
      const [starting, setStarting] = useState(false)
      const items = workspaces?.items ?? []
      const effective = workspaceId !== '' ? workspaceId : (items[0]?.workspaceId ?? '')
      const start = async (mode) => {
        if (starting) return
        setStarting(true)
        try {
          await onStart({ workspaceId: mode === 'pick' ? null : effective })
        } finally {
          setStarting(false)
        }
      }
      return h(React.Fragment, null,
        h('section', { className: 'nxw-card' },
          h('div', { className: 'nxw-card-head' },
            h('h2', { className: 'nxw-card-title' }, t('sessionsTitle')),
            h('span', { className: 'nxw-muted nxw-small' }, t('sessionsHint')),
          ),
          sessions.length === 0
            ? h('p', { className: 'nxw-muted nxw-small' }, t('sessionsEmpty'))
            : h('div', { className: 'nxw-list' }, sessions.map(session => h('div', { className: 'nxw-row', key: session.sessionId },
              h('div', { className: 'nxw-row-main' },
                h('span', { className: 'nxw-row-title' }, session.liveTitle || session.title || session.sessionId),
                h('span', { className: 'nxw-row-meta' }, relative(t, session.lastOpenedAt)),
              ),
              h('span', { className: 'nxw-chip' }, t('bound')),
              h('button', {
                type: 'button', className: 'nxw-btn', disabled: busy,
                'aria-label': `${t('open')} ${session.liveTitle || session.title || session.sessionId}`,
                onClick: () => onOpen(session),
              }, t('open')),
              h('button', {
                type: 'button', className: 'nxw-btn nxw-btn-ghost', disabled: busy,
                'aria-label': `${t('unbind')} ${session.liveTitle || session.title || session.sessionId}`,
                onClick: () => onUnbind(session),
              }, t('unbind')),
            ))),
        ),
        h('section', { className: 'nxw-card' },
          h('div', { className: 'nxw-card-head' },
            h('h2', { className: 'nxw-card-title' }, t('bindTitle')),
            h('span', { className: 'nxw-muted nxw-small' }, t('bindHint')),
          ),
          candidates.length === 0
            ? h('p', { className: 'nxw-muted nxw-small' }, t('bindEmpty'))
            : h('div', { className: 'nxw-list' }, candidates.map(candidate => h('div', { className: 'nxw-row', key: candidate.id },
              h('div', { className: 'nxw-row-main' },
                h('span', { className: 'nxw-row-title' }, candidate.displayTitle),
                h('span', { className: 'nxw-row-meta' }, relative(t, candidate.updatedAt)),
              ),
              h('button', {
                type: 'button', className: 'nxw-btn', disabled: busy,
                'aria-label': `${t('bindAction')} ${candidate.displayTitle}`,
                onClick: () => onBind(candidate),
              }, t('bindAction')),
            ))),
        ),
        h('section', { className: 'nxw-card' },
          h('div', { className: 'nxw-card-head' }, h('h2', { className: 'nxw-card-title' }, t('startTitle'))),
          h('p', { className: 'nxw-muted nxw-small' }, items.length === 0 ? t('noWorkspaceBody') : t('startBody')),
          items.length === 0
            ? h('div', { className: 'nxw-actions' },
              h('button', { type: 'button', className: 'nxw-btn nxw-btn-primary', onClick: () => void start('pick'), disabled: starting || busy },
                starting ? t('starting') : t('chooseFolder')),
            )
            : h('div', { className: 'nxw-field-row' },
              h('label', { className: 'nxw-field', style: { flex: '1 1 220px' } },
                h('span', { className: 'nxw-label' }, t('workspaceLabel')),
                h('select', {
                  className: 'nxw-select', value: effective,
                  onChange: event => setWorkspaceId(event.target.value),
                }, items.map(item => h('option', { key: item.workspaceId, value: item.workspaceId }, item.title))),
              ),
              h('button', { type: 'button', className: 'nxw-btn nxw-btn-primary', onClick: () => void start('select'), disabled: starting || busy || effective === '' },
                starting ? t('starting') : t('startSession')),
              h('button', { type: 'button', className: 'nxw-btn', onClick: () => void start('pick'), disabled: starting || busy },
                t('pickFolder')),
            ),
          startFailure === null || startFailure === undefined ? null : h('p', { className: 'nxw-error', role: 'alert' }, startFailure),
          startNotice === null || startNotice === undefined ? null : h('p', { className: 'nxw-note nxw-small', role: 'status' }, startNotice),
        ),
      )
    }

    /** The page: worktable rail, header, tabs, dialogs and the conversation launcher. */
    function WorktablePage({ service, nav, uiWorkspaceService, workspacesService, t, initialTab, useSessions, useWorkspaces }) {
      const snapshot = useWorktables(service)
      const sessionsList = useSessions(list => list)
      const workspaceState = useWorkspaces(list => list)
      const state = snapshot.state

      const [tab, setTab] = useState(initialTab ?? 'overview')
      const [dialog, setDialog] = useState(null)
      const [busy, setBusy] = useState(false)
      const [actionFailure, setActionFailure] = useState(null)
      const [startFailure, setStartFailure] = useState(null)
      const [startNotice, setStartNotice] = useState(null)

      useEffect(() => { void service.load().catch(() => {}) }, [service])

      const worktables = state?.worktables ?? []
      const selectedId = state?.settings?.selectedWorktableId ?? null
      // Pinning is an ordering promise, so the rail shows pinned worktables
      // first, newest first within each group.
      const orderedWorktables = useMemo(() => {
        return worktables.slice().sort((left, right) => {
          if (left.pinned !== right.pinned) return left.pinned ? -1 : 1
          return right.createdAt - left.createdAt
        })
      }, [worktables])
      const worktable = worktables.find(item => item.id === selectedId) ?? worktables[0] ?? null
      // A notice about one worktable must not follow the user to another.
      useEffect(() => {
        setStartFailure(null)
        setStartNotice(null)
        setActionFailure(null)
      }, [worktable?.id, tab])
      const projects = useMemo(
        () => state === null ? [] : state.projects.filter(project => project.worktableId === worktable?.id),
        [state, worktable],
      )
      // The stored title is a snapshot from bind time; the Session list has the
      // live one (a blank conversation is named after its first prompt), so the
      // row shows that first and the stored value only as a fallback.
      const sessions = useMemo(
        () => state === null ? [] : state.sessions.filter(session => session.worktableId === worktable?.id)
          .slice()
          .sort((left, right) => right.lastOpenedAt - left.lastOpenedAt)
          .map(session => ({
            ...session,
            liveTitle: sessionsList?.byId?.[session.sessionId]?.displayTitle ?? '',
          })),
        [state, worktable, sessionsList],
      )

      // Existing conversations that no worktable owns yet, newest first. The
      // page only lists them; binding is a click, and never moves or edits them.
      const candidates = useMemo(() => {
        const state_ = state
        if (state_ === null || sessionsList === null || sessionsList === undefined) return []
        const bound = new Set(state_.sessions.map(session => session.sessionId))
        const list = sessionsList.ids ?? []
        return list
          .map(id => sessionsList.byId?.[id])
          .filter(summary => summary !== undefined
            && typeof summary.id === 'string'
            && !bound.has(summary.id)
            && summary.parentId === undefined
            && summary.origin !== 'subagent')
          .slice(0, 8)
          .map(summary => ({ id: summary.id, displayTitle: summary.displayTitle, updatedAt: summary.updatedAt }))
      }, [state, sessionsList])

      const run = useCallback(async operation => {
        setBusy(true)
        setActionFailure(null)
        try {
          await operation()
        } catch (error) {
          setActionFailure(errorText(t, error))
        } finally {
          setBusy(false)
        }
      }, [t])

      const select = useCallback(worktableId => {
        void run(() => service.select(worktableId))
      }, [run, service])

      const createWorktable = useCallback(async input => {
        await run(async () => {
          await service.create(input)
          setDialog(null)
          setTab('overview')
        })
      }, [run, service])

      const updateWorktable = useCallback(async input => {
        if (worktable === null) return
        await run(async () => {
          await service.update(worktable.id, input)
          setDialog(null)
        })
      }, [run, service, worktable])

      const deleteWorktable = useCallback(async () => {
        if (worktable === null) return
        await run(async () => {
          await service.remove(worktable.id)
          setDialog(null)
        })
      }, [run, service, worktable])

      const addProject = useCallback(async input => {
        if (worktable === null) return
        await run(async () => {
          await service.addProject(worktable.id, input)
          setDialog(null)
        })
      }, [run, service, worktable])

      const editProject = useCallback(async (project, input) => {
        await run(async () => {
          await service.updateProject(project.id, input)
          setDialog(null)
        })
      }, [run, service])

      const removeProject = useCallback(async project => {
        await run(async () => {
          await service.removeProject(project.id)
          setDialog(null)
        })
      }, [run, service])

      const unbind = useCallback(session => {
        void run(() => service.unbind(session.sessionId))
      }, [run, service])

      const openSession = useCallback(sessionId => {
        if (nav.openSession(sessionId) !== true) {
          setActionFailure(t('serviceUnavailable'))
          return
        }
        void service.touch(sessionId).catch(() => {})
      }, [nav, service, t])

      /**
       * Create (or reuse) a blank conversation in the chosen workspace, bind
       * it to this worktable, then open it. Cancelling the picker or failing
       * the create leaves no worktable binding behind, and a conversation that
       * already belongs to another worktable is opened rather than moved.
       */
      const startConversation = useCallback(async ({ workspaceId }) => {
        setStartFailure(null)
        setStartNotice(null)
        if (worktable === null) return
        const workspace = workspacesService
        if (typeof uiWorkspaceService?.connectWorkspace !== 'function' || typeof uiWorkspaceService?.pickDirectory !== 'function' || typeof workspace?.create !== 'function') {
          setStartFailure(t('serviceUnavailable'))
          return
        }
        try {
          let target = workspaceId
          if (target === null || target === undefined) {
            const picked = await uiWorkspaceService.pickDirectory()
            if (picked === null || picked === undefined) {
              // A deliberate cancel is not a failure: say so neutrally.
              setStartNotice(t('pickCancelled'))
              return
            }
            // A folder that is already a workspace is reused: registering it a
            // second time would fail, and those files already have a home.
            const known = (workspaceState?.items ?? []).find(item => item.path === picked)
            target = known === undefined
              ? (await workspace.create({ path: picked })).workspaceId
              : known.workspaceId
          }
          const sessionId = await uiWorkspaceService.connectWorkspace(target)
          const existing = state?.sessions.find(item => item.sessionId === sessionId)
          if (existing === undefined) {
            await service.bind({
              sessionId,
              worktableId: worktable.id,
              workspaceId: target,
              title: sessionsList?.byId?.[sessionId]?.displayTitle ?? '',
            })
          }
          nav.openSession(sessionId)
        } catch (error) {
          setStartFailure(errorText(t, error) || t('startFailed'))
        }
      }, [nav, service, sessionsList, state, t, uiWorkspaceService, worktable, workspaceState, workspacesService])

      if (state === null) {
        if (snapshot.failure !== null) {
          return h('div', { className: 'nxw-center' },
            h('div', { className: 'nxw-center-card' },
              h('h1', { className: 'nxw-title' }, t('title')),
              h('p', { className: 'nxw-error' }, t('loadFailed')),
              h('p', { className: 'nxw-muted nxw-small' }, snapshot.failure),
              h('button', { type: 'button', className: 'nxw-btn', onClick: () => { void service.load().catch(() => {}) } }, t('retry')),
            ),
          )
        }
        return h('div', { className: 'nxw-center' },
          h('div', { className: 'nxw-center-card' },
            h('h1', { className: 'nxw-title' }, t('title')),
            h('p', { className: 'nxw-spin' }, t('loading')),
          ),
        )
      }

      const panels = snapshot.panels
      // A panel's plugin can unregister while its tab is open; show the overview
      // rather than an empty body.
      const activePanel = panels.find(candidate => candidate.id === tab)
      const effectiveTab = tab === 'overview' || tab === 'projects' || tab === 'sessions' || activePanel !== undefined
        ? tab
        : 'overview'
      const tabOrder = [
        { id: 'overview', label: t('tabOverview') },
        { id: 'projects', label: t('tabProjects') },
        { id: 'sessions', label: t('tabSessions') },
        ...panels.map(panel => ({ id: panel.id, label: panel.title })),
      ]
      const showCreateDialog = dialog?.kind === 'create-worktable'
      const showEditDialog = dialog?.kind === 'edit-worktable'
      const showProjectDialog = dialog?.kind === 'create-project'
      const showProjectEdit = dialog?.kind === 'edit-project'
      const showDelete = dialog?.kind === 'delete-worktable'
      const showRemoveProject = dialog?.kind === 'remove-project'

      return h('div', { className: 'nxw-page' },
        h('style', { key: 'styles' }, STYLES),
        h('nav', { className: 'nxw-rail', 'aria-label': t('title') },
          h('div', { className: 'nxw-rail-head' },
            h('h1', { className: 'nxw-rail-title' }, t('title')),
          ),
          h('div', { className: 'nxw-rail-list' },
            orderedWorktables.map(item => {
              const itemProjects = state.projects.filter(project => project.worktableId === item.id).length
              const itemSessions = state.sessions.filter(session => session.worktableId === item.id).length
              return h('button', {
                key: item.id,
                type: 'button',
                className: 'nxw-item',
                'aria-current': worktable?.id === item.id ? 'true' : 'false',
                onClick: () => select(item.id),
                title: item.description === '' ? item.title : `${item.title} — ${item.description}`,
              },
                h('span', { className: `nxw-item-glyph nxw-accent-${String(item.color)}` }, h(Glyph, { name: item.icon, size: 17 })),
                h('span', { className: 'nxw-item-body' },
                  h('span', { className: 'nxw-item-name' }, item.title),
                  h('span', { className: 'nxw-item-meta' }, `${t('countProjects', { n: itemProjects })} · ${t('countSessions', { n: itemSessions })}`),
                ),
                item.pinned ? h('span', { className: 'nxw-pin', 'aria-label': t('pinned') }, '★') : null,
              )
            }),
          ),
          h('div', { className: 'nxw-rail-foot' },
            h('button', { type: 'button', className: 'nxw-btn', onClick: () => setDialog({ kind: 'create-worktable' }) }, t('create')),
          ),
        ),
        h('div', { className: 'nxw-main' },
          h('div', { className: 'nxw-main-scroll' },
            h('div', { className: 'nxw-inner' },
              worktable === null
                ? h('section', { className: 'nxw-card' },
                  h('div', { className: 'nxw-empty' },
                    h('h2', { className: 'nxw-empty-title' }, t('emptyTitle')),
                    h('p', { className: 'nxw-muted' }, t('emptyBody')),
                    h('p', { className: 'nxw-muted nxw-small' }, t('emptyHint')),
                    h('button', { type: 'button', className: 'nxw-btn nxw-btn-primary', onClick: () => setDialog({ kind: 'create-worktable' }) }, t('createFirst')),
                  ),
                )
                : h(React.Fragment, null,
                  h('header', { className: 'nxw-head' },
                    h('div', { className: 'nxw-head-main' },
                      h('div', { className: 'nxw-head-row' },
                        h('span', { className: `nxw-item-glyph nxw-accent-${String(worktable.color)}` }, h(Glyph, { name: worktable.icon, size: 22 })),
                        h('h2', { className: 'nxw-title' }, worktable.title),
                        worktable.pinned ? h('span', { className: 'nxw-chip' }, t('pinned')) : null,
                      ),
                      worktable.description === '' ? null : h('p', { className: 'nxw-sub' }, worktable.description),
                      h('div', { className: 'nxw-meta' },
                        h('span', null, t('countProjects', { n: projects.length })),
                        h('span', null, t('countSessions', { n: sessions.length })),
                      ),
                    ),
                    h('div', { className: 'nxw-actions' },
                      h('button', { type: 'button', className: 'nxw-btn nxw-btn-ghost', disabled: busy, onClick: () => void run(() => service.update(worktable.id, { pinned: !worktable.pinned })) }, worktable.pinned ? t('unpin') : t('pin')),
                      h('button', { type: 'button', className: 'nxw-btn', onClick: () => setDialog({ kind: 'edit-worktable' }) }, t('edit')),
                      h('button', { type: 'button', className: 'nxw-btn nxw-btn-danger', onClick: () => setDialog({ kind: 'delete-worktable' }) }, t('delete')),
                    ),
                  ),
                  actionFailure === null ? null : h('p', { className: 'nxw-error', role: 'alert' }, actionFailure),
                  h('div', {
                    className: 'nxw-tabs', role: 'tablist', 'aria-label': t('tabsLabel'),
                    onKeyDown: event => {
                      const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End']
                      if (!keys.includes(event.key)) return
                      const ids = tabOrder.map(entry => entry.id)
                      const index = ids.indexOf(effectiveTab)
                      if (index < 0) return
                      event.preventDefault()
                      const next = event.key === 'Home' ? 0
                        : event.key === 'End' ? ids.length - 1
                          : event.key === 'ArrowRight' ? (index + 1) % ids.length
                            : (index - 1 + ids.length) % ids.length
                      setTab(ids[next])
                      document.getElementById(`nxw-tab-${ids[next]}`)?.focus()
                    },
                  },
                    tabOrder.map(entry => h('button', {
                      key: entry.id,
                      type: 'button',
                      role: 'tab',
                      id: `nxw-tab-${entry.id}`,
                      className: 'nxw-tab',
                      'aria-selected': effectiveTab === entry.id ? 'true' : 'false',
                      'aria-controls': 'nxw-tabpanel',
                      tabIndex: effectiveTab === entry.id ? 0 : -1,
                      onClick: () => setTab(entry.id),
                    }, entry.label)),
                  ),
                  h('div', { role: 'tabpanel', id: 'nxw-tabpanel', 'aria-labelledby': `nxw-tab-${effectiveTab}`, className: 'nxw-tabpanel' },
                  effectiveTab === 'overview'
                    ? h(OverviewTab, { t, state, worktable, projects, sessions })
                    : tab === 'projects'
                      ? h(ProjectsTab, {
                        t, projects, busy,
                        onAdd: () => setDialog({ kind: 'create-project' }),
                        onEdit: project => setDialog({ kind: 'edit-project', project }),
                        onRemove: project => setDialog({ kind: 'remove-project', project }),
                      })
                      : tab === 'sessions'
                        ? h(SessionsTab, {
                          t, worktable, sessions, busy, startFailure, startNotice,
                          workspaces: workspaceState,
                          candidates,
                          onOpen: session => openSession(session.sessionId),
                          onUnbind: unbind,
                          onBind: candidate => {
                            void run(() => service.bind({
                              sessionId: candidate.id,
                              worktableId: worktable.id,
                              title: candidate.displayTitle ?? '',
                            }))
                          },
                          onStart: startConversation,
                        })
                        : activePanel === undefined
                          ? null
                          : (() => {
                            const panel = activePanel
                            return h('section', { className: 'nxw-card' },
                            h('div', { className: 'nxw-card-head' },
                              h('h2', { className: 'nxw-card-title' }, panel.title),
                              panel.description === '' ? null : h('span', { className: 'nxw-muted nxw-small' }, panel.description),
                            ),
                            h(panel.Component, {
                              worktable,
                              projects,
                              sessions,
                              actions: {
                                addProject: input => service.addProject(worktable.id, input),
                                bindSession: input => service.bind({ ...input, worktableId: worktable.id }),
                                unbindSession: sessionId => service.unbind(sessionId),
                                openSession: sessionId => nav?.openSession?.(sessionId),
                              },
                            }),
                          )
                        })(),
                  ),
                ),
            ),
          ),
        ),
        showCreateDialog
          ? h(WorktableDialog, {
            t, saving: busy, failure: actionFailure,
            onCancel: () => { setDialog(null); setActionFailure(null) },
            onSubmit: input => void createWorktable(input),
          })
          : null,
        showEditDialog && worktable !== null
          ? h(WorktableDialog, {
            t, initial: worktable, saving: busy, failure: actionFailure,
            onCancel: () => { setDialog(null); setActionFailure(null) },
            onSubmit: input => void updateWorktable(input),
          })
          : null,
        showDelete && worktable !== null
          ? h(ConfirmDialog, {
            t,
            title: t('deleteTitle', { title: worktable.title }),
            body: t('deleteBody', { title: worktable.title }),
            confirmLabel: t('deleteConfirm'),
            destructive: true, busy, failure: actionFailure,
            onCancel: () => { setDialog(null); setActionFailure(null) },
            onConfirm: () => void deleteWorktable(),
          })
          : null,
        showProjectDialog
          ? h(ProjectDialog, {
            t, saving: busy, failure: actionFailure,
            onCancel: () => { setDialog(null); setActionFailure(null) },
            onSubmit: input => void addProject(input),
          })
          : null,
        showProjectEdit
          ? h(ProjectDialog, {
            t, initial: dialog.project, saving: busy, failure: actionFailure,
            onCancel: () => { setDialog(null); setActionFailure(null) },
            onSubmit: input => void editProject(dialog.project, input),
          })
          : null,
        showRemoveProject
          ? h(ConfirmDialog, {
            t,
            title: t('removeProjectTitle', { name: dialog.project.name }),
            body: t('removeProjectBody'),
            confirmLabel: t('remove'),
            busyLabel: t('removing'),
            busy, failure: actionFailure,
            onCancel: () => { setDialog(null); setActionFailure(null) },
            onConfirm: () => void removeProject(dialog.project),
          })
          : null,
      )
    }

    /** The sidebar glyph: a worktable with a drawer and a highlighted card. */
    function WorktableIcon({ size }) {
      const edge = size
      return h('svg', {
        viewBox: '0 0 32 32', width: edge, height: edge, fill: 'none',
        stroke: 'currentColor', strokeWidth: 1.9, strokeLinejoin: 'round', strokeLinecap: 'round',
        'aria-hidden': true, focusable: 'false',
      },
        h('rect', { x: 3.6, y: 5.6, width: 24.8, height: 20.8, rx: 4 }),
        h('path', { d: 'M12.4 5.9v20.2' }),
        h('path', { d: 'M12.7 15.6h15.4' }),
        h('rect', { x: 15.6, y: 18.2, width: 9.2, height: 5.2, rx: 1.8, fill: 'currentColor', stroke: 'none' }),
      )
    }

    /**
     * A small mark on a Session row whose conversation belongs to a
     * worktable. It lives in the row's trailing seat: the leading 16px cell
     * belongs to a row's status dot (and the schedule mark), so a persistent
     * ownership glyph does not compete there and renders whatever the row's
     * activity is.
     */
    function SessionWorktableBadge({ service, sessionId, t }) {
      useWorktables(service)
      // The badge is usually the first thing to need the bindings: rows render
      // before anyone opens the page. Concurrent mounts share one request.
      useEffect(() => {
        if (service.state === null) void service.load().catch(() => {})
      }, [service])
      const state = service.state
      const binding = state?.sessions.find(item => item.sessionId === sessionId)
      if (binding === undefined) return null
      const worktable = state.worktables.find(item => item.id === binding.worktableId)
      const label = worktable === undefined ? t('badgeUnknown') : t('badgeLabel', { title: worktable.title })
      return h('span', {
        className: `nxw-badge-glyph nxw-accent-${String(worktable?.color ?? 0)}`,
        title: label,
        'aria-label': label,
        role: 'img',
      }, h(Glyph, { name: worktable?.icon ?? 'grid', size: 12, strokeWidth: 2.2 }))
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'nx-worktable: dictionaries')
        const tt = makeT(ctx.locale.bind(NS))

        const service = createService(ctx)
        ctx.effect(() => ctx.reflect.provide('worktables', service), 'nx-worktable: service')

        // Navigation and workspace creation are looked up lazily: the page
        // stays readable in a composition that omits either service, and only
        // the conversation actions report the gap.
        const nav = {
          openSession(sessionId) {
            const ui = ctx.get('uiWorkspace')
            if (ui === undefined || typeof ui.openSession !== 'function') return false
            ui.openSession(sessionId)
            return true
          },
        }

        const panelT = ctx.locale.bind(NS)

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 6,
          label: () => panelT('panel'),
        }, WorktableIcon))

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          inject: () => ({
            service,
            nav,
            t: tt,
            uiWorkspaceService: ctx.get('uiWorkspace'),
            workspacesService: ctx.get('workspaces'),
          }),
        }, WorktablePage))

        ctx.slots.inject('sidebar.session.row.trailing', () => ctx.slots.register({
          name: 'sidebar.session.row.trailing',
          id: PANEL_ID,
          order: 5,
          inject: () => ({ service, t: tt }),
        }, SessionWorktableBadge))
      },
    }
  },
})
