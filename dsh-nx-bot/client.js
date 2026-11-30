/**
 * Browser half of the bots workbench.
 *
 * A Worktable workbench: one business app registered with the frame, hosted on
 * the full page or docked beside a conversation. It renders the roster, the
 * chats, the board, tasks, memory, usage, schedules and settings the Host half
 * keeps, and it talks to exactly one API:
 *
 *   GET  /api/dsh-nx-bot/state
 *   GET  /api/dsh-nx-bot/messages?botId=…
 *   GET  /api/dsh-nx-bot/models
 *   POST /api/dsh-nx-bot/action
 *
 * Sessions are real Harness conversations, so a bot can use tools. The panel
 * never renders Harness's conversation node; **Open in Harness** hands the
 * session id to the frame's own navigation instead.
 *
 * The source is split into ./src/part*.js and assembled by ./scripts/build-client.js,
 * because the frame loads one file per bundle.
 */

window.__ModuleLoader__.load({
  id: 'dsh-nx-bot',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const NS = 'dsh-nx-bot'
    const API = '/api/dsh-nx-bot'

    const zh = {
      title: 'Bots',
      panelTitle: 'Bots',
      description: '一个会做事的团队：每个机器人有自己的角色、模型、技能和工作会话。',
      navChat: '对话',
      navTeams: '团队',
      navBoard: '看板',
      navTasks: '任务',
      navMemory: '记忆',
      navUsage: '用量',
      navSchedules: '定时',
      navSettings: '设置',
      search: '搜索…',
      searchBots: '搜索机器人…',
      cards: '卡片',
      newBot: '新建机器人',
      newTeam: '新建团队',
      newCard: '新建卡片',
      newProject: '新建项目',
      newSchedule: '新建定时任务',
      addNote: '添加记忆',
      loading: '正在读取…',
      loadFailed: '读取失败，请重试。',
      retry: '重试',
      save: '保存',
      saving: '保存中…',
      cancel: '取消',
      delete: '删除',
      edit: '编辑',
      create: '创建',
      close: '关闭',
      open: '打开',
      remove: '移除',
      yes: '确定',
      no: '取消',
      none: '无',
      optional: '可选',
      dispatcher: '调度员',
      lead: '负责人',
      members: '成员',
      team: '团队',
      noTeam: '未分组',
      unassigned: '未指派',
      actions: '操作',
      noBots: '还没有机器人。',
      noBotsHint: '先雇一个团队，或自己创建一个机器人。',
      bots: '机器人',
      all: '全部',
      chat: '对话',
      profile: '档案',
      tasks: '任务',
      memory: '记忆',
      usage: '用量',
      board: '看板',
      teams: '团队',
      schedules: '定时',
      settings: '设置',
      composerPlaceholder: '给 {name} 发消息…',
      send: '发送',
      reply: '回复',
      replyingTo: '正在回复',
      cancelReply: '取消回复',
      thread: '话题',
      replies: '{n} 条回复',
      inThread: '话题中',
      closeThread: '关闭话题',
      newTopic: '新话题',
      newTopicHint: '下一次发言会开一段新对话；旧对话保留在 Harness 里。',
      openInHarness: '在 Harness 中打开',
      openInHarnessHint: '还没有会话，先在对话里发一条消息。',
      working: '工作中',
      idle: '空闲',
      queuedMsg: '排队中',
      deliveredMsg: '已送达',
      failedMsg: '发送失败',
      noMessages: '还没有对话。',
      noMessagesHint: '写一条消息开始；机器人会用它的角色和工具真正去做。',
      justNow: '刚刚',
      minutesAgo: '{n} 分钟前',
      hoursAgo: '{n} 小时前',
      daysAgo: '{n} 天前',
      model: '模型',
      defaultModel: 'Harness 默认模型',
      provider: '提供方',
      effort: '思考强度',
      abilities: '能力',
      skills: '技能',
      skillsHint: '逗号分隔；技能名会写进角色提示，让机器人知道该用哪一套方法。',
      persona: '角色提示',
      personaHint: '这个机器人是谁、负责什么、如何汇报。每一轮它都会读到。',
      role: '职位',
      roleHint: '例如 工程师、增长、财务。',
      handle: '句柄',
      handleHint: '小写字母、数字和连字符；别人用 @handle 找它。',
      name: '名字',
      nameHint: '显示在头像旁边的名字。',
      folder: '工作目录',
      folderHint: '留空则使用设置里的共享目录。',
      avatar: '头像',
      avatarHint: '选一个动物；下面的底色可以再调。',
      avatarColourHint: '头像底色。动物默认用自己的柔和底色。',
      colour: '颜色',
      emoji: '表情',
      leadToggle: '设为团队负责人',
      leadHint: '调度员会把团队的工作交给负责人，而不是越过它。',
      dispatcherToggle: '设为调度员',
      dispatcherHint: '调度员不亲自做大多数工作：它判断归属、把任务交给同事，并把结果带回来。',
      deleteBot: '删除这个机器人',
      deleteBotHint: '它的会话会留在 Harness 里；正在进行的任务会停止。',
      saved: '已保存。',
      saveFailed: '保存失败。',
      taskStatusQueued: '排队中',
      taskStatusWorking: '进行中',
      taskStatusNeedsYou: '等你回答',
      taskStatusBlocked: '卡住',
      taskStatusDone: '已完成',
      taskStatusFailed: '失败',
      taskStatusStopped: '已停止',
      filterAll: '全部',
      filterNeedsYou: '需要你',
      filterWorking: '进行中',
      filterDone: '最近完成',
      noTasks: '还没有任务。',
      noTasksHint: '把一件事交给调度员，或从看板开始一张卡片。',
      requestedBy: '发起人',
      reportsTitle: '汇报',
      noReports: '还没有汇报。',
      openConversation: '打开会话',
      stopTask: '停止',
      retryTask: '重试',
      messageTask: '给它发消息',
      messageTaskPlaceholder: '补充要求，或回答它的问题…',
      taskDetail: '任务详情',
      noSessionYet: '任务还没有开始。',
      columnTodo: '待做',
      columnDoing: '进行中',
      columnDone: '已完成',
      cardTitle: '卡片标题',
      cardDescription: '描述',
      assignee: '指派给',
      project: '项目',
      start: '开始',
      startHint: '为这张卡片开一个任务，由指派的机器人完成。',
      filedBy: '来自',
      projectName: '项目名称',
      projectKey: '项目代号',
      projectDescription: '项目说明',
      projectDir: '项目目录',
      newProjectHint: '项目的代号会用在卡片编号里；项目记忆只有这个项目的任务读得到。',
      boardHint: '每张卡片是一个请求，归在项目下；开始一张卡片就为它开一个任务。',
      noCards: '看板是空的。',
      noProjects: '还没有项目。',
      dropHere: '放在这里',
      scopeShared: '共享',
      scopeBot: '机器人',
      scopeTeam: '团队',
      scopeProject: '项目',
      memoryHint: '记忆会在每次对话开头写进角色提示：共享的每个人都读，机器人记忆只有它读，项目记忆只有该项目的任务读。',
      memoryKindNote: '笔记',
      memoryKindDecision: '决定',
      memoryKindFact: '事实',
      noteText: '记下什么…',
      noNotes: '还没有记忆。',
      deleteNote: '删除这条记忆',
      usageTotal: '总用量',
      usageInput: '输入',
      usageOutput: '输出',
      usageCalls: '调用',
      usageEstimated: '其中估算',
      usageTopBot: '用量最多',
      usageByBot: '按机器人',
      usageByDay: '按天',
      usageEmpty: '还没有用量数据。',
      tokens: '{n} tokens',
      estimatedHint: '有些调用没有上报用量，按字数估算。',
      scheduleDaily: '每天',
      scheduleWeekly: '每周',
      scheduleInterval: '每隔一段时间',
      scheduleOnce: '一次',
      scheduleTime: '时间',
      scheduleWeekdays: '星期',
      scheduleEvery: '间隔（分钟）',
      scheduleEveryRule: '每 {n} 分钟',
      scheduleEnable: '启用',
      scheduleDisable: '暂停',
      scheduleOnceAt: '执行时间',
      scheduleEnabled: '启用',
      schedulePaused: '已暂停',
      scheduleNext: '下次',
      schedulePrompt: '要做的事',
      scheduleTitle: '名称',
      noSchedules: '还没有定时任务。',
      noSchedulesHint: '定时任务按计划唤醒机器人，或为它开一个任务。',
      runNow: '立即运行',
      settingsWorkdir: '共享工作目录',
      settingsWorkdirHint: '没有自己目录的机器人，以及没有项目的任务，都在这里工作。',
      settingsMaxTasks: '同时进行的任务',
      settingsMaxTasksHint: '超过这个数量的任务排队等待。',
      settingsLanguage: '提示语言',
      settingsLanguageHint: '机器人的角色提示、调度员的交接说明用哪种语言。',
      settingsChatMode: '机器人之间的消息',
      settingsChatModeGrouped: '摘要',
      settingsChatModeFull: '完整',
      settingsDispatcher: '调度员',
      settingsStorage: '数据位置',
      settingsAbout: '这一套工作台把每个机器人当成真实的 Harness 会话：角色、能力、模型都会应用到会话上，聊天、任务、看板与记忆是它的业务层。',
      langEn: 'English',
      langZh: '中文',
      weekdayMon: '一',
      weekdayTue: '二',
      weekdayWed: '三',
      weekdayThu: '四',
      weekdayFri: '五',
      weekdaySat: '六',
      weekdaySun: '日',
      teamName: '团队名称',
      teamDescription: '团队说明',
      teamColour: '团队颜色',
      hire: '雇用这个团队',
      hireHint: '会创建负责人和成员，并为角色打开合适的能力；如果还没有调度员，会同时创建 Atlas。',
      templateMembers: '成员',
      confirmDeleteBot: '删除机器人「{name}」？',
      confirmDeleteTeam: '删除团队「{name}」？机器人会保留，但不再属于任何团队。',
      confirmDeleteCard: '删除卡片「{name}」？',
      confirmDeleteSchedule: '删除定时任务「{name}」？',
      confirmDeleteProject: '删除项目「{name}」？项目记忆会一起删除。',
      back: '返回',
      tasksCount: '{n} 个任务',
      lastMessage: '最后一条',
      noLastMessage: '还没有消息',
      createdAt: '创建于',
      whisper: '机器人之间',
      reportChip: '汇报',
      handoffChip: '转交',
      systemNote: '系统',
      you: '你',
      noTeamYet: '未分组',
      configSaved: '设置已保存。',
    }

    const en = {
      title: 'Bots',
      panelTitle: 'Bots',
      description: 'A team that does the work: every bot has its own role, model, skills and conversations.',
      navChat: 'Chat',
      navTeams: 'Teams',
      navBoard: 'Board',
      navTasks: 'Tasks',
      navMemory: 'Memory',
      navUsage: 'Usage',
      navSchedules: 'Schedules',
      navSettings: 'Settings',
      search: 'Search…',
      searchBots: 'Search bots…',
      cards: 'cards',
      newBot: 'New bot',
      newTeam: 'New team',
      newCard: 'New card',
      newProject: 'New project',
      newSchedule: 'New schedule',
      addNote: 'Add memory',
      loading: 'Reading…',
      loadFailed: 'That could not be read. Try again.',
      retry: 'Retry',
      save: 'Save',
      saving: 'Saving…',
      cancel: 'Cancel',
      delete: 'Delete',
      edit: 'Edit',
      create: 'Create',
      close: 'Close',
      open: 'Open',
      remove: 'Remove',
      yes: 'Confirm',
      no: 'Cancel',
      none: 'None',
      optional: 'optional',
      dispatcher: 'Dispatcher',
      lead: 'Lead',
      members: 'Members',
      team: 'Team',
      noTeam: 'No team',
      unassigned: 'Unassigned',
      actions: 'Actions',
      noBots: 'No bots yet.',
      noBotsHint: 'Hire a team, or create a bot yourself.',
      bots: 'Bots',
      all: 'All',
      chat: 'Chat',
      profile: 'Profile',
      tasks: 'Tasks',
      memory: 'Memory',
      usage: 'Usage',
      board: 'Board',
      teams: 'Teams',
      schedules: 'Schedules',
      settings: 'Settings',
      composerPlaceholder: 'Message {name}…',
      send: 'Send',
      reply: 'Reply',
      replyingTo: 'Replying to',
      cancelReply: 'Cancel reply',
      thread: 'Thread',
      replies: '{n} replies',
      inThread: 'In a thread',
      closeThread: 'Close thread',
      newTopic: 'New topic',
      newTopicHint: 'Your next message starts a fresh conversation; the old one stays in Harness.',
      openInHarness: 'Open in Harness',
      openInHarnessHint: 'No conversation yet — send a message first.',
      working: 'Working',
      idle: 'Idle',
      queuedMsg: 'Queued',
      deliveredMsg: 'Delivered',
      failedMsg: 'Not sent',
      noMessages: 'No conversation yet.',
      noMessagesHint: 'Write the first message; the bot will use its role and tools to do the work.',
      justNow: 'just now',
      minutesAgo: '{n}m ago',
      hoursAgo: '{n}h ago',
      daysAgo: '{n}d ago',
      model: 'Model',
      defaultModel: 'Harness default model',
      provider: 'Provider',
      effort: 'Reasoning effort',
      abilities: 'Abilities',
      skills: 'Skills',
      skillsHint: 'Comma-separated; the names join the persona prompt so the bot knows which method to use.',
      persona: 'Persona',
      personaHint: 'Who this bot is, what it owns, how it reports. It is read on every turn.',
      role: 'Role',
      roleHint: 'For example Engineer, Growth, Finance.',
      handle: 'Handle',
      handleHint: 'Lowercase letters, digits and dashes; people find it with @handle.',
      name: 'Name',
      nameHint: 'The name shown beside its avatar.',
      folder: 'Working folder',
      folderHint: 'Empty uses the shared folder from Settings.',
      avatar: 'Avatar',
      avatarHint: 'Pick an animal; you can tint the tile below.',
      avatarColourHint: 'The tile behind the animal. Each animal has its own soft default.',
      colour: 'Colour',
      emoji: 'Emoji',
      leadToggle: 'Make this the team lead',
      leadHint: 'The dispatcher hands a team\'s work to its lead, never past it.',
      dispatcherToggle: 'Make this the dispatcher',
      dispatcherHint: 'The dispatcher does not do most work itself: it decides who owns a request, hands it over, and brings the result back.',
      deleteBot: 'Delete this bot',
      deleteBotHint: 'Its conversations stay in Harness; work in progress stops.',
      saved: 'Saved.',
      saveFailed: 'Could not save.',
      taskStatusQueued: 'Queued',
      taskStatusWorking: 'Working',
      taskStatusNeedsYou: 'Needs you',
      taskStatusBlocked: 'Stuck',
      taskStatusDone: 'Done',
      taskStatusFailed: 'Failed',
      taskStatusStopped: 'Stopped',
      filterAll: 'All',
      filterNeedsYou: 'Needs you',
      filterWorking: 'In progress',
      filterDone: 'Recently done',
      noTasks: 'No tasks yet.',
      noTasksHint: 'Hand something to the dispatcher, or start a board card.',
      requestedBy: 'Asked by',
      reportsTitle: 'Reports',
      noReports: 'No reports yet.',
      openConversation: 'Open conversation',
      stopTask: 'Stop',
      retryTask: 'Retry',
      messageTask: 'Message it',
      messageTaskPlaceholder: 'Add a requirement, or answer its question…',
      taskDetail: 'Task',
      noSessionYet: 'This task has not started yet.',
      columnTodo: 'To do',
      columnDoing: 'In progress',
      columnDone: 'Done',
      cardTitle: 'Card title',
      cardDescription: 'Description',
      assignee: 'Assignee',
      project: 'Project',
      start: 'Start',
      startHint: 'Open a task for this card, worked by the assigned bot.',
      filedBy: 'From',
      projectName: 'Project name',
      projectKey: 'Project key',
      projectDescription: 'Description',
      projectDir: 'Project folder',
      newProjectHint: 'The key numbers the project\'s cards; its memory is read only by that project\'s tasks.',
      boardHint: 'Every card is a request filed under a project; starting one opens a task for it.',
      noCards: 'The board is empty.',
      noProjects: 'No projects yet.',
      dropHere: 'Drop here',
      scopeShared: 'Shared',
      scopeBot: 'Bot',
      scopeTeam: 'Team',
      scopeProject: 'Project',
      memoryHint: 'Memory joins the persona prompt at the start of every conversation: shared is read by everyone, bot memory only by that bot, project memory only by that project\'s tasks.',
      memoryKindNote: 'Note',
      memoryKindDecision: 'Decision',
      memoryKindFact: 'Fact',
      noteText: 'What should be remembered…',
      noNotes: 'No memory yet.',
      deleteNote: 'Delete this memory',
      usageTotal: 'Total usage',
      usageInput: 'Input',
      usageOutput: 'Output',
      usageCalls: 'Calls',
      usageEstimated: 'Estimated',
      usageTopBot: 'Top bot',
      usageByBot: 'By bot',
      usageByDay: 'By day',
      usageEmpty: 'No usage recorded yet.',
      tokens: '{n} tokens',
      estimatedHint: 'Some calls reported no usage; those are estimated from text length.',
      scheduleDaily: 'Every day',
      scheduleWeekly: 'Every week',
      scheduleInterval: 'Every so often',
      scheduleOnce: 'Once',
      scheduleTime: 'At',
      scheduleWeekdays: 'Weekdays',
      scheduleEvery: 'Every (minutes)',
      scheduleEveryRule: 'Every {n} min',
      scheduleEnable: 'Enable',
      scheduleDisable: 'Pause',
      scheduleOnceAt: 'Run at',
      scheduleEnabled: 'Enabled',
      schedulePaused: 'Paused',
      scheduleNext: 'Next',
      schedulePrompt: 'What to do',
      scheduleTitle: 'Name',
      noSchedules: 'No schedules yet.',
      noSchedulesHint: 'A schedule wakes a bot on its own, or opens a task for it.',
      runNow: 'Run now',
      settingsWorkdir: 'Shared working folder',
      settingsWorkdirHint: 'Bots without their own folder, and tasks without a project, work here.',
      settingsMaxTasks: 'Tasks at once',
      settingsMaxTasksHint: 'Tasks past this number wait in line.',
      settingsLanguage: 'Prompt language',
      settingsLanguageHint: 'Which language personas and the dispatcher\'s hand-offs use.',
      settingsChatMode: 'Messages between bots',
      settingsChatModeGrouped: 'Summary',
      settingsChatModeFull: 'Full',
      settingsDispatcher: 'Dispatcher',
      settingsStorage: 'Data location',
      settingsAbout: 'Every bot is a real Harness session: its persona, abilities and model are applied to that session, while chat, tasks, board and memory are the business layer on top.',
      langEn: 'English',
      langZh: '中文',
      weekdayMon: 'Mon',
      weekdayTue: 'Tue',
      weekdayWed: 'Wed',
      weekdayThu: 'Thu',
      weekdayFri: 'Fri',
      weekdaySat: 'Sat',
      weekdaySun: 'Sun',
      teamName: 'Team name',
      teamDescription: 'Description',
      teamColour: 'Team colour',
      hire: 'Hire this team',
      hireHint: 'Creates the lead and its members with abilities that fit their roles; creates Atlas too when there is no dispatcher yet.',
      templateMembers: 'Members',
      confirmDeleteBot: 'Delete the bot "{name}"?',
      confirmDeleteTeam: 'Delete the team "{name}"? Its bots stay, with no team.',
      confirmDeleteCard: 'Delete the card "{name}"?',
      confirmDeleteSchedule: 'Delete the schedule "{name}"?',
      confirmDeleteProject: 'Delete the project "{name}"? Its memory goes with it.',
      back: 'Back',
      tasksCount: '{n} tasks',
      lastMessage: 'Last message',
      noLastMessage: 'No messages yet',
      createdAt: 'Created',
      whisper: 'Between bots',
      reportChip: 'Report',
      handoffChip: 'Hand-off',
      systemNote: 'System',
      you: 'You',
      noTeamYet: 'No team',
      configSaved: 'Settings saved.',
    }

    const STYLES = [
      '.bx-root { --bx-shadow: 0 18px 44px rgba(0,0,0,.26); position: relative; display: flex; flex-direction: column; height: 100%; min-height: 0; overflow: hidden; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-size: 13.5px; line-height: 1.5; -webkit-font-smoothing: antialiased; }',
      '.bx-shell { display: flex; flex: 1 1 auto; min-height: 0; }',
      '.bx-rail { flex: none; width: 68px; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 8px 0 10px; border-right: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }',
      '.bx-railbtn { width: 58px; display: grid; justify-items: center; gap: 2px; padding: 6px 2px 5px; border: 0; border-radius: 9px; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 9.5px; cursor: pointer; }',
      '.bx-railbtn:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }',
      '.bx-railbtn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }',
      '.bx-railbtn[aria-current="true"] { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 15%, transparent); color: var(--dsw-alias-brand-primary); }',
      '.bx-railbtn[aria-current="true"] .bx-railicon { filter: none; }',
      '.bx-railicon { display: grid; place-items: center; height: 20px; }',
      '.bx-raillabel { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.bx-railspacer { flex: 1 1 auto; }',
      '.bx-side { flex: none; width: 268px; min-width: 0; display: flex; flex-direction: column; min-height: 0; border-right: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }',
      '.bx-side.is-hidden { display: none; }',
      '.bx-side-head { flex: none; display: flex; align-items: center; gap: 8px; padding: 11px 12px 8px; }',
      '.bx-side-title { flex: 1 1 auto; font-size: 13px; font-weight: 700; letter-spacing: .02em; }',
      '.bx-side-search { flex: none; padding: 0 10px 8px; }',
      '.bx-search { width: 100%; box-sizing: border-box; font: inherit; font-size: 12.5px; padding: 6px 9px; min-height: 30px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); }',
      '.bx-search:focus-visible { outline: none; border-color: var(--dsw-alias-brand-primary); }',
      '.bx-botlist { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 0 8px 10px; }',
      '.bx-group { margin: 4px 0 6px; }',
      '.bx-group-head { display: flex; align-items: center; gap: 6px; padding: 5px 6px 3px; color: var(--dsw-alias-label-secondary); font-size: 10.5px; font-weight: 650; letter-spacing: .06em; text-transform: uppercase; }',
      '.bx-group-dot { width: 7px; height: 7px; border-radius: 50%; flex: none; }',
      '.bx-botitem { display: flex; align-items: center; gap: 9px; width: 100%; box-sizing: border-box; padding: 6px 7px; border: 0; border-radius: 9px; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }',
      '.bx-botitem:hover { background: var(--dsw-alias-interactive-bg-hover); }',
      '.bx-botitem:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }',
      '.bx-botitem[aria-current="true"] { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 13%, transparent); }',
      '.bx-bot-main { flex: 1 1 auto; min-width: 0; display: grid; gap: 1px; }',
      '.bx-bot-name { font-size: 13px; font-weight: 620; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.bx-bot-sub { font-size: 11.5px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.bx-bot-tail { flex: none; display: grid; justify-items: end; gap: 3px; }',
      '.bx-bot-time { font-size: 10px; color: var(--dsw-alias-label-secondary); }',
      '.bx-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--dsw-alias-state-done-primary); }',
      '.bx-dot.is-busy { background: var(--dsw-alias-state-warn-primary); animation: bx-pulse 1.4s ease-in-out infinite; }',
      '.bx-side-foot { flex: none; padding: 8px 10px 10px; border-top: 1px solid var(--dsw-alias-border-l1); display: flex; gap: 6px; }',
      '.bx-main { flex: 1 1 auto; min-width: 0; min-height: 0; display: flex; flex-direction: column; background: var(--dsw-alias-bg-base); }',
      '.bx-head { flex: none; display: flex; align-items: center; gap: 10px; padding: 9px 14px; border-bottom: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }',
      '.bx-head-main { flex: 1 1 auto; min-width: 0; display: grid; gap: 1px; }',
      '.bx-head-name { font-size: 14.5px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.bx-head-role { font-size: 11.5px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.bx-head-actions { flex: none; display: flex; align-items: center; gap: 6px; }',
      '.bx-tabs { flex: none; display: flex; align-items: center; gap: 2px; padding: 0 10px; border-bottom: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); overflow-x: auto; }',
      '.bx-tab { border: 0; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12.5px; padding: 7px 9px 8px; border-bottom: 2px solid transparent; cursor: pointer; white-space: nowrap; }',
      '.bx-tab:hover { color: var(--dsw-alias-label-primary); }',
      '.bx-tab[aria-current="true"] { color: var(--dsw-alias-brand-primary); border-bottom-color: var(--dsw-alias-brand-primary); }',
      '.bx-btn { display: inline-flex; align-items: center; justify-content: center; gap: 5px; font: inherit; font-size: 12.5px; font-weight: 600; padding: 4px 10px; min-height: 29px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); cursor: pointer; white-space: nowrap; }',
      '.bx-btn:hover:not([disabled]) { border-color: var(--dsw-alias-brand-primary); }',
      '.bx-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }',
      '.bx-btn[disabled] { opacity: .48; cursor: default; }',
      '.bx-btn-primary { background: var(--dsw-alias-brand-primary); border-color: transparent; color: var(--dsw-alias-bg-base); }',
      '.bx-btn-primary:hover:not([disabled]) { filter: brightness(1.06); }',
      '.bx-btn-ghost { background: transparent; border-color: transparent; color: var(--dsw-alias-label-secondary); }',
      '.bx-btn-ghost:hover:not([disabled]) { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); border-color: transparent; }',
      '.bx-btn-danger { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 45%, transparent); background: transparent; }',
      '.bx-btn-sm { min-height: 24px; font-size: 11.5px; padding: 2px 7px; border-radius: 7px; }',
      '.bx-btn-icon { min-width: 29px; padding: 4px 6px; }',
      '.bx-chip { display: inline-flex; align-items: center; gap: 4px; flex: none; font-size: 10.5px; font-weight: 600; padding: 1px 7px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); white-space: nowrap; }',
      '.bx-chip-brand { color: var(--dsw-alias-brand-primary); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 40%, transparent); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); }',
      '.bx-chip-warn { color: var(--dsw-alias-state-warn-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 40%, transparent); }',
      '.bx-chip-err { color: var(--dsw-alias-state-error-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-error-primary) 40%, transparent); }',
      '.bx-chip-ok { color: var(--dsw-alias-state-done-primary); border-color: color-mix(in srgb, var(--dsw-alias-state-done-primary) 40%, transparent); }',
      '.bx-avatar { flex: none; display: grid; place-items: center; border-radius: 32%; overflow: hidden; color: #fff; font-weight: 700; letter-spacing: .02em; user-select: none; box-shadow: inset 0 0 0 1px rgba(255,255,255,.14); }',
      '.bx-avatar svg { display: block; width: 100%; height: 100%; }',
      '.bx-avatar.is-busy { box-shadow: 0 0 0 2px var(--dsw-alias-bg-base), 0 0 0 4px var(--dsw-alias-state-warn-primary); }',
      '.bx-chat { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 12px 16px 6px; }',
      '.bx-chat-inner { max-width: 880px; margin: 0 auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: 3px; }',
      '.bx-msg { display: flex; gap: 9px; padding: 5px 0; min-width: 0; }',
      '.bx-msg.is-user { flex-direction: row-reverse; }',
      '.bx-msg-main { min-width: 0; max-width: min(78%, 660px); display: grid; gap: 3px; }',
      '.bx-msg.is-user .bx-msg-main { justify-items: end; }',
      '.bx-msg-meta { display: flex; align-items: baseline; gap: 6px; font-size: 10.5px; color: var(--dsw-alias-label-secondary); }',
      '.bx-msg-name { font-weight: 650; color: var(--dsw-alias-label-primary); }',
      '.bx-bubble { padding: 7px 11px; border-radius: 12px; background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); overflow-wrap: anywhere; }',
      '.bx-msg.is-user .bx-bubble { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, var(--dsw-alias-bg-base)); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, transparent); }',
      '.bx-bubble.is-report { border-left: 3px solid var(--dsw-alias-brand-primary); }',
      '.bx-bubble.is-failed { border-color: var(--dsw-alias-state-error-primary); }',
      '.bx-text { white-space: pre-wrap; }',
      '.bx-inline-code { padding: 0 4px; border-radius: 4px; background: var(--dsw-alias-bg-base); border: 1px solid var(--dsw-alias-border-l1); font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 12px; }',
      '.bx-text a { color: var(--dsw-alias-brand-primary); }',
      '.bx-text strong { font-weight: 700; }',
      '.bx-code { margin: 6px 0; padding: 8px 10px; border-radius: 8px; background: var(--dsw-alias-bg-base); border: 1px solid var(--dsw-alias-border-l1); overflow-x: auto; font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 12px; }',
      '.bx-quote { display: grid; gap: 1px; margin: 0 0 6px; padding: 4px 8px; border-left: 2px solid var(--dsw-alias-border-l2); background: color-mix(in srgb, var(--dsw-alias-bg-base) 55%, transparent); border-radius: 0 6px 6px 0; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }',
      '.bx-quote-who { font-weight: 650; color: var(--dsw-alias-label-primary); font-size: 10.5px; }',
      '.bx-msg-tools { display: flex; align-items: center; gap: 3px; opacity: 0; transition: opacity .12s ease; }',
      '.bx-msg:hover .bx-msg-tools, .bx-msg:focus-within .bx-msg-tools { opacity: 1; }',
      '.bx-threadlink { border: 0; background: transparent; color: var(--dsw-alias-brand-primary); font: inherit; font-size: 11px; cursor: pointer; padding: 1px 4px; border-radius: 5px; }',
      '.bx-threadlink:hover { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent); }',
      '.bx-replies { margin: 2px 0 2px 38px; padding-left: 10px; border-left: 1px solid var(--dsw-alias-border-l1); display: grid; grid-template-columns: minmax(0, 1fr); gap: 2px; }',
      '.bx-replies .bx-msg-main { max-width: min(88%, 640px); }',
      '.bx-whisper { display: flex; align-items: center; gap: 8px; padding: 2px 8px; color: var(--dsw-alias-label-secondary); font-size: 11px; }',
      '.bx-whisper::before, .bx-whisper::after { content: ""; height: 1px; flex: 1 1 auto; background: var(--dsw-alias-border-l1); }',
      '.bx-system { justify-self: center; font-size: 11px; color: var(--dsw-alias-label-secondary); padding: 1px 8px; }',
      '.bx-livebar { flex: none; display: flex; align-items: center; gap: 8px; padding: 5px 16px; border-top: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 7%, transparent); color: var(--dsw-alias-label-secondary); font-size: 11.5px; }',
      '.bx-live-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--dsw-alias-state-warn-primary); animation: bx-pulse 1.4s ease-in-out infinite; flex: none; }',
      '@keyframes bx-pulse { 0%, 100% { opacity: .35; transform: scale(.9); } 50% { opacity: 1; transform: scale(1.08); } }',
      '.bx-composer { flex: none; padding: 8px 16px 12px; border-top: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }',
      '.bx-composer-inner { max-width: 880px; margin: 0 auto; display: grid; gap: 6px; }',
      '.bx-composer-box { display: grid; gap: 6px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 12px; padding: 6px 7px 6px 10px; background: var(--dsw-alias-bg-base); }',
      '.bx-composer-box:focus-within { border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent); }',
      '.bx-composer-quote { display: flex; align-items: flex-start; gap: 8px; padding: 4px 8px; border-radius: 7px; background: var(--dsw-alias-bg-layer-2); font-size: 11.5px; color: var(--dsw-alias-label-secondary); }',
      '.bx-composer-quote-text { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.bx-textarea { width: 100%; box-sizing: border-box; resize: none; border: 0; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 13.5px; line-height: 1.5; padding: 4px 2px; min-height: 24px; max-height: 180px; outline: none; }',
      '.bx-composer-foot { display: flex; align-items: center; gap: 8px; }',
      '.bx-composer-hint { flex: 1 1 auto; min-width: 0; font-size: 10.5px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.bx-page { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 16px clamp(14px, 2.6vw, 28px) 36px; }',
      '.bx-page-inner { max-width: 1080px; margin: 0 auto; display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; }',
      '.bx-page-head { display: flex; align-items: flex-start; gap: 12px; flex-wrap: wrap; }',
      '.bx-page-title { margin: 0; font-size: 17px; font-weight: 700; letter-spacing: .01em; }',
      '.bx-page-sub { margin: 0; font-size: 12.5px; color: var(--dsw-alias-label-secondary); max-width: 720px; }',
      '.bx-page-head-actions { margin-left: auto; display: flex; gap: 6px; flex-wrap: wrap; }',
      '.bx-card { border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px; background: var(--dsw-alias-bg-layer-1); padding: 12px 14px; display: grid; gap: 9px; }',
      '.bx-card-head { display: flex; align-items: center; gap: 8px; }',
      '.bx-card-title { margin: 0; font-size: 13.5px; font-weight: 650; flex: 1 1 auto; min-width: 0; }',
      '.bx-muted { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12px; }',
      '.bx-error { margin: 0; color: var(--dsw-alias-state-error-primary); font-size: 12px; }',
      '.bx-grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }',
      '.bx-grid3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 10px; }',
      '.bx-form { display: grid; gap: 11px; }',
      '.bx-form-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); gap: 10px; }',
      '.bx-field { display: grid; gap: 3px; min-width: 0; }',
      '.bx-label { font-size: 11.5px; font-weight: 650; color: var(--dsw-alias-label-primary); }',
      '.bx-hint { font-size: 10.5px; color: var(--dsw-alias-label-secondary); }',
      '.bx-input, .bx-select { width: 100%; box-sizing: border-box; font: inherit; font-size: 13px; padding: 5px 9px; min-height: 31px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); }',
      '.bx-input:focus-visible, .bx-select:focus-visible { outline: none; border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent); }',
      '.bx-textarea-field { min-height: 84px; resize: vertical; line-height: 1.55; }',
      '.bx-check { display: flex; align-items: flex-start; gap: 7px; font-size: 12.5px; padding: 3px 0; cursor: pointer; }',
      '.bx-check input { margin-top: 2px; accent-color: var(--dsw-alias-brand-primary); }',
      '.bx-animal-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(50px, 1fr)); gap: 7px; }',
      '.bx-animal-tile { display: grid; justify-items: center; gap: 2px; padding: 4px 3px; border: 2px solid transparent; border-radius: 12px; background: transparent; color: inherit; font: inherit; cursor: pointer; }',
      '.bx-animal-tile:hover { background: var(--dsw-alias-interactive-bg-hover); }',
      '.bx-animal-tile:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }',
      '.bx-animal-tile[aria-pressed="true"] { border-color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 10%, transparent); }',
      '.bx-animal-name { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 9.5px; color: var(--dsw-alias-label-secondary); }',
      '.bx-swatches { display: flex; flex-wrap: wrap; gap: 6px; }',
      '.bx-swatch { width: 22px; height: 22px; border-radius: 50%; border: 2px solid transparent; cursor: pointer; padding: 0; }',
      '.bx-swatch[aria-pressed="true"] { border-color: var(--dsw-alias-label-primary); }',
      '.bx-toolbar { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }',
      '.bx-filters { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }',
      '.bx-filter { border: 1px solid transparent; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12px; padding: 3px 9px; border-radius: 999px; cursor: pointer; }',
      '.bx-filter:hover { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); }',
      '.bx-filter[aria-pressed="true"] { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent); color: var(--dsw-alias-brand-primary); border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, transparent); }',
      '.bx-list { display: grid; gap: 7px; }',
      '.bx-row { display: flex; align-items: center; gap: 9px; padding: 8px 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-base); min-width: 0; }',
      '.bx-row:hover { border-color: var(--dsw-alias-border-l2); }',
      '.bx-row-main { flex: 1 1 auto; min-width: 0; display: grid; gap: 1px; }',
      '.bx-row-title { font-size: 13px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.bx-row-sub { font-size: 11.5px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.bx-row-actions { flex: none; display: flex; align-items: center; gap: 4px; }',
      '.bx-task-row { cursor: pointer; }',
      '.bx-task-row:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }',
      '.bx-board { display: grid; grid-template-columns: repeat(3, minmax(220px, 1fr)); gap: 12px; align-items: start; }',
      '.bx-col { display: grid; gap: 7px; min-height: 160px; padding: 8px; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }',
      '.bx-col.is-over { border-color: var(--dsw-alias-brand-primary); background: color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-layer-1)); }',
      '.bx-col-head { display: flex; align-items: center; gap: 6px; padding: 1px 2px 4px; font-size: 11.5px; font-weight: 700; color: var(--dsw-alias-label-secondary); letter-spacing: .04em; text-transform: uppercase; }',
      '.bx-col-count { margin-left: auto; font-size: 10.5px; }',
      '.bx-kcard { display: grid; gap: 4px; padding: 8px 10px; border-radius: 10px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); cursor: grab; }',
      '.bx-kcard:active { cursor: grabbing; }',
      '.bx-kcard:hover { border-color: var(--dsw-alias-brand-primary); }',
      '.bx-kcard-top { display: flex; align-items: center; gap: 6px; }',
      '.bx-kcard-ref { font-size: 10px; font-family: var(--dsw-font-mono, ui-monospace, monospace); color: var(--dsw-alias-label-secondary); }',
      '.bx-kcard-title { font-size: 12.5px; font-weight: 600; }',
      '.bx-kcard-desc { font-size: 11.5px; color: var(--dsw-alias-label-secondary); display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }',
      '.bx-kcard-foot { display: flex; align-items: center; gap: 5px; padding-top: 2px; }',
      '.bx-board-empty { padding: 16px; text-align: center; color: var(--dsw-alias-label-secondary); font-size: 12px; border: 1px dashed var(--dsw-alias-border-l2); border-radius: 10px; }',
      '.bx-table { width: 100%; border-collapse: collapse; font-size: 12.5px; }',
      '.bx-table th { text-align: left; font-size: 10.5px; letter-spacing: .06em; text-transform: uppercase; color: var(--dsw-alias-label-secondary); font-weight: 650; padding: 6px 8px; border-bottom: 1px solid var(--dsw-alias-border-l1); }',
      '.bx-table td { padding: 7px 8px; border-bottom: 1px solid var(--dsw-alias-border-l1); }',
      '.bx-table tr:last-child td { border-bottom: 0; }',
      '.bx-num { font-variant-numeric: tabular-nums; text-align: right; white-space: nowrap; }',
      '.bx-bars { display: flex; align-items: flex-end; gap: 3px; height: 96px; padding-top: 6px; }',
      '.bx-bar { flex: 1 1 0; max-width: 64px; min-width: 3px; border-radius: 3px 3px 0 0; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 66%, transparent); position: relative; }',
      '.bx-bar:hover { background: var(--dsw-alias-brand-primary); }',
      '.bx-stat { display: grid; gap: 1px; padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; background: var(--dsw-alias-bg-base); }',
      '.bx-stat-num { font-size: 20px; font-weight: 720; font-variant-numeric: tabular-nums; }',
      '.bx-stat-label { font-size: 11px; color: var(--dsw-alias-label-secondary); }',
      '.bx-empty { display: grid; justify-items: center; gap: 6px; padding: 34px 18px; text-align: center; color: var(--dsw-alias-label-secondary); }',
      '.bx-empty-icon { opacity: .5; }',
      '.bx-empty-title { font-size: 13.5px; font-weight: 650; color: var(--dsw-alias-label-primary); }',
      '.bx-empty-hint { font-size: 12px; max-width: 380px; }',
      '.bx-backdrop { position: absolute; inset: 0; z-index: 90; background: rgba(8,10,16,.5); display: grid; place-items: center; padding: 20px; }',
      '.bx-modal { width: min(660px, 100%); max-height: min(86vh, 900px); display: flex; flex-direction: column; border-radius: 14px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-overlay); box-shadow: var(--bx-shadow); overflow: hidden; }',
      '.bx-modal.is-wide { width: min(880px, 100%); }',
      '.bx-modal-head { flex: none; display: flex; align-items: center; gap: 8px; padding: 11px 14px; border-bottom: 1px solid var(--dsw-alias-border-l1); }',
      '.bx-modal-title { margin: 0; font-size: 14px; font-weight: 700; flex: 1 1 auto; min-width: 0; }',
      '.bx-modal-body { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 14px; }',
      '.bx-modal-foot { flex: none; display: flex; align-items: center; justify-content: flex-end; gap: 6px; padding: 10px 14px; border-top: 1px solid var(--dsw-alias-border-l1); }',
      '.bx-toast { position: absolute; left: 50%; bottom: 22px; transform: translateX(-50%); z-index: 120; padding: 7px 14px; border-radius: 999px; background: var(--dsw-alias-bg-overlay); border: 1px solid var(--dsw-alias-border-l2); box-shadow: var(--bx-shadow); font-size: 12.5px; max-width: 80vw; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.bx-drawer { position: absolute; top: 0; right: 0; bottom: 0; z-index: 95; width: min(440px, 92vw); display: flex; flex-direction: column; background: var(--dsw-alias-bg-overlay); border-left: 1px solid var(--dsw-alias-border-l2); box-shadow: var(--bx-shadow); }',
      '.bx-drawer-head { flex: none; display: flex; align-items: center; gap: 8px; padding: 11px 13px; border-bottom: 1px solid var(--dsw-alias-border-l1); }',
      '.bx-drawer-body { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 12px 14px; }',
      '.bx-tpl { display: grid; gap: 8px; padding: 12px; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); }',
      '.bx-tpl-top { display: flex; align-items: center; gap: 8px; }',
      '.bx-tpl-name { font-size: 13.5px; font-weight: 700; }',
      '.bx-faces { display: flex; align-items: center; }',
      '.bx-faces .bx-avatar { margin-right: -7px; box-shadow: 0 0 0 2px var(--dsw-alias-bg-base); }',
      '.bx-faces .bx-avatar:last-child { margin-right: 0; }',
      '.bx-spin { width: 14px; height: 14px; border-radius: 50%; border: 2px solid var(--dsw-alias-border-l2); border-top-color: var(--dsw-alias-brand-primary); animation: bx-spin .8s linear infinite; }',
      '@keyframes bx-spin { to { transform: rotate(360deg); } }',
      '.bx-only-narrow { display: inline-flex; }',
      '.bx-mono { font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 11.5px; }',
      '.bx-sep { height: 1px; background: var(--dsw-alias-border-l1); }',
      '.bx-rowgap { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }',
      '@media (max-width: 960px) { .bx-board { grid-template-columns: 1fr; } }',
      '@media (max-width: 820px) { .bx-side { position: absolute; inset: 0 auto 0 62px; z-index: 40; box-shadow: var(--bx-shadow); } .bx-side.is-hidden { display: none; } }',
      '@media (max-width: 720px) { .bx-rail { width: 56px; } .bx-railbtn { width: 46px; } .bx-raillabel { display: none; } .bx-side { left: 56px; } }',
    ].join('\n')

    /** Translate a key, filling {placeholders}. */
    function makeT(dictionary, fallback) {
      return (key, vars) => {
        const raw = dictionary[key] ?? fallback[key] ?? key
        return String(raw).replace(/\{(\w+)\}/g, (match, name) => (vars && vars[name] !== undefined && vars[name] !== null ? String(vars[name]) : match))
      }
    }

    /** Join class names, dropping falsy ones. */
    function cx(...values) {
      return values.filter(Boolean).join(' ')
    }

    /** A number with locale separators. */
    function formatN(value) {
      return new Intl.NumberFormat().format(Number(value) || 0)
    }

    /** Compact tokens: 1.2k, 3.4M. */
    function formatTokens(value) {
      const n = Number(value) || 0
      if (n >= 1e9) return (n / 1e9).toFixed(1) + 'B'
      if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M'
      if (n >= 1e3) return (n / 1e3).toFixed(1) + 'k'
      return String(n)
    }

    /** How long ago, in words. */
    function ago(at, t, now = Date.now()) {
      if (!at) return ''
      const diff = Math.max(0, now - at)
      if (diff < 60_000) return t('justNow')
      if (diff < 3_600_000) return t('minutesAgo', { n: Math.floor(diff / 60_000) })
      if (diff < 86_400_000) return t('hoursAgo', { n: Math.floor(diff / 3_600_000) })
      return t('daysAgo', { n: Math.floor(diff / 86_400_000) })
    }

    /** A short date and time. */
    function dateTime(at, lang) {
      if (!at) return ''
      try {
        return new Intl.DateTimeFormat(lang === 'zh' ? 'zh-CN' : 'en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(at))
      } catch {
        return new Date(at).toLocaleString()
      }
    }

    /** A time only. */
    function clockTime(at, lang) {
      if (!at) return ''
      try {
        return new Intl.DateTimeFormat(lang === 'zh' ? 'zh-CN' : 'en-US', { hour: '2-digit', minute: '2-digit' }).format(new Date(at))
      } catch {
        return new Date(at).toLocaleTimeString()
      }
    }

    /** The first characters of a name, with no pinyin machinery in the browser. */
    function lettersOf(name) {
      const value = String(name ?? '').trim()
      if (value === '') return '?'
      const chars = [...value]
      if (/[\u4e00-\u9fff]/.test(chars[0])) return chars.slice(0, 2).join('')
      const words = value.split(/[\s_-]+/).filter(Boolean)
      if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase()
      return chars.slice(0, 2).join('').toUpperCase()
    }

    /** A one-line excerpt. */
    function excerpt(value, max = 100) {
      const text = String(value ?? '').replace(/\s+/g, ' ').trim()
      return text.length > max ? text.slice(0, max - 1) + '…' : text
    }

    /** The label of a task status. */
    function statusKey(status) {
      const map = { queued: 'taskStatusQueued', working: 'taskStatusWorking', 'needs-you': 'taskStatusNeedsYou', blocked: 'taskStatusBlocked', done: 'taskStatusDone', failed: 'taskStatusFailed', stopped: 'taskStatusStopped' }
      return map[status] ?? 'taskStatusQueued'
    }

    /** The chip class of a task status. */
    function statusTone(status) {
      if (status === 'done') return 'bx-chip-ok'
      if (status === 'failed') return 'bx-chip-err'
      if (status === 'working' || status === 'queued' || status === 'needs-you') return 'bx-chip-warn'
      return ''
    }

    /** The value of a model option. */
    function modelValue(model) {
      if (!model || !model.provider || !model.model) return ''
      return [model.provider, model.model, model.reasoningEffort || ''].join('\u0000')
    }

    /** Parse a model option value. */
    function parseModel(value) {
      if (!value) return null
      const parts = String(value).split('\u0000')
      if (parts.length < 2 || !parts[0] || !parts[1]) return null
      return { provider: parts[0], model: parts[1], ...(parts[2] ? { reasoningEffort: parts[2] } : {}) }
    }

    /** The model options of a catalog, flattened for a select. */
    function modelOptions(catalog) {
      const out = []
      for (const group of catalog?.groups ?? []) {
        for (const model of group.models ?? []) {
          out.push({ value: modelValue({ provider: group.id, model: model.id }), label: group.name + ' · ' + (model.name || model.id) })
          const efforts = model.reasoning?.efforts ?? model.reasoningEfforts ?? []
          for (const effort of efforts) {
            out.push({ value: modelValue({ provider: group.id, model: model.id, reasoningEffort: effort.id }), label: group.name + ' · ' + (model.name || model.id) + ' · ' + (effort.name || effort.id) })
          }
        }
      }
      return out
    }

    /** A tiny stroke icon. */
    const ICONS = {
      chat: 'M4 5.5h16v10H8.5L4 19z',
      teams: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zm8 0a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3 2.4-5 5-5s5 2 5 5M13 20c0-2.4 1.7-4.2 3.8-4.8',
      board: 'M4 5h5v14H4zM10.5 5h3v9h-3zM15 5h5v6h-5z',
      tasks: 'M5 6h14M5 12h14M5 18h9M3 6l1 1 2-2M3 12l1 1 2-2M3 18l1 1 2-2',
      memory: 'M12 4a4 4 0 0 1 4 4v1a4 4 0 0 1 0 8v1a4 4 0 1 1-8 0v-1a4 4 0 0 1 0-8V8a4 4 0 0 1 4-4z',
      chart: 'M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-7',
      clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2',
      settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12a7 7 0 0 0-.1-1l2-1.5-2-3.4-2.3 1a7 7 0 0 0-1.7-1L14.5 3h-4L10 5.6a7 7 0 0 0-1.7 1L6 5.6l-2 3.4L6.1 11a7 7 0 0 0 0 2L4 14.5l2 3.4 2.3-1a7 7 0 0 0 1.7 1L10.5 21h4l.5-2.6a7 7 0 0 0 1.7-1l2.3 1 2-3.4-2.1-1.5c.1-.3.1-.7.1-1z',
      plus: 'M12 5v14M5 12h14',
      search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
      send: 'M4 12l16-8-5 16-3-7z',
      close: 'M6 6l12 12M18 6L6 18',
      reply: 'M9 7L4 12l5 5M4 12h9a7 7 0 0 1 7 7',
      external: 'M14 4h6v6M20 4l-9 9M19 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1h5',
      play: 'M7 5l12 7-12 7z',
      stop: 'M6 6h12v12H6z',
      retry: 'M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5',
      trash: 'M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13',
      edit: 'M4 20h4L20 8l-4-4L4 16zM14 6l4 4',
      chevron: 'M9 6l6 6-6 6',
      check: 'M5 12l5 5 9-10',
      bot: 'M9 3v3M15 3v3M5 6h14a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM8 11h.01M16 11h.01M8 15c1.2 1 2.4 1.5 4 1.5s2.8-.5 4-1.5',
      folder: 'M3 6a1 1 0 0 1 1-1h5l2 2h8a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z',
      spark: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z',
      users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 4.5a3.5 3.5 0 0 1 0 6.8M17 14.2c2.4.5 4 2.6 4 5.1',
    }

    function Icon({ name, size = 16 }) {
      return h('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true', focusable: 'false',
      }, h('path', { d: ICONS[name] ?? ICONS.spark }))
    }

    function Btn({ kind = 'default', size = 'md', icon, children, className, ...rest }) {
      return h('button', {
        type: 'button',
        ...rest,
        className: cx('bx-btn', kind !== 'default' && 'bx-btn-' + kind, size === 'sm' && 'bx-btn-sm', !children && icon && 'bx-btn-icon', className),
      }, icon ? h(Icon, { name: icon, size: size === 'sm' ? 13 : 15 }) : null, children)
    }

    function Chip({ tone = '', children }) {
      return h('span', { className: cx('bx-chip', tone) }, children)
    }

    function Avatar({ bot, size = 30, busy = false }) {
      const avatar = bot?.avatar || {}
      const animal = avatar.kind === 'animal' ? ANIMAL_BY_ID[avatar.animal] : null
      const color = avatar.color || animal?.bg || '#7c5cff'
      const text = avatar.kind === 'emoji' ? avatar.text : (avatar.text || lettersOf(bot?.name))
      return h('span', {
        className: cx('bx-avatar', busy && 'is-busy', animal && 'is-animal'),
        style: { width: size + 'px', height: size + 'px', fontSize: Math.max(10, Math.round(size * 0.36)) + 'px', background: color },
        title: bot?.name || '',
        'aria-hidden': 'true',
      }, animal
        ? h('svg', { viewBox: '0 0 64 64', role: 'presentation', focusable: 'false' }, ...animal.render())
        : text)
    }

    function Spinner() {
      return h('span', { className: 'bx-spin', 'aria-hidden': 'true' })
    }

    function Field({ label, hint, children }) {
      // A group, not a <label>: several fields hold a grid of buttons, and a
      // label wrapping buttons steals their activation.
      return h('div', { className: 'bx-field', role: 'group', 'aria-label': label || undefined },
        label ? h('span', { className: 'bx-label' }, label) : null,
        children,
        hint ? h('span', { className: 'bx-hint' }, hint) : null,
      )
    }

    function Empty({ icon = 'spark', title, hint, action }) {
      return h('div', { className: 'bx-empty' },
        h('span', { className: 'bx-empty-icon' }, h(Icon, { name: icon, size: 30 })),
        h('span', { className: 'bx-empty-title' }, title),
        hint ? h('span', { className: 'bx-empty-hint' }, hint) : null,
        action || null,
      )
    }

    function Modal({ title, onClose, children, footer, wide = false }) {
      return h('div', { className: 'bx-backdrop', onMouseDown: event => { if (event.target === event.currentTarget) onClose() } },
        h('div', { className: cx('bx-modal', wide && 'is-wide'), role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
          h('div', { className: 'bx-modal-head' },
            h('h3', { className: 'bx-modal-title' }, title),
            h('button', { type: 'button', className: 'bx-btn bx-btn-ghost bx-btn-icon', onClick: onClose, 'aria-label': 'close' }, h(Icon, { name: 'close', size: 15 })),
          ),
          h('div', { className: 'bx-modal-body' }, children),
          footer ? h('div', { className: 'bx-modal-foot' }, footer) : null,
        ),
      )
    }

    const PALETTE = ['#7c5cff', '#2f80ed', '#00a3a3', '#27ae60', '#f2994a', '#eb5757', '#d6409f', '#9b51e0', '#56ccf2', '#f2c94c']

    // --- little animal portraits -------------------------------------------------
    //
    // Drawn rather than shipped as images: one 64×64 SVG per animal, flat pastel
    // colours, big eyes and a small smile, so every avatar stays crisp at 20px or
    // 200px and follows the theme's own background. The ids and tile colours are
    // mirrored in lib/store.js, which is what the Host stores.

    /** Two dark eyes with one highlight each. */
    function eyes(cx1, cx2, cy, r = 3) {
      return [
        h('ellipse', { cx: cx1, cy, rx: r, ry: r * 1.24, fill: '#2f2b3a' }),
        h('circle', { cx: cx1 - r * 0.3, cy: cy - r * 0.45, r: Math.max(0.8, r * 0.32), fill: '#ffffff' }),
        h('ellipse', { cx: cx2, cy, rx: r, ry: r * 1.24, fill: '#2f2b3a' }),
        h('circle', { cx: cx2 - r * 0.3, cy: cy - r * 0.45, r: Math.max(0.8, r * 0.32), fill: '#ffffff' }),
      ]
    }

    /** Two soft pink cheeks. */
    function blush(y = 36) {
      return [
        h('ellipse', { cx: 18, cy: y, rx: 4.2, ry: 2.4, fill: '#f3a9b8', opacity: 0.55 }),
        h('ellipse', { cx: 46, cy: y, rx: 4.2, ry: 2.4, fill: '#f3a9b8', opacity: 0.55 }),
      ]
    }

    /** A small closed smile. */
    function smile(y = 38, width = 5) {
      return h('path', {
        d: 'M' + (32 - width) + ' ' + y + 'q' + width + ' ' + (width * 0.74) + ' ' + (width * 2) + ' 0',
        fill: 'none', stroke: '#3b3546', strokeWidth: 1.5, strokeLinecap: 'round',
      })
    }

    /** A muzzle patch. */
    function muzzle(fill) {
      return h('ellipse', { cx: 32, cy: 39, rx: 10.5, ry: 8, fill })
    }

    /** The animal portraits. */
    const ANIMALS = [
      {
        id: 'octopus', bg: '#e6e1ff',
        name: { en: 'Octopus', zh: '章鱼' },
        render: () => [
          h('circle', { cx: 20, cy: 43, r: 5, fill: '#a796ea' }),
          h('circle', { cx: 45, cy: 42, r: 4.6, fill: '#b9a7f2' }),
          h('circle', { cx: 28, cy: 47, r: 5, fill: '#b9a7f2' }),
          h('circle', { cx: 37, cy: 47, r: 5, fill: '#a796ea' }),
          h('ellipse', { cx: 32, cy: 30, rx: 17, ry: 15.5, fill: '#b9a7f2' }),
          h('ellipse', { cx: 24, cy: 20, rx: 5, ry: 3, fill: '#ffffff', opacity: 0.22 }),
          ...eyes(25, 39, 29, 3.1),
          ...blush(35),
          smile(37.5, 5),
        ],
      },
      {
        id: 'cat', bg: '#dce9ff',
        name: { en: 'Cat', zh: '小猫' },
        render: () => [
          h('path', { d: 'M17 25 L19 10 L31 18 Z', fill: '#c7d8f2', stroke: '#c7d8f2', strokeWidth: 2, strokeLinejoin: 'round' }),
          h('path', { d: 'M47 25 L45 10 L33 18 Z', fill: '#c7d8f2', stroke: '#c7d8f2', strokeWidth: 2, strokeLinejoin: 'round' }),
          h('path', { d: 'M20 21 L21.5 14 L27 18 Z', fill: '#f5b9c8' }),
          h('path', { d: 'M44 21 L42.5 14 L37 18 Z', fill: '#f5b9c8' }),
          h('circle', { cx: 32, cy: 33, r: 17, fill: '#fff8ec' }),
          h('path', { d: 'M13 31 L21 32 M13 36 L21 35', stroke: '#d9c6b0', strokeWidth: 1.1, strokeLinecap: 'round' }),
          h('path', { d: 'M51 31 L43 32 M51 36 L43 35', stroke: '#d9c6b0', strokeWidth: 1.1, strokeLinecap: 'round' }),
          ...eyes(25, 39, 30, 3.1),
          h('path', { d: 'M30 35h4l-2 2.5z', fill: '#e88fa2' }),
          ...blush(36),
          smile(39, 4.4),
        ],
      },
      {
        id: 'fox', bg: '#ffe8d6',
        name: { en: 'Fox', zh: '狐狸' },
        render: () => [
          h('path', { d: 'M15 24 L18 9 L31 18 Z', fill: '#e9834b', stroke: '#e9834b', strokeWidth: 2, strokeLinejoin: 'round' }),
          h('path', { d: 'M49 24 L46 9 L33 18 Z', fill: '#e9834b', stroke: '#e9834b', strokeWidth: 2, strokeLinejoin: 'round' }),
          h('path', { d: 'M18 20 L19 13 L26 18 Z', fill: '#f7c4a3' }),
          h('path', { d: 'M46 20 L45 13 L38 18 Z', fill: '#f7c4a3' }),
          h('circle', { cx: 32, cy: 33, r: 17, fill: '#f6a765' }),
          h('ellipse', { cx: 32, cy: 40, rx: 11, ry: 8, fill: '#fff4e4' }),
          ...eyes(25, 39, 30, 3),
          h('path', { d: 'M30 35h4l-2 2.5z', fill: '#4b3a2f' }),
          ...blush(37),
          smile(41, 4.2),
        ],
      },
      {
        id: 'panda', bg: '#e8f3ea',
        name: { en: 'Panda', zh: '熊猫' },
        render: () => [
          h('circle', { cx: 18, cy: 15, r: 7, fill: '#3d3a44' }),
          h('circle', { cx: 46, cy: 15, r: 7, fill: '#3d3a44' }),
          h('circle', { cx: 32, cy: 33, r: 17.5, fill: '#fdfbf7' }),
          h('ellipse', { cx: 24.5, cy: 30, rx: 5.6, ry: 6.6, fill: '#3d3a44', transform: 'rotate(-14 24.5 30)' }),
          h('ellipse', { cx: 39.5, cy: 30, rx: 5.6, ry: 6.6, fill: '#3d3a44', transform: 'rotate(14 39.5 30)' }),
          h('circle', { cx: 24.5, cy: 30, r: 1.9, fill: '#ffffff' }),
          h('circle', { cx: 39.5, cy: 30, r: 1.9, fill: '#ffffff' }),
          h('ellipse', { cx: 32, cy: 36.5, rx: 4.2, ry: 3, fill: '#3d3a44' }),
          ...blush(37),
          smile(41, 4.2),
        ],
      },
      {
        id: 'bunny', bg: '#ffe9f0',
        name: { en: 'Bunny', zh: '兔子' },
        render: () => [
          h('ellipse', { cx: 23, cy: 13, rx: 4.6, ry: 12, fill: '#fffaf6' }),
          h('ellipse', { cx: 23, cy: 14, rx: 2.4, ry: 8.5, fill: '#f5b9c8' }),
          h('ellipse', { cx: 41, cy: 13, rx: 4.6, ry: 12, fill: '#fffaf6' }),
          h('ellipse', { cx: 41, cy: 14, rx: 2.4, ry: 8.5, fill: '#f5b9c8' }),
          h('circle', { cx: 32, cy: 34, r: 16.5, fill: '#fffaf6' }),
          ...eyes(25.5, 38.5, 31, 3),
          h('path', { d: 'M30 36h4l-2 2.4z', fill: '#e88fa2' }),
          ...blush(37),
          smile(40, 4.2),
        ],
      },
      {
        id: 'bear', bg: '#f7ead9',
        name: { en: 'Bear', zh: '小熊' },
        render: () => [
          h('circle', { cx: 17, cy: 16, r: 7, fill: '#b3855f' }),
          h('circle', { cx: 47, cy: 16, r: 7, fill: '#b3855f' }),
          h('circle', { cx: 32, cy: 33, r: 17.5, fill: '#c99a74' }),
          muzzle('#f2ddc3'),
          ...eyes(25, 39, 30, 3),
          h('ellipse', { cx: 32, cy: 35, rx: 3.6, ry: 3, fill: '#4b3a2f' }),
          ...blush(38),
          smile(42, 4.2),
        ],
      },
      {
        id: 'frog', bg: '#e6f7e0',
        name: { en: 'Frog', zh: '青蛙' },
        render: () => [
          h('circle', { cx: 22, cy: 23, r: 7, fill: '#9fd8a4' }),
          h('circle', { cx: 42, cy: 23, r: 7, fill: '#9fd8a4' }),
          h('ellipse', { cx: 32, cy: 35, rx: 19, ry: 14.5, fill: '#9fd8a4' }),
          h('circle', { cx: 22, cy: 23, r: 5.2, fill: '#ffffff' }),
          h('circle', { cx: 42, cy: 23, r: 5.2, fill: '#ffffff' }),
          h('circle', { cx: 22.6, cy: 23.4, r: 2.2, fill: '#2f2b3a' }),
          h('circle', { cx: 41.4, cy: 23.4, r: 2.2, fill: '#2f2b3a' }),
          h('circle', { cx: 21.8, cy: 22.4, r: 0.7, fill: '#ffffff' }),
          h('circle', { cx: 40.6, cy: 22.4, r: 0.7, fill: '#ffffff' }),
          h('path', { d: 'M22 38q10 9 20 0', fill: 'none', stroke: '#3f6b45', strokeWidth: 1.6, strokeLinecap: 'round' }),
          ...blush(39),
        ],
      },
      {
        id: 'owl', bg: '#f1e6d6',
        name: { en: 'Owl', zh: '猫头鹰' },
        render: () => [
          h('path', { d: 'M16 14 L20 23 L12 22 Z', fill: '#b98a5f' }),
          h('path', { d: 'M48 14 L44 23 L52 22 Z', fill: '#b98a5f' }),
          h('circle', { cx: 32, cy: 34, r: 18, fill: '#c79c74' }),
          h('ellipse', { cx: 32, cy: 44, rx: 12, ry: 8, fill: '#efe0c9' }),
          h('circle', { cx: 24, cy: 28, r: 7.4, fill: '#fffaf0' }),
          h('circle', { cx: 40, cy: 28, r: 7.4, fill: '#fffaf0' }),
          h('circle', { cx: 24.5, cy: 28.2, r: 3.4, fill: '#4b3a2f' }),
          h('circle', { cx: 39.5, cy: 28.2, r: 3.4, fill: '#4b3a2f' }),
          h('circle', { cx: 23.5, cy: 27, r: 1.1, fill: '#ffffff' }),
          h('circle', { cx: 38.5, cy: 27, r: 1.1, fill: '#ffffff' }),
          h('path', { d: 'M32 32 L36.5 36.5 L32 40 L27.5 36.5 Z', fill: '#f0a35e' }),
        ],
      },
      {
        id: 'penguin', bg: '#dff0ff',
        name: { en: 'Penguin', zh: '企鹅' },
        render: () => [
          h('circle', { cx: 32, cy: 33, r: 18, fill: '#404a5f' }),
          h('ellipse', { cx: 32, cy: 35, rx: 13, ry: 12.5, fill: '#fffdf7' }),
          h('ellipse', { cx: 12.5, cy: 38, rx: 4.5, ry: 9, fill: '#404a5f' }),
          h('ellipse', { cx: 51.5, cy: 38, rx: 4.5, ry: 9, fill: '#404a5f' }),
          ...eyes(27, 37, 31, 2.9),
          h('path', { d: 'M32 34 L37 38.5 L32 42 L27 38.5 Z', fill: '#f0a35e' }),
          ...blush(38),
        ],
      },
      {
        id: 'koala', bg: '#e9eef5',
        name: { en: 'Koala', zh: '考拉' },
        render: () => [
          h('circle', { cx: 14, cy: 28, r: 9.5, fill: '#cfd8e1' }),
          h('circle', { cx: 50, cy: 28, r: 9.5, fill: '#cfd8e1' }),
          h('circle', { cx: 14, cy: 28, r: 5.5, fill: '#e6ebf1' }),
          h('circle', { cx: 50, cy: 28, r: 5.5, fill: '#e6ebf1' }),
          h('circle', { cx: 32, cy: 33, r: 16.5, fill: '#b8c2cf' }),
          ...eyes(25, 39, 29, 2.9),
          h('ellipse', { cx: 32, cy: 36.5, rx: 6, ry: 4.8, fill: '#6f7785' }),
          smile(44, 3.6),
        ],
      },
      {
        id: 'dog', bg: '#f8e9d8',
        name: { en: 'Dog', zh: '小狗' },
        render: () => [
          h('ellipse', { cx: 14, cy: 31, rx: 7, ry: 12, fill: '#c39a72', transform: 'rotate(-16 14 31)' }),
          h('ellipse', { cx: 50, cy: 31, rx: 7, ry: 12, fill: '#c39a72', transform: 'rotate(16 50 31)' }),
          h('circle', { cx: 32, cy: 33, r: 17, fill: '#e6c49b' }),
          h('ellipse', { cx: 32, cy: 39.5, rx: 10.5, ry: 8, fill: '#f7e7d4' }),
          ...eyes(25, 39, 30, 3),
          h('ellipse', { cx: 32, cy: 36.5, rx: 3.4, ry: 2.7, fill: '#4b3a2f' }),
          h('path', { d: 'M28 42q4 4 8 0', fill: 'none', stroke: '#3b3546', strokeWidth: 1.5, strokeLinecap: 'round' }),
          h('ellipse', { cx: 32, cy: 45.5, rx: 2.6, ry: 2.2, fill: '#ef8fa3' }),
          ...blush(38),
        ],
      },
      {
        id: 'hamster', bg: '#fff1d8',
        name: { en: 'Hamster', zh: '仓鼠' },
        render: () => [
          h('circle', { cx: 20, cy: 18, r: 5.5, fill: '#e6b878' }),
          h('circle', { cx: 44, cy: 18, r: 5.5, fill: '#e6b878' }),
          h('circle', { cx: 32, cy: 33, r: 17, fill: '#f2cd8a' }),
          h('ellipse', { cx: 32, cy: 39, rx: 10, ry: 7.5, fill: '#fff6e3' }),
          ...eyes(25, 39, 30, 2.9),
          h('path', { d: 'M30 36h4l-2 2.4z', fill: '#d98a95' }),
          ...blush(38),
          smile(42, 4),
        ],
      },
      {
        id: 'chick', bg: '#fff4c9',
        name: { en: 'Chick', zh: '小鸡' },
        render: () => [
          h('path', { d: 'M29 13 L30 7 M32 12 L32 6 M35 13 L34 7', stroke: '#e6b45a', strokeWidth: 1.8, strokeLinecap: 'round' }),
          h('circle', { cx: 32, cy: 34, r: 17, fill: '#ffd964' }),
          ...eyes(25, 39, 30, 3),
          h('path', { d: 'M29 36h6l-3 4z', fill: '#f0a35e' }),
          ...blush(37),
        ],
      },
      {
        id: 'pig', bg: '#ffe7ef',
        name: { en: 'Pig', zh: '小猪' },
        render: () => [
          h('path', { d: 'M17 22 L20 11 L31 18 Z', fill: '#eb9aae' }),
          h('path', { d: 'M47 22 L44 11 L33 18 Z', fill: '#eb9aae' }),
          h('circle', { cx: 32, cy: 33, r: 17, fill: '#f6b6c4' }),
          ...eyes(25, 39, 29, 2.9),
          h('ellipse', { cx: 32, cy: 38, rx: 8, ry: 6, fill: '#f8c9d4' }),
          h('ellipse', { cx: 29, cy: 38, rx: 1.2, ry: 1.8, fill: '#d97e95' }),
          h('ellipse', { cx: 35, cy: 38, rx: 1.2, ry: 1.8, fill: '#d97e95' }),
          ...blush(36),
        ],
      },
      {
        id: 'deer', bg: '#eaf4e6',
        name: { en: 'Deer', zh: '小鹿' },
        render: () => [
          h('path', { d: 'M26 16 L23 6 M26 16 L19 11 M38 16 L41 6 M38 16 L45 11', stroke: '#a97a52', strokeWidth: 2.2, strokeLinecap: 'round', fill: 'none' }),
          h('ellipse', { cx: 16, cy: 28, rx: 6, ry: 9, fill: '#c79a6c', transform: 'rotate(-24 16 28)' }),
          h('ellipse', { cx: 48, cy: 28, rx: 6, ry: 9, fill: '#c79a6c', transform: 'rotate(24 48 28)' }),
          h('circle', { cx: 32, cy: 33, r: 16.5, fill: '#d8a87c' }),
          h('ellipse', { cx: 32, cy: 40, rx: 10, ry: 7.5, fill: '#f8ecdd' }),
          ...eyes(25, 39, 30, 2.9),
          h('ellipse', { cx: 32, cy: 37, rx: 3.2, ry: 2.6, fill: '#4b3a2f' }),
          ...blush(38),
          smile(43, 4),
        ],
      },
      {
        id: 'raccoon', bg: '#eef0f4',
        name: { en: 'Raccoon', zh: '浣熊' },
        render: () => [
          h('path', { d: 'M17 22 L20 11 L31 18 Z', fill: '#8f96a3' }),
          h('path', { d: 'M47 22 L44 11 L33 18 Z', fill: '#8f96a3' }),
          h('circle', { cx: 32, cy: 33, r: 17, fill: '#b9bec9' }),
          h('path', { d: 'M14 29 Q18 24 24 27 Q28 29 32 28 Q36 29 40 27 Q46 24 50 29 Q48 36 40 37 Q36 34 32 35 Q28 34 24 37 Q16 36 14 29 Z', fill: '#5b6270' }),
          h('circle', { cx: 24.5, cy: 30.5, r: 2.2, fill: '#ffffff' }),
          h('circle', { cx: 39.5, cy: 30.5, r: 2.2, fill: '#ffffff' }),
          h('circle', { cx: 24.5, cy: 30.7, r: 1, fill: '#2f2b3a' }),
          h('circle', { cx: 39.5, cy: 30.7, r: 1, fill: '#2f2b3a' }),
          h('ellipse', { cx: 32, cy: 39, rx: 8, ry: 6, fill: '#eef0f3' }),
          h('ellipse', { cx: 32, cy: 36.5, rx: 2.8, ry: 2.3, fill: '#3d3a44' }),
          smile(43, 3.6),
        ],
      },
    ]

    const ANIMAL_BY_ID = Object.fromEntries(ANIMALS.map(animal => [animal.id, animal]))

    /** Tile colours the avatar picker offers: the portrait backgrounds, plus two neutrals. */
    const TILE_COLORS = [...new Set([...ANIMALS.map(animal => animal.bg), '#f3f4f6', '#ffe2e2'])]

    /** The animal list, localised for a picker. */
    function animalName(animal, lang) {
      return localized(animal.name, lang)
    }


    /** A link target that is safe to render: http(s), mailto or a relative path. */
    function safeHref(value) {
      const url = String(value || '').trim()
      return /^(https?:|mailto:|\/|\.\/)/i.test(url) ? url : '#'
    }

    /** Bold, inline code and links inside one prose block. */
    function inlineText(text) {
      const chunks = String(text ?? '').split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g)
      return chunks.map((chunk, index) => {
        if (/^\*\*[^*]+\*\*$/.test(chunk)) return h('strong', { key: index }, chunk.slice(2, -2))
        if (/^`[^`]+`$/.test(chunk)) return h('code', { key: index, className: 'bx-inline-code' }, chunk.slice(1, -1))
        const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(chunk)
        if (link) return h('a', { key: index, href: safeHref(link[2]), target: '_blank', rel: 'noreferrer' }, link[1])
        return chunk
      })
    }

    /** Split fenced code from prose, then decorate the prose. */
    function RichText({ text }) {
      const parts = String(text ?? '').split('```')
      return h(React.Fragment, null, parts.map((part, index) => {
        if (index % 2 === 1) return h('pre', { key: index, className: 'bx-code' }, part.replace(/^[\w-]*\n/, ''))
        return h('div', { key: index, className: 'bx-text' }, inlineText(part))
      }))
    }

    /** The activity of the current turn, ticking once a second while it runs. */
    function LiveBar({ turn, t }) {
      const [, setTick] = useState(0)
      useEffect(() => {
        const timer = setInterval(() => setTick(value => value + 1), 1000)
        return () => clearInterval(timer)
      }, [])
      if (!turn) return null
      const seconds = Math.max(0, Math.round((Date.now() - (turn.since || Date.now())) / 1000))
      const label = turn.activity || t('working')
      return h('div', { className: 'bx-livebar', role: 'status' },
        h('span', { className: 'bx-live-dot' }),
        h('span', null, label),
        h('span', { className: 'bx-mono' }, '· ' + seconds + 's'),
      )
    }

    /** One message, optionally a reply shown under its root. */
    function MessageRow({ message, botsById, bot, byId, t, lang, live, onReply, onOpenThread, replyCount, busy }) {
      const sender = botsById[message.senderBotId] || bot
      const quoted = message.replyTo ? byId[message.replyTo] : null
      if (message.from === 'system' || message.kind === 'system') {
        return h('div', { className: 'bx-system' }, message.text)
      }
      if (message.kind === 'handoff') {
        return h('div', { className: 'bx-whisper', title: message.text }, h(Icon, { name: 'users', size: 12 }), h('span', { className: 'bx-bot-sub' }, excerpt(message.text, 150)))
      }
      const mine = message.from === 'user'
      const failed = message.status === 'failed'
      return h('div', { className: cx('bx-msg', mine && 'is-user') },
        mine ? null : h(Avatar, { bot: sender, size: 26, busy: Boolean(live) }),
        h('div', { className: 'bx-msg-main' },
          h('div', { className: 'bx-msg-meta' },
            h('span', { className: 'bx-msg-name' }, mine ? t('you') : (sender?.name || '?')),
            message.kind === 'report' ? h(Chip, { tone: 'bx-chip-brand' }, t('reportChip')) : null,
            message.status === 'queued' ? h(Chip, null, t('queuedMsg')) : null,
            failed ? h(Chip, { tone: 'bx-chip-err' }, t('failedMsg')) : null,
            h('span', null, clockTime(message.at, lang)),
            replyCount > 0 ? h('button', { type: 'button', className: 'bx-threadlink', onClick: () => onOpenThread(message.id) }, t('replies', { n: replyCount })) : null,
            h('span', { className: 'bx-msg-tools' },
              h('button', { type: 'button', className: 'bx-btn bx-btn-ghost bx-btn-sm', onClick: () => onReply(message), title: t('reply'), 'aria-label': t('reply') }, h(Icon, { name: 'reply', size: 12 })),
            ),
          ),
          h('div', { className: cx('bx-bubble', message.kind === 'report' && 'is-report', failed && 'is-failed') },
            quoted ? h('div', { className: 'bx-quote' },
              h('span', { className: 'bx-quote-who' }, quoted.from === 'user' ? t('you') : (botsById[quoted.senderBotId]?.name || bot?.name || '?')),
              h('span', null, excerpt(quoted.text, 160)),
            ) : null,
            h(RichText, { text: message.text }),
            failed && message.error ? h('div', { className: 'bx-error' }, message.error) : null,
          ),
        ),
      )
    }

    /** The chat column: roots with their quoted replies, the live bar and the composer. */
    function ChatPane({ bot, botsById, messages, t, lang, live, tasks, busy, onSend, onReply, onOpenThread, threadId }) {
      const [draft, setDraft] = useState('')
      const [replyTo, setReplyTo] = useState(null)
      const scrollRef = useRef(null)
      const bottomRef = useRef(true)
      const areaRef = useRef(null)
      const byId = useMemo(() => {
        const map = {}
        for (const message of messages) map[message.id] = message
        return map
      }, [messages])
      const { roots, replies } = useMemo(() => {
        const rootList = []
        const byThread = new Map()
        for (const message of messages) {
          if (message.threadId) {
            const list = byThread.get(message.threadId) ?? []
            list.push(message)
            byThread.set(message.threadId, list)
          } else {
            rootList.push(message)
          }
        }
        return { roots: rootList, replies: byThread }
      }, [messages])
      const turn = useMemo(() => {
        // A hand-off runs in another session: show that bot working here, where
        // the request was made, not only on its own Tasks tab.
        const active = (tasks || []).find(task => task.requester?.botId === bot?.id && (task.status === 'working' || task.status === 'queued'))
        const entries = Object.values(live || {})
        if (active) {
          const running = entries.find(entry => entry.taskId === active.id && entry.status === 'working')
          const who = botsById[active.botId]?.name || '?'
          if (running) return { ...running, activity: who + ' · ' + (running.activity || t('working')) }
          if (active.status === 'queued') return { botId: bot?.id, status: 'working', activity: who + ' · ' + t('taskStatusQueued'), since: active.createdAt }
        }
        return entries.find(entry => entry.botId === bot?.id && entry.status === 'working')
      }, [live, tasks, botsById, bot?.id, t])

      const scrollToEnd = useCallback(() => {
        const element = scrollRef.current
        if (element) element.scrollTop = element.scrollHeight
      }, [])

      useEffect(() => { if (bottomRef.current) scrollToEnd() }, [messages.length, scrollToEnd])
      useEffect(() => { setReplyTo(null); setDraft('') }, [bot?.id])
      useEffect(() => { if (replyTo && !byId[replyTo.id]) setReplyTo(null) }, [byId, replyTo])

      const grow = () => {
        const element = areaRef.current
        if (!element) return
        element.style.height = 'auto'
        element.style.height = Math.min(180, element.scrollHeight) + 'px'
      }

      const submit = () => {
        const body = draft.trim()
        if (body === '' || busy) return
        onSend(body, { replyTo: replyTo?.id ?? null, threadId: replyTo ? (replyTo.threadId || replyTo.id) : null })
        setDraft('')
        setReplyTo(null)
        if (areaRef.current) areaRef.current.style.height = 'auto'
        bottomRef.current = true
      }

      if (!bot) {
        return h(Empty, { icon: 'bot', title: t('noBots'), hint: t('noBotsHint') })
      }

      return h(React.Fragment, null,
        h('div', {
          className: 'bx-chat',
          ref: scrollRef,
          onScroll: event => {
            const element = event.currentTarget
            bottomRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < 90
          },
        },
          h('div', { className: 'bx-chat-inner' },
            roots.length === 0
              ? h(Empty, { icon: 'chat', title: t('noMessages'), hint: t('noMessagesHint') })
              : roots.map(root => {
                  const thread = replies.get(root.id) ?? []
                  return h(React.Fragment, { key: root.id },
                    h(MessageRow, { message: root, botsById, bot, byId, t, lang, live: false, onReply: setReplyTo, onOpenThread, replyCount: thread.length, busy }),
                    thread.length > 0 ? h('div', { className: 'bx-replies' }, thread.map(reply => h(MessageRow, {
                      key: reply.id, message: reply, botsById, bot, byId, t, lang, live: turn, onReply: setReplyTo, onOpenThread, replyCount: 0, busy,
                    }))) : null,
                  )
                }),
          ),
        ),
        h(LiveBar, { turn, t }),
        h('div', { className: 'bx-composer' },
          h('div', { className: 'bx-composer-inner' },
            h('div', { className: 'bx-composer-box' },
              replyTo ? h('div', { className: 'bx-composer-quote' },
                h(Icon, { name: 'reply', size: 12 }),
                h('span', { className: 'bx-composer-quote-text' }, t('replyingTo') + ': ' + excerpt(replyTo.text, 120)),
                h('button', { type: 'button', className: 'bx-btn bx-btn-ghost bx-btn-sm', onClick: () => setReplyTo(null), 'aria-label': t('cancelReply') }, h(Icon, { name: 'close', size: 12 })),
              ) : null,
              h('textarea', {
                className: 'bx-textarea',
                ref: areaRef,
                rows: 1,
                value: draft,
                placeholder: t('composerPlaceholder', { name: bot.name }),
                onChange: event => { setDraft(event.target.value); grow() },
                onKeyDown: event => {
                  if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); submit() }
                  if (event.key === 'Escape') setReplyTo(null)
                },
              }),
              h('div', { className: 'bx-composer-foot' },
                h('span', { className: 'bx-composer-hint' }, bot.dispatcher ? t('dispatcherHint') : (bot.role || t('optional'))),
                h('button', { type: 'button', className: 'bx-btn bx-btn-primary', disabled: busy || draft.trim() === '', onClick: submit },
                  busy ? h(Spinner) : h(Icon, { name: 'send', size: 14 }),
                  h('span', null, t('send')),
                ),
              ),
            ),
          ),
        ),
      )
    }

    /** A thread on its own, beside the chat. */
    function ThreadDrawer({ bot, botsById, messages, rootId, t, lang, live, busy, onClose, onSend, onReply }) {
      const [draft, setDraft] = useState('')
      const [replyTo, setReplyTo] = useState(null)
      const byId = useMemo(() => { const map = {}; for (const message of messages) map[message.id] = message; return map }, [messages])
      const root = byId[rootId]
      const thread = useMemo(() => messages.filter(message => message.threadId === rootId), [messages, rootId])
      if (!root) return null
      const submit = () => {
        const body = draft.trim()
        if (body === '' || busy) return
        onSend(body, { replyTo: replyTo?.id ?? rootId, threadId: rootId })
        setDraft('')
        setReplyTo(null)
      }
      return h('aside', { className: 'bx-drawer', role: 'dialog', 'aria-label': t('thread') },
        h('div', { className: 'bx-drawer-head' },
          h(Icon, { name: 'chat', size: 15 }),
          h('strong', { style: { flex: '1 1 auto', fontSize: '13px' } }, t('thread')),
          h('button', { type: 'button', className: 'bx-btn bx-btn-ghost bx-btn-icon', onClick: onClose, 'aria-label': t('closeThread') }, h(Icon, { name: 'close', size: 15 })),
        ),
        h('div', { className: 'bx-drawer-body' },
          h('div', { className: 'bx-card' }, h(MessageRow, { message: root, botsById, bot, byId, t, lang, live: false, onReply: setReplyTo, onOpenThread: () => {}, replyCount: thread.length })),
          h('div', { className: 'bx-list', style: { marginTop: '10px' } }, thread.map(reply => h(MessageRow, { key: reply.id, message: reply, botsById, bot, byId, t, lang, live, onReply: setReplyTo, onOpenThread: () => {}, replyCount: 0, busy }))),
          thread.length === 0 ? h('p', { className: 'bx-muted' }, t('noMessages')) : null,
        ),
        h('div', { className: 'bx-composer' },
          h('div', { className: 'bx-composer-inner' }, h('div', { className: 'bx-composer-box' },
            replyTo ? h('div', { className: 'bx-composer-quote' }, t('replyingTo') + ': ' + excerpt(replyTo.text, 90)) : null,
            h('textarea', { className: 'bx-textarea', rows: 2, value: draft, placeholder: t('composerPlaceholder', { name: bot?.name || '' }), onChange: event => setDraft(event.target.value), onKeyDown: event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); submit() } } }),
            h('div', { className: 'bx-composer-foot' },
              h('span', { className: 'bx-composer-hint' }),
              h('button', { type: 'button', className: 'bx-btn bx-btn-primary', disabled: busy || draft.trim() === '', onClick: submit }, h(Icon, { name: 'send', size: 14 }), t('send')),
            ),
          )),
        ),
      )
    }

    /** The fields shared by the profile and the new-bot dialog. */
    function BotFields({ draft, setDraft, t, lang, teams, abilities, catalog, folder }) {
      const set = (key, value) => setDraft(current => ({ ...current, [key]: value }))
      const abilityLabel = ability => (ability.name && typeof ability.name === 'object' ? (ability.name[lang] || ability.name.en) : ability.name)
      const options = modelOptions(catalog)
      return h('div', { className: 'bx-form' },
        h('div', { className: 'bx-form-row' },
          h(Field, { label: t('name'), hint: t('nameHint') }, h('input', { className: 'bx-input', value: draft.name, onChange: event => set('name', event.target.value) })),
          h(Field, { label: t('handle'), hint: t('handleHint') }, h('input', { className: 'bx-input', value: draft.handle, onChange: event => set('handle', event.target.value.toLowerCase()) })),
        ),
        h('div', { className: 'bx-form-row' },
          h(Field, { label: t('role'), hint: t('roleHint') }, h('input', { className: 'bx-input', value: draft.role, onChange: event => set('role', event.target.value) })),
          h(Field, { label: t('team') }, h('select', { className: 'bx-select', value: draft.teamId || '', onChange: event => set('teamId', event.target.value) },
            h('option', { value: '' }, t('noTeam')),
            teams.map(team => h('option', { key: team.id, value: team.id }, team.name)),
          )),
        ),
        h(Field, { label: t('model') }, h('select', { className: 'bx-select', value: modelValue(draft.model), onChange: event => set('model', parseModel(event.target.value)) },
          h('option', { value: '' }, t('defaultModel')),
          options.map(option => h('option', { key: option.value, value: option.value }, option.label)),
        )),
        h(Field, { label: t('persona'), hint: t('personaHint') }, h('textarea', { className: 'bx-textarea bx-input bx-textarea-field', value: draft.persona, onChange: event => set('persona', event.target.value) })),
        h(Field, { label: t('skills'), hint: t('skillsHint') }, h('input', { className: 'bx-input', value: (draft.skills || []).map(skill => skill.name).join(', '), onChange: event => set('skills', event.target.value.split(',').map(name => name.trim()).filter(Boolean).map(name => ({ name, description: '', enabled: true }))) })),
        h(Field, { label: t('abilities') }, h('div', { className: 'bx-grid3' }, abilities.map(ability => h('label', { key: ability.id, className: 'bx-check' },
          h('input', { type: 'checkbox', checked: draft.abilities?.[ability.id] !== false, onChange: event => set('abilities', { ...(draft.abilities || {}), [ability.id]: event.target.checked }) }),
          h('span', null, abilityLabel(ability)),
        )))),
        h(Field, { label: t('folder'), hint: t('folderHint') }, h('input', { className: 'bx-input bx-mono', value: draft.folder || '', placeholder: folder || '', onChange: event => set('folder', event.target.value) })),
        h(Field, { label: t('avatar'), hint: t('avatarHint') },
          h('div', { className: 'bx-animal-grid' }, ANIMALS.map(animal => h('button', {
            key: animal.id, type: 'button', className: 'bx-animal-tile',
            'aria-pressed': draft.avatar?.kind === 'animal' && draft.avatar.animal === animal.id,
            title: animalName(animal, lang),
            onClick: () => set('avatar', { kind: 'animal', animal: animal.id, color: animal.bg }),
          },
            h(Avatar, { bot: { name: draft.name || animal.id, avatar: { kind: 'animal', animal: animal.id, color: animal.bg } }, size: 38 }),
            h('span', { className: 'bx-animal-name' }, animalName(animal, lang)),
          ))),
        ),
        h(Field, { label: t('colour'), hint: t('avatarColourHint') },
          h('div', { className: 'bx-swatches' }, TILE_COLORS.map(color => h('button', {
            key: color, type: 'button', className: 'bx-swatch', style: { background: color }, 'aria-pressed': draft.avatar?.color === color, 'aria-label': color,
            onClick: () => set('avatar', { ...(draft.avatar || { kind: 'animal', animal: 'cat' }), color }),
          }))),
        ),
        h('div', { className: 'bx-rowgap' },
          draft.teamId ? h('label', { className: 'bx-check' }, h('input', { type: 'checkbox', checked: draft.lead === true, onChange: event => set('lead', event.target.checked) }), h('span', null, t('leadToggle'))) : null,
          h('label', { className: 'bx-check' }, h('input', { type: 'checkbox', checked: draft.dispatcher === true, onChange: event => set('dispatcher', event.target.checked) }), h('span', null, t('dispatcherToggle'))),
        ),
        draft.teamId && draft.lead ? h('p', { className: 'bx-hint' }, t('leadHint')) : null,
        draft.dispatcher ? h('p', { className: 'bx-hint' }, t('dispatcherHint')) : null,
      )
    }

    /** Turn a stored bot into an editable draft. */
    function draftOf(bot, folder) {
      return {
        name: bot?.name || '',
        handle: bot?.handle || '',
        role: bot?.role || '',
        teamId: bot?.teamId || '',
        persona: bot?.persona || '',
        skills: bot?.skills || [],
        abilities: bot?.abilities || {},
        model: bot?.model || null,
        folder: bot?.folder || folder || '',
        avatar: bot?.avatar || { kind: 'animal', animal: 'cat', color: ANIMAL_BY_ID.cat.bg },
        dispatcher: bot?.dispatcher === true,
        lead: bot?.lead === true,
      }
    }

    /** The Profile tab of one bot. */
    function ProfilePane({ bot, t, lang, teams, abilities, catalog, folder, busy, onSave, onDelete, onNewTopic, onOpenSession }) {
      const [draft, setDraft] = useState(() => draftOf(bot, folder))
      const [saved, setSaved] = useState(false)
      const [failure, setFailure] = useState('')
      useEffect(() => { setDraft(draftOf(bot, folder)); setFailure('') }, [bot?.id, bot?.updatedAt, folder])
      useEffect(() => { setSaved(false) }, [bot?.id])
      if (!bot) return h(Empty, { icon: 'bot', title: t('noBots'), hint: t('noBotsHint') })
      const save = async () => {
        setFailure('')
        try {
          await onSave(bot.id, draft)
          setSaved(true)
          setTimeout(() => setSaved(false), 1800)
        } catch (error) {
          setFailure(String(error?.message || error))
        }
      }
      return h('div', { className: 'bx-page' }, h('div', { className: 'bx-page-inner' },
        h('div', { className: 'bx-page-head' },
          h('div', null,
            h('h2', { className: 'bx-page-title' }, t('profile')),
            h('p', { className: 'bx-page-sub' }, t('createdAt') + ' ' + dateTime(bot.createdAt, lang)),
          ),
          h('div', { className: 'bx-page-head-actions' },
            h(Btn, { kind: 'ghost', icon: 'spark', onClick: onNewTopic, title: t('newTopicHint') }, t('newTopic')),
            h(Btn, { kind: 'ghost', icon: 'external', onClick: () => onOpenSession(bot.sessionId), disabled: !bot.sessionId, title: bot.sessionId ? t('openInHarness') : t('openInHarnessHint') }, t('openInHarness')),
            h(Btn, { kind: 'primary', onClick: save, disabled: busy }, busy ? t('saving') : t('save')),
          ),
        ),
        saved ? h('p', { className: 'bx-muted' }, t('saved')) : null,
        failure ? h('p', { className: 'bx-error', role: 'alert' }, failure) : null,
        h('div', { className: 'bx-card' }, h(BotFields, { draft, setDraft, t, lang, teams, abilities, catalog, folder })),
        h('div', { className: 'bx-card' },
          h('div', { className: 'bx-card-head' }, h('h3', { className: 'bx-card-title' }, t('deleteBot'))),
          h('p', { className: 'bx-muted' }, t('deleteBotHint')),
          h('div', null, h(Btn, { kind: 'danger', icon: 'trash', onClick: () => onDelete(bot) }, t('delete'))),
        ),
      ))
    }
    /** Resolve a bilingual value the Host sends. */
    function localized(value, lang) {
      if (value === null || value === undefined) return ''
      if (typeof value === 'object') return value[lang] || value.en || ''
      return String(value)
    }

    /** The Teams page: templates to hire, and the teams that exist. */
    function TeamsPage({ state, t, lang, busy, onHire, onCreateTeam, onUpdateTeam, onDeleteTeam, onAddBot, onOpenBot }) {
      const [editing, setEditing] = useState(null)
      const [creating, setCreating] = useState(false)
      const [draft, setDraft] = useState({ name: '', description: '', color: PALETTE[0], leadBotId: '' })
      const teams = state.teams
      const botsOf = teamId => state.bots.filter(bot => bot.teamId === teamId)
      const openEditor = team => {
        setEditing(team)
        setDraft({ name: team.name, description: team.description, color: team.color, leadBotId: team.leadBotId || '' })
      }
      const openCreate = () => { setCreating(true); setEditing(null); setDraft({ name: '', description: '', color: PALETTE[0], leadBotId: '' }) }
      const close = () => { setEditing(null); setCreating(false) }
      const submit = async () => {
        if (draft.name.trim() === '') return
        if (editing) await onUpdateTeam(editing.id, draft)
        else await onCreateTeam(draft)
        close()
      }
      return h('div', { className: 'bx-page' }, h('div', { className: 'bx-page-inner' },
        h('div', { className: 'bx-page-head' },
          h('div', null, h('h2', { className: 'bx-page-title' }, t('teams')), h('p', { className: 'bx-page-sub' }, t('hireHint'))),
          h('div', { className: 'bx-page-head-actions' }, h(Btn, { kind: 'primary', icon: 'plus', onClick: openCreate }, t('newTeam'))),
        ),
        h('div', { className: 'bx-grid2' }, state.templates.map(template => h('div', { className: 'bx-tpl', key: template.id },
          h('div', { className: 'bx-tpl-top' },
            h('span', { className: 'bx-group-dot', style: { width: '10px', height: '10px', background: template.color } }),
            h('span', { className: 'bx-tpl-name' }, localized(template.name, lang)),
            h('span', { style: { marginLeft: 'auto' } }, h(Btn, { kind: 'primary', size: 'sm', onClick: () => onHire(template.id), disabled: busy }, t('hire'))),
          ),
          h('p', { className: 'bx-muted' }, localized(template.description, lang)),
          h('div', { className: 'bx-faces' }, template.members.map(member => h('span', { key: member.handle, title: localized(member.name, lang) + ' · ' + localized(member.role, lang), style: { display: 'inline-flex' } },
            h(Avatar, { bot: { name: localized(member.name, lang), avatar: { kind: 'animal', animal: member.animal, color: ANIMAL_BY_ID[member.animal]?.bg || member.color } }, size: 28 }),
          ))),
          h('div', { className: 'bx-rowgap' }, template.members.map(member => h('span', { key: member.handle, className: 'bx-hint' }, localized(member.name, lang)))),
        ))),
        h('h3', { className: 'bx-page-title', style: { fontSize: '14px', marginTop: '6px' } }, t('members')),
        teams.length === 0 ? h(Empty, { icon: 'teams', title: t('noTeam'), hint: t('noBotsHint') }) : null,
        teams.map(team => h('div', { className: 'bx-card', key: team.id },
          h('div', { className: 'bx-card-head' },
            h('span', { className: 'bx-group-dot', style: { width: '10px', height: '10px', background: team.color } }),
            h('h3', { className: 'bx-card-title' }, team.name),
            h(Chip, null, botsOf(team.id).length + ' ' + t('members')),
            h(Btn, { kind: 'ghost', size: 'sm', icon: 'plus', onClick: () => onAddBot(team.id) }, t('newBot')),
            h(Btn, { kind: 'ghost', size: 'sm', icon: 'edit', onClick: () => openEditor(team), 'aria-label': t('edit') }),
            h(Btn, { kind: 'ghost', size: 'sm', icon: 'trash', onClick: () => { if (window.confirm(t('confirmDeleteTeam', { name: team.name }))) onDeleteTeam(team.id) }, 'aria-label': t('delete') }),
          ),
          team.description ? h('p', { className: 'bx-muted' }, team.description) : null,
          h('div', { className: 'bx-list' }, botsOf(team.id).map(bot => h('div', { className: 'bx-row', key: bot.id },
            h(Avatar, { bot, size: 28 }),
            h('div', { className: 'bx-row-main' },
              h('span', { className: 'bx-row-title' }, bot.name, team.leadBotId === bot.id ? h('span', { style: { marginLeft: '6px' } }, h(Chip, { tone: 'bx-chip-brand' }, t('lead'))) : null),
              h('span', { className: 'bx-row-sub' }, (bot.role || t('noTeam')) + ' · @' + bot.handle),
            ),
            h(Btn, { kind: 'ghost', size: 'sm', onClick: () => onOpenBot(bot.id) }, t('open')),
          ))),
        )),
        (editing || creating) ? h(Modal, {
          title: editing ? t('edit') + ' · ' + editing.name : t('newTeam'),
          onClose: close,
          footer: h(React.Fragment, null,
            h(Btn, { kind: 'ghost', onClick: close }, t('cancel')),
            h(Btn, { kind: 'primary', onClick: submit, disabled: busy || draft.name.trim() === '' }, busy ? t('saving') : t('save')),
          ),
        },
          h('div', { className: 'bx-form' },
            h(Field, { label: t('teamName') }, h('input', { className: 'bx-input', value: draft.name, onChange: event => setDraft({ ...draft, name: event.target.value }) })),
            h(Field, { label: t('teamDescription') }, h('textarea', { className: 'bx-textarea bx-input bx-textarea-field', value: draft.description, onChange: event => setDraft({ ...draft, description: event.target.value }) })),
            h(Field, { label: t('teamColour') }, h('div', { className: 'bx-swatches' }, PALETTE.map(color => h('button', { key: color, type: 'button', className: 'bx-swatch', style: { background: color }, 'aria-pressed': draft.color === color, onClick: () => setDraft({ ...draft, color }) })))),
            editing ? h(Field, { label: t('lead') }, h('select', { className: 'bx-select', value: draft.leadBotId, onChange: event => setDraft({ ...draft, leadBotId: event.target.value }) },
              h('option', { value: '' }, t('none')),
              botsOf(editing.id).map(bot => h('option', { key: bot.id, value: bot.id }, bot.name)),
            )) : null,
          ),
        ) : null,
      ))
    }

    /** The Board page: cards filed under projects, in three columns. */
    function BoardPage({ state, t, lang, busy, onCreateCard, onUpdateCard, onDeleteCard, onStartCard, onCreateProject, onUpdateProject, onDeleteProject, onOpenTask }) {
      const [projectFilter, setProjectFilter] = useState('')
      const [editing, setEditing] = useState(null)
      const [projectDraft, setProjectDraft] = useState(null)
      const [over, setOver] = useState('')
      const columns = [['todo', 'columnTodo'], ['doing', 'columnDoing'], ['done', 'columnDone']]
      const filtered = projectFilter ? state.cards.filter(card => card.projectId === projectFilter) : state.cards
      const blank = { title: '', description: '', projectId: projectFilter || '', botId: '', status: 'todo' }
      const openNew = () => setEditing({ ...blank, isNew: true })
      const submit = async () => {
        if (!editing || editing.title.trim() === '') return
        if (editing.isNew) await onCreateCard(editing)
        else await onUpdateCard(editing.id, editing)
        setEditing(null)
      }
      const projectOf = id => state.projects.find(project => project.id === id)
      const botOf = id => state.bots.find(bot => bot.id === id)
      return h('div', { className: 'bx-page' }, h('div', { className: 'bx-page-inner' },
        h('div', { className: 'bx-page-head' },
          h('div', null, h('h2', { className: 'bx-page-title' }, t('board')), h('p', { className: 'bx-page-sub' }, t('boardHint'))),
          h('div', { className: 'bx-page-head-actions' },
            h(Btn, { kind: 'ghost', icon: 'folder', onClick: () => setProjectDraft({ name: '', key: '', description: '', dir: '', color: PALETTE[2], isNew: true }) }, t('newProject')),
            h(Btn, { kind: 'primary', icon: 'plus', onClick: openNew }, t('newCard')),
          ),
        ),
        h('div', { className: 'bx-filters' },
          h('button', { type: 'button', className: 'bx-filter', 'aria-pressed': projectFilter === '', onClick: () => setProjectFilter('') }, t('all')),
          state.projects.map(project => h('button', { key: project.id, type: 'button', className: 'bx-filter', 'aria-pressed': projectFilter === project.id, onClick: () => setProjectFilter(project.id) }, project.key + ' · ' + project.name)),
        ),
        h('div', { className: 'bx-board' }, columns.map(([status, label]) => h('div', {
          key: status,
          className: cx('bx-col', over === status && 'is-over'),
          onDragOver: event => { event.preventDefault(); setOver(status) },
          onDragLeave: () => setOver(''),
          onDrop: event => {
            event.preventDefault()
            setOver('')
            const id = event.dataTransfer.getData('text/plain')
            if (id) onUpdateCard(id, { status })
          },
        },
          h('div', { className: 'bx-col-head' }, t(label), h('span', { className: 'bx-col-count' }, filtered.filter(card => card.status === status).length)),
          filtered.filter(card => card.status === status).map(card => {
            const project = projectOf(card.projectId)
            const assignee = botOf(card.botId)
            return h('div', {
              key: card.id, className: 'bx-kcard', draggable: true,
              onDragStart: event => event.dataTransfer.setData('text/plain', card.id),
              onClick: () => setEditing({ ...card, isNew: false }),
            },
              h('div', { className: 'bx-kcard-top' },
                h('span', { className: 'bx-kcard-ref' }, card.ref),
                project ? h('span', { className: 'bx-group-dot', style: { background: project.color }, title: project.name }) : null,
                h('span', { style: { marginLeft: 'auto' } }, card.status === 'done' ? h(Chip, { tone: 'bx-chip-ok' }, t('taskStatusDone')) : null),
              ),
              h('span', { className: 'bx-kcard-title' }, card.title),
              card.description ? h('span', { className: 'bx-kcard-desc' }, card.description) : null,
              h('div', { className: 'bx-kcard-foot' },
                assignee ? h(Avatar, { bot: assignee, size: 20 }) : h('span', { className: 'bx-hint' }, t('unassigned')),
                card.taskId ? h('button', { type: 'button', className: 'bx-threadlink', onClick: event => { event.stopPropagation(); onOpenTask(card.taskId) } }, t('taskDetail')) : null,
                card.status === 'todo' && assignee ? h(Btn, { size: 'sm', kind: 'ghost', icon: 'play', onClick: event => { event.stopPropagation(); onStartCard(card) } }, t('start')) : null,
              ),
            )
          }),
          filtered.filter(card => card.status === status).length === 0 ? h('div', { className: 'bx-board-empty' }, t('dropHere')) : null,
        ))),
        h('div', { className: 'bx-card' },
          h('div', { className: 'bx-card-head' }, h('h3', { className: 'bx-card-title' }, t('project')), h(Btn, { kind: 'ghost', size: 'sm', icon: 'plus', onClick: () => setProjectDraft({ name: '', key: '', description: '', dir: '', color: PALETTE[2], isNew: true }) }, t('newProject'))),
          h('p', { className: 'bx-muted' }, t('newProjectHint')),
          state.projects.length === 0 ? h('p', { className: 'bx-muted' }, t('noProjects')) : h('div', { className: 'bx-list' }, state.projects.map(project => h('div', { key: project.id, className: 'bx-row' },
            h('span', { className: 'bx-group-dot', style: { width: '9px', height: '9px', background: project.color } }),
            h('div', { className: 'bx-row-main' }, h('span', { className: 'bx-row-title' }, project.key + ' · ' + project.name), h('span', { className: 'bx-row-sub' }, project.description || project.dir || '')),
            h(Btn, { kind: 'ghost', size: 'sm', icon: 'edit', onClick: () => setProjectDraft({ ...project, isNew: false }), 'aria-label': t('edit') }),
            h(Btn, { kind: 'ghost', size: 'sm', icon: 'trash', onClick: () => { if (window.confirm(t('confirmDeleteProject', { name: project.name }))) onDeleteProject(project.id) }, 'aria-label': t('delete') }),
          ))),
        ),
        editing ? h(Modal, {
          title: editing.isNew ? t('newCard') : editing.ref,
          onClose: () => setEditing(null),
          footer: h(React.Fragment, null,
            !editing.isNew ? h(Btn, { kind: 'danger', icon: 'trash', onClick: async () => { if (window.confirm(t('confirmDeleteCard', { name: editing.title }))) { await onDeleteCard(editing.id); setEditing(null) } } }, t('delete')) : null,
            !editing.isNew && editing.status === 'todo' ? h(Btn, { kind: 'ghost', icon: 'play', onClick: async () => { await onStartCard(editing); setEditing(null) } }, t('start')) : null,
            h(Btn, { kind: 'ghost', onClick: () => setEditing(null) }, t('cancel')),
            h(Btn, { kind: 'primary', onClick: submit, disabled: busy || editing.title.trim() === '' }, busy ? t('saving') : t('save')),
          ),
        },
          h('div', { className: 'bx-form' },
            h(Field, { label: t('cardTitle') }, h('input', { className: 'bx-input', value: editing.title, onChange: event => setEditing({ ...editing, title: event.target.value }) })),
            h(Field, { label: t('cardDescription') }, h('textarea', { className: 'bx-textarea bx-input bx-textarea-field', value: editing.description || '', onChange: event => setEditing({ ...editing, description: event.target.value }) })),
            h('div', { className: 'bx-form-row' },
              h(Field, { label: t('project') }, h('select', { className: 'bx-select', value: editing.projectId || '', onChange: event => setEditing({ ...editing, projectId: event.target.value }) },
                h('option', { value: '' }, t('none')),
                state.projects.map(project => h('option', { key: project.id, value: project.id }, project.key + ' · ' + project.name)),
              )),
              h(Field, { label: t('assignee') }, h('select', { className: 'bx-select', value: editing.botId || '', onChange: event => setEditing({ ...editing, botId: event.target.value }) },
                h('option', { value: '' }, t('unassigned')),
                state.bots.map(bot => h('option', { key: bot.id, value: bot.id }, bot.name + ' · @' + bot.handle)),
              )),
            ),
            h('p', { className: 'bx-hint' }, t('startHint')),
          ),
        ) : null,
        projectDraft ? h(Modal, {
          title: projectDraft.isNew ? t('newProject') : t('edit') + ' · ' + projectDraft.name,
          onClose: () => setProjectDraft(null),
          footer: h(React.Fragment, null,
            h(Btn, { kind: 'ghost', onClick: () => setProjectDraft(null) }, t('cancel')),
            h(Btn, { kind: 'primary', onClick: async () => { if (projectDraft.name.trim() === '') return; if (projectDraft.isNew) await onCreateProject(projectDraft); else await onUpdateProject(projectDraft.id, projectDraft); setProjectDraft(null) }, disabled: busy || projectDraft.name.trim() === '' }, busy ? t('saving') : t('save')),
          ),
        },
          h('div', { className: 'bx-form' },
            h('div', { className: 'bx-form-row' },
              h(Field, { label: t('projectName') }, h('input', { className: 'bx-input', value: projectDraft.name, onChange: event => setProjectDraft({ ...projectDraft, name: event.target.value }) })),
              h(Field, { label: t('projectKey') }, h('input', { className: 'bx-input bx-mono', value: projectDraft.key || '', onChange: event => setProjectDraft({ ...projectDraft, key: event.target.value.toUpperCase() }) })),
            ),
            h(Field, { label: t('projectDescription') }, h('textarea', { className: 'bx-textarea bx-input bx-textarea-field', value: projectDraft.description || '', onChange: event => setProjectDraft({ ...projectDraft, description: event.target.value }) })),
            h(Field, { label: t('projectDir') }, h('input', { className: 'bx-input bx-mono', value: projectDraft.dir || '', onChange: event => setProjectDraft({ ...projectDraft, dir: event.target.value }) })),
            h(Field, { label: t('teamColour') }, h('div', { className: 'bx-swatches' }, PALETTE.map(color => h('button', { key: color, type: 'button', className: 'bx-swatch', style: { background: color }, 'aria-pressed': projectDraft.color === color, onClick: () => setProjectDraft({ ...projectDraft, color }) })))),
          ),
        ) : null,
      ))
    }

    /** One task row. */
    function TaskRow({ task, botsById, t, lang, onOpen }) {
      const bot = botsById[task.botId]
      return h('div', { className: 'bx-row bx-task-row', role: 'button', tabIndex: 0, onClick: () => onOpen(task.id), onKeyDown: event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onOpen(task.id) } } },
        h(Avatar, { bot, size: 26 }),
        h('div', { className: 'bx-row-main' },
          h('span', { className: 'bx-row-title' }, task.title),
          h('span', { className: 'bx-row-sub' }, (bot?.name || '?') + (task.cardRef ? ' · ' + task.cardRef : '') + ' · ' + ago(task.createdAt, t)),
        ),
        h(Chip, { tone: statusTone(task.status) }, t(statusKey(task.status))),
        h('span', { className: 'bx-bot-time' }, task.sessionId ? h(Icon, { name: 'external', size: 13 }) : null),
      )
    }

    /** The Tasks page, with an optional bot filter. */
    function TasksPage({ tasks, botsById, t, botId, onOpenTask }) {
      const [filter, setFilter] = useState('all')
      const scoped = botId ? tasks.filter(task => task.botId === botId) : tasks
      const visible = scoped.filter(task => {
        if (filter === 'all') return true
        if (filter === 'needs') return task.status === 'needs-you' || task.status === 'blocked' || task.status === 'failed'
        if (filter === 'working') return task.status === 'working' || task.status === 'queued'
        return task.status === 'done' || task.status === 'stopped'
      })
      return h('div', { className: 'bx-page' }, h('div', { className: 'bx-page-inner' },
        h('div', { className: 'bx-page-head' }, h('div', null, h('h2', { className: 'bx-page-title' }, t('tasks')), h('p', { className: 'bx-page-sub' }, t('noTasksHint')))),
        h('div', { className: 'bx-filters' },
          [['all', 'filterAll'], ['needs', 'filterNeedsYou'], ['working', 'filterWorking'], ['done', 'filterDone']].map(([id, label]) => h('button', { key: id, type: 'button', className: 'bx-filter', 'aria-pressed': filter === id, onClick: () => setFilter(id) }, t(label))),
        ),
        visible.length === 0 ? h(Empty, { icon: 'tasks', title: t('noTasks'), hint: t('noTasksHint') }) : h('div', { className: 'bx-list' }, visible.slice().reverse().map(task => h(TaskRow, { key: task.id, task, botsById, t, onOpen: onOpenTask }))),
      ))
    }

    /** One task, its reports, and the box for a follow-up. */
    function TaskDrawer({ task, botsById, t, lang, busy, onClose, onOpenSession, onStop, onRetry, onMessage }) {
      const [draft, setDraft] = useState('')
      const bot = botsById[task.botId]
      const requester = task.requester?.botId ? botsById[task.requester.botId] : null
      const submit = async () => {
        const body = draft.trim()
        if (body === '' || busy) return
        await onMessage(task.id, body)
        setDraft('')
      }
      return h('aside', { className: 'bx-drawer', role: 'dialog', 'aria-label': t('taskDetail') },
        h('div', { className: 'bx-drawer-head' },
          h(Avatar, { bot, size: 26 }),
          h('div', { style: { flex: '1 1 auto', minWidth: 0 } },
            h('div', { style: { fontSize: '13px', fontWeight: 650, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, task.title),
            h('div', { className: 'bx-hint' }, (bot?.name || '?') + (requester ? ' · ' + t('requestedBy') + ' ' + requester.name : '')),
          ),
          h(Chip, { tone: statusTone(task.status) }, t(statusKey(task.status))),
          h('button', { type: 'button', className: 'bx-btn bx-btn-ghost bx-btn-icon', onClick: onClose, 'aria-label': t('close') }, h(Icon, { name: 'close', size: 15 })),
        ),
        h('div', { className: 'bx-drawer-body' },
          task.cardRef ? h('div', { className: 'bx-rowgap', style: { marginBottom: '8px' } }, h(Chip, { tone: 'bx-chip-brand' }, task.cardRef)) : null,
          h('p', { className: 'bx-text', style: { whiteSpace: 'pre-wrap', margin: '0 0 10px' } }, task.text),
          task.error ? h('p', { className: 'bx-error', style: { marginBottom: '8px' } }, task.error) : null,
          h('div', { className: 'bx-rowgap', style: { margin: '8px 0' } },
            task.sessionId ? h(Btn, { size: 'sm', icon: 'external', onClick: () => onOpenSession(task.sessionId) }, t('openConversation')) : h('span', { className: 'bx-hint' }, t('noSessionYet')),
            task.status === 'working' || task.status === 'queued' ? h(Btn, { size: 'sm', kind: 'danger', icon: 'stop', onClick: () => onStop(task.id), disabled: busy }, t('stopTask')) : null,
            task.status === 'done' || task.status === 'failed' || task.status === 'stopped' ? h(Btn, { size: 'sm', icon: 'retry', onClick: () => onRetry(task.id), disabled: busy }, t('retryTask')) : null,
          ),
          h('div', { className: 'bx-sep', style: { margin: '10px 0' } }),
          h('h4', { className: 'bx-card-title', style: { marginBottom: '6px' } }, t('reportsTitle')),
          (task.reports || []).length === 0 ? h('p', { className: 'bx-muted' }, t('noReports')) : h('div', { className: 'bx-list' }, task.reports.map((report, index) => h('div', { key: index, className: 'bx-card', style: { padding: '8px 10px' } },
            h('div', { className: 'bx-rowgap' }, h(Chip, { tone: report.status === 'done' ? 'bx-chip-ok' : report.status === 'user' ? '' : 'bx-chip-warn' }, report.status === 'user' ? t('you') : report.status), h('span', { className: 'bx-hint' }, dateTime(report.at, lang))),
            h(RichText, { text: report.text }),
          ))),
        ),
        h('div', { className: 'bx-composer' }, h('div', { className: 'bx-composer-inner' }, h('div', { className: 'bx-composer-box' },
          h('textarea', { className: 'bx-textarea', rows: 2, value: draft, placeholder: t('messageTaskPlaceholder'), onChange: event => setDraft(event.target.value), onKeyDown: event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); submit() } } }),
          h('div', { className: 'bx-composer-foot' }, h('span', { className: 'bx-composer-hint' }), h('button', { type: 'button', className: 'bx-btn bx-btn-primary', disabled: busy || draft.trim() === '', onClick: submit }, h(Icon, { name: 'send', size: 14 }), t('messageTask'))),
        ))),
      )
    }

    /** The Memory page: shared notes, and notes owned by a bot, team or project. */
    function MemoryPage({ state, t, lang, botId, defaultScope, busy, onAddNote, onDeleteNote }) {
      const [scope, setScope] = useState(defaultScope || 'shared')
      const [ownerId, setOwnerId] = useState('')
      const [kind, setKind] = useState('note')
      const [text, setText] = useState('')
      const [query, setQuery] = useState('')
      const owners = scope === 'bot' ? state.bots : scope === 'team' ? state.teams : scope === 'project' ? state.projects : []
      useEffect(() => {
        if (scope === 'shared') { setOwnerId(''); return }
        const preferred = scope === 'bot' ? botId : ''
        setOwnerId(current => (owners.some(owner => owner.id === current) ? current : (preferred || owners[0]?.id || '')))
      }, [scope, botId, owners.map(owner => owner.id).join(',')])
      const notes = state.memory
        .filter(note => note.scope === scope && (scope === 'shared' || note.ownerId === ownerId))
        .filter(note => query.trim() === '' || note.text.toLowerCase().includes(query.toLowerCase()))
        .slice()
        .reverse()
      const ownerName = id => (state.bots.find(bot => bot.id === id) || state.teams.find(team => team.id === id) || state.projects.find(project => project.id === id))?.name || ''
      const submit = async () => {
        const body = text.trim()
        if (body === '') return
        if (scope !== 'shared' && ownerId === '') return
        await onAddNote({ scope, ownerId: scope === 'shared' ? '' : ownerId, text: body, kind })
        setText('')
      }
      return h('div', { className: 'bx-page' }, h('div', { className: 'bx-page-inner' },
        h('div', { className: 'bx-page-head' },
          h('div', null, h('h2', { className: 'bx-page-title' }, t('memory')), h('p', { className: 'bx-page-sub' }, t('memoryHint'))),
          h('div', { className: 'bx-page-head-actions' }, h('input', { className: 'bx-search', style: { width: '180px' }, value: query, placeholder: t('searchBots'), onChange: event => setQuery(event.target.value) })),
        ),
        h('div', { className: 'bx-filters' },
          [['shared', 'scopeShared'], ['bot', 'scopeBot'], ['team', 'scopeTeam'], ['project', 'scopeProject']].map(([id, label]) => h('button', { key: id, type: 'button', className: 'bx-filter', 'aria-pressed': scope === id, onClick: () => setScope(id) }, t(label))),
          scope !== 'shared' ? h('select', { className: 'bx-select', style: { width: '180px', marginLeft: '6px' }, value: ownerId, onChange: event => setOwnerId(event.target.value) },
            owners.map(owner => h('option', { key: owner.id, value: owner.id }, owner.name)),
          ) : null,
        ),
        h('div', { className: 'bx-card' },
          h('h3', { className: 'bx-card-title' }, t('addNote')),
          h('textarea', { className: 'bx-textarea bx-input bx-textarea-field', value: text, placeholder: t('noteText'), onChange: event => setText(event.target.value) }),
          h('div', { className: 'bx-rowgap' },
            h('select', { className: 'bx-select', style: { width: '150px' }, value: kind, onChange: event => setKind(event.target.value) },
              [['note', 'memoryKindNote'], ['decision', 'memoryKindDecision'], ['fact', 'memoryKindFact']].map(([id, label]) => h('option', { key: id, value: id }, t(label))),
            ),
            h('span', { className: 'bx-hint', style: { flex: '1 1 auto' } }, scope === 'shared' ? t('scopeShared') : (ownerName(ownerId) || t('none'))),
            h(Btn, { kind: 'primary', onClick: submit, disabled: busy || text.trim() === '' || (scope !== 'shared' && ownerId === '') }, t('addNote')),
          ),
        ),
        notes.length === 0 ? h(Empty, { icon: 'memory', title: t('noNotes'), hint: t('memoryHint') }) : h('div', { className: 'bx-list' }, notes.map(note => h('div', { className: 'bx-card', key: note.id, style: { padding: '9px 11px' } },
          h('div', { className: 'bx-rowgap' },
            h(Chip, { tone: note.kind === 'decision' ? 'bx-chip-brand' : note.kind === 'fact' ? 'bx-chip-ok' : '' }, t(note.kind === 'decision' ? 'memoryKindDecision' : note.kind === 'fact' ? 'memoryKindFact' : 'memoryKindNote')),
            h('span', { className: 'bx-hint' }, note.scope !== 'shared' ? ownerName(note.ownerId) : t('scopeShared')),
            h('span', { className: 'bx-hint', style: { marginLeft: 'auto' } }, dateTime(note.at, lang)),
            h('button', { type: 'button', className: 'bx-btn bx-btn-ghost bx-btn-sm', onClick: () => onDeleteNote(note.id), 'aria-label': t('deleteNote') }, h(Icon, { name: 'trash', size: 12 })),
          ),
          h('div', { className: 'bx-text', style: { whiteSpace: 'pre-wrap' } }, note.text),
        ))),
      ))
    }

    /** The Usage page: totals, a small daily chart and two tables. */
    function UsagePage({ state, t, lang }) {
      const usage = state.usage || { total: { input: 0, output: 0, calls: 0, estimated: 0 }, byBot: [], byDay: [] }
      const top = usage.byBot[0]
      const maxDay = usage.byDay.reduce((max, day) => Math.max(max, day.input + day.output), 0)
      const days = usage.byDay.slice(0, 28).slice().reverse()
      return h('div', { className: 'bx-page' }, h('div', { className: 'bx-page-inner' },
        h('div', { className: 'bx-page-head' }, h('div', null, h('h2', { className: 'bx-page-title' }, t('usage')), h('p', { className: 'bx-page-sub' }, t('estimatedHint')))),
        h('div', { className: 'bx-grid3' },
          h('div', { className: 'bx-stat' }, h('span', { className: 'bx-stat-num' }, formatTokens(usage.total.input + usage.total.output)), h('span', { className: 'bx-stat-label' }, t('usageTotal'))),
          h('div', { className: 'bx-stat' }, h('span', { className: 'bx-stat-num' }, formatTokens(usage.total.output)), h('span', { className: 'bx-stat-label' }, t('usageOutput'))),
          h('div', { className: 'bx-stat' }, h('span', { className: 'bx-stat-num' }, formatN(usage.total.calls)), h('span', { className: 'bx-stat-label' }, t('usageCalls'))),
          h('div', { className: 'bx-stat' }, h('span', { className: 'bx-stat-num' }, top ? top.name : '—'), h('span', { className: 'bx-stat-label' }, t('usageTopBot'))),
        ),
        usage.byDay.length === 0 ? h(Empty, { icon: 'chart', title: t('usageEmpty') }) : h('div', { className: 'bx-card' },
          h('h3', { className: 'bx-card-title' }, t('usageByDay')),
          h('div', { className: 'bx-bars' }, days.map(day => h('div', { key: day.day, className: 'bx-bar', title: day.day + ' · ' + formatN(day.input + day.output) + ' tokens', style: { height: Math.max(3, Math.round(((day.input + day.output) / Math.max(1, maxDay)) * 90)) + 'px' } }))),
          h('div', { className: 'bx-rowgap', style: { justifyContent: 'space-between', marginTop: '4px' } }, h('span', { className: 'bx-hint' }, days[0]?.day || ''), h('span', { className: 'bx-hint' }, days[days.length - 1]?.day || '')),
        ),
        h('div', { className: 'bx-card' },
          h('h3', { className: 'bx-card-title' }, t('usageByBot')),
          usage.byBot.length === 0 ? h('p', { className: 'bx-muted' }, t('usageEmpty')) : h('table', { className: 'bx-table' },
            h('thead', null, h('tr', null, h('th', null, t('bots')), h('th', { className: 'bx-num' }, t('usageInput')), h('th', { className: 'bx-num' }, t('usageOutput')), h('th', { className: 'bx-num' }, t('usageCalls')))),
            h('tbody', null, usage.byBot.map(row => h('tr', { key: row.botId },
              h('td', null, row.name + (row.handle ? ' · @' + row.handle : '')),
              h('td', { className: 'bx-num' }, formatN(row.input)),
              h('td', { className: 'bx-num' }, formatN(row.output)),
              h('td', { className: 'bx-num' }, formatN(row.calls)),
            ))),
          ),
        ),
      ))
    }

    /** A schedule rule in words. */
    function scheduleRule(schedule, t) {
      const weekdays = [t('weekdaySun'), t('weekdayMon'), t('weekdayTue'), t('weekdayWed'), t('weekdayThu'), t('weekdayFri'), t('weekdaySat')]
      if (schedule.kind === 'daily') return t('scheduleDaily') + ' ' + schedule.time
      if (schedule.kind === 'weekly') return t('scheduleWeekly') + ' ' + (schedule.weekdays || []).map(day => weekdays[day]).join(' ') + ' ' + schedule.time
      if (schedule.kind === 'interval') return t('scheduleEveryRule', { n: schedule.everyMinutes })
      return t('scheduleOnce') + ' · ' + dateTime(schedule.at, 'en')
    }

    /** The Schedules page. */
    function SchedulesPage({ state, t, lang, busy, onCreate, onUpdate, onDelete }) {
      const [draft, setDraft] = useState(null)
      const blank = { botId: state.bots[0]?.id || '', title: '', prompt: '', kind: 'daily', time: '09:00', weekdays: [1, 2, 3, 4, 5], everyMinutes: 60, at: Date.now() + 3_600_000, enabled: true }
      const submit = async () => {
        if (!draft || draft.title.trim() === '' || !draft.botId) return
        if (draft.id) await onUpdate(draft.id, draft)
        else await onCreate(draft)
        setDraft(null)
      }
      const weekdays = [t('weekdayMon'), t('weekdayTue'), t('weekdayWed'), t('weekdayThu'), t('weekdayFri'), t('weekdaySat'), t('weekdaySun')]
      return h('div', { className: 'bx-page' }, h('div', { className: 'bx-page-inner' },
        h('div', { className: 'bx-page-head' },
          h('div', null, h('h2', { className: 'bx-page-title' }, t('schedules')), h('p', { className: 'bx-page-sub' }, t('noSchedulesHint'))),
          h('div', { className: 'bx-page-head-actions' }, h(Btn, { kind: 'primary', icon: 'plus', onClick: () => setDraft({ ...blank }), disabled: state.bots.length === 0 }, t('newSchedule'))),
        ),
        state.schedules.length === 0 ? h(Empty, { icon: 'clock', title: t('noSchedules'), hint: t('noSchedulesHint') }) : h('div', { className: 'bx-list' }, state.schedules.map(schedule => {
          const bot = state.bots.find(item => item.id === schedule.botId)
          return h('div', { className: 'bx-row', key: schedule.id },
            h(Avatar, { bot, size: 26 }),
            h('div', { className: 'bx-row-main' },
              h('span', { className: 'bx-row-title' }, schedule.title),
              h('span', { className: 'bx-row-sub' }, (bot?.name || '?') + ' · ' + scheduleRule(schedule, t) + ' · ' + t('scheduleNext') + ' ' + dateTime(schedule.nextRunAt, lang)),
            ),
            h(Chip, { tone: schedule.enabled ? 'bx-chip-ok' : '' }, schedule.enabled ? t('scheduleEnabled') : t('schedulePaused')),
            h(Btn, { kind: 'ghost', size: 'sm', onClick: () => onUpdate(schedule.id, { enabled: !schedule.enabled }), disabled: busy }, schedule.enabled ? t('scheduleDisable') : t('scheduleEnable')),
            h(Btn, { kind: 'ghost', size: 'sm', icon: 'edit', onClick: () => setDraft({ ...schedule }), 'aria-label': t('edit') }),
            h(Btn, { kind: 'ghost', size: 'sm', icon: 'trash', onClick: () => { if (window.confirm(t('confirmDeleteSchedule', { name: schedule.title }))) onDelete(schedule.id) }, 'aria-label': t('delete') }),
          )
        })),
        draft ? h(Modal, {
          title: draft.id ? t('edit') + ' · ' + draft.title : t('newSchedule'),
          onClose: () => setDraft(null),
          footer: h(React.Fragment, null,
            h(Btn, { kind: 'ghost', onClick: () => setDraft(null) }, t('cancel')),
            h(Btn, { kind: 'primary', onClick: submit, disabled: busy || draft.title.trim() === '' }, busy ? t('saving') : t('save')),
          ),
        },
          h('div', { className: 'bx-form' },
            h('div', { className: 'bx-form-row' },
              h(Field, { label: t('scheduleTitle') }, h('input', { className: 'bx-input', value: draft.title, onChange: event => setDraft({ ...draft, title: event.target.value }) })),
              h(Field, { label: t('bots') }, h('select', { className: 'bx-select', value: draft.botId, onChange: event => setDraft({ ...draft, botId: event.target.value }) }, state.bots.map(bot => h('option', { key: bot.id, value: bot.id }, bot.name)))),
            ),
            h(Field, { label: t('schedulePrompt') }, h('textarea', { className: 'bx-textarea bx-input bx-textarea-field', value: draft.prompt, onChange: event => setDraft({ ...draft, prompt: event.target.value }) })),
            h('div', { className: 'bx-form-row' },
              h(Field, { label: t('scheduleTime') }, h('select', { className: 'bx-select', value: draft.kind, onChange: event => setDraft({ ...draft, kind: event.target.value }) },
                [['daily', 'scheduleDaily'], ['weekly', 'scheduleWeekly'], ['interval', 'scheduleInterval'], ['once', 'scheduleOnce']].map(([id, label]) => h('option', { key: id, value: id }, t(label))),
              )),
              draft.kind === 'daily' || draft.kind === 'weekly' ? h(Field, { label: t('scheduleTime') }, h('input', { type: 'time', className: 'bx-input', value: draft.time, onChange: event => setDraft({ ...draft, time: event.target.value }) })) : null,
              draft.kind === 'interval' ? h(Field, { label: t('scheduleEvery') }, h('input', { type: 'number', min: 1, className: 'bx-input', value: draft.everyMinutes, onChange: event => setDraft({ ...draft, everyMinutes: Number(event.target.value) || 60 }) })) : null,
              draft.kind === 'once' ? h(Field, { label: t('scheduleOnceAt') }, h('input', { type: 'datetime-local', className: 'bx-input', value: new Date(draft.at).toISOString().slice(0, 16), onChange: event => setDraft({ ...draft, at: new Date(event.target.value).getTime() }) })) : null,
            ),
            draft.kind === 'weekly' ? h(Field, { label: t('scheduleWeekdays') }, h('div', { className: 'bx-rowgap' }, weekdays.map((label, index) => h('label', { key: label, className: 'bx-check' },
              h('input', { type: 'checkbox', checked: (draft.weekdays || []).includes((index + 1) % 7), onChange: event => {
                const day = (index + 1) % 7
                const next = new Set(draft.weekdays || [])
                if (event.target.checked) next.add(day); else next.delete(day)
                setDraft({ ...draft, weekdays: [...next].sort() })
              } }),
              h('span', null, label),
            )))) : null,
            h('label', { className: 'bx-check' }, h('input', { type: 'checkbox', checked: draft.enabled !== false, onChange: event => setDraft({ ...draft, enabled: event.target.checked }) }), h('span', null, t('scheduleEnabled'))),
          ),
        ) : null,
      ))
    }

    /** The Settings page. */
    function SettingsPage({ state, t, busy, onSave }) {
      const [draft, setDraft] = useState({ workdir: '', maxTasks: 4, language: 'en', chatMode: 'grouped' })
      const [saved, setSaved] = useState(false)
      useEffect(() => {
        setDraft({
          workdir: state.settings.workdir || '',
          maxTasks: state.settings.maxTasks || 4,
          language: state.settings.language || 'en',
          chatMode: state.settings.chatMode || 'grouped',
        })
      }, [state.settings.workdir, state.settings.maxTasks, state.settings.language, state.settings.chatMode])
      const submit = async () => {
        await onSave(draft)
        setSaved(true)
        setTimeout(() => setSaved(false), 1600)
      }
      return h('div', { className: 'bx-page' }, h('div', { className: 'bx-page-inner' },
        h('div', { className: 'bx-page-head' }, h('div', null, h('h2', { className: 'bx-page-title' }, t('settings')), h('p', { className: 'bx-page-sub' }, t('settingsAbout'))), h('div', { className: 'bx-page-head-actions' }, h(Btn, { kind: 'primary', onClick: submit, disabled: busy }, busy ? t('saving') : t('save')))),
        saved ? h('p', { className: 'bx-muted' }, t('configSaved')) : null,
        h('div', { className: 'bx-card' }, h('div', { className: 'bx-form' },
          h(Field, { label: t('settingsWorkdir'), hint: t('settingsWorkdirHint') }, h('input', { className: 'bx-input bx-mono', value: draft.workdir, placeholder: '~/.dsh/bots/workspace', onChange: event => setDraft({ ...draft, workdir: event.target.value }) })),
          h('div', { className: 'bx-form-row' },
            h(Field, { label: t('settingsMaxTasks'), hint: t('settingsMaxTasksHint') }, h('input', { type: 'number', min: 1, max: 16, className: 'bx-input', value: draft.maxTasks, onChange: event => setDraft({ ...draft, maxTasks: Math.max(1, Number(event.target.value) || 1) }) })),
            h(Field, { label: t('settingsLanguage'), hint: t('settingsLanguageHint') }, h('select', { className: 'bx-select', value: draft.language, onChange: event => setDraft({ ...draft, language: event.target.value }) },
              h('option', { value: 'en' }, t('langEn')),
              h('option', { value: 'zh' }, t('langZh')),
            )),
          ),
          h(Field, { label: t('settingsChatMode') }, h('select', { className: 'bx-select', value: draft.chatMode, onChange: event => setDraft({ ...draft, chatMode: event.target.value }) },
            h('option', { value: 'grouped' }, t('settingsChatModeGrouped')),
            h('option', { value: 'full' }, t('settingsChatModeFull')),
          )),
        )),
        h('div', { className: 'bx-card' },
          h('h3', { className: 'bx-card-title' }, t('settingsStorage')),
          h('p', { className: 'bx-mono' }, state.storage || '~/.dsh/data/dsh-nx-bot/state.json'),
          h('p', { className: 'bx-muted' }, t('settingsWorkdir') + ': ' + (state.settings.workdir || '~/.dsh/bots/workspace')),
        ),
      ))
    }

    /** Read one JSON route, giving up rather than holding a connection forever. */
    async function getJson(path) {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 10_000)
      let response
      try {
        response = await fetch(new URL(API + path, document.baseURI).href, {
          credentials: 'same-origin',
          cache: 'no-store',
          signal: controller.signal,
          headers: { accept: 'application/json' },
        })
      } finally {
        clearTimeout(timer)
      }
      const value = await response.json().catch(() => ({}))
      if (!response.ok || value.ok !== true) throw new Error(value?.error?.message || 'HTTP ' + String(response.status))
      return value
    }

    /** Post one action. */
    async function postAction(type, payload) {
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 20_000)
      let response
      try {
        response = await fetch(new URL(API + '/action', document.baseURI).href, {
          method: 'POST',
          credentials: 'same-origin',
          cache: 'no-store',
          signal: controller.signal,
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ type, ...(payload || {}) }),
        })
      } finally {
        clearTimeout(timer)
      }
      const value = await response.json().catch(() => ({}))
      if (!response.ok || value.ok !== true) throw new Error(value?.error?.message || 'HTTP ' + String(response.status))
      return value.value
    }

    /** The workbench's own app. */
    function Panel({ workbench, sessionId, actions, service, t }) {
      const lang = t('navChat') === zh.navChat ? 'zh' : 'en'
      const [state, setState] = useState(null)
      const [messages, setMessages] = useState([])
      const [view, setView] = useState('bots')
      const [botId, setBotId] = useState('')
      const [botTab, setBotTab] = useState('chat')
      const [threadId, setThreadId] = useState(null)
      const [taskId, setTaskId] = useState(null)
      const [taskDetail, setTaskDetail] = useState(null)
      const [newBot, setNewBot] = useState(null)
      const [query, setQuery] = useState('')
      const [busy, setBusy] = useState(false)
      const [loading, setLoading] = useState(true)
      const [failure, setFailure] = useState('')
      const [toast, setToast] = useState('')
      const [catalog, setCatalog] = useState(null)
      const [sideOpen, setSideOpen] = useState(true)
      const [compact, setCompact] = useState(false)
      const rootRef = useRef(null)
      const wasCompact = useRef(false)
      const synced = useRef(false)
      const toastTimer = useRef(null)

      useEffect(() => {
        // The frame can dock the panel at any width; measure the panel itself,
        // not the viewport, before deciding to put the roster over the chat.
        const element = rootRef.current
        if (!element || typeof ResizeObserver === 'undefined') return
        const observer = new ResizeObserver(entries => {
          const width = entries[0]?.contentRect?.width ?? 0
          const next = width < 760
          setCompact(next)
          if (next && !wasCompact.current) setSideOpen(false)
          wasCompact.current = next
        })
        observer.observe(element)
        return () => observer.disconnect()
      }, [loading])

      const notify = useCallback(message => {
        setToast(message)
        if (toastTimer.current) clearTimeout(toastTimer.current)
        toastTimer.current = setTimeout(() => setToast(''), 2600)
      }, [])

      const pullState = useCallback(async () => {
        const value = await getJson('/state')
        setState(value)
        setLoading(false)
        setFailure('')
        setBotId(current => (current && value.bots.some(bot => bot.id === current) ? current : (value.bots.find(bot => bot.dispatcher)?.id || value.bots[0]?.id || '')))
        if (!synced.current) {
          synced.current = true
          // First run only: adopt the UI language for prompts. An explicit choice
          // in Settings is left alone on later mounts.
          if (value.settings.language === '') {
            postAction('settings.update', { language: lang }).catch(() => {})
          }
        }
        return value
      }, [lang])

      useEffect(() => {
        let alive = true
        let running = false
        const load = async () => {
          if (running) return
          running = true
          try {
            await pullState()
          } catch (error) {
            if (alive) { setFailure(String(error?.message || error)); setLoading(false) }
          } finally {
            running = false
          }
        }
        void load()
        const timer = setInterval(() => { if (!document.hidden) void load() }, 3000)
        const onVisible = () => { if (!document.hidden) void load() }
        document.addEventListener('visibilitychange', onVisible)
        return () => { alive = false; clearInterval(timer); document.removeEventListener('visibilitychange', onVisible) }
      }, [pullState])

      useEffect(() => {
        if (!taskId) { setTaskDetail(null); return }
        let alive = true
        const load = async () => {
          try {
            const value = await getJson('/task?id=' + encodeURIComponent(taskId))
            if (alive) setTaskDetail(value.task)
          } catch {
            // A task that just vanished leaves the drawer closed on the next poll.
          }
        }
        void load()
        const timer = setInterval(() => { if (!document.hidden) void load() }, 3000)
        return () => { alive = false; clearInterval(timer) }
      }, [taskId])

      useEffect(() => {
        if (!botId) { setMessages([]); return }
        let alive = true
        let running = false
        const load = async () => {
          if (running) return
          running = true
          try {
            const value = await getJson('/messages?botId=' + encodeURIComponent(botId) + '&limit=500')
            if (alive) setMessages(value.messages || [])
          } catch {
            // The state poll reports the failure.
          } finally {
            running = false
          }
        }
        void load()
        const timer = setInterval(() => { if (!document.hidden) void load() }, 2500)
        return () => { alive = false; clearInterval(timer) }
      }, [botId, state?.seq])

      const run = useCallback(async (type, payload) => {
        setBusy(true)
        try {
          const value = await postAction(type, payload)
          await pullState()
          return value
        } finally {
          setBusy(false)
        }
      }, [pullState])

      const loadCatalog = useCallback(async () => {
        if (catalog) return catalog
        try {
          const value = await getJson('/models')
          setCatalog(value.catalog || { groups: [] })
          return value.catalog
        } catch {
          setCatalog({ groups: [] })
          return { groups: [] }
        }
      }, [catalog])

      const bots = state?.bots || []
      const bot = bots.find(item => item.id === botId) || null
      const botsById = useMemo(() => { const map = {}; for (const item of bots) map[item.id] = item; return map }, [bots])
      const teamOf = id => (state?.teams || []).find(team => team.id === id)
      const catalogFor = catalog || { groups: [] }

      const groups = useMemo(() => {
        const needle = query.trim().toLowerCase()
        const matches = bot => needle === '' || [bot.name, bot.handle, bot.role].some(value => String(value || '').toLowerCase().includes(needle))
        const result = []
        const dispatchers = bots.filter(item => item.dispatcher && matches(item))
        if (dispatchers.length > 0) result.push({ id: 'dispatcher', name: t('dispatcher'), color: '#7c5cff', bots: dispatchers })
        for (const team of state?.teams || []) {
          const members = bots.filter(item => item.teamId === team.id && !item.dispatcher && matches(item))
          if (members.length > 0) result.push({ id: team.id, name: team.name, color: team.color, bots: members })
        }
        const loose = bots.filter(item => !item.teamId && !item.dispatcher && matches(item))
        if (loose.length > 0) result.push({ id: 'loose', name: t('noTeam'), color: '#828282', bots: loose })
        return result
      }, [bots, state?.teams, query, t])

      const liveFor = useCallback(id => {
        const entries = Object.values(state?.live || {})
        return entries.find(entry => entry.botId === id && entry.status === 'working')
      }, [state?.live])

      const openBot = id => { setBotId(id); setView('bots'); setBotTab('chat'); setThreadId(null); setSideOpen(false) }
      const openSession = id => {
        if (!id) { notify(t('openInHarnessHint')); return }
        try { actions?.openSession?.(id) } catch (error) { notify(String(error?.message || error)) }
      }

      const sendMessage = async (text, options) => {
        try {
          await run('message.send', { botId, text, threadId: options?.threadId ?? null, replyTo: options?.replyTo ?? null })
        } catch (error) {
          notify(t('saveFailed') + ' ' + String(error?.message || error))
        }
      }

      const saveBot = async (id, draft) => {
        await run('bot.update', { id, ...draft })
        notify(t('saved'))
      }

      const removeBot = async item => {
        if (!window.confirm(t('confirmDeleteBot', { name: item.name }))) return
        await run('bot.delete', { id: item.id })
        setView('bots')
        notify(t('saved'))
      }

      const startNewBot = (teamId) => {
        loadCatalog()
        setNewBot({
          ...draftOf(null, actions?.folder || ''),
          teamId: teamId || '',
          abilities: Object.fromEntries((state?.abilities || []).map(ability => [ability.id, true])),
          avatar: { kind: 'animal', animal: 'cat', color: '#dce9ff' },
        })
      }

      const createBot = async draft => {
        const created = await run('bot.create', draft)
        if (created?.id) { setBotId(created.id); setView('bots'); setBotTab('chat') }
        setNewBot(null)
        notify(t('saved'))
      }

      useEffect(() => {
        // The Profile model picker reads the Host's catalog. A provider may be
        // slow, so keep asking until the catalog arrives.
        if (botTab !== 'profile' || catalog) return
        void loadCatalog()
        const timer = setInterval(() => { void loadCatalog() }, 5000)
        return () => clearInterval(timer)
      }, [botTab, catalog, loadCatalog])

      const currentThread = threadId ? messages.find(message => message.id === threadId) : null
      const currentTask = taskId ? (taskDetail?.id === taskId ? taskDetail : (state?.tasks || []).find(task => task.id === taskId)) : null

      const rail = [
        ['bots', 'chat', 'navChat'],
        ['teams', 'teams', 'navTeams'],
        ['board', 'board', 'navBoard'],
        ['tasks', 'tasks', 'navTasks'],
        ['memory', 'memory', 'navMemory'],
        ['usage', 'chart', 'navUsage'],
        ['schedules', 'clock', 'navSchedules'],
        ['settings', 'settings', 'navSettings'],
      ]

      if (loading && !state) {
        return h('div', { className: 'bx-root' }, h('style', null, STYLES), h('div', { className: 'bx-empty', style: { margin: 'auto' } }, h(Spinner), h('span', { className: 'bx-empty-title' }, t('loading'))))
      }
      if (!state) {
        return h('div', { className: 'bx-root' }, h('style', null, STYLES), h(Empty, { icon: 'bot', title: t('loadFailed'), hint: failure, action: h(Btn, { onClick: () => { setLoading(true); void pullState().catch(error => { setFailure(String(error?.message || error)); setLoading(false) }) } }, t('retry')) }))
      }

      const botTabs = [['chat', 'chat'], ['profile', 'profile'], ['tasks', 'tasks'], ['memory', 'memory']]
      const botView = view === 'bots'

      return h('div', { className: 'bx-root', ref: rootRef },
        h('style', null, STYLES),
        h('div', { className: 'bx-shell' },
          h('nav', { className: 'bx-rail', 'aria-label': t('title') },
            rail.map(([id, icon, label]) => h('button', {
              key: id, type: 'button', className: 'bx-railbtn', 'aria-current': view === id || (id === 'bots' && botView) ? 'true' : 'false',
              onClick: () => { setView(id); if (id === 'bots') { setBotTab('chat'); setThreadId(null) } },
              title: t(label),
            }, h('span', { className: 'bx-railicon' }, h(Icon, { name: icon, size: 19 })), h('span', { className: 'bx-raillabel' }, t(label)))),
            h('span', { className: 'bx-railspacer' }),
          ),
          h('aside', { className: cx('bx-side', compact && !sideOpen && 'is-hidden') },
            h('div', { className: 'bx-side-head' },
              h('span', { className: 'bx-side-title' }, t('bots')),
              h('span', { className: 'bx-bot-time' }, bots.length),
              h('button', { type: 'button', className: 'bx-btn bx-btn-ghost bx-btn-sm bx-btn-icon', onClick: () => startNewBot(''), 'aria-label': t('newBot'), title: t('newBot') }, h(Icon, { name: 'plus', size: 14 })),
            ),
            h('div', { className: 'bx-side-search' }, h('input', { className: 'bx-search', value: query, placeholder: t('searchBots'), onChange: event => setQuery(event.target.value) })),
            h('div', { className: 'bx-botlist' },
              groups.length === 0
                ? h('p', { className: 'bx-muted', style: { padding: '10px 8px' } }, t('noBotsHint'))
                : groups.map(group => h('div', { className: 'bx-group', key: group.id },
                    h('div', { className: 'bx-group-head' }, h('span', { className: 'bx-group-dot', style: { background: group.color } }), group.name),
                    group.bots.map(item => {
                      const live = liveFor(item.id)
                      const last = item.lastMessage
                      return h('button', {
                        key: item.id, type: 'button', className: 'bx-botitem', 'aria-current': item.id === botId ? 'true' : 'false',
                        onClick: () => openBot(item.id),
                      },
                        h(Avatar, { bot: item, size: 32, busy: Boolean(live) || item.openTasks > 0 }),
                        h('span', { className: 'bx-bot-main' },
                          h('span', { className: 'bx-bot-name' }, item.name, item.lead ? h('span', { style: { marginLeft: '5px' } }, h(Chip, { tone: 'bx-chip-brand' }, t('lead'))) : null),
                          h('span', { className: 'bx-bot-sub' }, live ? (live.activity || t('working')) : (last ? excerpt(last.text, 44) : (item.role || '@' + item.handle))),
                        ),
                        h('span', { className: 'bx-bot-tail' },
                          h('span', { className: cx('bx-dot', (live || item.openTasks > 0) && 'is-busy') }),
                          last ? h('span', { className: 'bx-bot-time' }, ago(last.at, t)) : null,
                        ),
                      )
                    }),
                  )),
            ),
            h('div', { className: 'bx-side-foot' },
              h(Btn, { kind: 'primary', icon: 'plus', onClick: () => startNewBot(''), style: { flex: '1 1 auto' } }, t('newBot')),
              h(Btn, { kind: 'ghost', icon: 'teams', onClick: () => setView('teams'), 'aria-label': t('teams'), title: t('teams') }),
            ),
          ),
          h('main', { className: 'bx-main' },
            botView && bot ? h(React.Fragment, null,
              h('header', { className: 'bx-head' },
                h('button', { type: 'button', className: 'bx-btn bx-btn-ghost bx-btn-icon', style: { display: compact ? 'inline-flex' : 'none' }, onClick: () => setSideOpen(open => !open), 'aria-label': t('bots') }, h(Icon, { name: 'users', size: 16 })),
                h(Avatar, { bot, size: 34, busy: Boolean(liveFor(bot.id)) }),
                h('div', { className: 'bx-head-main' },
                  h('span', { className: 'bx-head-name' }, bot.name),
                  h('span', { className: 'bx-head-role' },
                    (bot.role || '@' + bot.handle),
                    bot.teamId && teamOf(bot.teamId) ? ' · ' + teamOf(bot.teamId).name : '',
                    bot.dispatcher ? ' · ' + t('dispatcher') : '',
                  ),
                ),
                h('div', { className: 'bx-head-actions' },
                  h(Btn, { kind: 'ghost', size: 'sm', icon: 'spark', onClick: async () => { await run('bot.newTopic', { id: bot.id }); notify(t('newTopic')); }, disabled: busy, title: t('newTopicHint') }, t('newTopic')),
                  h(Btn, { kind: 'ghost', size: 'sm', icon: 'external', onClick: () => openSession(bot.sessionId), title: bot.sessionId ? t('openInHarness') : t('openInHarnessHint') }, t('openInHarness')),
                ),
              ),
              h('div', { className: 'bx-tabs', role: 'tablist' },
                botTabs.map(([id, label]) => h('button', { key: id, type: 'button', className: 'bx-tab', role: 'tab', 'aria-current': botTab === id ? 'true' : 'false', onClick: () => setBotTab(id) }, t(label))),
              ),
              botTab === 'chat' ? h(ChatPane, { bot, botsById, messages, t, lang, live: state.live, tasks: state.tasks, busy, onSend: sendMessage, onReply: () => {}, onOpenThread: setThreadId, threadId }) : null,
              botTab === 'profile' ? h(ProfilePane, { bot, t, lang, teams: state.teams, abilities: state.abilities || [], catalog: catalogFor, folder: actions?.folder || '', busy, onSave: saveBot, onDelete: removeBot, onNewTopic: async () => { await run('bot.newTopic', { id: bot.id }); notify(t('newTopic')) }, onOpenSession: openSession }) : null,
              botTab === 'tasks' ? h(TasksPage, { tasks: state.tasks, botsById, t, lang, botId: bot.id, onOpenTask: setTaskId }) : null,
              botTab === 'memory' ? h(MemoryPage, { state, t, lang, botId: bot.id, defaultScope: 'bot', busy, onAddNote: note => run('memory.add', note), onDeleteNote: id => run('memory.delete', { id }) }) : null,
            ) : null,
            botView && !bot ? h(Empty, { icon: 'bot', title: t('noBots'), hint: t('noBotsHint'), action: h('div', { className: 'bx-rowgap' }, h(Btn, { kind: 'primary', icon: 'plus', onClick: () => startNewBot('') }, t('newBot')), h(Btn, { icon: 'teams', onClick: () => setView('teams') }, t('hire'))) }) : null,
            !botView && view === 'teams' ? h(TeamsPage, {
              state, t, lang, busy,
              onHire: async id => { await run('team.hire', { templateId: id, lang }); notify(t('saved')) },
              onCreateTeam: draft => run('team.create', draft),
              onUpdateTeam: (id, patch) => run('team.update', { id, ...patch }),
              onDeleteTeam: id => run('team.delete', { id }),
              onAddBot: teamId => startNewBot(teamId),
              onOpenBot: openBot,
            }) : null,
            !botView && view === 'board' ? h(BoardPage, {
              state, t, lang, busy,
              onCreateCard: draft => run('card.create', draft),
              onUpdateCard: (id, patch) => run('card.update', { id, ...patch }),
              onDeleteCard: id => run('card.delete', { id }),
              onStartCard: async card => { const task = await run('task.start', { cardId: card.id }); if (task?.id) setTaskId(task.id); notify(t('saved')) },
              onCreateProject: draft => run('project.create', draft),
              onUpdateProject: (id, patch) => run('project.update', { id, ...patch }),
              onDeleteProject: id => run('project.delete', { id }),
              onOpenTask: setTaskId,
            }) : null,
            !botView && view === 'tasks' ? h(TasksPage, { tasks: state.tasks, botsById, t, lang, onOpenTask: setTaskId }) : null,
            !botView && view === 'memory' ? h(MemoryPage, { state, t, lang, botId, busy, onAddNote: note => run('memory.add', note), onDeleteNote: id => run('memory.delete', { id }) }) : null,
            !botView && view === 'usage' ? h(UsagePage, { state, t, lang }) : null,
            !botView && view === 'schedules' ? h(SchedulesPage, {
              state, t, lang, busy,
              onCreate: draft => run('schedule.create', draft),
              onUpdate: (id, patch) => run('schedule.update', { id, ...patch }),
              onDelete: id => run('schedule.delete', { id }),
            }) : null,
            !botView && view === 'settings' ? h(SettingsPage, { state, t, busy, onSave: patch => run('settings.update', patch) }) : null,
          ),
        ),
        currentThread ? h(ThreadDrawer, {
          bot, botsById, messages, rootId: currentThread.id, t, lang, live: liveFor(bot?.id), busy,
          onClose: () => setThreadId(null), onSend: sendMessage, onReply: () => {},
        }) : null,
        currentTask ? h(TaskDrawer, {
          task: currentTask, botsById, t, lang, busy,
          onClose: () => setTaskId(null),
          onOpenSession: openSession,
          onStop: id => run('task.stop', { id }),
          onRetry: id => run('task.retry', { id }),
          onMessage: (id, text) => run('task.message', { id, text }),
        }) : null,
        newBot ? h(Modal, {
          title: t('newBot'),
          onClose: () => setNewBot(null),
          wide: true,
          footer: h(React.Fragment, null,
            h(Btn, { kind: 'ghost', onClick: () => setNewBot(null) }, t('cancel')),
            h(Btn, { kind: 'primary', onClick: () => createBot(newBot), disabled: busy || newBot.name.trim() === '' }, busy ? t('saving') : t('create')),
          ),
        },
          h(BotFields, { draft: newBot, setDraft: setNewBot, t, lang, teams: state.teams, abilities: state.abilities || [], catalog: catalogFor, folder: actions?.folder || '' }),
        ) : null,
        toast ? h('div', { className: 'bx-toast', role: 'status' }, toast) : null,
      )
    }

    return {
      inject: ['workbenches', 'locale'],
      // The frame ignores extra keys; the package's own tests use them to render
      // pieces without a browser.
      __test: { Panel, ChatPane, ThreadDrawer, MessageRow, TeamsPage, BoardPage, TasksPage, TaskDrawer, MemoryPage, UsagePage, SchedulesPage, SettingsPage, BotFields, Avatar, ANIMALS, RichText, modelOptions, localized },
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-nx-bot: dictionaries')
        const t = ctx.locale.bind(NS)
        const Bound = props => Panel({ ...props, t })
        ctx.effect(() => ctx.workbenches.register({
          id: 'dsh-nx-bot',
          title: t('title'),
          panelTitle: t('panelTitle'),
          description: t('description'),
          icon: 'grid',
          frame: 'body',
        }, Bound), 'dsh-nx-bot: workbench')
      },
    }
  },
})