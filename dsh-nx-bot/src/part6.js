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