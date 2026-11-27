/**
 * Browser half of Kankan, a Kanban workbench.
 *
 * The panel owns the board: lists, cards, drag and drop, filtering and the
 * dialogs. The Host owns durability: it stores one document, checks revisions
 * and refuses a write from a stale window. This file never touches the frame's
 * state; it reads and writes its own route.
 *
 * The board model below is deliberately pure. Every mutation returns a new
 * board, which makes drag and drop, undo and the dialogs easy to reason about,
 * and lets the package's tests exercise the rules without a browser.
 */

window.__ModuleLoader__.load({
  id: 'dsh-nx-kankan',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const NS = 'dsh-nx-kankan'
    const API = '/api/dsh-nx-kankan'

    const PALETTE = ['slate', 'blue', 'green', 'amber', 'red', 'purple', 'pink', 'teal']
    const PRIORITIES = ['none', 'low', 'medium', 'high', 'urgent']
    const PRIORITY_KEYS = {
      none: 'priorityNone',
      low: 'priorityLow',
      medium: 'priorityMedium',
      high: 'priorityHigh',
      urgent: 'priorityUrgent',
    }
    const COLOR_KEYS = {
      slate: 'colorSlate',
      blue: 'colorBlue',
      green: 'colorGreen',
      amber: 'colorAmber',
      red: 'colorRed',
      purple: 'colorPurple',
      pink: 'colorPink',
      teal: 'colorTeal',
    }
    const COLOR_VALUES = {
      slate: '#64748b',
      blue: '#3b82f6',
      green: '#22c55e',
      amber: '#f59e0b',
      red: '#ef4444',
      purple: '#8b5cf6',
      pink: '#ec4899',
      teal: '#14b8a6',
    }

    const zh = {
      title: '看看',
      panelTitle: '看看',
      description: '一个把项目任务放在看板上的工作台。',
      brandSub: '项目管理看板',
      loading: '正在打开看板…',
      loadFailed: '看板打不开。',
      retry: '重试',
      saved: '已保存',
      saving: '保存中…',
      unsaved: '未保存',
      saveFailed: '保存失败',
      retrySave: '重试保存',
      conflict: '另一个窗口更新了这个看板',
      conflictBody: '请载入最新版本再继续，避免覆盖对方的修改。',
      loadLatest: '载入最新',
      networkError: '网络错误',

      boards: '看板',
      boardMenu: '切换或管理看板',
      createBoard: '新建看板',
      boardSettings: '看板设置',
      exportBoard: '导出 JSON',
      cardCount: '{n} 张卡片',
      progressText: '{done}/{total} 已完成',
      overdueChip: '逾期 {n}',
      defaultBoardName: '新看板',
      boardName: '看板名称',
      boardNamePlaceholder: '例如：产品迭代',
      boardDescription: '看板说明',
      boardDescriptionPlaceholder: '这个看板在做什么？',
      boardColor: '看板颜色',
      template: '模板',
      templateStandard: '标准流程',
      templateStandardHint: '待办、进行中、待审核、已完成',
      templateSimple: '简单三列',
      templateSimpleHint: '待办、进行中、已完成',
      templateBlank: '空白看板',
      templateBlankHint: '只有一个待办列表',
      create: '创建',
      cancel: '取消',
      save: '保存',
      close: '关闭',
      delete: '删除',
      deleteBoardTitle: '删除这个看板？',
      deleteBoardBody: '“{name}”以及其中的所有列表和卡片都会被删除。',
      deletedBoardToast: '已删除看板“{name}”',
      exported: '已导出看板 JSON',

      welcomeTitle: '把项目放到一块看板上',
      welcomeBody: '用列表划分阶段，用卡片记录任务；拖动卡片推进进度，点开卡片补充说明、优先级、截止日期和检查项。',
      welcomeHint: '数据保存在本机 DSH 数据目录，不会离开这台机器。',
      newBoard: '新建看板',
      loadSample: '载入示例看板',
      sampleCreated: '已载入示例看板',

      addColumn: '新建列表',
      addColumnTitle: '新建列表',
      editColumnTitle: '列表设置',
      columnName: '列表名称',
      columnNamePlaceholder: '例如：待办',
      columnColor: '列表颜色',
      wipLimit: 'WIP 上限',
      wipPlaceholder: '不限',
      wipHint: '同时容纳的卡片上限，留空表示不限。',
      doneColumn: '这是完成列',
      doneColumnHint: '完成列中的卡片计入完成进度和统计。',
      moveLeft: '左移',
      moveRight: '右移',
      deleteColumnTitle: '删除这个列表？',
      deleteColumnBody: '“{name}”中的 {n} 张卡片也会被删除。',
      deleteColumnEmptyBody: '“{name}”会被删除。',
      deletedColumnToast: '已删除列表“{name}”',
      columnCreate: '创建列表',
      columnSettings: '列表设置',
      noCards: '还没有卡片',
      noMatches: '没有匹配的卡片',
      emptyBoardTitle: '这个看板还没有列表',
      emptyBoardBody: '新建一个列表，开始安排工作。',

      addCard: '添加卡片',
      newCardPlaceholder: '写下任务，回车添加…',
      cardTitle: '标题',
      cardTitlePlaceholder: '这张卡片要做什么？',
      cardDescription: '说明',
      cardDescriptionPlaceholder: '补充背景、验收条件或链接…',
      editCard: '编辑卡片',
      openCard: '打开卡片：{title}',
      cardColumn: '所在列表',
      priority: '优先级',
      priorityNone: '无',
      priorityLow: '低',
      priorityMedium: '中',
      priorityHigh: '高',
      priorityUrgent: '紧急',
      assignee: '负责人',
      assigneePlaceholder: '名字或账号',
      dueDate: '截止日期',
      clearDue: '清除日期',
      labels: '标签',
      labelPlaceholder: '添加标签后回车',
      addLabel: '添加标签',
      removeLabel: '移除标签 {label}',
      checklist: '检查项',
      checklistEmpty: '还没有检查项。',
      checklistPlaceholder: '添加一个检查项…',
      addChecklist: '添加',
      checklistProgress: '{done}/{total}',
      deleteCardTitle: '删除这张卡片？',
      deleteCardBody: '“{title}”会被删除。',
      deletedCardToast: '已删除“{title}”',
      duplicate: '复制',
      copySuffix: '（副本）',
      duplicatedToast: '已复制卡片',
      created: '创建于 {date}',
      updated: '更新于 {date}',
      removeChecklistItem: '删除检查项',
      cardSettings: '编辑“{title}”',

      searchPlaceholder: '搜索卡片…',
      clearSearch: '清除搜索',
      filterPriority: '按优先级筛选',
      filterAll: '全部优先级',
      filterActive: '筛选中：拖动已暂停',
      clearFilters: '清除筛选',

      sessions: '会话',
      sessionsTitle: '相关会话',
      closeSessions: '关闭会话面板',
      startSession: '新建会话',
      open: '打开',
      noSessions: '还没有会话。从这张看板新建一个，工作会从这里开始。',
      projectFolder: '项目文件夹',
      noFolder: '还没有设置项目文件夹。',
      chooseFolder: '选择文件夹…',
      folderChanged: '项目文件夹已更新。',
      folderFailed: '无法更新项目文件夹。',
      dockedBeside: '当前对话：{id}',

      dueToday: '今天',
      dueTomorrow: '明天',
      dueInDays: '{n} 天后',
      dueOverdue: '逾期 {n} 天',
      undo: '撤销',
      dismiss: '关闭提示',
      dragColumn: '拖动列表排序',
      colorLabel: '颜色',
      colorSlate: '灰蓝',
      colorBlue: '蓝',
      colorGreen: '绿',
      colorAmber: '琥珀',
      colorRed: '红',
      colorPurple: '紫',
      colorPink: '粉',
      colorTeal: '青',
      useColor: '使用{name}色',
      addCardToColumn: '添加到“{name}”',
      columnSettingsAria: '“{name}”设置',
      closeDialog: '关闭对话框',
      openSessions: '打开会话面板',

      sampleBoardName: '产品迭代',
      sampleBoardDesc: '一个可以直接上手拖动的示例。',
      sampleColTodo: '待办',
      sampleColDoing: '进行中',
      sampleColDone: '已完成',
      sampleCard1Title: '梳理下个版本的需求',
      sampleCard1Desc: '把零散的想法整理成可执行的任务，标出优先级和截止日期。',
      sampleCard2Title: '补齐移动端的空状态',
      sampleCard2Desc: '列表为空、搜索无结果、网络失败，三种情况都要有清晰的下一步。',
      sampleCard3Title: '写发布检查清单',
      sampleCard3Desc: '版本号、构建产物、回归范围、回滚方案。',
      sampleCard4Title: '确定项目命名',
      sampleCard5Title: '搭建项目骨架',
      sampleLabelReq: '需求',
      sampleLabelUX: '体验',
      sampleLabelRelease: '发布',
      sampleLabelDecision: '决策',
      sampleCheck1: '收集反馈',
      sampleCheck2: '排优先级',
      sampleCheck3: '对齐目标',
      sampleCheck4: '验证安装包',
      sampleCheck5: '跑一遍回归',
      sampleCheck6: '准备回滚说明',
      sampleAssigneeMe: '我',
      colTodo: '待办',
      colDoing: '进行中',
      colReview: '待审核',
      colDone: '已完成',
    }

    const en = {
      title: 'Kankan',
      panelTitle: 'Kankan',
      description: 'A project board workbench for planning and moving work.',
      brandSub: 'Project board',
      loading: 'Opening the board…',
      loadFailed: 'The board could not be opened.',
      retry: 'Retry',
      saved: 'Saved',
      saving: 'Saving…',
      unsaved: 'Unsaved',
      saveFailed: 'Save failed',
      retrySave: 'Retry save',
      conflict: 'Another window changed this board',
      conflictBody: 'Load the latest version before continuing so the other window’s changes are not overwritten.',
      loadLatest: 'Load latest',
      networkError: 'Network error',

      boards: 'Boards',
      boardMenu: 'Switch or manage boards',
      createBoard: 'New board',
      boardSettings: 'Board settings',
      exportBoard: 'Export JSON',
      cardCount: '{n} cards',
      progressText: '{done}/{total} done',
      overdueChip: '{n} overdue',
      defaultBoardName: 'New board',
      boardName: 'Board name',
      boardNamePlaceholder: 'e.g. Product iteration',
      boardDescription: 'Board description',
      boardDescriptionPlaceholder: 'What is this board for?',
      boardColor: 'Board colour',
      template: 'Template',
      templateStandard: 'Standard flow',
      templateStandardHint: 'To do, In progress, Review, Done',
      templateSimple: 'Simple three columns',
      templateSimpleHint: 'To do, In progress, Done',
      templateBlank: 'Blank board',
      templateBlankHint: 'Just one to-do list',
      create: 'Create',
      cancel: 'Cancel',
      save: 'Save',
      close: 'Close',
      delete: 'Delete',
      deleteBoardTitle: 'Delete this board?',
      deleteBoardBody: '“{name}” and all of its lists and cards will be deleted.',
      deletedBoardToast: 'Deleted board “{name}”',
      exported: 'Board exported as JSON',

      welcomeTitle: 'Put the project on a board',
      welcomeBody: 'Use lists for stages and cards for work. Drag a card to move it, and open it to add details, priority, due date and checklist items.',
      welcomeHint: 'Boards are stored in this machine’s DSH data directory and never leave it.',
      newBoard: 'New board',
      loadSample: 'Load a sample board',
      sampleCreated: 'Sample board loaded',

      addColumn: 'New list',
      addColumnTitle: 'New list',
      editColumnTitle: 'List settings',
      columnName: 'List name',
      columnNamePlaceholder: 'e.g. To do',
      columnColor: 'List colour',
      wipLimit: 'WIP limit',
      wipPlaceholder: 'No limit',
      wipHint: 'Maximum cards in this list; leave empty for no limit.',
      doneColumn: 'This is a done list',
      doneColumnHint: 'Cards in a done list count toward progress and stats.',
      moveLeft: 'Move left',
      moveRight: 'Move right',
      deleteColumnTitle: 'Delete this list?',
      deleteColumnBody: 'The {n} cards in “{name}” will also be deleted.',
      deleteColumnEmptyBody: '“{name}” will be deleted.',
      deletedColumnToast: 'Deleted list “{name}”',
      columnCreate: 'Create list',
      columnSettings: 'List settings',
      noCards: 'No cards yet',
      noMatches: 'No matching cards',
      emptyBoardTitle: 'This board has no lists yet',
      emptyBoardBody: 'Create a list to start planning work.',

      addCard: 'Add card',
      newCardPlaceholder: 'Write a task, Enter to add…',
      cardTitle: 'Title',
      cardTitlePlaceholder: 'What needs to be done?',
      cardDescription: 'Description',
      cardDescriptionPlaceholder: 'Add context, acceptance criteria or links…',
      editCard: 'Edit card',
      openCard: 'Open card: {title}',
      cardColumn: 'List',
      priority: 'Priority',
      priorityNone: 'None',
      priorityLow: 'Low',
      priorityMedium: 'Medium',
      priorityHigh: 'High',
      priorityUrgent: 'Urgent',
      assignee: 'Assignee',
      assigneePlaceholder: 'Name or handle',
      dueDate: 'Due date',
      clearDue: 'Clear date',
      labels: 'Labels',
      labelPlaceholder: 'Type a label and press Enter',
      addLabel: 'Add label',
      removeLabel: 'Remove label {label}',
      checklist: 'Checklist',
      checklistEmpty: 'No checklist items yet.',
      checklistPlaceholder: 'Add a checklist item…',
      addChecklist: 'Add',
      checklistProgress: '{done}/{total}',
      deleteCardTitle: 'Delete this card?',
      deleteCardBody: '“{title}” will be deleted.',
      deletedCardToast: 'Deleted “{title}”',
      duplicate: 'Duplicate',
      copySuffix: ' (copy)',
      duplicatedToast: 'Card duplicated',
      created: 'Created {date}',
      updated: 'Updated {date}',
      removeChecklistItem: 'Delete checklist item',
      cardSettings: 'Edit “{title}”',

      searchPlaceholder: 'Search cards…',
      clearSearch: 'Clear search',
      filterPriority: 'Filter by priority',
      filterAll: 'All priorities',
      filterActive: 'Filtering: dragging is paused',
      clearFilters: 'Clear filters',

      sessions: 'Conversations',
      sessionsTitle: 'Related conversations',
      closeSessions: 'Close conversations',
      startSession: 'New conversation',
      open: 'Open',
      noSessions: 'No conversations yet. Start one from this board and the work begins here.',
      projectFolder: 'Project folder',
      noFolder: 'No project folder set yet.',
      chooseFolder: 'Choose folder…',
      folderChanged: 'Project folder updated.',
      folderFailed: 'Could not update the project folder.',
      dockedBeside: 'Current conversation: {id}',

      dueToday: 'Today',
      dueTomorrow: 'Tomorrow',
      dueInDays: 'In {n} days',
      dueOverdue: '{n} days overdue',
      undo: 'Undo',
      dismiss: 'Dismiss',
      dragColumn: 'Drag list to reorder',
      colorLabel: 'Colour',
      colorSlate: 'Slate',
      colorBlue: 'Blue',
      colorGreen: 'Green',
      colorAmber: 'Amber',
      colorRed: 'Red',
      colorPurple: 'Purple',
      colorPink: 'Pink',
      colorTeal: 'Teal',
      useColor: 'Use {name}',
      addCardToColumn: 'Add to “{name}”',
      columnSettingsAria: 'Settings for “{name}”',
      closeDialog: 'Close dialog',
      openSessions: 'Open conversations',

      sampleBoardName: 'Product iteration',
      sampleBoardDesc: 'A sample you can drag around right away.',
      sampleColTodo: 'To do',
      sampleColDoing: 'In progress',
      sampleColDone: 'Done',
      sampleCard1Title: 'Shape the next release',
      sampleCard1Desc: 'Turn scattered ideas into actionable tasks with priorities and due dates.',
      sampleCard2Title: 'Fill in the mobile empty states',
      sampleCard2Desc: 'Empty lists, empty search results and network failures all need a clear next step.',
      sampleCard3Title: 'Write the release checklist',
      sampleCard3Desc: 'Version, artifacts, regression scope and rollback plan.',
      sampleCard4Title: 'Decide the project name',
      sampleCard5Title: 'Set up the project skeleton',
      sampleLabelReq: 'Product',
      sampleLabelUX: 'UX',
      sampleLabelRelease: 'Release',
      sampleLabelDecision: 'Decision',
      sampleCheck1: 'Collect feedback',
      sampleCheck2: 'Prioritize',
      sampleCheck3: 'Align on the goal',
      sampleCheck4: 'Verify the installer',
      sampleCheck5: 'Run the regression',
      sampleCheck6: 'Prepare rollback notes',
      sampleAssigneeMe: 'Me',
      colTodo: 'To do',
      colDoing: 'In progress',
      colReview: 'Review',
      colDone: 'Done',
    }

    const STYLES = `.kb-root {
  --kb-shadow: 0 12px 34px rgba(0, 0, 0, .22);
  position: relative;
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  overflow: hidden;
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-base);
  font-size: 13.5px;
  line-height: 1.45;
  -webkit-font-smoothing: antialiased;
}
.kb-shell { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.kb-top {
  position: relative;
  z-index: 30;
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 9px 14px;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  flex-wrap: wrap;
}
.kb-brand { display: flex; align-items: center; gap: 9px; min-width: 0; flex: none; }
.kb-mark {
  width: 30px; height: 30px; flex: none; box-sizing: border-box;
  display: flex; align-items: flex-end; gap: 2px; padding: 6px;
  border-radius: 9px;
  background: linear-gradient(135deg, color-mix(in srgb, var(--dsw-alias-brand-primary) 78%, #ffffff) 0%, var(--dsw-alias-brand-primary) 100%);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, .18);
}
.kb-mark span { flex: 1; border-radius: 2px; background: var(--dsw-alias-bg-base); opacity: .92; }
.kb-mark span:nth-child(1) { height: 42%; }
.kb-mark span:nth-child(2) { height: 68%; }
.kb-mark span:nth-child(3) { height: 94%; }
.kb-brand-text { display: grid; gap: 0; min-width: 0; }
.kb-brand-name { font-size: 14.5px; font-weight: 720; letter-spacing: .01em; white-space: nowrap; }
.kb-brand-sub { font-size: 11px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.kb-top-center { display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1 1 220px; }
.kb-top-right { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-left: auto; }

.kb-menu-wrap { position: relative; display: inline-flex; min-width: 0; }
.kb-menu-trigger {
  display: inline-flex; align-items: center; min-width: 0; padding: 0;
  border: 0; background: transparent; color: inherit; font: inherit; cursor: pointer;
  border-radius: 9px;
}
.kb-board-chip {
  display: inline-flex; align-items: center; gap: 8px; min-width: 0; max-width: min(340px, 48vw);
  padding: 5px 9px; box-sizing: border-box;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 9px;
  background: var(--dsw-alias-bg-base);
  transition: border-color .12s, background .12s;
}
.kb-menu-trigger:hover .kb-board-chip { border-color: var(--dsw-alias-border-l3); background: var(--dsw-alias-bg-layer-2); }
.kb-menu-trigger:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.kb-board-dot { width: 8px; height: 8px; border-radius: 50%; flex: none; background: var(--kb-accent, var(--dsw-alias-brand-primary)); }
.kb-board-name { min-width: 0; font-size: 12.5px; font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.kb-board-chev { flex: none; color: var(--dsw-alias-label-tertiary); display: grid; place-items: center; }
.kb-menu {
  position: absolute; top: calc(100% + 6px); right: 0; z-index: 45;
  display: flex; flex-direction: column; gap: 1px;
  min-width: 210px; max-width: 330px; padding: 5px;
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 11px;
  background: var(--dsw-alias-bg-elevated, var(--dsw-alias-bg-layer-1));
  box-shadow: 0 18px 50px rgba(0, 0, 0, .22);
}
.kb-menu-board { width: 304px; max-height: min(70vh, 540px); overflow: auto; }
.kb-menu-head { padding: 6px 8px 4px; font-size: 10px; font-weight: 720; letter-spacing: .08em; text-transform: uppercase; color: var(--dsw-alias-label-tertiary); }
.kb-menu-item {
  display: flex; align-items: center; gap: 8px; width: 100%; box-sizing: border-box;
  padding: 7px 8px; border: 0; border-radius: 7px; background: transparent;
  color: inherit; font: inherit; font-size: 12.5px; text-align: left; cursor: pointer;
}
.kb-menu-item:hover:not([disabled]) { background: var(--dsw-alias-interactive-bg-hover); }
.kb-menu-item[disabled] { opacity: .45; cursor: default; }
.kb-menu-item.is-active { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); }
.kb-menu-item-danger { color: var(--dsw-alias-state-error-primary); }
.kb-menu-item-danger:hover:not([disabled]) { background: var(--dsw-alias-interactive-bg-hover-danger); }
.kb-menu-label { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.kb-menu-meta { flex: none; font-size: 10.5px; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; }
.kb-menu-sep { height: 1px; margin: 4px 2px; background: var(--dsw-alias-border-l1); }
.kb-menu-check { flex: none; width: 14px; color: var(--dsw-alias-brand-primary); display: grid; place-items: center; }

.kb-stats { display: flex; align-items: center; gap: 9px; flex-wrap: wrap; }
.kb-progress { display: flex; align-items: center; gap: 7px; }
.kb-progress-track { width: 86px; height: 6px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); overflow: hidden; }
.kb-progress-fill { height: 100%; border-radius: inherit; background: var(--dsw-alias-state-success-primary); transition: width .3s ease; }
.kb-stat-text { font-size: 11.5px; color: var(--dsw-alias-label-secondary); white-space: nowrap; font-variant-numeric: tabular-nums; }
.kb-chip {
  display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px;
  border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1);
  font-size: 10.5px; color: var(--dsw-alias-label-secondary); white-space: nowrap;
}
.kb-chip-overdue {
  color: var(--dsw-alias-state-error-primary);
  border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 38%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 8%, transparent);
}
.kb-save { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.kb-save-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--dsw-alias-state-success-primary); flex: none; }
.kb-save-dirty .kb-save-dot { background: var(--dsw-alias-state-warn-primary); }
.kb-save-saving .kb-save-dot { background: var(--dsw-alias-state-warn-primary); animation: kb-pulse 1s ease-in-out infinite; }
.kb-save-error .kb-save-dot, .kb-save-conflict .kb-save-dot { background: var(--dsw-alias-state-error-primary); }
@keyframes kb-pulse { 0%, 100% { opacity: .3; } 50% { opacity: 1; } }

.kb-icon-btn {
  flex: none; display: inline-grid; place-items: center;
  width: 28px; height: 28px; padding: 0; box-sizing: border-box;
  border: 1px solid transparent; border-radius: 7px; background: transparent;
  color: var(--dsw-alias-label-secondary); font: inherit; cursor: pointer;
}
.kb-icon-btn:hover:not([disabled]) { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.kb-icon-btn[disabled] { opacity: .38; cursor: default; }
.kb-icon-btn-danger:hover:not([disabled]) { color: var(--dsw-alias-state-error-primary); background: var(--dsw-alias-interactive-bg-hover-danger); }
.kb-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  font: inherit; font-size: 12.5px; font-weight: 560; padding: 5px 10px; min-height: 30px; box-sizing: border-box;
  border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
  cursor: pointer; white-space: nowrap;
}
.kb-btn:hover:not([disabled]) { border-color: var(--dsw-alias-brand-primary); }
.kb-btn[disabled] { opacity: .5; cursor: default; }
.kb-btn-primary { background: var(--dsw-alias-brand-primary); border-color: transparent; color: var(--dsw-alias-bg-base); }
.kb-btn-primary:hover:not([disabled]) { filter: brightness(1.05); }
.kb-btn-ghost { background: transparent; border-color: transparent; color: var(--dsw-alias-label-secondary); }
.kb-btn-ghost:hover:not([disabled]) { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); border-color: transparent; }
.kb-btn-danger { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent); background: transparent; }
.kb-btn-danger:hover:not([disabled]) { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent); border-color: var(--dsw-alias-state-error-primary); }
.kb-btn-sm { min-height: 26px; padding: 3px 8px; font-size: 12px; }
.kb-btn:focus-visible, .kb-icon-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }

.kb-toolbar {
  flex: 0 0 auto; display: flex; align-items: center; gap: 8px;
  padding: 6px 14px; min-height: 44px; box-sizing: border-box;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-base); flex-wrap: wrap;
}
.kb-search { position: relative; display: flex; align-items: center; flex: 0 1 300px; min-width: 170px; }
.kb-search-icon { position: absolute; left: 9px; display: grid; place-items: center; color: var(--dsw-alias-label-tertiary); pointer-events: none; }
.kb-search-input {
  width: 100%; box-sizing: border-box; font: inherit; font-size: 12.5px;
  padding: 6px 28px 6px 30px; min-height: 30px; border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
}
.kb-search-input::placeholder { color: var(--dsw-alias-label-tertiary); }
.kb-search-input:focus-visible { outline: none; border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent); }
.kb-search-clear {
  position: absolute; right: 5px; width: 21px; height: 21px; display: grid; place-items: center;
  padding: 0; border: 0; border-radius: 50%; background: transparent; color: var(--dsw-alias-label-tertiary); cursor: pointer;
}
.kb-search-clear:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }
.kb-select {
  font: inherit; font-size: 12.5px; min-height: 30px; padding: 4px 8px; box-sizing: border-box;
  border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); cursor: pointer;
}
.kb-select:focus-visible, .kb-input:focus-visible, .kb-textarea:focus-visible, .kb-select-inline:focus-visible {
  outline: none; border-color: var(--dsw-alias-brand-primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent);
}
.kb-toolbar-spacer { flex: 1 1 auto; }
.kb-filter-note {
  display: inline-flex; align-items: center; gap: 6px; padding: 2px 3px 2px 8px;
  border-radius: 999px; border: 1px solid color-mix(in srgb, var(--dsw-alias-state-warn-primary) 32%, transparent);
  background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 8%, transparent);
  color: var(--dsw-alias-state-warn-primary); font-size: 11px;
}
.kb-filter-note button { border: 0; background: transparent; color: inherit; font: inherit; font-size: 11px; cursor: pointer; padding: 0 5px; }

.kb-banner {
  flex: 0 0 auto; display: flex; align-items: center; gap: 9px;
  padding: 7px 14px; border-bottom: 1px solid var(--dsw-alias-border-l1);
  font-size: 12px; line-height: 1.5;
}
.kb-banner-error { background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 9%, var(--dsw-alias-bg-base)); color: var(--dsw-alias-state-error-primary); }
.kb-banner-warn { background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 10%, var(--dsw-alias-bg-base)); color: var(--dsw-alias-state-warn-primary); }
.kb-banner-text { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }
.kb-banner-actions { display: flex; gap: 6px; flex: none; }

.kb-board {
  flex: 1 1 auto; min-height: 0; display: flex; align-items: flex-start; gap: 12px;
  padding: 13px 14px 18px; overflow-x: auto; overflow-y: hidden;
  background: var(--dsw-alias-bg-base);
}
.kb-col {
  flex: 0 0 286px; max-height: 100%; display: flex; flex-direction: column; min-height: 0;
  box-sizing: border-box; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1); overflow: hidden;
  box-shadow: 0 1px 2px rgba(0, 0, 0, .04);
  transition: box-shadow .12s, border-color .12s;
}
.kb-col-drop { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent); }
.kb-col-drop-before { box-shadow: -4px 0 0 -1px var(--dsw-alias-brand-primary), 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent); }
.kb-col-drop-after { box-shadow: 4px 0 0 -1px var(--dsw-alias-brand-primary), 0 0 0 2px color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent); }
.kb-col-head {
  flex: none; display: flex; align-items: center; gap: 5px;
  padding: 8px 7px 8px 7px; box-sizing: border-box;
  border-top: 2px solid var(--kb-accent, transparent);
  border-bottom: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
}
.kb-col-grip { display: grid; place-items: center; width: 16px; flex: none; color: var(--dsw-alias-label-tertiary); cursor: grab; }
.kb-col-grip:active { cursor: grabbing; }
.kb-col-dot { width: 8px; height: 8px; border-radius: 50%; flex: none; background: var(--kb-accent); }
.kb-col-name { margin: 0; flex: 1 1 auto; min-width: 0; font-size: 12.5px; font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.kb-col-count {
  flex: none; font-size: 10.5px; color: var(--dsw-alias-label-secondary);
  background: var(--dsw-alias-bg-layer-2); padding: 1px 6px; border-radius: 999px;
  font-variant-numeric: tabular-nums;
}
.kb-col-count-over { color: var(--dsw-alias-state-error-primary); background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 13%, transparent); }
.kb-col-actions { display: flex; gap: 1px; flex: none; }
.kb-col-done .kb-col-name { color: var(--dsw-alias-state-success-primary); }
.kb-col-cards {
  flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden;
  padding: 8px; display: flex; flex-direction: column; gap: 7px;
  scrollbar-color: var(--dsw-alias-scrollbar-bg-l1) transparent;
}
.kb-col-empty { margin: 0; padding: 9px 6px; text-align: center; color: var(--dsw-alias-label-tertiary); font-size: 11.5px; }

.kb-card {
  position: relative; box-sizing: border-box;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 9px;
  background: var(--dsw-alias-bg-layer-2); padding: 8px 9px 7px;
  cursor: pointer; transition: border-color .12s, transform .12s, box-shadow .12s;
}
.kb-card:hover { border-color: var(--dsw-alias-border-l3); transform: translateY(-1px); box-shadow: 0 4px 12px rgba(0, 0, 0, .08); }
.kb-card:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.kb-card-dragging { opacity: .38; transform: none; box-shadow: none; }
.kb-card-done .kb-card-title { color: var(--dsw-alias-label-secondary); text-decoration: line-through; text-decoration-color: color-mix(in srgb, var(--dsw-alias-state-success-primary) 62%, transparent); }
.kb-card-labels { display: flex; flex-wrap: wrap; gap: 3px; margin-bottom: 5px; }
.kb-label {
  font-size: 10px; line-height: 1.5; padding: 1px 6px; border-radius: 999px;
  background: color-mix(in srgb, var(--kb-label) 15%, transparent);
  color: var(--kb-label); font-weight: 620; white-space: nowrap;
}
.kb-card-title { font-size: 12.5px; font-weight: 600; line-height: 1.45; overflow-wrap: anywhere; padding-right: 20px; }
.kb-card-desc {
  margin-top: 3px; font-size: 11.5px; line-height: 1.5; color: var(--dsw-alias-label-secondary);
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere;
}
.kb-card-meta { display: flex; align-items: center; gap: 5px; margin-top: 7px; flex-wrap: wrap; }
.kb-pri {
  display: inline-flex; align-items: center; gap: 3px; font-size: 10px; font-weight: 650;
  padding: 1px 6px; border-radius: 999px; background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary); white-space: nowrap;
}
.kb-pri-low { color: #3b82f6; background: color-mix(in srgb, #3b82f6 13%, transparent); }
.kb-pri-medium { color: #d97706; background: color-mix(in srgb, #d97706 14%, transparent); }
.kb-pri-high { color: #ea580c; background: color-mix(in srgb, #ea580c 14%, transparent); }
.kb-pri-urgent { color: #dc2626; background: color-mix(in srgb, #dc2626 15%, transparent); }
.kb-due { display: inline-flex; align-items: center; gap: 3px; font-size: 10.5px; color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.kb-due-soon { color: var(--dsw-alias-state-warn-primary); }
.kb-due-over { color: var(--dsw-alias-state-error-primary); font-weight: 650; }
.kb-check-count { display: inline-flex; align-items: center; gap: 3px; font-size: 10.5px; color: var(--dsw-alias-label-secondary); white-space: nowrap; font-variant-numeric: tabular-nums; }
.kb-avatar {
  width: 20px; height: 20px; border-radius: 50%; display: grid; place-items: center;
  font-size: 9.5px; font-weight: 700; flex: none;
  color: var(--dsw-alias-label-on-color, #ffffff);
  background: var(--kb-avatar, var(--dsw-alias-brand-primary));
}
.kb-card-edit { position: absolute; top: 4px; right: 4px; opacity: 0; transition: opacity .12s; }
.kb-card:hover .kb-card-edit, .kb-card:focus-within .kb-card-edit { opacity: 1; }
.kb-drop-line { height: 3px; margin: 0 3px; border-radius: 999px; background: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent); flex: none; }

.kb-composer { padding: 3px 0 0; display: grid; gap: 5px; }
.kb-composer-input {
  width: 100%; box-sizing: border-box; resize: vertical; min-height: 58px;
  font: inherit; font-size: 12.5px; line-height: 1.5; padding: 7px 8px;
  border-radius: 8px; border: 1px solid var(--dsw-alias-brand-primary);
  background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary);
}
.kb-composer-input:focus-visible { outline: none; box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent); }
.kb-composer-actions { display: flex; gap: 6px; justify-content: flex-end; }
.kb-add-card {
  display: flex; align-items: center; gap: 5px; width: 100%; box-sizing: border-box;
  padding: 6px 7px; border: 1px dashed transparent; border-radius: 7px;
  background: transparent; color: var(--dsw-alias-label-secondary);
  font: inherit; font-size: 12px; cursor: pointer; text-align: left;
}
.kb-add-card:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l2); }
.kb-add-card:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.kb-add-col {
  flex: 0 0 250px; display: flex; align-items: center; justify-content: center; gap: 6px;
  min-height: 44px; padding: 9px 12px; box-sizing: border-box;
  border: 1px dashed var(--dsw-alias-border-l2); border-radius: 11px;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 62%, transparent);
  color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12.5px; font-weight: 560; cursor: pointer;
}
.kb-add-col:hover { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, transparent); }
.kb-add-col:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.kb-board-empty { flex: 1 1 auto; align-self: stretch; min-height: 260px; display: grid; place-items: center; padding: 20px; }
.kb-board-empty-card { display: grid; gap: 10px; justify-items: center; text-align: center; max-width: 420px; }
.kb-board-empty-title { margin: 0; font-size: 16px; font-weight: 650; }
.kb-board-empty-body { margin: 0; font-size: 12.5px; line-height: 1.6; color: var(--dsw-alias-label-secondary); }

.kb-overlay {
  position: fixed; inset: 0; z-index: 80; display: flex; align-items: center; justify-content: center;
  padding: 18px; background: color-mix(in srgb, #000000 38%, transparent);
  backdrop-filter: blur(2px); animation: kb-fade .12s ease-out;
}
@keyframes kb-fade { from { opacity: 0; } to { opacity: 1; } }
.kb-dialog {
  width: min(560px, 100%); max-height: min(88vh, 900px); display: flex; flex-direction: column;
  border: 1px solid var(--dsw-alias-border-l2); border-radius: 14px;
  background: var(--dsw-alias-bg-elevated, var(--dsw-alias-bg-layer-1));
  box-shadow: 0 24px 70px rgba(0, 0, 0, .32); overflow: hidden;
  animation: kb-rise .14s ease-out;
}
@keyframes kb-rise { from { opacity: 0; transform: translateY(8px) scale(.99); } to { opacity: 1; transform: none; } }
.kb-dialog-wide { width: min(780px, 100%); }
.kb-dialog-head { flex: none; display: flex; align-items: flex-start; gap: 10px; padding: 14px 12px 12px 16px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.kb-dialog-title-wrap { flex: 1 1 auto; min-width: 0; }
.kb-dialog-title { margin: 0; font-size: 15px; font-weight: 650; overflow-wrap: anywhere; }
.kb-dialog-sub { margin: 3px 0 0; font-size: 12px; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.kb-dialog-body { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 14px 16px 16px; }
.kb-dialog-foot {
  flex: none; display: flex; align-items: center; gap: 8px; padding: 10px 14px;
  border-top: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); flex-wrap: wrap;
}
.kb-dialog-close { margin-left: auto; flex: none; }
.kb-dialog-grid { display: grid; grid-template-columns: minmax(0, 1fr) 212px; gap: 18px; }
.kb-dialog-main { display: grid; gap: 13px; align-content: start; min-width: 0; }
.kb-dialog-side { display: grid; gap: 12px; align-content: start; min-width: 0; }
.kb-field { display: grid; gap: 5px; min-width: 0; }
.kb-field-label { font-size: 11px; font-weight: 650; color: var(--dsw-alias-label-secondary); letter-spacing: .015em; }
.kb-field-hint { margin: 0; font-size: 11px; line-height: 1.5; color: var(--dsw-alias-label-tertiary); }
.kb-input, .kb-textarea, .kb-select-inline {
  width: 100%; box-sizing: border-box; font: inherit; font-size: 12.5px; min-height: 30px;
  padding: 5px 8px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary);
}
.kb-textarea { resize: vertical; min-height: 86px; line-height: 1.55; }
.kb-input-lg { font-size: 15px; font-weight: 650; padding: 7px 9px; min-height: 36px; }
.kb-row { display: flex; align-items: center; gap: 7px; min-width: 0; }
.kb-row-wrap { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; min-width: 0; }
.kb-grow { flex: 1 1 auto; min-width: 0; }
.kb-muted { margin: 0; font-size: 11.5px; color: var(--dsw-alias-label-secondary); line-height: 1.55; }
.kb-mono { font-family: var(--dsw-font-mono, ui-monospace, monospace); }
.kb-swatches { display: flex; gap: 6px; flex-wrap: wrap; }
.kb-swatch {
  width: 24px; height: 24px; padding: 0; border-radius: 50%;
  border: 2px solid transparent; box-shadow: inset 0 0 0 1px rgba(0, 0, 0, .12);
  background: var(--kb-swatch); cursor: pointer; position: relative;
}
.kb-swatch[aria-pressed="true"] { border-color: var(--dsw-alias-label-primary); transform: scale(1.07); }
.kb-swatch:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.kb-seg { display: flex; gap: 3px; flex-wrap: wrap; padding: 2px; border-radius: 9px; background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1); }
.kb-seg-btn {
  flex: 1 1 auto; font: inherit; font-size: 11px; font-weight: 600; padding: 3px 7px;
  border: 0; border-radius: 7px; background: transparent; color: var(--dsw-alias-label-secondary);
  cursor: pointer; white-space: nowrap;
}
.kb-seg-btn[aria-pressed="true"] { background: var(--dsw-alias-bg-elevated, var(--dsw-alias-bg-base)); color: var(--dsw-alias-label-primary); box-shadow: 0 1px 2px rgba(0, 0, 0, .08); }
.kb-seg-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.kb-chips { display: flex; flex-wrap: wrap; gap: 5px; }
.kb-tag {
  display: inline-flex; align-items: center; gap: 2px; max-width: 100%;
  padding: 2px 7px; border-radius: 999px; font-size: 10.5px; font-weight: 600;
  background: color-mix(in srgb, var(--kb-label) 15%, transparent); color: var(--kb-label);
}
.kb-tag-x {
  display: inline-grid; place-items: center; width: 14px; height: 14px; padding: 0;
  border: 0; border-radius: 50%; background: transparent; color: inherit; cursor: pointer; opacity: .68;
}
.kb-tag-x:hover { opacity: 1; background: color-mix(in srgb, currentColor 14%, transparent); }
.kb-template-grid { display: grid; gap: 7px; }
.kb-template-option {
  display: grid; gap: 3px; width: 100%; box-sizing: border-box; text-align: left;
  padding: 9px 10px; border-radius: 9px; border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-base); color: inherit; font: inherit; cursor: pointer;
}
.kb-template-option:hover { border-color: var(--dsw-alias-border-l3); background: var(--dsw-alias-bg-layer-2); }
.kb-template-option[aria-pressed="true"] {
  border-color: var(--dsw-alias-brand-primary);
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, transparent);
  box-shadow: inset 0 0 0 1px var(--dsw-alias-brand-primary);
}
.kb-template-option:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.kb-template-title { font-size: 12.5px; font-weight: 650; }
.kb-template-hint { font-size: 11px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }
.kb-template-columns { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 3px; }
.kb-checklist { display: grid; gap: 3px; }
.kb-check-row { display: flex; align-items: center; gap: 7px; padding: 3px 1px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.kb-check-row:last-child { border-bottom: 0; }
.kb-check-row input[type="checkbox"] { flex: none; width: 14px; height: 14px; accent-color: var(--dsw-alias-brand-primary); }
.kb-check-text { flex: 1 1 auto; min-width: 0; font-size: 12px; line-height: 1.45; overflow-wrap: anywhere; }
.kb-check-text-done { color: var(--dsw-alias-label-tertiary); text-decoration: line-through; }
.kb-checkbar { width: 100%; height: 5px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); overflow: hidden; }
.kb-checkbar-fill { height: 100%; border-radius: inherit; background: var(--dsw-alias-state-success-primary); transition: width .2s; }

.kb-confirm-body { margin: 0; font-size: 13px; line-height: 1.65; color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere; }
.kb-toast {
  position: fixed; left: 50%; bottom: 22px; transform: translateX(-50%); z-index: 120;
  display: flex; align-items: center; gap: 12px; max-width: min(560px, calc(100vw - 28px)); box-sizing: border-box;
  padding: 8px 9px 8px 13px; border-radius: 10px;
  background: var(--dsw-alias-toast-bg, var(--dsw-alias-bg-elevated, var(--dsw-alias-bg-layer-1)));
  color: var(--dsw-alias-toast-label, var(--dsw-alias-label-primary));
  border: 1px solid var(--dsw-alias-border-l2); box-shadow: 0 12px 34px rgba(0, 0, 0, .24);
  font-size: 12px; animation: kb-toast-in .16s ease-out;
}
@keyframes kb-toast-in { from { opacity: 0; transform: translate(-50%, 8px); } to { opacity: 1; transform: translate(-50%, 0); } }
.kb-toast-text { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.kb-toast-action {
  flex: none; font: inherit; font-size: 12px; font-weight: 650; padding: 3px 8px; border-radius: 7px;
  border: 0; background: color-mix(in srgb, var(--dsw-alias-toast-action, var(--dsw-alias-brand-primary)) 16%, transparent);
  color: var(--dsw-alias-toast-action, var(--dsw-alias-brand-primary)); cursor: pointer;
}
.kb-toast-close { flex: none; }

.kb-welcome { flex: 1 1 auto; min-height: 0; overflow: auto; display: grid; place-items: center; padding: 28px 20px 40px; }
.kb-welcome-card {
  width: min(700px, 100%); display: grid; gap: 14px;
  padding: 26px clamp(20px, 4vw, 36px) 30px; box-sizing: border-box;
  border: 1px solid var(--dsw-alias-border-l1); border-radius: 16px;
  background: var(--dsw-alias-bg-layer-1); box-shadow: 0 14px 40px rgba(0, 0, 0, .06);
}
.kb-illustration { display: flex; gap: 8px; align-items: flex-end; height: 104px; padding: 0 2px; }
.kb-ill-col {
  flex: 1; display: flex; flex-direction: column; gap: 5px; min-height: 0;
  padding: 7px; border-radius: 9px; background: var(--dsw-alias-bg-layer-2);
  border-top: 2px solid var(--kb-accent);
}
.kb-ill-card { height: 13px; border-radius: 4px; background: var(--dsw-alias-bg-elevated, var(--dsw-alias-bg-base)); border: 1px solid var(--dsw-alias-border-l1); }
.kb-ill-card:nth-child(2) { width: 82%; }
.kb-ill-card:nth-child(3) { width: 64%; }
.kb-welcome-title { margin: 0; font-size: 19px; font-weight: 700; letter-spacing: -.01em; }
.kb-welcome-body { margin: 0; max-width: 58ch; font-size: 13px; line-height: 1.7; color: var(--dsw-alias-label-secondary); }
.kb-welcome-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.kb-welcome-hint { margin: 0; font-size: 11.5px; color: var(--dsw-alias-label-tertiary); }
.kb-boot { flex: 1; display: grid; place-items: center; padding: 24px; }
.kb-boot-card { display: grid; gap: 12px; justify-items: center; text-align: center; max-width: 440px; }
.kb-spinner { width: 26px; height: 26px; border-radius: 50%; border: 3px solid var(--dsw-alias-border-l2); border-top-color: var(--dsw-alias-brand-primary); animation: kb-spin .8s linear infinite; }
@keyframes kb-spin { to { transform: rotate(360deg); } }
.kb-error-title { margin: 0; font-size: 15px; font-weight: 650; }
.kb-error-body { margin: 0; font-size: 12.5px; color: var(--dsw-alias-label-secondary); line-height: 1.6; overflow-wrap: anywhere; }

.kb-drawer-overlay { position: fixed; inset: 0; z-index: 70; display: flex; justify-content: flex-end; background: color-mix(in srgb, #000000 32%, transparent); animation: kb-fade .12s ease-out; }
.kb-drawer {
  width: min(420px, 100%); height: 100%; display: flex; flex-direction: column;
  background: var(--dsw-alias-bg-elevated, var(--dsw-alias-bg-layer-1));
  border-left: 1px solid var(--dsw-alias-border-l2); box-shadow: -18px 0 50px rgba(0, 0, 0, .18);
  animation: kb-drawer-in .16s ease-out;
}
@keyframes kb-drawer-in { from { transform: translateX(24px); opacity: .6; } to { transform: none; opacity: 1; } }
.kb-drawer-head { flex: none; display: flex; align-items: center; gap: 8px; padding: 14px 12px 12px 16px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.kb-drawer-title { margin: 0; flex: 1; font-size: 14px; font-weight: 650; }
.kb-drawer-body { flex: 1; min-height: 0; overflow: auto; padding: 14px 16px 22px; display: grid; gap: 16px; align-content: start; }
.kb-drawer-section { display: grid; gap: 7px; }
.kb-drawer-label { font-size: 10.5px; font-weight: 700; letter-spacing: .07em; text-transform: uppercase; color: var(--dsw-alias-label-tertiary); }
.kb-session-row { display: flex; align-items: center; gap: 8px; padding: 6px 2px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.kb-session-row:last-child { border-bottom: 0; }
.kb-session-id { flex: 1; min-width: 0; font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 11px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.kb-path {
  display: block; padding: 6px 8px; border-radius: 7px; box-sizing: border-box;
  background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l1);
  font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 10.5px; line-height: 1.5;
  color: var(--dsw-alias-label-secondary); overflow-wrap: anywhere;
}
.kb-notice { margin: 0; font-size: 11.5px; color: var(--dsw-alias-state-success-primary); }
.kb-error { margin: 0; font-size: 11.5px; color: var(--dsw-alias-state-error-primary); }
.kb-sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }

.kb-board::-webkit-scrollbar { height: 10px; }
.kb-board::-webkit-scrollbar-thumb { background: var(--dsw-alias-scrollbar-bg-l1); border-radius: 999px; }
.kb-col-cards::-webkit-scrollbar { width: 8px; }
.kb-col-cards::-webkit-scrollbar-thumb { background: var(--dsw-alias-scrollbar-bg-l1); border-radius: 999px; }

@media (max-width: 900px) {
  .kb-brand-sub { display: none; }
  .kb-progress-track { width: 62px; }
  .kb-col { flex-basis: 264px; }
  .kb-top { gap: 8px; padding: 8px 10px; }
  .kb-toolbar { padding: 6px 10px; }
  .kb-board { padding: 10px 10px 14px; gap: 10px; }
}

/* The panel is hosted at wildly different widths — the full page, the docked
   seat, an embedded pane — and the viewport does not describe any of them. A
   container query lets the board answer to its own width instead. */
.kb-root { container-type: inline-size; container-name: kankan; }
@container kankan (max-width: 860px) {
  .kb-brand-sub { display: none; }
  .kb-col { flex-basis: 258px; }
  .kb-progress-track { width: 60px; }
  .kb-top { gap: 8px; padding: 8px 10px; }
  .kb-toolbar { padding: 6px 10px; }
  .kb-board { padding: 10px 10px 14px; gap: 10px; }
  .kb-save-text { display: none; }
}
@container kankan (max-width: 620px) {
  .kb-brand-text { display: none; }
  .kb-stats .kb-stat-text { display: none; }
  .kb-search { flex-basis: 100%; order: -1; }
  .kb-col { flex-basis: 78cqi; max-width: 300px; }
  .kb-board { padding: 8px 8px 12px; gap: 8px; }
  .kb-top-right { gap: 6px; }
}
@container kankan (max-width: 520px) {
  .kb-col { flex-basis: 88cqi; }
  .kb-dialog-grid { grid-template-columns: 1fr; }
  .kb-welcome-card { padding: 18px 16px 22px; }
}

@media (max-width: 640px) {
  .kb-brand-text { display: none; }
  .kb-stats .kb-stat-text { display: none; }
  .kb-save-text { display: none; }
  .kb-search { flex-basis: 100%; order: -1; }
  .kb-toolbar { gap: 6px; }
  .kb-col { flex-basis: 82vw; max-width: 320px; }
  .kb-board { padding: 8px 8px 12px; gap: 8px; }
  .kb-dialog { max-height: 94vh; }
  .kb-overlay { padding: 8px; }
  .kb-welcome-card { padding: 18px 16px 22px; }
  .kb-dialog-grid { grid-template-columns: 1fr; }
}
`

    /* ---------- the board model --------------------------------------- */

    /** A collision-resistant identity with a readable prefix. */
    function uid(prefix) {
      return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7)
    }

    /** The current time as an ISO timestamp. */
    function nowIso() {
      return new Date().toISOString()
    }

    /** Collapse runs of whitespace in a one-line field. */
    function normalizeTitle(text) {
      return String(text === undefined || text === null ? '' : text).replace(/\s+/gu, ' ').trim()
    }

    /** `YYYY-MM-DD` in the viewer's own time zone. */
    function localDay(date) {
      const value = date instanceof Date ? date : new Date()
      const month = String(value.getMonth() + 1).padStart(2, '0')
      const day = String(value.getDate()).padStart(2, '0')
      return String(value.getFullYear()) + '-' + month + '-' + day
    }

    /** Shift a calendar day by whole days. */
    function shiftDay(day, offset) {
      const date = new Date(day + 'T00:00:00')
      date.setDate(date.getDate() + offset)
      return localDay(date)
    }

    /** Whole days from today to a calendar day: negative means overdue. */
    function dayDiff(day) {
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      const target = new Date(day + 'T00:00:00')
      return Math.round((target.getTime() - today.getTime()) / 86_400_000)
    }

    /** Build one blank card. */
    function makeCard(input) {
      const now = nowIso()
      const source = input === undefined || input === null ? {} : input
      const labels = Array.isArray(source.labels) ? source.labels : []
      const checklist = Array.isArray(source.checklist) ? source.checklist : []
      return {
        id: uid('crd'),
        title: normalizeTitle(source.title),
        description: typeof source.description === 'string' ? source.description : '',
        priority: PRIORITIES.includes(source.priority) ? source.priority : 'none',
        labels: labels
          .filter(label => typeof label === 'string' && normalizeTitle(label) !== '')
          .map(label => normalizeTitle(label))
          .slice(0, 12),
        assignee: typeof source.assignee === 'string' ? normalizeTitle(source.assignee) : '',
        dueDate: typeof source.dueDate === 'string' && source.dueDate !== '' ? source.dueDate : null,
        checklist: checklist
          .map(entry => {
            const item = typeof entry === 'string' ? { text: entry, done: false } : (entry || {})
            return { id: uid('chk'), text: normalizeTitle(item.text), done: item.done === true }
          })
          .filter(item => item.text !== ''),
        createdAt: now,
        updatedAt: now,
      }
    }

    /** Build one board from a list of column specs. */
    function createBoard(name, columnSpecs, options) {
      const now = nowIso()
      const settings = options || {}
      return {
        id: uid('brd'),
        name: normalizeTitle(name),
        description: typeof settings.description === 'string' ? settings.description.trim() : '',
        color: PALETTE.includes(settings.color) ? settings.color : 'blue',
        columns: (columnSpecs || []).map(spec => ({
          id: uid('col'),
          name: normalizeTitle(spec.name),
          color: PALETTE.includes(spec.color) ? spec.color : 'slate',
          done: spec.done === true,
          wipLimit: Number.isInteger(spec.wipLimit) ? spec.wipLimit : null,
          cards: Array.isArray(spec.cards) ? spec.cards : [],
          createdAt: now,
          updatedAt: now,
        })),
        createdAt: now,
        updatedAt: now,
      }
    }

    /** A document with no boards. */
    function emptyDocument() {
      return {
        version: 1,
        rev: 0,
        updatedAt: nowIso(),
        activeBoardId: null,
        boards: [],
      }
    }

    /** The sample board, localized through the panel's translator. */
    function sampleBoard(t) {
      const today = localDay()
      const columns = [
        {
          name: t('sampleColTodo'),
          color: 'slate',
          cards: [
            makeCard({
              title: t('sampleCard1Title'),
              description: t('sampleCard1Desc'),
              priority: 'high',
              labels: [t('sampleLabelReq')],
              dueDate: shiftDay(today, 5),
              checklist: [
                { text: t('sampleCheck1'), done: true },
                { text: t('sampleCheck2'), done: false },
                { text: t('sampleCheck3'), done: false },
              ],
            }),
            makeCard({
              title: t('sampleCard3Title'),
              description: t('sampleCard3Desc'),
              priority: 'medium',
              labels: [t('sampleLabelRelease')],
              dueDate: shiftDay(today, 9),
              checklist: [
                { text: t('sampleCheck4'), done: false },
                { text: t('sampleCheck5'), done: false },
                { text: t('sampleCheck6'), done: false },
              ],
            }),
          ],
        },
        {
          name: t('sampleColDoing'),
          color: 'blue',
          cards: [
            makeCard({
              title: t('sampleCard2Title'),
              description: t('sampleCard2Desc'),
              priority: 'medium',
              labels: [t('sampleLabelUX')],
              assignee: t('sampleAssigneeMe'),
              dueDate: shiftDay(today, 2),
            }),
          ],
        },
        {
          name: t('sampleColDone'),
          color: 'green',
          done: true,
          cards: [
            makeCard({ title: t('sampleCard4Title'), labels: [t('sampleLabelDecision')] }),
            makeCard({ title: t('sampleCard5Title') }),
          ],
        },
      ]
      return createBoard(t('sampleBoardName'), columns, {
        description: t('sampleBoardDesc'),
        color: 'teal',
      })
    }

    /** Find a card and the column that holds it. */
    function findCard(board, cardId) {
      if (!board) return undefined
      for (const column of board.columns) {
        const index = column.cards.findIndex(card => card.id === cardId)
        if (index !== -1) return { card: column.cards[index], column, index }
      }
      return undefined
    }

    /** Find a column by identity. */
    function findColumn(board, columnId) {
      return board === undefined || board === null
        ? undefined
        : board.columns.find(column => column.id === columnId)
    }

    /** Update a card's writable fields. */
    function updateCard(board, cardId, patch) {
      let changed = false
      const allowed = ['title', 'description', 'priority', 'labels', 'assignee', 'dueDate', 'checklist']
      const clean = {}
      for (const key of allowed) {
        if (patch !== undefined && Object.prototype.hasOwnProperty.call(patch, key) && patch[key] !== undefined) {
          clean[key] = patch[key]
        }
      }
      const columns = board.columns.map(column => {
        const index = column.cards.findIndex(card => card.id === cardId)
        if (index === -1) return column
        changed = true
        const cards = column.cards.slice()
        cards[index] = Object.assign({}, cards[index], clean, { id: cards[index].id, updatedAt: nowIso() })
        return Object.assign({}, column, { cards, updatedAt: nowIso() })
      })
      if (!changed) return board
      return Object.assign({}, board, { columns, updatedAt: nowIso() })
    }

    /** Append a card to a column. */
    function addCard(board, columnId, title) {
      const text = normalizeTitle(title)
      if (text === '') return board
      const card = makeCard({ title: text })
      let changed = false
      const columns = board.columns.map(column => {
        if (column.id !== columnId) return column
        changed = true
        return Object.assign({}, column, {
          cards: column.cards.concat([card]),
          updatedAt: nowIso(),
        })
      })
      if (!changed) return board
      return Object.assign({}, board, { columns, updatedAt: nowIso() })
    }

    /** Remove a card, returning what was removed so the caller can undo. */
    function deleteCard(board, cardId) {
      const found = findCard(board, cardId)
      if (found === undefined) return undefined
      const columns = board.columns.map(column => {
        if (column.id !== found.column.id) return column
        return Object.assign({}, column, {
          cards: column.cards.filter(card => card.id !== cardId),
          updatedAt: nowIso(),
        })
      })
      return {
        board: Object.assign({}, board, { columns, updatedAt: nowIso() }),
        card: found.card,
        columnId: found.column.id,
      }
    }

    /** Copy a card directly after the original. */
    function duplicateCard(board, cardId, suffix) {
      const found = findCard(board, cardId)
      if (found === undefined) return board
      const source = found.card
      const copy = Object.assign({}, source, {
        id: uid('crd'),
        title: source.title + (typeof suffix === 'string' ? suffix : ''),
        checklist: source.checklist.map(item => Object.assign({}, item, { id: uid('chk') })),
        createdAt: nowIso(),
        updatedAt: nowIso(),
      })
      const columns = board.columns.map(column => {
        if (column.id !== found.column.id) return column
        const cards = column.cards.slice()
        cards.splice(found.index + 1, 0, copy)
        return Object.assign({}, column, { cards, updatedAt: nowIso() })
      })
      return Object.assign({}, board, { columns, updatedAt: nowIso() })
    }

    /** Move a card into a column at an insertion index. */
    function moveCard(board, cardId, toColumnId, toIndex) {
      const found = findCard(board, cardId)
      const target = findColumn(board, toColumnId)
      if (found === undefined || target === undefined) return board
      const card = found.card
      if (found.column.id === target.id) {
        const cards = found.column.cards.filter(candidate => candidate.id !== cardId)
        let at = Number.isInteger(toIndex) ? toIndex : cards.length
        if (found.index < at) at -= 1
        at = Math.max(0, Math.min(at, cards.length))
        if (at === found.index) return board
        cards.splice(at, 0, card)
        const columns = board.columns.map(column => column.id === target.id
          ? Object.assign({}, column, { cards, updatedAt: nowIso() })
          : column)
        return Object.assign({}, board, { columns, updatedAt: nowIso() })
      }
      const sourceCards = found.column.cards.filter(candidate => candidate.id !== cardId)
      const targetCards = target.cards.slice()
      const at = Number.isInteger(toIndex)
        ? Math.max(0, Math.min(toIndex, targetCards.length))
        : targetCards.length
      targetCards.splice(at, 0, card)
      const columns = board.columns.map(column => {
        if (column.id === found.column.id) {
          return Object.assign({}, column, { cards: sourceCards, updatedAt: nowIso() })
        }
        if (column.id === target.id) {
          return Object.assign({}, column, { cards: targetCards, updatedAt: nowIso() })
        }
        return column
      })
      return Object.assign({}, board, { columns, updatedAt: nowIso() })
    }

    /** Move a card up or down within its own column. */
    function moveCardBy(board, cardId, delta) {
      const found = findCard(board, cardId)
      if (found === undefined) return board
      const at = found.index + delta
      if (at < 0 || at >= found.column.cards.length) return board
      const cards = found.column.cards.slice()
      cards.splice(found.index, 1)
      cards.splice(at, 0, found.card)
      const columns = board.columns.map(column => column.id === found.column.id
        ? Object.assign({}, column, { cards, updatedAt: nowIso() })
        : column)
      return Object.assign({}, board, { columns, updatedAt: nowIso() })
    }

    /** Append a column. */
    function addColumn(board, name, color, done, wipLimit) {
      const text = normalizeTitle(name)
      if (text === '') return board
      const now = nowIso()
      const column = {
        id: uid('col'),
        name: text,
        color: PALETTE.includes(color) ? color : 'slate',
        done: done === true,
        wipLimit: Number.isInteger(wipLimit) ? wipLimit : null,
        cards: [],
        createdAt: now,
        updatedAt: now,
      }
      return Object.assign({}, board, {
        columns: board.columns.concat([column]),
        updatedAt: now,
      })
    }

    /** Update a column's writable fields. */
    function updateColumn(board, columnId, patch) {
      let changed = false
      const columns = board.columns.map(column => {
        if (column.id !== columnId) return column
        changed = true
        const next = Object.assign({}, column, { updatedAt: nowIso() })
        if (typeof patch.name === 'string' && normalizeTitle(patch.name) !== '') next.name = normalizeTitle(patch.name)
        if (PALETTE.includes(patch.color)) next.color = patch.color
        if (patch.done !== undefined) next.done = patch.done === true
        if (Object.prototype.hasOwnProperty.call(patch, 'wipLimit')) {
          next.wipLimit = Number.isInteger(patch.wipLimit) && patch.wipLimit > 0 ? patch.wipLimit : null
        }
        return next
      })
      if (!changed) return board
      return Object.assign({}, board, { columns, updatedAt: nowIso() })
    }

    /** Remove a column and its cards. */
    function deleteColumn(board, columnId) {
      const column = findColumn(board, columnId)
      if (column === undefined) return undefined
      return {
        board: Object.assign({}, board, {
          columns: board.columns.filter(candidate => candidate.id !== columnId),
          updatedAt: nowIso(),
        }),
        column,
      }
    }

    /** Move a column by one position. */
    function moveColumn(board, columnId, delta) {
      const from = board.columns.findIndex(column => column.id === columnId)
      const to = from + delta
      if (from === -1 || to < 0 || to >= board.columns.length) return board
      const columns = board.columns.slice()
      const moved = columns.splice(from, 1)[0]
      columns.splice(to, 0, moved)
      return Object.assign({}, board, { columns, updatedAt: nowIso() })
    }

    /** Move a column to an insertion index in the current array. */
    function moveColumnTo(board, columnId, toIndex) {
      const from = board.columns.findIndex(column => column.id === columnId)
      if (from === -1) return board
      let index = Number.isInteger(toIndex) ? Math.max(0, Math.min(toIndex, board.columns.length)) : board.columns.length
      if (from < index) index -= 1
      if (index === from) return board
      const columns = board.columns.slice()
      const moved = columns.splice(from, 1)[0]
      columns.splice(index, 0, moved)
      return Object.assign({}, board, { columns, updatedAt: nowIso() })
    }

    /** Toggle one checklist item. */
    function toggleChecklist(board, cardId, itemId) {
      const found = findCard(board, cardId)
      if (found === undefined) return board
      const checklist = found.card.checklist.map(item => item.id === itemId
        ? Object.assign({}, item, { done: !item.done })
        : item)
      return updateCard(board, cardId, { checklist })
    }

    /** Total cards on a board. */
    function cardCount(board) {
      if (!board) return 0
      return board.columns.reduce((total, column) => total + column.cards.length, 0)
    }

    /** The counts the header shows. */
    function boardStats(board) {
      const today = localDay()
      let total = 0
      let done = 0
      let overdue = 0
      if (board) {
        for (const column of board.columns) {
          for (const card of column.cards) {
            total += 1
            if (column.done) done += 1
            else if (card.dueDate !== null && card.dueDate < today) overdue += 1
          }
        }
      }
      return {
        total,
        done,
        overdue,
        columns: board ? board.columns.length : 0,
        progress: total === 0 ? 0 : Math.round((done / total) * 100),
      }
    }

    /** Whether a card survives the current search and priority filter. */
    function matchesCard(card, query, priority) {
      if (priority !== undefined && priority !== null && priority !== 'all' && card.priority !== priority) return false
      const text = normalizeTitle(query).toLocaleLowerCase()
      if (text === '') return true
      const haystack = [card.title, card.description, card.assignee]
        .concat(Array.isArray(card.labels) ? card.labels : [])
        .join('\n')
        .toLocaleLowerCase()
      return haystack.includes(text)
    }

    const model = {
      PALETTE,
      PRIORITIES,
      uid,
      nowIso,
      normalizeTitle,
      localDay,
      shiftDay,
      dayDiff,
      makeCard,
      createBoard,
      emptyDocument,
      sampleBoard,
      findCard,
      findColumn,
      updateCard,
      addCard,
      deleteCard,
      duplicateCard,
      moveCard,
      moveCardBy,
      addColumn,
      updateColumn,
      deleteColumn,
      moveColumn,
      moveColumnTo,
      toggleChecklist,
      cardCount,
      boardStats,
      matchesCard,
    }

    /* ---------- browser helpers --------------------------------------- */

    /** Read the board document from this package's Host route. */
    async function readState() {
      const response = await fetch(new URL(API + '/state', document.baseURI).href, {
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { accept: 'application/json' },
      })
      const value = await response.json().catch(() => ({}))
      if (!response.ok || value.ok !== true) {
        const error = new Error((value && value.error && value.error.message) || ('HTTP ' + String(response.status)))
        error.code = value && value.error && value.error.code ? value.error.code : 'request-failed'
        throw error
      }
      return value.state
    }

    /** Write the board document, stating the revision it started from. */
    async function writeState(state, baseRev) {
      const response = await fetch(new URL(API + '/state', document.baseURI).href, {
        method: 'PUT',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ baseRev, state }),
      })
      const value = await response.json().catch(() => ({}))
      if (!response.ok || value.ok !== true) {
        const error = new Error((value && value.error && value.error.message) || ('HTTP ' + String(response.status)))
        error.code = value && value.error && value.error.code ? value.error.code : 'request-failed'
        error.state = value ? value.state : undefined
        throw error
      }
      return value.state
    }

    /** The fixed colour behind one palette name. */
    function paletteColor(name) {
      return COLOR_VALUES[name] || COLOR_VALUES.slate
    }

    /** A stable colour for a free-form label. */
    function labelColor(label) {
      let hash = 0
      for (let index = 0; index < label.length; index += 1) {
        hash = (hash * 31 + label.charCodeAt(index)) % 100_000
      }
      return COLOR_VALUES[PALETTE[hash % PALETTE.length]]
    }

    /** A due date's relative label and tone. */
    function dueMeta(day, t) {
      const diff = dayDiff(day)
      if (diff < 0) return { text: t('dueOverdue', { n: String(Math.abs(diff)) }), tone: 'over' }
      if (diff === 0) return { text: t('dueToday'), tone: 'soon' }
      if (diff === 1) return { text: t('dueTomorrow'), tone: 'soon' }
      if (diff <= 7) return { text: t('dueInDays', { n: String(diff) }), tone: 'soon' }
      const date = new Date(day + 'T00:00:00')
      return {
        text: new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(date),
        tone: '',
      }
    }

    /** Format a stored timestamp for the card dialog. */
    function formatDateTime(value) {
      const date = new Date(value)
      if (Number.isNaN(date.getTime())) return ''
      return new Intl.DateTimeFormat(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(date)
    }

    /** The short form of an assignee name for an avatar. */
    function initials(name) {
      const text = normalizeTitle(name)
      if (text === '') return ''
      return Array.from(text).slice(0, 2).join('').toLocaleUpperCase()
    }

    /** Download one board as a JSON file. */
    function downloadBoard(board) {
      const payload = JSON.stringify(board, null, 2)
      const blob = new Blob([payload], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = (normalizeTitle(board.name) || 'board').replace(/[\\/:*?"<>|]+/gu, '-') + '.json'
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }

    /** One readable sentence for a failed request. */
    function errorText(error, t) {
      if (error === undefined || error === null) return t('networkError')
      if (typeof error.code === 'string' && error.code === 'conflict') return t('conflict')
      if (error instanceof Error && error.message !== '') return error.message
      return t('networkError')
    }

    /* ---------- icons -------------------------------------------------- */

    const ICONS = {
      plus: [['path', { d: 'M12 5v14M5 12h14' }]],
      search: [['circle', { cx: 11, cy: 11, r: 6.4 }], ['path', { d: 'm15.8 15.8 4.7 4.7' }]],
      close: [['path', { d: 'm6.5 6.5 11 11M17.5 6.5l-11 11' }]],
      chevronDown: [['path', { d: 'm7.5 10 4.5 4.5 4.5-4.5' }]],
      check: [['path', { d: 'm5 12.5 4.4 4.4L19 7.4' }]],
      checkCircle: [['circle', { cx: 12, cy: 12, r: 8.4 }], ['path', { d: 'm8.2 12.2 2.7 2.7 5.2-5.4' }]],
      calendar: [['rect', { x: 4, y: 5.5, width: 16, height: 15, rx: 2.4 }], ['path', { d: 'M8 3.5v4M16 3.5v4M4 10h16' }]],
      flag: [['path', { d: 'M6 21V4' }], ['path', { d: 'M6 5h10.5l-1.8 3.5L16.5 12H6' }]],
      trash: [
        ['path', { d: 'M4.5 7h15' }],
        ['path', { d: 'M9.5 7V4.8h5V7' }],
        ['path', { d: 'm6.5 7 1 12.2h9l1-12.2' }],
        ['path', { d: 'M10 10.5v6M14 10.5v6' }],
      ],
      edit: [['path', { d: 'M4.5 19.5h4L20 8a2.1 2.1 0 0 0-3-3L5.5 16.5l-1 3Z' }], ['path', { d: 'm14.5 6.5 3 3' }]],
      copy: [
        ['rect', { x: 8.5, y: 8.5, width: 11, height: 11, rx: 2 }],
        ['path', { d: 'M15.5 8.5v-2a2 2 0 0 0-2-2h-7a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h2' }],
      ],
      grip: [
        ['circle', { cx: 9, cy: 8, r: 1.1, fill: 'currentColor', stroke: 'none' }],
        ['circle', { cx: 15, cy: 8, r: 1.1, fill: 'currentColor', stroke: 'none' }],
        ['circle', { cx: 9, cy: 12, r: 1.1, fill: 'currentColor', stroke: 'none' }],
        ['circle', { cx: 15, cy: 12, r: 1.1, fill: 'currentColor', stroke: 'none' }],
        ['circle', { cx: 9, cy: 16, r: 1.1, fill: 'currentColor', stroke: 'none' }],
        ['circle', { cx: 15, cy: 16, r: 1.1, fill: 'currentColor', stroke: 'none' }],
      ],
      chat: [['path', { d: 'M4.5 6.5A2.5 2.5 0 0 1 7 4h10a2.5 2.5 0 0 1 2.5 2.5v7A2.5 2.5 0 0 1 17 16H9.5L5 20V6.5Z' }]],
      folder: [['path', { d: 'M4 9.5A2.5 2.5 0 0 1 6.5 7h4l2 2.4h5A2.5 2.5 0 0 1 20 11.9v6.1a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 18V9.5Z' }]],
      download: [['path', { d: 'M12 4v10' }], ['path', { d: 'm8 10 4 4 4-4' }], ['path', { d: 'M5 18.5h14' }]],
      settings: [
        ['path', { d: 'M4 7h9M17.5 7H20M4 17h2.5M11 17h9' }],
        ['circle', { cx: 15, cy: 7, r: 2 }],
        ['circle', { cx: 8.5, cy: 17, r: 2 }],
      ],
      alert: [['path', { d: 'M12 4.2 21 20H3L12 4.2Z' }], ['path', { d: 'M12 10v4.6' }], ['circle', { cx: 12, cy: 17.4, r: 0.9, fill: 'currentColor', stroke: 'none' }]],
      columns: [['rect', { x: 4.5, y: 4.5, width: 4.5, height: 15, rx: 1.4 }], ['rect', { x: 9.75, y: 4.5, width: 4.5, height: 10.5, rx: 1.4 }], ['rect', { x: 15, y: 4.5, width: 4.5, height: 7.5, rx: 1.4 }]],
      arrowLeft: [['path', { d: 'M19 12H5' }], ['path', { d: 'm10 7-5 5 5 5' }]],
      arrowRight: [['path', { d: 'M5 12h14' }], ['path', { d: 'm14 7 5 5-5 5' }]],
    }

    /** Draw one interface icon. */
    function Icon({ name, size = 16, strokeWidth = 1.8 }) {
      const shapes = ICONS[name] || ICONS.alert
      return h('svg', {
        viewBox: '0 0 24 24',
        width: size,
        height: size,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        focusable: 'false',
      }, shapes.map((shape, index) => h(shape[0], Object.assign({ key: index }, shape[1]))))
    }

    /** The workbench's mark in the frame's own list. */
    function KankanIcon({ size = 16 }) {
      return h('svg', {
        viewBox: '0 0 32 32',
        width: size,
        height: size,
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.9,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        focusable: 'false',
      },
        h('rect', { x: 4.5, y: 5.5, width: 6.5, height: 21, rx: 2 }),
        h('rect', { x: 12.75, y: 5.5, width: 6.5, height: 15, rx: 2 }),
        h('rect', { x: 21, y: 5.5, width: 6.5, height: 10, rx: 2 })
      )
    }

    /* ---------- small shared components -------------------------------- */

    /** A popup menu with outside-click and Escape handling. */
    function Menu({ label, ariaLabel, panelClassName, align, children }) {
      const [open, setOpen] = useState(false)
      const wrapRef = useRef(null)
      useEffect(() => {
        if (!open) return undefined
        const onPointerDown = event => {
          if (wrapRef.current !== null && !wrapRef.current.contains(event.target)) setOpen(false)
        }
        const onKeyDown = event => { if (event.key === 'Escape') setOpen(false) }
        document.addEventListener('mousedown', onPointerDown)
        document.addEventListener('keydown', onKeyDown)
        return () => {
          document.removeEventListener('mousedown', onPointerDown)
          document.removeEventListener('keydown', onKeyDown)
        }
      }, [open])
      const panelClasses = 'kb-menu kb-menu-' + (align || 'right') + (panelClassName ? ' ' + panelClassName : '')
      return h('div', { className: 'kb-menu-wrap', ref: wrapRef },
        h('button', {
          type: 'button',
          className: 'kb-menu-trigger',
          'aria-haspopup': 'menu',
          'aria-expanded': open,
          'aria-label': ariaLabel,
          onClick: () => setOpen(value => !value),
        }, label),
        open ? h('div', { className: panelClasses, role: 'menu' }, children(() => setOpen(false))) : null
      )
    }

    /** One item inside a Menu. */
    function MenuItem({ icon, label, onClick, disabled, danger, meta }) {
      return h('button', {
        type: 'button',
        role: 'menuitem',
        className: 'kb-menu-item' + (danger ? ' kb-menu-item-danger' : ''),
        disabled: disabled === true,
        onClick,
      },
        icon === undefined ? null : h(Icon, { name: icon, size: 15 }),
        h('span', { className: 'kb-menu-label' }, label),
        meta === undefined ? null : h('span', { className: 'kb-menu-meta' }, meta)
      )
    }

    /** A modal dialog with focus entry, a trap and Escape. */
    function Dialog({ title, subtitle, onClose, children, footer, wide, closeLabel }) {
      const panelRef = useRef(null)
      const closeRef = useRef(onClose)
      useEffect(() => { closeRef.current = onClose }, [onClose])
      const titleId = useMemo(() => 'kb-dialog-' + Math.random().toString(36).slice(2, 9), [])
      useEffect(() => {
        const previous = document.activeElement
        const node = panelRef.current
        const focusables = () => node === null
          ? []
          : Array.from(node.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
            .filter(element => !element.disabled && element.getClientRects().length > 0)
        const first = node === null ? null : (node.querySelector('[data-autofocus]') || focusables()[0])
        if (first !== null && first !== undefined && typeof first.focus === 'function') first.focus()
        const onKeyDown = event => {
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            closeRef.current()
            return
          }
          if (event.key !== 'Tab' || node === null) return
          const items = focusables()
          if (items.length === 0) return
          const firstItem = items[0]
          const lastItem = items[items.length - 1]
          if (event.shiftKey && document.activeElement === firstItem) {
            event.preventDefault()
            lastItem.focus()
          } else if (!event.shiftKey && document.activeElement === lastItem) {
            event.preventDefault()
            firstItem.focus()
          }
        }
        document.addEventListener('keydown', onKeyDown, true)
        return () => {
          document.removeEventListener('keydown', onKeyDown, true)
          if (previous !== null && previous !== undefined && typeof previous.focus === 'function') previous.focus()
        }
      }, [])
      return h('div', {
        className: 'kb-overlay',
        onMouseDown: event => { if (event.target === event.currentTarget) closeRef.current() },
      },
        h('div', {
          ref: panelRef,
          className: 'kb-dialog' + (wide ? ' kb-dialog-wide' : ''),
          role: 'dialog',
          'aria-modal': 'true',
          'aria-labelledby': titleId,
        },
          h('header', { className: 'kb-dialog-head' },
            h('div', { className: 'kb-dialog-title-wrap' },
              h('h2', { className: 'kb-dialog-title', id: titleId }, title),
              subtitle === undefined || subtitle === '' ? null : h('p', { className: 'kb-dialog-sub' }, subtitle)
            ),
            h('button', {
              type: 'button',
              className: 'kb-icon-btn kb-dialog-close',
              'aria-label': closeLabel,
              title: closeLabel,
              onClick: closeRef.current,
            }, h(Icon, { name: 'close', size: 16 }))
          ),
          h('div', { className: 'kb-dialog-body' }, children),
          footer === undefined ? null : h('footer', { className: 'kb-dialog-foot' }, footer)
        )
      )
    }

    /** A colour choice rendered as swatches. */
    function ColorPicker({ value, onChange, t }) {
      return h('div', { className: 'kb-swatches', role: 'group', 'aria-label': t('colorLabel') },
        PALETTE.map(color => h('button', {
          key: color,
          type: 'button',
          className: 'kb-swatch',
          style: { '--kb-swatch': paletteColor(color) },
          'aria-pressed': value === color,
          'aria-label': t('useColor', { name: t(COLOR_KEYS[color]) }),
          title: t(COLOR_KEYS[color]),
          onClick: () => onChange(color),
        }))
      )
    }

    /** One priority selector. */
    function PriorityPicker({ value, onChange, t }) {
      return h('div', { className: 'kb-seg', role: 'group', 'aria-label': t('priority') },
        PRIORITIES.map(priority => h('button', {
          key: priority,
          type: 'button',
          className: 'kb-seg-btn',
          'aria-pressed': value === priority,
          onClick: () => onChange(priority),
        }, t(PRIORITY_KEYS[priority])))
      )
    }

    /** The board picker in the header. */
    function BoardMenu({ doc, board, t, onSelect, onNew, onSettings, onExport }) {
      const label = h('span', { className: 'kb-board-chip' },
        h('span', { className: 'kb-board-dot', style: { '--kb-accent': paletteColor(board.color) } }),
        h('span', { className: 'kb-board-name' }, board.name),
        h('span', { className: 'kb-board-chev' }, h(Icon, { name: 'chevronDown', size: 14 }))
      )
      return h(Menu, {
        label,
        ariaLabel: t('boardMenu'),
        panelClassName: 'kb-menu-board',
        children: close => [
          h('div', { className: 'kb-menu-head', key: 'head' }, t('boards')),
          ...doc.boards.map(item => h('button', {
            key: item.id,
            type: 'button',
            role: 'menuitemradio',
            'aria-checked': item.id === board.id,
            className: 'kb-menu-item' + (item.id === board.id ? ' is-active' : ''),
            onClick: () => { close(); onSelect(item.id) },
          },
            h('span', { className: 'kb-menu-check' }, item.id === board.id ? h(Icon, { name: 'check', size: 14 }) : null),
            h('span', { className: 'kb-board-dot', style: { '--kb-accent': paletteColor(item.color) } }),
            h('span', { className: 'kb-menu-label' }, item.name),
            h('span', { className: 'kb-menu-meta' }, t('cardCount', { n: String(model.cardCount(item)) }))
          )),
          h('div', { className: 'kb-menu-sep', key: 'sep' }),
          h(MenuItem, { key: 'new', icon: 'plus', label: t('createBoard'), onClick: () => { close(); onNew() } }),
          h(MenuItem, { key: 'settings', icon: 'settings', label: t('boardSettings'), onClick: () => { close(); onSettings() } }),
          h(MenuItem, { key: 'export', icon: 'download', label: t('exportBoard'), onClick: () => { close(); onExport() } }),
        ],
      })
    }

    /* ---------- cards and columns -------------------------------------- */

    /** One card in a column. */
    function CardView({ card, column, t, dragging, draggable, onOpen, onDragStart, onDragEnd, onDragOver }) {
      const due = card.dueDate === null ? null : dueMeta(card.dueDate, t)
      const checked = card.checklist.filter(item => item.done).length
      const extraLabels = Math.max(0, card.labels.length - 3)
      const dragRef = useRef(false)
      // A drag normally ends with `dragend` on the card. If it does not — the
      // drop landed elsewhere, or the browser dropped the event — the guard must
      // not swallow the next click, so it follows the parent's drag state too.
      useEffect(() => {
        if (!dragging) dragRef.current = false
      }, [dragging])
      const handleDragStart = event => {
        dragRef.current = true
        onDragStart(event)
      }
      const handleClick = () => {
        if (dragRef.current) {
          dragRef.current = false
          return
        }
        onOpen()
      }
      return h('article', {
        className: 'kb-card' + (column.done ? ' kb-card-done' : '') + (dragging ? ' kb-card-dragging' : ''),
        draggable,
        tabIndex: 0,
        role: 'button',
        'aria-label': t('openCard', { title: card.title }),
        title: card.description === '' ? card.title : card.title + ' - ' + card.description,
        onClick: handleClick,
        onKeyDown: event => {
          if ((event.key === 'Enter' || event.key === ' ') && event.target === event.currentTarget) {
            event.preventDefault()
            handleClick()
          }
        },
        onDragStart: handleDragStart,
        onDragEnd: event => { dragRef.current = false; onDragEnd(event) },
        onDragOver,
      },
        card.labels.length === 0
          ? null
          : h('div', { className: 'kb-card-labels' },
            card.labels.slice(0, 3).map(label => h('span', {
              key: label,
              className: 'kb-label',
              style: { '--kb-label': labelColor(label) },
            }, label)),
            extraLabels > 0 ? h('span', { className: 'kb-label', style: { '--kb-label': paletteColor('slate') } }, '+' + String(extraLabels)) : null
          ),
        h('div', { className: 'kb-card-title' }, card.title),
        card.description === '' ? null : h('div', { className: 'kb-card-desc' }, card.description),
        h('div', { className: 'kb-card-meta' },
          card.priority === 'none'
            ? null
            : h('span', { className: 'kb-pri kb-pri-' + card.priority },
              h(Icon, { name: 'flag', size: 10 }),
              t(PRIORITY_KEYS[card.priority])
            ),
          due === null
            ? null
            : h('span', { className: 'kb-due' + (due.tone === 'over' ? ' kb-due-over' : '') + (due.tone === 'soon' ? ' kb-due-soon' : '') },
              h(Icon, { name: 'calendar', size: 10 }),
              due.text
            ),
          card.checklist.length === 0
            ? null
            : h('span', { className: 'kb-check-count' },
              h(Icon, { name: 'checkCircle', size: 10 }),
              t('checklistProgress', { done: String(checked), total: String(card.checklist.length) })
            ),
          card.assignee === ''
            ? null
            : h('span', { className: 'kb-avatar', style: { '--kb-avatar': labelColor(card.assignee) }, title: card.assignee }, initials(card.assignee))
        ),
        h('button', {
          type: 'button',
          className: 'kb-icon-btn kb-card-edit',
          'aria-label': t('cardSettings', { title: card.title }),
          title: t('editCard'),
          onClick: event => { event.stopPropagation(); onOpen() },
        }, h(Icon, { name: 'edit', size: 13 }))
      )
    }

    /** One column, its cards and its quick-add composer. */
    function ColumnView({
      column, entries, filtered, t,
      dragging, dropTarget,
      onDragOverColumn, onDragLeaveColumn, onDropColumn,
      onCardDragStart, onCardDragEnd, onDragOverCard,
      onColumnDragStart, onColumnDragEnd,
      onAddCard, onOpenCard, onEditColumn,
    }) {
      const [composing, setComposing] = useState(false)
      const [draft, setDraft] = useState('')
      const inputRef = useRef(null)
      useEffect(() => {
        if (composing && inputRef.current !== null) inputRef.current.focus()
      }, [composing])
      const submit = () => {
        const text = draft.trim()
        if (text === '') return
        onAddCard(text)
        setDraft('')
      }
      const canDrag = !filtered
      const overLimit = column.wipLimit !== null && column.cards.length > column.wipLimit
      const isCardTarget = dragging !== null && dragging.kind === 'card' && dropTarget !== null && dropTarget.kind === 'card' && dropTarget.columnId === column.id
      const isColumnTarget = dragging !== null && dragging.kind === 'column' && dropTarget !== null && dropTarget.kind === 'column' && dropTarget.columnId === column.id
      const classes = 'kb-col'
        + (column.done ? ' kb-col-done' : '')
        + (isCardTarget || isColumnTarget ? ' kb-col-drop' : '')
        + (isColumnTarget ? (dropTarget.position === 'before' ? ' kb-col-drop-before' : ' kb-col-drop-after') : '')
      const showDropAt = position => isCardTarget && dropTarget.index === position
      const rendered = []
      for (const entry of entries) {
        if (showDropAt(entry.index)) rendered.push(h('div', { className: 'kb-drop-line', key: 'drop-' + entry.card.id }))
        rendered.push(h(CardView, {
          key: entry.card.id,
          card: entry.card,
          column,
          t,
          draggable: canDrag,
          dragging: dragging !== null && dragging.kind === 'card' && dragging.cardId === entry.card.id,
          onOpen: () => onOpenCard(entry.card.id),
          onDragStart: event => onCardDragStart(event, entry.card, column),
          onDragEnd: onCardDragEnd,
          onDragOver: event => onDragOverCard(event, column, entry.index),
        }))
      }
      if (showDropAt(column.cards.length)) rendered.push(h('div', { className: 'kb-drop-line', key: 'drop-end' }))
      const emptyText = filtered ? t('noMatches') : t('noCards')
      return h('section', {
        className: classes,
        style: { '--kb-accent': paletteColor(column.color) },
        'aria-label': column.name,
        onDragOver: event => onDragOverColumn(event, column),
        onDragLeave: event => onDragLeaveColumn(event, column),
        onDrop: event => onDropColumn(event, column),
      },
        h('header', { className: 'kb-col-head' },
          h('span', {
            className: 'kb-col-grip',
            draggable: canDrag,
            title: t('dragColumn'),
            onDragStart: event => onColumnDragStart(event, column),
            onDragEnd: onColumnDragEnd,
          }, h(Icon, { name: 'grip', size: 14 })),
          h('span', { className: 'kb-col-dot' }),
          h('h3', { className: 'kb-col-name', title: column.name }, column.name),
          h('span', {
            className: 'kb-col-count' + (overLimit ? ' kb-col-count-over' : ''),
            title: column.wipLimit === null ? String(column.cards.length) : String(column.cards.length) + ' / ' + String(column.wipLimit),
          }, column.wipLimit === null ? String(column.cards.length) : String(column.cards.length) + '/' + String(column.wipLimit)),
          h('div', { className: 'kb-col-actions' },
            h('button', {
              type: 'button',
              className: 'kb-icon-btn',
              'aria-label': t('addCardToColumn', { name: column.name }),
              title: t('addCard'),
              onClick: () => setComposing(true),
            }, h(Icon, { name: 'plus', size: 15 })),
            h('button', {
              type: 'button',
              className: 'kb-icon-btn',
              'aria-label': t('columnSettingsAria', { name: column.name }),
              title: t('columnSettings'),
              onClick: () => onEditColumn(column),
            }, h(Icon, { name: 'settings', size: 14 }))
          )
        ),
        h('div', { className: 'kb-col-cards' },
          entries.length === 0 && !isCardTarget
            ? h('p', { className: 'kb-col-empty' }, emptyText)
            : null,
          rendered
        ),
        h('div', { style: { padding: '0 8px 8px', flex: 'none' } },
          composing
            ? h('div', { className: 'kb-composer' },
              h('textarea', {
                ref: inputRef,
                className: 'kb-composer-input',
                value: draft,
                rows: 2,
                placeholder: t('newCardPlaceholder'),
                'aria-label': t('addCardToColumn', { name: column.name }),
                onChange: event => setDraft(event.target.value),
                onKeyDown: event => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault()
                    submit()
                  } else if (event.key === 'Escape') {
                    event.preventDefault()
                    setDraft('')
                    setComposing(false)
                  }
                },
              }),
              h('div', { className: 'kb-composer-actions' },
                h('button', { type: 'button', className: 'kb-btn kb-btn-ghost kb-btn-sm', onClick: () => { setDraft(''); setComposing(false) } }, t('cancel')),
                h('button', { type: 'button', className: 'kb-btn kb-btn-primary kb-btn-sm', onClick: submit, disabled: draft.trim() === '' }, t('addCard'))
              )
            )
            : h('button', { type: 'button', className: 'kb-add-card', onClick: () => setComposing(true) },
              h(Icon, { name: 'plus', size: 14 }),
              t('addCard')
            )
        )
      )
    }

    /* ---------- dialogs ------------------------------------------------- */

    /** Create or edit one column. */
    function ColumnDialog({ mode, column, board, t, onClose, onCreate, onPatch, onMove, onDelete }) {
      const editing = mode === 'edit'
      const [name, setName] = useState(editing ? column.name : '')
      const [color, setColor] = useState(editing ? column.color : 'slate')
      const [done, setDone] = useState(editing ? column.done : false)
      const [wip, setWip] = useState(editing && column.wipLimit !== null ? String(column.wipLimit) : '')
      const nameRef = useRef(null)
      const readWip = () => {
        const text = String(wip).trim()
        if (text === '') return null
        const value = Number(text)
        return Number.isInteger(value) && value >= 1 && value <= 99 ? value : null
      }
      const values = () => ({ name: normalizeTitle(name), color, done, wipLimit: readWip() })
      const patchForEdit = () => {
        const next = values()
        const patch = {}
        if (next.name !== '' && next.name !== column.name) patch.name = next.name
        if (next.color !== column.color) patch.color = next.color
        if (next.done !== column.done) patch.done = next.done
        if (next.wipLimit !== column.wipLimit) patch.wipLimit = next.wipLimit
        return patch
      }
      const close = () => {
        if (editing) {
          const patch = patchForEdit()
          if (Object.keys(patch).length > 0) onPatch(patch)
        }
        onClose()
      }
      const submit = () => {
        const next = values()
        if (next.name === '') {
          if (nameRef.current !== null) nameRef.current.focus()
          return
        }
        if (editing) {
          const patch = patchForEdit()
          if (Object.keys(patch).length > 0) onPatch(patch)
        } else {
          onCreate(next)
        }
        onClose()
      }
      const columnIndex = editing && board !== null ? board.columns.findIndex(item => item.id === column.id) : -1
      const canLeft = editing && columnIndex > 0
      const canRight = editing && board !== null && columnIndex !== -1 && columnIndex < board.columns.length - 1
      return h(Dialog, {
        title: editing ? t('editColumnTitle') : t('addColumnTitle'),
        subtitle: editing ? column.name : undefined,
        onClose: close,
        closeLabel: t('closeDialog'),
        footer: [
          editing
            ? h('button', { key: 'delete', type: 'button', className: 'kb-btn kb-btn-danger', onClick: onDelete },
              h(Icon, { name: 'trash', size: 14 }), t('delete'))
            : null,
          h('div', { key: 'spacer', className: 'kb-toolbar-spacer' }),
          h('button', { key: 'cancel', type: 'button', className: 'kb-btn', onClick: close }, t('cancel')),
          h('button', {
            key: 'submit',
            type: 'button',
            className: 'kb-btn kb-btn-primary',
            onClick: submit,
            disabled: normalizeTitle(name) === '',
          }, editing ? t('save') : t('columnCreate')),
        ],
      },
        h('div', { className: 'kb-field' },
          h('label', { className: 'kb-field-label' }, t('columnName')),
          h('input', {
            ref: nameRef,
            className: 'kb-input',
            value: name,
            placeholder: t('columnNamePlaceholder'),
            'data-autofocus': true,
            onChange: event => setName(event.target.value),
            onKeyDown: event => { if (event.key === 'Enter') { event.preventDefault(); submit() } },
          })
        ),
        h('div', { className: 'kb-field' },
          h('span', { className: 'kb-field-label' }, t('columnColor')),
          h(ColorPicker, { value: color, onChange: setColor, t })
        ),
        h('div', { className: 'kb-field' },
          h('label', { className: 'kb-field-label' }, t('wipLimit')),
          h('input', {
            className: 'kb-input',
            value: wip,
            inputMode: 'numeric',
            placeholder: t('wipPlaceholder'),
            onChange: event => setWip(event.target.value.replace(/[^0-9]/gu, '')),
          }),
          h('p', { className: 'kb-field-hint' }, t('wipHint'))
        ),
        h('label', { className: 'kb-row', style: { cursor: 'pointer' } },
          h('input', { type: 'checkbox', checked: done, onChange: event => setDone(event.target.checked) }),
          h('span', { className: 'kb-field-label' }, t('doneColumn')),
          h('span', { className: 'kb-field-hint' }, t('doneColumnHint'))
        ),
        editing
          ? h('div', { className: 'kb-row' },
            h('button', {
              type: 'button',
              className: 'kb-btn kb-btn-sm',
              disabled: !canLeft,
              onClick: () => onMove(-1),
            }, h(Icon, { name: 'arrowLeft', size: 14 }), t('moveLeft')),
            h('button', {
              type: 'button',
              className: 'kb-btn kb-btn-sm',
              disabled: !canRight,
              onClick: () => onMove(1),
            }, h(Icon, { name: 'arrowRight', size: 14 }), t('moveRight'))
          )
          : null
      )
    }

    /** Board-level settings. */
    function BoardDialog({ board, t, onClose, onPatch, onDelete }) {
      const [name, setName] = useState(board.name)
      const [description, setDescription] = useState(board.description)
      const commit = () => {
        const patch = {}
        const text = normalizeTitle(name)
        if (text !== '' && text !== board.name) patch.name = text
        const nextDescription = String(description).trim()
        if (nextDescription !== board.description) patch.description = nextDescription
        if (Object.keys(patch).length > 0) onPatch(patch)
      }
      const close = () => { commit(); onClose() }
      return h(Dialog, {
        title: t('boardSettings'),
        subtitle: board.name,
        onClose: close,
        closeLabel: t('closeDialog'),
        footer: [
          h('button', { key: 'delete', type: 'button', className: 'kb-btn kb-btn-danger', onClick: onDelete },
            h(Icon, { name: 'trash', size: 14 }), t('delete')),
          h('div', { key: 'spacer', className: 'kb-toolbar-spacer' }),
          h('button', { key: 'close', type: 'button', className: 'kb-btn', onClick: close }, t('close')),
        ],
      },
        h('div', { className: 'kb-field' },
          h('label', { className: 'kb-field-label' }, t('boardName')),
          h('input', {
            className: 'kb-input',
            value: name,
            placeholder: t('boardNamePlaceholder'),
            'data-autofocus': true,
            onChange: event => setName(event.target.value),
          })
        ),
        h('div', { className: 'kb-field' },
          h('label', { className: 'kb-field-label' }, t('boardDescription')),
          h('textarea', {
            className: 'kb-textarea',
            value: description,
            rows: 3,
            placeholder: t('boardDescriptionPlaceholder'),
            onChange: event => setDescription(event.target.value),
          })
        ),
        h('div', { className: 'kb-field' },
          h('span', { className: 'kb-field-label' }, t('boardColor')),
          h(ColorPicker, { value: board.color, onChange: color => onPatch({ color }), t })
        )
      )
    }

    /** Create a board from one of three templates. */
    function NewBoardDialog({ t, onClose, onCreate }) {
      const [name, setName] = useState(t('defaultBoardName'))
      const [description, setDescription] = useState('')
      const [template, setTemplate] = useState('standard')
      const options = [
        { id: 'standard', title: t('templateStandard'), hint: t('templateStandardHint'), columns: [t('colTodo'), t('colDoing'), t('colReview'), t('colDone')] },
        { id: 'simple', title: t('templateSimple'), hint: t('templateSimpleHint'), columns: [t('colTodo'), t('colDoing'), t('colDone')] },
        { id: 'blank', title: t('templateBlank'), hint: t('templateBlankHint'), columns: [t('colTodo')] },
      ]
      const submit = () => {
        const text = normalizeTitle(name)
        if (text === '') return
        onCreate({ name: text, description: String(description).trim(), template })
        onClose()
      }
      return h(Dialog, {
        title: t('createBoard'),
        onClose,
        closeLabel: t('closeDialog'),
        footer: [
          h('button', { key: 'cancel', type: 'button', className: 'kb-btn', onClick: onClose }, t('cancel')),
          h('button', {
            key: 'create',
            type: 'button',
            className: 'kb-btn kb-btn-primary',
            onClick: submit,
            disabled: normalizeTitle(name) === '',
          }, t('create')),
        ],
      },
        h('div', { className: 'kb-field' },
          h('label', { className: 'kb-field-label' }, t('boardName')),
          h('input', {
            className: 'kb-input',
            value: name,
            placeholder: t('boardNamePlaceholder'),
            'data-autofocus': true,
            onChange: event => setName(event.target.value),
            onKeyDown: event => { if (event.key === 'Enter') { event.preventDefault(); submit() } },
          })
        ),
        h('div', { className: 'kb-field' },
          h('label', { className: 'kb-field-label' }, t('boardDescription')),
          h('textarea', {
            className: 'kb-textarea',
            value: description,
            rows: 2,
            placeholder: t('boardDescriptionPlaceholder'),
            onChange: event => setDescription(event.target.value),
          })
        ),
        h('div', { className: 'kb-field' },
          h('span', { className: 'kb-field-label' }, t('template')),
          h('div', { className: 'kb-template-grid' },
            options.map(option => h('button', {
              key: option.id,
              type: 'button',
              className: 'kb-template-option',
              'aria-pressed': template === option.id,
              onClick: () => setTemplate(option.id),
            },
              h('span', { className: 'kb-template-title' }, option.title),
              h('span', { className: 'kb-template-hint' }, option.hint),
              h('span', { className: 'kb-template-columns' },
                option.columns.map(column => h('span', { className: 'kb-chip', key: column }, column)))
            ))
          )
        )
      )
    }

    /** A destructive-action confirmation. */
    function ConfirmDialog({ confirm, t, onClose }) {
      return h(Dialog, {
        title: confirm.title,
        onClose,
        closeLabel: t('closeDialog'),
        footer: [
          h('button', { key: 'cancel', type: 'button', className: 'kb-btn', onClick: onClose, 'data-autofocus': true }, t('cancel')),
          h('button', {
            key: 'confirm',
            type: 'button',
            className: 'kb-btn ' + (confirm.danger === false ? 'kb-btn-primary' : 'kb-btn-danger'),
            onClick: () => { onClose(); confirm.onConfirm() },
          }, confirm.confirmLabel === undefined ? t('delete') : confirm.confirmLabel),
        ],
      }, h('p', { className: 'kb-confirm-body' }, confirm.body))
    }

    /** The full card editor. */
    function CardDialog({ card, column, columns, t, onClose, onPatch, onMove, onDuplicate, onDelete }) {
      const [title, setTitle] = useState(card.title)
      const [description, setDescription] = useState(card.description)
      const [assignee, setAssignee] = useState(card.assignee)
      const [labelDraft, setLabelDraft] = useState('')
      const [checkDraft, setCheckDraft] = useState('')
      useEffect(() => {
        setTitle(card.title)
        setDescription(card.description)
        setAssignee(card.assignee)
        setLabelDraft('')
        setCheckDraft('')
      }, [card.id])
      const commitText = () => {
        const patch = {}
        const nextTitle = normalizeTitle(title)
        const nextDescription = String(description).trim()
        const nextAssignee = normalizeTitle(assignee)
        if (nextTitle !== '' && nextTitle !== card.title) patch.title = nextTitle
        if (nextDescription !== card.description) patch.description = nextDescription
        if (nextAssignee !== card.assignee) patch.assignee = nextAssignee
        if (Object.keys(patch).length > 0) onPatch(patch)
        if (nextTitle === '') setTitle(card.title)
      }
      const close = () => { commitText(); onClose() }
      const addLabel = () => {
        const text = normalizeTitle(labelDraft)
        if (text === '' || card.labels.length >= 12) return
        setLabelDraft('')
        if (card.labels.some(label => label.toLocaleLowerCase() === text.toLocaleLowerCase())) return
        onPatch({ labels: card.labels.concat([text]) })
      }
      const addCheck = () => {
        const text = normalizeTitle(checkDraft)
        if (text === '' || card.checklist.length >= 100) return
        setCheckDraft('')
        onPatch({ checklist: card.checklist.concat([{ id: model.uid('chk'), text, done: false }]) })
      }
      const toggleCheck = itemId => {
        onPatch({
          checklist: card.checklist.map(candidate => candidate.id === itemId
            ? Object.assign({}, candidate, { done: !candidate.done })
            : candidate),
        })
      }
      const checkedCount = card.checklist.filter(item => item.done).length
      const checkPercent = card.checklist.length === 0 ? 0 : Math.round((checkedCount / card.checklist.length) * 100)
      return h(Dialog, {
        title: t('editCard'),
        subtitle: column.name,
        onClose: close,
        closeLabel: t('closeDialog'),
        wide: true,
        footer: h('button', { type: 'button', className: 'kb-btn', onClick: close }, t('close')),
      },
        h('div', { className: 'kb-dialog-grid' },
          h('div', { className: 'kb-dialog-main' },
            h('div', { className: 'kb-field' },
              h('label', { className: 'kb-field-label' }, t('cardTitle')),
              h('input', {
                className: 'kb-input kb-input-lg',
                value: title,
                placeholder: t('cardTitlePlaceholder'),
                'data-autofocus': true,
                onChange: event => setTitle(event.target.value),
                onBlur: commitText,
                onKeyDown: event => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    commitText()
                    event.currentTarget.blur()
                  }
                },
              })
            ),
            h('div', { className: 'kb-field' },
              h('label', { className: 'kb-field-label' }, t('cardDescription')),
              h('textarea', {
                className: 'kb-textarea',
                value: description,
                rows: 6,
                placeholder: t('cardDescriptionPlaceholder'),
                onChange: event => setDescription(event.target.value),
                onBlur: commitText,
              })
            ),
            h('div', { className: 'kb-field' },
              h('span', { className: 'kb-field-label' }, t('labels')),
              card.labels.length === 0
                ? null
                : h('div', { className: 'kb-chips' },
                  card.labels.map(label => h('span', {
                    key: label,
                    className: 'kb-tag',
                    style: { '--kb-label': labelColor(label) },
                  },
                    label,
                    h('button', {
                      type: 'button',
                      className: 'kb-tag-x',
                      'aria-label': t('removeLabel', { label }),
                      title: t('removeLabel', { label }),
                      onClick: () => onPatch({ labels: card.labels.filter(item => item !== label) }),
                    }, h(Icon, { name: 'close', size: 10 }))
                  ))
                ),
              h('div', { className: 'kb-row' },
                h('input', {
                  className: 'kb-input',
                  value: labelDraft,
                  placeholder: t('labelPlaceholder'),
                  disabled: card.labels.length >= 12,
                  onChange: event => setLabelDraft(event.target.value),
                  onKeyDown: event => { if (event.key === 'Enter') { event.preventDefault(); addLabel() } },
                }),
                h('button', {
                  type: 'button',
                  className: 'kb-btn kb-btn-sm',
                  onClick: addLabel,
                  disabled: normalizeTitle(labelDraft) === '' || card.labels.length >= 12,
                }, t('addLabel'))
              )
            ),
            h('div', { className: 'kb-field' },
              h('div', { className: 'kb-row' },
                h('span', { className: 'kb-field-label' }, t('checklist')),
                h('span', { className: 'kb-check-count' },
                  t('checklistProgress', { done: String(checkedCount), total: String(card.checklist.length) }))
              ),
              card.checklist.length === 0
                ? null
                : h('div', { className: 'kb-checkbar' },
                  h('div', { className: 'kb-checkbar-fill', style: { width: String(checkPercent) + '%' } })),
              card.checklist.length === 0
                ? h('p', { className: 'kb-muted' }, t('checklistEmpty'))
                : h('div', { className: 'kb-checklist' },
                  card.checklist.map(item => h('div', { className: 'kb-check-row', key: item.id },
                    h('input', {
                      type: 'checkbox',
                      checked: item.done,
                      'aria-label': item.text,
                      onChange: () => toggleCheck(item.id),
                    }),
                    h('span', {
                      className: 'kb-check-text' + (item.done ? ' kb-check-text-done' : ''),
                      onClick: () => toggleCheck(item.id),
                    }, item.text),
                    h('button', {
                      type: 'button',
                      className: 'kb-icon-btn kb-icon-btn-danger',
                      'aria-label': t('removeChecklistItem'),
                      title: t('removeChecklistItem'),
                      onClick: () => onPatch({
                        checklist: card.checklist.filter(candidate => candidate.id !== item.id),
                      }),
                    }, h(Icon, { name: 'close', size: 12 }))
                  ))
                ),
              h('div', { className: 'kb-row' },
                h('input', {
                  className: 'kb-input',
                  value: checkDraft,
                  placeholder: t('checklistPlaceholder'),
                  disabled: card.checklist.length >= 100,
                  onChange: event => setCheckDraft(event.target.value),
                  onKeyDown: event => { if (event.key === 'Enter') { event.preventDefault(); addCheck() } },
                }),
                h('button', {
                  type: 'button',
                  className: 'kb-btn kb-btn-sm',
                  onClick: addCheck,
                  disabled: normalizeTitle(checkDraft) === '' || card.checklist.length >= 100,
                }, t('addChecklist'))
              )
            )
          ),
          h('div', { className: 'kb-dialog-side' },
            h('div', { className: 'kb-field' },
              h('span', { className: 'kb-field-label' }, t('cardColumn')),
              h('select', {
                className: 'kb-select-inline',
                value: column.id,
                onChange: event => onMove(event.target.value),
              }, columns.map(item => h('option', { key: item.id, value: item.id }, item.name)))
            ),
            h('div', { className: 'kb-field' },
              h('span', { className: 'kb-field-label' }, t('priority')),
              h(PriorityPicker, { value: card.priority, onChange: priority => onPatch({ priority }), t })
            ),
            h('div', { className: 'kb-field' },
              h('label', { className: 'kb-field-label' }, t('dueDate')),
              h('div', { className: 'kb-row' },
                h('input', {
                  type: 'date',
                  className: 'kb-input',
                  value: card.dueDate === null ? '' : card.dueDate,
                  onChange: event => onPatch({ dueDate: event.target.value === '' ? null : event.target.value }),
                }),
                card.dueDate === null
                  ? null
                  : h('button', {
                    type: 'button',
                    className: 'kb-icon-btn',
                    'aria-label': t('clearDue'),
                    title: t('clearDue'),
                    onClick: () => onPatch({ dueDate: null }),
                  }, h(Icon, { name: 'close', size: 13 }))
              )
            ),
            h('div', { className: 'kb-field' },
              h('label', { className: 'kb-field-label' }, t('assignee')),
              h('input', {
                className: 'kb-input',
                value: assignee,
                placeholder: t('assigneePlaceholder'),
                onChange: event => setAssignee(event.target.value),
                onBlur: commitText,
              })
            ),
            h('div', { className: 'kb-row-wrap' },
              h('button', { type: 'button', className: 'kb-btn kb-btn-sm', onClick: onDuplicate },
                h(Icon, { name: 'copy', size: 14 }), t('duplicate')),
              h('button', { type: 'button', className: 'kb-btn kb-btn-sm kb-btn-danger', onClick: onDelete },
                h(Icon, { name: 'trash', size: 14 }), t('delete'))
            ),
            h('div', { className: 'kb-field' },
              h('p', { className: 'kb-muted' }, t('created', { date: formatDateTime(card.createdAt) })),
              h('p', { className: 'kb-muted' }, t('updated', { date: formatDateTime(card.updatedAt) }))
            )
          )
        )
      )
    }

    /* ---------- onboarding, sessions and the panel --------------------- */

    /** The first-run screen. */
    function Onboarding({ t, onNew, onSample }) {
      return h('div', { className: 'kb-welcome' },
        h('div', { className: 'kb-welcome-card' },
          h('div', { className: 'kb-illustration', 'aria-hidden': true },
            ['slate', 'blue', 'green'].map((color, index) => h('div', {
              key: color,
              className: 'kb-ill-col',
              style: { '--kb-accent': paletteColor(color), height: String(54 + index * 20) + '%' },
            },
              h('div', { className: 'kb-ill-card' }),
              h('div', { className: 'kb-ill-card' }),
              h('div', { className: 'kb-ill-card' })
            ))
          ),
          h('h2', { className: 'kb-welcome-title' }, t('welcomeTitle')),
          h('p', { className: 'kb-welcome-body' }, t('welcomeBody')),
          h('div', { className: 'kb-welcome-actions' },
            h('button', { type: 'button', className: 'kb-btn kb-btn-primary', onClick: onNew },
              h(Icon, { name: 'plus', size: 15 }), t('newBoard')),
            h('button', { type: 'button', className: 'kb-btn', onClick: onSample }, t('loadSample'))
          ),
          h('p', { className: 'kb-welcome-hint' }, t('welcomeHint'))
        )
      )
    }

    /** A board that has no columns yet. */
    function EmptyBoard({ t, onAdd }) {
      return h('div', { className: 'kb-board-empty' },
        h('div', { className: 'kb-board-empty-card' },
          h(Icon, { name: 'columns', size: 28 }),
          h('h2', { className: 'kb-board-empty-title' }, t('emptyBoardTitle')),
          h('p', { className: 'kb-board-empty-body' }, t('emptyBoardBody')),
          h('button', { type: 'button', className: 'kb-btn kb-btn-primary', onClick: onAdd },
            h(Icon, { name: 'plus', size: 15 }), t('addColumn'))
        )
      )
    }

    /** The conversations this workbench owns, and its project folder. */
    function SessionsDrawer({ open, actions, sessionId, t, onClose }) {
      const [busy, setBusy] = useState(false)
      const [notice, setNotice] = useState('')
      const [failure, setFailure] = useState('')
      useEffect(() => {
        if (!open) return undefined
        const onKeyDown = event => { if (event.key === 'Escape') onClose() }
        document.addEventListener('keydown', onKeyDown)
        return () => document.removeEventListener('keydown', onKeyDown)
      }, [open, onClose])
      if (!open) return null
      const sessions = Array.isArray(actions?.sessions) ? actions.sessions : []
      const chooseFolder = async () => {
        if (typeof actions?.pickFolder !== 'function') return
        setBusy(true)
        setFailure('')
        setNotice('')
        try {
          const picked = await actions.pickFolder()
          if (picked !== null && picked !== undefined && String(picked) !== '' && typeof actions?.setFolder === 'function') {
            await actions.setFolder(picked)
            setNotice(t('folderChanged'))
          }
        } catch {
          setFailure(t('folderFailed'))
        } finally {
          setBusy(false)
        }
      }
      return h('div', {
        className: 'kb-drawer-overlay',
        onMouseDown: event => { if (event.target === event.currentTarget) onClose() },
      },
        h('aside', { className: 'kb-drawer', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('sessionsTitle') },
          h('header', { className: 'kb-drawer-head' },
            h('h2', { className: 'kb-drawer-title' }, t('sessionsTitle')),
            h('button', {
              type: 'button',
              className: 'kb-icon-btn',
              'aria-label': t('closeSessions'),
              title: t('closeSessions'),
              onClick: onClose,
            }, h(Icon, { name: 'close', size: 16 }))
          ),
          h('div', { className: 'kb-drawer-body' },
            h('section', { className: 'kb-drawer-section' },
              h('span', { className: 'kb-drawer-label' }, t('projectFolder')),
              actions?.folder ? h('code', { className: 'kb-path' }, actions.folder) : h('p', { className: 'kb-muted' }, t('noFolder')),
              typeof actions?.pickFolder === 'function'
                ? h('div', { className: 'kb-row-wrap' },
                  h('button', {
                    type: 'button',
                    className: 'kb-btn kb-btn-sm',
                    disabled: busy,
                    onClick: () => void chooseFolder(),
                  }, h(Icon, { name: 'folder', size: 14 }), t('chooseFolder')))
                : null,
              failure === '' ? null : h('p', { className: 'kb-error', role: 'alert' }, failure),
              notice === '' ? null : h('p', { className: 'kb-notice', role: 'status' }, notice)
            ),
            h('section', { className: 'kb-drawer-section' },
              h('div', { className: 'kb-row' },
                h('span', { className: 'kb-drawer-label' }, t('sessions')),
                h('span', { className: 'kb-toolbar-spacer' }),
                typeof actions?.startSession === 'function'
                  ? h('button', {
                    type: 'button',
                    className: 'kb-btn kb-btn-sm',
                    onClick: () => { void actions.startSession() },
                  }, h(Icon, { name: 'plus', size: 14 }), t('startSession'))
                  : null
              ),
              sessions.length === 0
                ? h('p', { className: 'kb-muted' }, t('noSessions'))
                : sessions.map(id => h('div', { className: 'kb-session-row', key: id },
                  h(Icon, { name: 'chat', size: 15 }),
                  h('span', { className: 'kb-session-id', title: id }, id),
                  h('button', {
                    type: 'button',
                    className: 'kb-btn kb-btn-sm',
                    onClick: () => actions?.openSession?.(id),
                  }, t('open'))
                ))
            ),
            sessionId === undefined
              ? null
              : h('p', { className: 'kb-muted' }, t('dockedBeside', { id: sessionId }))
          )
        )
      )
    }

    /** The save state's word. */
    function saveLabel(state, t) {
      if (state === 'saving') return t('saving')
      if (state === 'dirty') return t('unsaved')
      if (state === 'error') return t('saveFailed')
      if (state === 'conflict') return t('conflict')
      return t('saved')
    }

    /** The columns one of the three templates creates. */
    function templateColumns(template, t) {
      if (template === 'blank') return [{ name: t('colTodo'), color: 'slate' }]
      if (template === 'simple') {
        return [
          { name: t('colTodo'), color: 'slate' },
          { name: t('colDoing'), color: 'blue' },
          { name: t('colDone'), color: 'green', done: true },
        ]
      }
      return [
        { name: t('colTodo'), color: 'slate' },
        { name: t('colDoing'), color: 'blue' },
        { name: t('colReview'), color: 'purple' },
        { name: t('colDone'), color: 'green', done: true },
      ]
    }

    /**
     * The business panel.
     *
     * `actions` is the frame's panel API: `folder` and `setFolder` are the
     * workbench's project folder, `sessions` are the conversations it owns, and
     * `openSession`/`startSession` navigate without this panel knowing where
     * the conversation column is.
     */
    function Panel({ workbench, sessionId, actions, t }) {
      const [doc, setDoc] = useState(null)
      const [phase, setPhase] = useState('loading')
      const [failure, setFailure] = useState('')
      const [save, setSave] = useState({ state: 'saved', error: '' })
      const [dirty, setDirty] = useState(0)
      const [query, setQuery] = useState('')
      const [priorityFilter, setPriorityFilter] = useState('all')
      const [modal, setModal] = useState(null)
      const [confirm, setConfirm] = useState(null)
      const [toast, setToast] = useState(null)
      const [dragging, setDragging] = useState(null)
      const [dropTarget, setDropTarget] = useState(null)
      const [sessionsOpen, setSessionsOpen] = useState(false)

      const docRef = useRef(null)
      const revRef = useRef(0)
      const timerRef = useRef(null)
      const inFlightRef = useRef(false)
      const pendingRef = useRef(false)
      const blockedRef = useRef(false)
      const aliveRef = useRef(true)
      const searchRef = useRef(null)

      /** Put one document into local state and mark it for saving. */
      const applyDoc = useCallback(next => {
        docRef.current = next
        setDoc(next)
        setDirty(value => value + 1)
      }, [])

      /** Read the document once. */
      const load = useCallback(async () => {
        setPhase('loading')
        setFailure('')
        try {
          const state = await readState()
          if (!aliveRef.current) return
          docRef.current = state
          revRef.current = Number.isInteger(state.rev) ? state.rev : 0
          blockedRef.current = false
          setDoc(state)
          setDirty(0)
          setSave({ state: 'saved', error: '' })
          setPhase('ready')
        } catch (error) {
          if (!aliveRef.current) return
          setFailure(error instanceof Error ? error.message : String(error))
          setPhase('failed')
        }
      }, [])

      /**
       * Save the latest document.
       *
       * A board is edited in bursts — a drag, then another — so a mutation that
       * arrives while a save is in flight must not be dropped. `pending` records
       * it and the finishing save runs again, which is also what a document that
       * changed under the in-flight save needs. Without that, a fast drag could
       * leave the panel showing work the Host never received.
       */
      const persist = useCallback(async () => {
        if (blockedRef.current) return
        if (inFlightRef.current) {
          pendingRef.current = true
          return
        }
        const snapshot = docRef.current
        if (snapshot === null) return
        if (timerRef.current !== null) {
          clearTimeout(timerRef.current)
          timerRef.current = null
        }
        inFlightRef.current = true
        pendingRef.current = false
        setSave({ state: 'saving', error: '' })
        try {
          const stored = await writeState(snapshot, revRef.current)
          if (!aliveRef.current) return
          revRef.current = Number.isInteger(stored.rev) ? stored.rev : revRef.current + 1
          if (docRef.current === snapshot) {
            docRef.current = stored
            setDoc(stored)
            setSave({ state: 'saved', error: '' })
          } else {
            // The user kept editing while this save was in flight. The revision
            // is current now, so the next save is safe to send.
            pendingRef.current = true
            setSave({ state: 'dirty', error: '' })
          }
        } catch (error) {
          if (!aliveRef.current) return
          if (error !== null && typeof error === 'object' && error.code === 'conflict') {
            blockedRef.current = true
            setSave({ state: 'conflict', error: errorText(error, t) })
          } else {
            setSave({ state: 'error', error: errorText(error, t) })
          }
        } finally {
          inFlightRef.current = false
          if (pendingRef.current && !blockedRef.current && aliveRef.current && timerRef.current === null) {
            pendingRef.current = false
            timerRef.current = setTimeout(() => {
              timerRef.current = null
              void persist()
            }, 120)
          }
        }
      }, [t])

      /** Read the latest document and drop local edits (after a conflict). */
      const reloadFromServer = useCallback(async () => {
        setSave({ state: 'saving', error: '' })
        try {
          const state = await readState()
          if (!aliveRef.current) return
          docRef.current = state
          revRef.current = Number.isInteger(state.rev) ? state.rev : 0
          blockedRef.current = false
          setDoc(state)
          setDirty(0)
          setSave({ state: 'saved', error: '' })
          setPhase('ready')
        } catch (error) {
          if (!aliveRef.current) return
          setSave({ state: 'error', error: errorText(error, t) })
        }
      }, [t])

      useEffect(() => {
        aliveRef.current = true
        void load()
        return () => {
          aliveRef.current = false
          if (timerRef.current !== null) {
            clearTimeout(timerRef.current)
            timerRef.current = null
          }
        }
      }, [load])

      useEffect(() => {
        if (phase !== 'ready' || dirty === 0 || blockedRef.current) return undefined
        if (timerRef.current !== null) clearTimeout(timerRef.current)
        setSave(current => current.state === 'error' ? current : { state: 'dirty', error: '' })
        timerRef.current = setTimeout(() => {
          timerRef.current = null
          void persist()
        }, 550)
        return () => {
          if (timerRef.current !== null) {
            clearTimeout(timerRef.current)
            timerRef.current = null
          }
        }
      }, [dirty, phase, persist])

      useEffect(() => {
        if (toast === null) return undefined
        const timer = setTimeout(() => setToast(null), toast.undo === null || toast.undo === undefined ? 5000 : 11000)
        return () => clearTimeout(timer)
      }, [toast])

      useEffect(() => {
        const onKeyDown = event => {
          if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return
          const target = event.target
          const tag = target !== null && typeof target === 'object' && typeof target.tagName === 'string' ? target.tagName : ''
          if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
          if (target !== null && typeof target === 'object' && target.isContentEditable === true) return
          if (event.key === '/') {
            event.preventDefault()
            if (searchRef.current !== null && typeof searchRef.current.focus === 'function') searchRef.current.focus()
          }
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
      }, [])

      /** Mutate the active board from the latest document, not a stale render. */
      const mutateBoard = useCallback(mutator => {
        const current = docRef.current
        if (current === null) return null
        const boardNow = current.boards.find(item => item.id === current.activeBoardId) || current.boards[0]
        if (boardNow === undefined || boardNow === null) return null
        const nextBoard = mutator(boardNow)
        if (nextBoard === undefined || nextBoard === null || nextBoard === boardNow) return boardNow
        applyDoc(Object.assign({}, current, {
          boards: current.boards.map(item => item.id === nextBoard.id ? nextBoard : item),
          updatedAt: model.nowIso(),
        }))
        return nextBoard
      }, [applyDoc])

      const changeBoardMeta = useCallback(patch => {
        const current = docRef.current
        if (current === null) return
        const boardNow = current.boards.find(item => item.id === current.activeBoardId) || current.boards[0]
        if (boardNow === undefined || boardNow === null) return
        const nextBoard = Object.assign({}, boardNow, patch, {
          id: boardNow.id,
          columns: boardNow.columns,
          createdAt: boardNow.createdAt,
          updatedAt: model.nowIso(),
        })
        applyDoc(Object.assign({}, current, {
          boards: current.boards.map(item => item.id === nextBoard.id ? nextBoard : item),
          updatedAt: model.nowIso(),
        }))
      }, [applyDoc])

      const selectBoard = useCallback(id => {
        const current = docRef.current
        if (current === null || current.activeBoardId === id) return
        applyDoc(Object.assign({}, current, { activeBoardId: id, updatedAt: model.nowIso() }))
      }, [applyDoc])

      const createBoardNow = useCallback(values => {
        const board = model.createBoard(values.name, templateColumns(values.template, t), {
          description: values.description,
          color: values.template === 'blank' ? 'slate' : 'blue',
        })
        const current = docRef.current || model.emptyDocument()
        applyDoc(Object.assign({}, current, {
          boards: current.boards.concat([board]),
          activeBoardId: board.id,
          updatedAt: model.nowIso(),
        }))
      }, [applyDoc, t])

      const createSampleNow = useCallback(() => {
        const board = model.sampleBoard(t)
        const current = docRef.current || model.emptyDocument()
        applyDoc(Object.assign({}, current, {
          boards: current.boards.concat([board]),
          activeBoardId: board.id,
          updatedAt: model.nowIso(),
        }))
        setModal(null)
        setToast({ id: model.uid('toast'), message: t('sampleCreated'), undo: null })
      }, [applyDoc, t])

      const showToast = useCallback((message, undo) => {
        setToast({ id: model.uid('toast'), message, undo: undo === undefined ? null : undo })
      }, [])

      const undoToast = useCallback(() => {
        if (toast === null || toast.undo === null || toast.undo === undefined) return
        const snapshot = toast.undo
        blockedRef.current = false
        docRef.current = snapshot
        setDoc(snapshot)
        setDirty(value => value + 1)
        setSave({ state: 'dirty', error: '' })
        setToast(null)
      }, [toast])

      const requestDeleteCard = useCallback(card => {
        setConfirm({
          title: t('deleteCardTitle'),
          body: t('deleteCardBody', { title: card.title }),
          confirmLabel: t('delete'),
          danger: true,
          onConfirm: () => {
            const snapshot = docRef.current
            mutateBoard(board => {
              const removed = model.deleteCard(board, card.id)
              return removed === undefined ? board : removed.board
            })
            setModal(null)
            showToast(t('deletedCardToast', { title: card.title }), snapshot)
          },
        })
      }, [mutateBoard, showToast, t])

      const requestDeleteColumn = useCallback(column => {
        setConfirm({
          title: t('deleteColumnTitle'),
          body: column.cards.length === 0
            ? t('deleteColumnEmptyBody', { name: column.name })
            : t('deleteColumnBody', { name: column.name, n: String(column.cards.length) }),
          confirmLabel: t('delete'),
          danger: true,
          onConfirm: () => {
            const snapshot = docRef.current
            mutateBoard(board => {
              const removed = model.deleteColumn(board, column.id)
              return removed === undefined ? board : removed.board
            })
            setModal(null)
            showToast(t('deletedColumnToast', { name: column.name }), snapshot)
          },
        })
      }, [mutateBoard, showToast, t])

      const requestDeleteBoard = useCallback(board => {
        setConfirm({
          title: t('deleteBoardTitle'),
          body: t('deleteBoardBody', { name: board.name }),
          confirmLabel: t('delete'),
          danger: true,
          onConfirm: () => {
            const current = docRef.current
            if (current === null) return
            const snapshot = current
            const remaining = current.boards.filter(item => item.id !== board.id)
            applyDoc(Object.assign({}, current, {
              boards: remaining,
              activeBoardId: remaining.length === 0 ? null : remaining[0].id,
              updatedAt: model.nowIso(),
            }))
            setModal(null)
            showToast(t('deletedBoardToast', { name: board.name }), snapshot)
          },
        })
      }, [applyDoc, showToast, t])

      const duplicateCardNow = useCallback(card => {
        mutateBoard(board => model.duplicateCard(board, card.id, t('copySuffix')))
        showToast(t('duplicatedToast'))
      }, [mutateBoard, showToast, t])

      const clearFilters = useCallback(() => {
        setQuery('')
        setPriorityFilter('all')
      }, [])

      const exportActive = useCallback(() => {
        const current = docRef.current
        if (current === null) return
        const boardNow = current.boards.find(item => item.id === current.activeBoardId) || current.boards[0]
        if (boardNow === undefined || boardNow === null) return
        downloadBoard(boardNow)
        showToast(t('exported'))
      }, [showToast, t])

      const board = useMemo(() => {
        if (doc === null) return null
        return doc.boards.find(item => item.id === doc.activeBoardId) || doc.boards[0] || null
      }, [doc])
      const filtered = normalizeTitle(query) !== '' || priorityFilter !== 'all'
      const visible = useMemo(() => {
        const map = {}
        if (board !== null) {
          for (const column of board.columns) {
            map[column.id] = column.cards
              .map((card, index) => ({ card, index }))
              .filter(entry => model.matchesCard(entry.card, query, priorityFilter))
          }
        }
        return map
      }, [board, query, priorityFilter])
      const stats = useMemo(() => model.boardStats(board), [board])

      /* Dragging. A column receives card drops; each card refines the index. */

      const onCardDragStart = useCallback((event, card, column) => {
        if (event.dataTransfer !== null && event.dataTransfer !== undefined) {
          event.dataTransfer.effectAllowed = 'move'
          event.dataTransfer.setData('text/plain', card.id)
          event.dataTransfer.setData('application/x-kankan-card', card.id)
        }
        setDragging({ kind: 'card', cardId: card.id, columnId: column.id })
        setDropTarget(null)
      }, [])

      const onColumnDragStart = useCallback((event, column) => {
        if (event.dataTransfer !== null && event.dataTransfer !== undefined) {
          event.dataTransfer.effectAllowed = 'move'
          event.dataTransfer.setData('text/plain', column.id)
          event.dataTransfer.setData('application/x-kankan-column', column.id)
        }
        setDragging({ kind: 'column', columnId: column.id })
        setDropTarget(null)
      }, [])

      const onCardDragEnd = useCallback(() => {
        setDragging(null)
        setDropTarget(null)
      }, [])

      const onColumnDragEnd = useCallback(() => {
        setDragging(null)
        setDropTarget(null)
      }, [])

      const onColumnDragOver = useCallback((event, column) => {
        if (dragging === null) return
        event.preventDefault()
        event.stopPropagation()
        if (event.dataTransfer !== null && event.dataTransfer !== undefined) event.dataTransfer.dropEffect = 'move'
        if (dragging.kind === 'card') {
          const at = column.cards.length
          setDropTarget(current => {
            if (current !== null && current.kind === 'card' && current.columnId === column.id && current.index === at) return current
            return { kind: 'card', columnId: column.id, index: at }
          })
          return
        }
        if (dragging.kind === 'column' && dragging.columnId !== column.id) {
          const rect = event.currentTarget.getBoundingClientRect()
          const position = event.clientX < rect.left + rect.width / 2 ? 'before' : 'after'
          setDropTarget(current => {
            if (current !== null && current.kind === 'column' && current.columnId === column.id && current.position === position) return current
            return { kind: 'column', columnId: column.id, position }
          })
        }
      }, [dragging])

      const onDragOverCard = useCallback((event, column, index) => {
        if (dragging === null || dragging.kind !== 'card') return
        event.preventDefault()
        event.stopPropagation()
        if (event.dataTransfer !== null && event.dataTransfer !== undefined) event.dataTransfer.dropEffect = 'move'
        const rect = event.currentTarget.getBoundingClientRect()
        const after = event.clientY > rect.top + rect.height / 2
        const targetIndex = index + (after ? 1 : 0)
        setDropTarget(current => {
          if (current !== null && current.kind === 'card' && current.columnId === column.id && current.index === targetIndex) return current
          return { kind: 'card', columnId: column.id, index: targetIndex }
        })
      }, [dragging])

      const onColumnDragLeave = useCallback((event, column) => {
        if (event.currentTarget.contains(event.relatedTarget)) return
        setDropTarget(current => current !== null && current.columnId === column.id ? null : current)
      }, [])

      const onColumnDrop = useCallback((event, column) => {
        event.preventDefault()
        const source = dragging
        const target = dropTarget
        setDragging(null)
        setDropTarget(null)
        if (source === null) return
        if (source.kind === 'card' && target !== null && target.kind === 'card' && target.columnId === column.id) {
          mutateBoard(boardNow => model.moveCard(boardNow, source.cardId, column.id, target.index))
          return
        }
        if (source.kind === 'card') {
          mutateBoard(boardNow => {
            const targetColumn = model.findColumn(boardNow, column.id)
            return targetColumn === undefined ? boardNow : model.moveCard(boardNow, source.cardId, column.id, targetColumn.cards.length)
          })
          return
        }
        if (source.kind === 'column' && target !== null && target.kind === 'column' && target.columnId === column.id) {
          mutateBoard(boardNow => {
            const at = boardNow.columns.findIndex(item => item.id === column.id)
            if (at === -1) return boardNow
            return model.moveColumnTo(boardNow, source.columnId, at + (target.position === 'after' ? 1 : 0))
          })
        }
      }, [dragging, dropTarget, mutateBoard])

      /* Screens that do not need the full shell. */

      if (phase === 'loading') {
        return h('div', { className: 'kb-root' },
          h('style', null, STYLES),
          h('div', { className: 'kb-boot' },
            h('div', { className: 'kb-boot-card' },
              h('div', { className: 'kb-spinner', 'aria-hidden': true }),
              h('p', { className: 'kb-muted', role: 'status' }, t('loading'))
            )
          )
        )
      }

      if (phase === 'failed') {
        return h('div', { className: 'kb-root' },
          h('style', null, STYLES),
          h('div', { className: 'kb-boot' },
            h('div', { className: 'kb-boot-card' },
              h(Icon, { name: 'alert', size: 26 }),
              h('h2', { className: 'kb-error-title' }, t('loadFailed')),
              h('p', { className: 'kb-error-body' }, failure),
              h('button', { type: 'button', className: 'kb-btn kb-btn-primary', onClick: () => void load() }, t('retry'))
            )
          )
        )
      }

      const sessions = Array.isArray(actions && actions.sessions) ? actions.sessions : []

      /* Overlays. A confirmation replaces the dialog underneath it, so two focus
         traps never compete for Escape. */

      let dialog = null
      if (modal !== null && doc !== null) {
        if (modal.type === 'card' && board !== null) {
          const found = model.findCard(board, modal.cardId)
          if (found !== undefined) {
            dialog = h(CardDialog, {
              card: found.card,
              column: found.column,
              columns: board.columns,
              t,
              onClose: () => setModal(null),
              onPatch: patch => mutateBoard(boardNow => model.updateCard(boardNow, found.card.id, patch)),
              onMove: columnId => mutateBoard(boardNow => {
                const targetColumn = model.findColumn(boardNow, columnId)
                return targetColumn === undefined
                  ? boardNow
                  : model.moveCard(boardNow, found.card.id, columnId, targetColumn.cards.length)
              }),
              onDuplicate: () => duplicateCardNow(found.card),
              onDelete: () => requestDeleteCard(found.card),
            })
          }
        } else if (modal.type === 'board' && board !== null) {
          dialog = h(BoardDialog, {
            board,
            t,
            onClose: () => setModal(null),
            onPatch: changeBoardMeta,
            onDelete: () => requestDeleteBoard(board),
          })
        } else if (modal.type === 'column' && board !== null) {
          const column = model.findColumn(board, modal.columnId)
          if (column !== undefined) {
            dialog = h(ColumnDialog, {
              mode: 'edit',
              column,
              board,
              t,
              onClose: () => setModal(null),
              onPatch: patch => mutateBoard(boardNow => model.updateColumn(boardNow, column.id, patch)),
              onMove: delta => mutateBoard(boardNow => model.moveColumn(boardNow, column.id, delta)),
              onDelete: () => requestDeleteColumn(column),
            })
          }
        } else if (modal.type === 'column-create' && board !== null) {
          dialog = h(ColumnDialog, {
            mode: 'create',
            column: null,
            board,
            t,
            onClose: () => setModal(null),
            onCreate: values => mutateBoard(boardNow => model.addColumn(boardNow, values.name, values.color, values.done, values.wipLimit)),
          })
        } else if (modal.type === 'board-create') {
          dialog = h(NewBoardDialog, {
            t,
            onClose: () => setModal(null),
            onCreate: createBoardNow,
          })
        }
      }

      const overlay = confirm !== null
        ? h(ConfirmDialog, { confirm, t, onClose: () => setConfirm(null) })
        : dialog

      const banner = save.state === 'conflict'
        ? h('div', { className: 'kb-banner kb-banner-error' },
          h(Icon, { name: 'alert', size: 14 }),
          h('span', { className: 'kb-banner-text' }, t('conflict') + ' - ' + t('conflictBody')),
          h('div', { className: 'kb-banner-actions' },
            h('button', { type: 'button', className: 'kb-btn kb-btn-sm', onClick: () => void reloadFromServer() }, t('loadLatest'))
          )
        )
        : save.state === 'error'
          ? h('div', { className: 'kb-banner kb-banner-error' },
            h(Icon, { name: 'alert', size: 14 }),
            h('span', { className: 'kb-banner-text' }, t('saveFailed') + ' - ' + (save.error === '' ? t('networkError') : save.error)),
            h('div', { className: 'kb-banner-actions' },
              h('button', {
                type: 'button',
                className: 'kb-btn kb-btn-sm',
                onClick: () => { blockedRef.current = false; setSave({ state: 'dirty', error: '' }); void persist() },
              }, t('retrySave'))
            )
          )
          : null

      const toolbar = board === null
        ? null
        : h('div', { className: 'kb-toolbar' },
          h('div', { className: 'kb-search' },
            h('span', { className: 'kb-search-icon' }, h(Icon, { name: 'search', size: 15 })),
            h('input', {
              ref: searchRef,
              className: 'kb-search-input',
              value: query,
              placeholder: t('searchPlaceholder'),
              'aria-label': t('searchPlaceholder'),
              onChange: event => setQuery(event.target.value),
            }),
            query === ''
              ? null
              : h('button', {
                type: 'button',
                className: 'kb-search-clear',
                'aria-label': t('clearSearch'),
                title: t('clearSearch'),
                onClick: () => setQuery(''),
              }, h(Icon, { name: 'close', size: 13 }))
          ),
          h('select', {
            className: 'kb-select',
            value: priorityFilter,
            'aria-label': t('filterPriority'),
            onChange: event => setPriorityFilter(event.target.value),
          },
            h('option', { value: 'all' }, t('filterAll')),
            PRIORITIES.map(priority => h('option', { key: priority, value: priority }, t(PRIORITY_KEYS[priority])))
          ),
          filtered
            ? h('div', { className: 'kb-filter-note' },
              h(Icon, { name: 'alert', size: 12 }),
              h('span', null, t('filterActive')),
              h('button', { type: 'button', onClick: clearFilters }, t('clearFilters'))
            )
            : null,
          h('div', { className: 'kb-toolbar-spacer' }),
          h('span', { className: 'kb-stat-text' }, t('cardCount', { n: String(stats.total) })),
          h('button', {
            type: 'button',
            className: 'kb-btn kb-btn-ghost',
            onClick: () => setModal({ type: 'column-create' }),
          }, h(Icon, { name: 'plus', size: 14 }), t('addColumn'))
        )

      let content = null
      if (doc === null || doc.boards.length === 0 || board === null) {
        content = h(Onboarding, {
          t,
          onNew: () => setModal({ type: 'board-create' }),
          onSample: createSampleNow,
        })
      } else if (board.columns.length === 0) {
        content = h(EmptyBoard, { t, onAdd: () => setModal({ type: 'column-create' }) })
      } else {
        content = h('div', { className: 'kb-board' },
          board.columns.map(column => h(ColumnView, {
            key: column.id,
            column,
            entries: visible[column.id] || [],
            filtered,
            t,
            dragging,
            dropTarget,
            onDragOverColumn: onColumnDragOver,
            onDragLeaveColumn: onColumnDragLeave,
            onDropColumn: onColumnDrop,
            onCardDragStart,
            onCardDragEnd,
            onDragOverCard,
            onColumnDragStart,
            onColumnDragEnd,
            onAddCard: title => mutateBoard(boardNow => model.addCard(boardNow, column.id, title)),
            onOpenCard: cardId => setModal({ type: 'card', cardId }),
            onEditColumn: value => setModal({ type: 'column', columnId: value.id }),
          })),
          h('button', {
            type: 'button',
            className: 'kb-add-col',
            onClick: () => setModal({ type: 'column-create' }),
          }, h(Icon, { name: 'plus', size: 15 }), t('addColumn'))
        )
      }

      return h('div', { className: 'kb-root' },
        h('style', null, STYLES),
        h('div', { className: 'kb-shell' },
          h('header', { className: 'kb-top' },
            h('div', { className: 'kb-brand' },
              h('div', { className: 'kb-mark', 'aria-hidden': true }, h('span'), h('span'), h('span')),
              h('div', { className: 'kb-brand-text' },
                h('span', { className: 'kb-brand-name' }, workbench?.panelTitle || t('panelTitle')),
                h('span', { className: 'kb-brand-sub' }, t('brandSub'))
              )
            ),
            board === null
              ? null
              : h('div', { className: 'kb-top-center' },
                h(BoardMenu, {
                  doc,
                  board,
                  t,
                  onSelect: selectBoard,
                  onNew: () => setModal({ type: 'board-create' }),
                  onSettings: () => setModal({ type: 'board' }),
                  onExport: exportActive,
                })
              ),
            h('div', { className: 'kb-top-right' },
              board === null
                ? null
                : h('div', { className: 'kb-stats' },
                  h('div', { className: 'kb-progress', title: t('progressText', { done: String(stats.done), total: String(stats.total) }) },
                    h('div', { className: 'kb-progress-track' },
                      h('div', { className: 'kb-progress-fill', style: { width: String(stats.progress) + '%' } })),
                    h('span', { className: 'kb-stat-text' }, t('progressText', { done: String(stats.done), total: String(stats.total) }))
                  ),
                  stats.overdue === 0
                    ? null
                    : h('span', { className: 'kb-chip kb-chip-overdue' },
                      h(Icon, { name: 'alert', size: 11 }),
                      t('overdueChip', { n: String(stats.overdue) }))
                ),
              h('span', {
                className: 'kb-save kb-save-' + save.state,
                role: 'status',
                'aria-live': 'polite',
              },
                h('span', { className: 'kb-save-dot' }),
                h('span', { className: 'kb-save-text' }, saveLabel(save.state, t))
              ),
              h('button', {
                type: 'button',
                className: 'kb-btn kb-btn-ghost',
                'aria-label': t('openSessions'),
                title: t('sessions'),
                onClick: () => setSessionsOpen(true),
              },
                h(Icon, { name: 'chat', size: 15 }),
                h('span', { className: 'kb-save-text' }, t('sessions')),
                sessions.length === 0 ? null : h('span', { className: 'kb-chip' }, String(sessions.length))
              ),
              board === null
                ? null
                : h('button', {
                  type: 'button',
                  className: 'kb-icon-btn',
                  'aria-label': t('boardSettings'),
                  title: t('boardSettings'),
                  onClick: () => setModal({ type: 'board' }),
                }, h(Icon, { name: 'settings', size: 16 }))
            )
          ),
          banner,
          toolbar,
          content,
          overlay,
          h(SessionsDrawer, {
            open: sessionsOpen,
            actions,
            sessionId,
            t,
            onClose: () => setSessionsOpen(false),
          }),
          toast === null
            ? null
            : h('div', { className: 'kb-toast', role: 'status' },
              h('span', { className: 'kb-toast-text' }, toast.message),
              toast.undo === null || toast.undo === undefined
                ? null
                : h('button', { type: 'button', className: 'kb-toast-action', onClick: undoToast }, t('undo')),
              h('button', {
                type: 'button',
                className: 'kb-icon-btn kb-toast-close',
                'aria-label': t('dismiss'),
                title: t('dismiss'),
                onClick: () => setToast(null),
              }, h(Icon, { name: 'close', size: 13 }))
            )
        )
      )
    }

    return {
      inject: ['workbenches', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-nx-kankan: dictionaries')
        const t = ctx.locale.bind(NS)
        // Close over the binding so the panel follows a language change without
        // re-registering the workbench.
        const Bound = props => Panel(Object.assign({}, props, { t }))

        ctx.effect(() => ctx.workbenches.register({
          id: NS,
          title: t('title'),
          panelTitle: t('panelTitle'),
          description: t('description'),
          icon: KankanIcon,
          // The board brings its own header and needs the height.
          frame: 'body',
        }, Bound), 'dsh-nx-kankan: workbench')
      },
      // The pure model is exported so the package's tests can exercise the
      // board rules without a browser. The frame ignores unknown module fields.
      model,
    }
  },
})
