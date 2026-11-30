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
