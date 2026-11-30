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
