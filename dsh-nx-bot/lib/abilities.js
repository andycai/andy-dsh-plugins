/**
 * What a bot can do inside DeepSeek Harness, grouped the way a person thinks
 * about it. Turning an ability off denies its tools in that bot's own
 * conversations; tools this Harness does not have are simply skipped.
 *
 * @module dsh-nx-bot/lib/abilities
 */

const L = (en, zh) => ({ en, zh })

export const ABILITIES = [
  {
    id: 'web',
    name: L('Web search & reading', '联网搜索与阅读'),
    description: L('Search the web and read pages.', '搜索网络、阅读网页。'),
    tools: ['web_search', 'web_fetch'],
  },
  {
    id: 'files',
    name: L('Files', '读写文件'),
    description: L('Read, write, edit and search files in its workspace.', '在工作目录里读、写、改、搜文件。'),
    tools: ['read', 'write', 'edit', 'glob', 'grep', 'read_image'],
  },
  {
    id: 'code',
    name: L('Run commands & code', '运行命令与代码'),
    description: L('Run shell commands, scripts and background jobs.', '执行终端命令、脚本与后台任务。'),
    tools: ['bash', 'run_code', 'job_list', 'job_output', 'job_kill'],
  },
  {
    id: 'office',
    name: L('Office documents', 'Office 文档'),
    description: L('Make and check Word, Excel, PowerPoint and PDF files.', '生成并检查 Word、Excel、PPT 和 PDF。'),
    tools: ['office_render', 'office_convert', 'office_recalculate'],
  },
  {
    id: 'images',
    name: L('Image generation', 'AI 作图'),
    description: L('Draw pictures, posters and GIFs.', '画图、海报、动图。'),
    tools: ['generate_image'],
  },
  {
    id: 'delegate',
    name: L('Sub-agents & workflows', '子代理与工作流'),
    description: L('Split a big job across helper agents in its own conversation.', '在自己的会话里把大任务拆给子代理并行完成。'),
    tools: ['subagent', 'subagent_fork', 'workflow', 'send_message', 'wait_agent', 'list_agents', 'list_subagent_models', 'interrupt_agent'],
  },
  {
    id: 'schedule',
    name: L('Own schedules', '自建定时任务'),
    description: L('Create Harness scheduled tasks directly.', '直接创建 Harness 定时任务。'),
    tools: ['schedule_create', 'schedule_edit', 'schedule_list', 'schedule_view'],
  },
  {
    id: 'ask',
    name: L('Ask you questions', '向你提问'),
    description: L('Pause and ask you to choose or confirm.', '暂停下来请你选择或确认。'),
    tools: ['ask_user_question'],
  },
  {
    id: 'deliver',
    name: L('Hand over files', '交付文件'),
    description: L('Present finished files as cards you can open.', '把做好的文件以卡片形式交给你。'),
    tools: ['present'],
  },
  {
    id: 'plugins',
    name: L('Manage Harness plugins', '管理 Harness 插件'),
    description: L('Install or change Harness plugins.', '安装或修改 Harness 插件。'),
    tools: ['plugin_manager'],
    risky: true,
  },
]

/** The deny list for the abilities a bot has switched off. */
export function denyFor(disabledIds, extra = []) {
  const out = new Set(extra)
  for (const ability of ABILITIES) {
    if (!disabledIds.includes(ability.id)) continue
    for (const tool of ability.tools) out.add(tool)
  }
  return [...out]
}

/** The ability ids a deny list turns off completely. */
export function disabledAbilities(deny) {
  const set = new Set(deny)
  return ABILITIES.filter(ability => ability.tools.every(tool => set.has(tool))).map(ability => ability.id)
}

/** Every ability id. */
export const ABILITY_IDS = ABILITIES.map(ability => ability.id)
