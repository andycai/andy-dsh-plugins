/**
 * Browser half of Mengzi Knowledge.
 *
 * One workbench that manages a local markdown vault: a file tree, tabs, an
 * editor with split preview, full-text search, a quick switcher, wiki-links
 * with a backlink index, an outline and tags. All disk access goes through the
 * routes the bundle's Host half registers; this file never invents a path.
 *
 * The panel receives the frame's project folder through actions.folder, adopts
 * a folder with actions.setFolder, and otherwise keeps its own UI state.
 */

window.__ModuleLoader__.load({
  id: 'dsh-nx-mengzi',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useMemo, useRef, useState } = React

    const NS = 'dsh-nx-mengzi'
    const API = '/api/mengzi'
    const STORE = {
      vault: 'mengzi.vault.v1',
      recent: 'mengzi.recent.v1',
      recentNotes: 'mengzi.recent-notes.v1',
      tabs: 'mengzi.tabs.v1',
      expanded: 'mengzi.expanded.v1',
      inspector: 'mengzi.inspector.v1',
      view: 'mengzi.view.v1',
    }

    const zh = {
      title: '孟子知识库',
      panelTitle: '孟子知识库',
      description: '本地 Markdown 知识库：文件树、编辑、预览、全文搜索、双链与大纲。',
      vault: '知识库',
      changeVault: '更换知识库',
      openVault: '打开',
      pickFolder: '选择目录…',
      noPicker: '当前环境没有目录选择器，请直接输入绝对路径。',
      vaultPlaceholder: '/Users/you/notes',
      vaultHint: '输入一个本地文件夹的绝对路径，或使用目录选择器。',
      recentVaults: '最近打开',
      noRecent: '还没有打开过知识库。',
      forgetVault: '从最近列表中移除',
      gateTitle: '打开一个知识库',
      gateLead: '选择一个本地文件夹作为知识库。它下面的 Markdown 笔记会出现在文件树里，之后随时可以更换。',
      gateBullet1: '文件夹与笔记的新建、重命名、移动和删除；删除会移入 .trash。',
      gateBullet2: '编辑、分栏预览、自动保存与磁盘冲突提示。',
      gateBullet3: '全文搜索、快速切换、双链反向链接、大纲与标签。',
      gateFoot: '所有读写都限定在你选择的目录内。',
      loading: '正在读取…',
      failed: '读取失败，请重试。',
      retry: '重试',
      cancel: '取消',
      confirm: '确定',
      close: '关闭',
      save: '保存',
      saving: '正在保存…',
      saved: '已保存',
      unsaved: '未保存',
      newNote: '新建笔记',
      newFolder: '新建文件夹',
      rename: '重命名',
      delete: '删除',
      copyPath: '复制路径',
      copied: '已复制',
      clipboardFailed: '复制失败。',
      newNoteLabel: '笔记名称',
      newNoteHint: '不需要写 .md，会自动补上。',
      newFolderLabel: '文件夹名称',
      newFolderHint: '不能包含斜杠。',
      renameLabel: '新名称',
      renameHint: '笔记会保留 Markdown 扩展名。',
      deleteTitle: '删除这一项？',
      deleteBody: '“{name}” 会移入知识库的 .trash 文件夹，之后仍可以从磁盘恢复。',
      deleteTrash: '移入 .trash',
      deleteConfirm: '删除',
      files: '文件',
      sidebar: '侧边栏',
      showSidebar: '显示侧边栏',
      hideSidebar: '隐藏侧边栏',
      search: '搜索',
      filterPlaceholder: '筛选文件…',
      noMatches: '没有匹配的文件。',
      emptyVault: '这个知识库还没有笔记。',
      emptyVaultHint: '新建一篇笔记，开始记录。',
      noteCount: '{n} 篇笔记',
      folderCount: '{n} 个文件夹',
      truncated: '内容较多，只显示了一部分。',
      edit: '编辑',
      split: '分栏',
      preview: '预览',
      outline: '大纲',
      backlinks: '反向链接',
      tags: '标签',
      noOutline: '这篇笔记还没有标题。',
      noBacklinks: '还没有其他笔记链接到这里。',
      noTags: '知识库里还没有标签。',
      linksLoading: '正在建立链接索引…',
      linksFailed: '链接索引读取失败。',
      words: '字词',
      chars: '字符',
      updated: '更新于 {when}',
      quickTitle: '快速切换',
      quickPlaceholder: '输入笔记名称…',
      quickEmpty: '没有匹配的笔记。',
      quickHint: '↑↓ 选择 · Enter 打开 · Esc 关闭',
      searchPlaceholder: '搜索笔记内容…',
      searchInContent: '全文',
      searchCase: '区分大小写',
      searchRegex: '正则',
      searchEmpty: '输入关键词开始搜索。',
      searchResults: '{n} 个结果',
      searchTruncated: '结果较多，只显示前一部分。',
      searchFailed: '搜索失败。',
      matchLine: '第 {n} 行',
      matches: '{n} 行匹配',
      welcomeTitle: '孟子知识库',
      welcomeLead: '从左侧选择一篇笔记，或者新建一篇。',
      startWriting: '新建笔记',
      openQuick: '快速切换',
      searchVault: '搜索知识库',
      recentNotes: '最近更新',
      shortcuts: '快捷键',
      shortcutSave: '保存当前笔记',
      shortcutQuick: '快速切换',
      shortcutSearch: '搜索知识库',
      untitled: '未命名',
      newNoteDefault: '未命名.md',
      newFolderDefault: '新建文件夹',
      conflictTitle: '磁盘上的文件已改变',
      conflictBody: '这篇笔记在你编辑期间被其他程序修改了。选择保留哪一边。',
      conflictReload: '载入磁盘版本',
      conflictOverwrite: '用编辑器内容覆盖',
      notMarkdown: '这不是 Markdown 文件，只能以只读方式查看。',
      readonlyFile: '只读',
      missingNote: '这篇笔记打不开了，可能已被移动或删除。',
      deletedToTrash: '已移入 {rel}',
      movedTo: '已移动到 {rel}',
      createdNote: '已新建笔记',
      createdFolder: '已新建文件夹',
      renamedTo: '已重命名为 {name}',
      errorGeneric: '操作失败。',
      errorOutside: '这个路径不在知识库内。',
      errorMissing: '文件不存在，可能已被移动或删除。',
      errorExists: '同名文件或文件夹已经存在。',
      errorNotMarkdown: '只能创建或编辑 Markdown 笔记。',
      errorConflict: '文件已在磁盘上改变。',
      errorTooLarge: '文件太大。',
      errorBinary: '这不是文本文件。',
      errorInvalidRegex: '正则表达式无效。',
      errorInvalidName: '名称无效，不能包含斜杠。',
      errorVaultMissing: '这个目录不存在。',
      errorNotDir: '这不是一个文件夹。',
      errorInvalidRoot: '请输入绝对路径。',
      errorParentMissing: '目标文件夹不存在。',
      errorUnsupported: '不支持这个操作。',
      errorNotFile: '这不是一个文件。',
      unresolvedLink: '未找到链接目标：{target}',
      externalLink: '在浏览器中打开',
      menuNewNote: '在此新建笔记',
      menuNewFolder: '在此新建文件夹',
      menuRename: '重命名',
      menuDelete: '删除',
      menuCopy: '复制路径',
      menuOpen: '打开',
      dropToMove: '移动到这里',
      openInBrowser: '在浏览器中打开',
      copy: '复制',
      codeCopy: '复制代码',
      codeCopied: '已复制',
      props: '属性',
      calloutNote: '笔记',
      calloutTip: '提示',
      calloutWarning: '注意',
      calloutDanger: '危险',
      calloutInfo: '信息',
      calloutSuccess: '完成',
      calloutQuestion: '问题',
      calloutQuote: '引用',
      unknownVault: '知识库',
      tabLimit: '打开的标签太多了，请先关闭一些。',
      searchTip: '支持 #标签 与文件名匹配。',
      vaultPath: '目录：{path}',
      allNotes: '全部笔记',
      remove: '移除',
      noActiveNote: '没有打开的笔记',
      saveFailed: '保存失败。',
      noteMissingTitle: '笔记不可用',
      closeTab: '关闭标签',
      moreActions: '更多操作',
      dragHandle: '拖动以移动',
      filterEmpty: '没有匹配项。',
    }

    const en = {
      title: 'Mengzi Knowledge',
      panelTitle: 'Mengzi Knowledge',
      description: 'A local markdown knowledge base: tree, editing, preview, full-text search, wiki-links and outline.',
      vault: 'Vault',
      changeVault: 'Change vault',
      openVault: 'Open',
      pickFolder: 'Choose folder…',
      noPicker: 'This composition has no directory picker; type an absolute path instead.',
      vaultPlaceholder: '/Users/you/notes',
      vaultHint: 'Type the absolute path of a local folder, or use the picker.',
      recentVaults: 'Recently opened',
      noRecent: 'No vault has been opened yet.',
      forgetVault: 'Remove from recent list',
      gateTitle: 'Open a vault',
      gateLead: 'Pick a local folder as your vault. The markdown notes inside appear in the file tree, and you can change the vault at any time.',
      gateBullet1: 'Create, rename, move and delete folders and notes; deletes go to .trash.',
      gateBullet2: 'Editing, split preview, autosave and disk-conflict prompts.',
      gateBullet3: 'Full-text search, quick switcher, wiki-link backlinks, outline and tags.',
      gateFoot: 'Every read and write stays inside the folder you pick.',
      loading: 'Reading…',
      failed: 'That could not be read. Try again.',
      retry: 'Retry',
      cancel: 'Cancel',
      confirm: 'Confirm',
      close: 'Close',
      save: 'Save',
      saving: 'Saving…',
      saved: 'Saved',
      unsaved: 'Unsaved',
      newNote: 'New note',
      newFolder: 'New folder',
      rename: 'Rename',
      delete: 'Delete',
      copyPath: 'Copy path',
      copied: 'Copied',
      clipboardFailed: 'Copy failed.',
      newNoteLabel: 'Note name',
      newNoteHint: 'The .md extension is added for you.',
      newFolderLabel: 'Folder name',
      newFolderHint: 'Must not contain a slash.',
      renameLabel: 'New name',
      renameHint: 'Notes keep their markdown extension.',
      deleteTitle: 'Delete this item?',
      deleteBody: '" {name} " moves to the vault .trash folder; it can still be recovered from disk.',
      deleteTrash: 'Move to .trash',
      deleteConfirm: 'Delete',
      files: 'Files',
      sidebar: 'Sidebar',
      showSidebar: 'Show the sidebar',
      hideSidebar: 'Hide the sidebar',
      search: 'Search',
      filterPlaceholder: 'Filter files…',
      noMatches: 'No matching files.',
      emptyVault: 'This vault has no notes yet.',
      emptyVaultHint: 'Create a note to get started.',
      noteCount: '{n} notes',
      folderCount: '{n} folders',
      truncated: 'The vault is large; only part of it is shown.',
      edit: 'Edit',
      split: 'Split',
      preview: 'Preview',
      outline: 'Outline',
      backlinks: 'Backlinks',
      tags: 'Tags',
      noOutline: 'This note has no headings yet.',
      noBacklinks: 'No other note links here yet.',
      noTags: 'No tags in this vault yet.',
      linksLoading: 'Building the link index…',
      linksFailed: 'The link index could not be read.',
      words: 'words',
      chars: 'chars',
      updated: 'Updated {when}',
      quickTitle: 'Quick switcher',
      quickPlaceholder: 'Type a note name…',
      quickEmpty: 'No matching notes.',
      quickHint: 'Up/Down to choose · Enter to open · Esc to close',
      searchPlaceholder: 'Search note contents…',
      searchInContent: 'Contents',
      searchCase: 'Case',
      searchRegex: 'Regex',
      searchEmpty: 'Type a keyword to search.',
      searchResults: '{n} results',
      searchTruncated: 'Many results; only the beginning is shown.',
      searchFailed: 'The search failed.',
      matchLine: 'line {n}',
      matches: '{n} matching lines',
      welcomeTitle: 'Mengzi Knowledge',
      welcomeLead: 'Choose a note on the left, or create one.',
      startWriting: 'New note',
      openQuick: 'Quick switcher',
      searchVault: 'Search the vault',
      recentNotes: 'Recently updated',
      shortcuts: 'Shortcuts',
      shortcutSave: 'Save the current note',
      shortcutQuick: 'Quick switcher',
      shortcutSearch: 'Search the vault',
      untitled: 'Untitled',
      newNoteDefault: 'Untitled.md',
      newFolderDefault: 'New folder',
      conflictTitle: 'The file changed on disk',
      conflictBody: 'This note was modified by another program while you were editing. Choose which side to keep.',
      conflictReload: 'Load the disk version',
      conflictOverwrite: 'Keep my editor version',
      notMarkdown: 'This is not a markdown file; it is shown read-only.',
      readonlyFile: 'Read-only',
      missingNote: 'This note cannot be opened; it may have moved or been deleted.',
      deletedToTrash: 'Moved to {rel}',
      movedTo: 'Moved to {rel}',
      createdNote: 'Note created',
      createdFolder: 'Folder created',
      renamedTo: 'Renamed to {name}',
      errorGeneric: 'The operation failed.',
      errorOutside: 'That path is outside the vault.',
      errorMissing: 'That file does not exist; it may have moved or been deleted.',
      errorExists: 'A file or folder with that name already exists.',
      errorNotMarkdown: 'Only markdown notes can be created or edited.',
      errorConflict: 'The file changed on disk.',
      errorTooLarge: 'That file is too large.',
      errorBinary: 'That is not a text file.',
      errorInvalidRegex: 'That regular expression is not valid.',
      errorInvalidName: 'That name is not valid; it must not contain a slash.',
      errorVaultMissing: 'That directory does not exist.',
      errorNotDir: 'That path is not a folder.',
      errorInvalidRoot: 'Enter an absolute path.',
      errorParentMissing: 'The target folder does not exist.',
      errorUnsupported: 'That operation is not supported.',
      errorNotFile: 'That path is not a file.',
      unresolvedLink: 'Link target not found: {target}',
      externalLink: 'Open in the browser',
      menuNewNote: 'New note here',
      menuNewFolder: 'New folder here',
      menuRename: 'Rename',
      menuDelete: 'Delete',
      menuCopy: 'Copy path',
      menuOpen: 'Open',
      dropToMove: 'Move here',
      openInBrowser: 'Open in browser',
      copy: 'Copy',
      codeCopy: 'Copy code',
      codeCopied: 'Copied',
      props: 'Properties',
      calloutNote: 'Note',
      calloutTip: 'Tip',
      calloutWarning: 'Warning',
      calloutDanger: 'Danger',
      calloutInfo: 'Info',
      calloutSuccess: 'Done',
      calloutQuestion: 'Question',
      calloutQuote: 'Quote',
      unknownVault: 'Vault',
      tabLimit: 'Too many open tabs; close some first.',
      searchTip: 'Matches #tags and file names too.',
      vaultPath: 'Folder: {path}',
      allNotes: 'All notes',
      remove: 'Remove',
      noActiveNote: 'No note open',
      saveFailed: 'Saving failed.',
      noteMissingTitle: 'Note unavailable',
      closeTab: 'Close tab',
      moreActions: 'More actions',
      dragHandle: 'Drag to move',
      filterEmpty: 'No matches.',
    }

    /** localStorage, but never a reason to fail. */
    function readStore(key) {
      try {
        return localStorage.getItem(key)
      } catch {
        return null
      }
    }

    /** Write one storage value. */
    function writeStore(key, value) {
      try {
        localStorage.setItem(key, value)
      } catch {
        // Private mode or a full store: the workbench keeps working without it.
      }
    }

    /** Read JSON, falling back when the value is absent or corrupt. */
    function readJson(key, fallback) {
      const raw = readStore(key)
      if (raw === null || raw === '') return fallback
      try {
        return JSON.parse(raw)
      } catch {
        return fallback
      }
    }

    /** Write JSON. */
    function writeJson(key, value) {
      writeStore(key, JSON.stringify(value))
    }

    /** One API call. GET puts params in the query; POST sends JSON. */
    async function request(route, params = {}, options = {}) {
      const method = options.method ?? 'GET'
      const url = new URL(API + '/' + route, document.baseURI)
      const init = {
        method,
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { accept: 'application/json' },
      }
      if (method === 'POST') {
        init.headers['content-type'] = 'application/json'
        init.body = JSON.stringify(params)
      } else {
        for (const key of Object.keys(params)) {
          const value = params[key]
          if (value === undefined || value === null) continue
          url.searchParams.set(key, String(value))
        }
      }
      const response = await fetch(url.href, init)
      let value = {}
      try {
        value = await response.json()
      } catch {
        value = {}
      }
      if (!response.ok || value.ok !== true) {
        const error = value?.error ?? {}
        throw Object.assign(
          new Error(typeof error.message === 'string' ? error.message : 'HTTP ' + String(response.status)),
          { code: typeof error.code === 'string' ? error.code : 'request-failed', status: response.status, mtime: error.mtime },
        )
      }
      return value
    }

    const api = {
      vault: root => request('vault', { root }),
      tree: root => request('tree', { root }),
      read: (root, path) => request('read', { root, path }),
      write: (root, path, text, baseMtime) => request('write', { root, path, text, baseMtime }, { method: 'POST' }),
      create: (root, path, kind, text) => request('create', { root, path, kind, text }, { method: 'POST' }),
      rename: (root, from, to) => request('rename', { root, from, to }, { method: 'POST' }),
      remove: (root, path) => request('remove', { root, path }, { method: 'POST' }),
      search: (root, q, options = {}) => request('search', {
        root,
        q,
        content: options.content === false ? '0' : '1',
        case: options.case === true ? '1' : '0',
        regex: options.regex === true ? '1' : '0',
      }),
      links: root => request('links', { root }),
    }

    /* ---- paths ------------------------------------------------------- */

    /** The separator a path uses. */
    function separatorOf(path) {
      return path.includes('\\') && !path.includes('/') ? '\\' : '/'
    }

    /** Join a directory and a name. */
    function joinPath(dir, name) {
      if (dir === '') return name
      const separator = separatorOf(dir)
      return dir.endsWith(separator) ? dir + name : dir + separator + name
    }

    /** The last component of a path. */
    function baseName(path) {
      const trimmed = path.replace(/[\\/]+$/, '')
      const at = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'))
      return at < 0 ? trimmed : trimmed.slice(at + 1)
    }

    /** The directory part of a path, or '' at a root. */
    function dirName(path) {
      const trimmed = path.replace(/[\\/]+$/, '')
      const at = Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\'))
      if (at < 0) return ''
      if (at === 0) return trimmed.slice(0, 1)
      const parent = trimmed.slice(0, at)
      return /^[a-zA-Z]:$/.test(parent) ? parent + '\\' : parent
    }

    /** The display stem of a note name. */
    function stemOf(name) {
      return name.replace(/\.(md|markdown|mdx)$/i, '')
    }

    /** Whether a path is the same as, or under, a directory. */
    function isInsidePath(parent, child) {
      if (parent === child) return true
      return child.startsWith(parent.endsWith(separatorOf(parent)) ? parent : parent + separatorOf(parent))
    }

    /** A path relative to the vault, with forward slashes. */
    function relativeTo(root, path) {
      if (!isInsidePath(root, path)) return path
      if (path === root) return ''
      const cut = path.slice(root.length).replace(/^[\\/]+/, '')
      return cut.split(/[\\/]/).join('/')
    }

    /** Normalise a relative link target (handles ./ and ../). */
    function resolveRelative(dir, target) {
      let value = String(target).trim()
      if (value === '') return dir
      try {
        value = decodeURIComponent(value)
      } catch {
        // Keep the literal target.
      }
      value = value.replace(/\\/g, '/')
      if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(value) || value.startsWith('/')) return value
      const parts = dir === '' ? [] : dir.replace(/\\/g, '/').split('/')
      for (const part of value.split('/')) {
        if (part === '' || part === '.') continue
        if (part === '..') {
          if (parts.length > 1) parts.pop()
          continue
        }
        parts.push(part)
      }
      return parts.join('/')
    }

    /** A note name from user input: adds .md, refuses slashes. */
    function noteName(value) {
      const trimmed = String(value).trim()
      if (trimmed === '' || trimmed === '.' || trimmed === '..') return null
      if (trimmed.includes('/') || trimmed.includes('\\')) return null
      if (trimmed.includes('\0')) return null
      return /\.(md|markdown|mdx)$/i.test(trimmed) ? trimmed : trimmed + '.md'
    }

    /** A folder name from user input. */
    function folderName(value) {
      const trimmed = String(value).trim()
      if (trimmed === '' || trimmed === '.' || trimmed === '..') return null
      if (trimmed.includes('/') || trimmed.includes('\\')) return null
      if (trimmed.includes('\0')) return null
      return trimmed
    }

    /* ---- small helpers ----------------------------------------------- */

    /** A fuzzy score for the quick switcher: higher is better, -1 is no match. */
    function fuzzyScore(query, text) {
      const q = String(query).toLowerCase()
      const t = String(text).toLowerCase()
      if (q === '') return 0
      const direct = t.indexOf(q)
      if (direct >= 0) return 1000 - direct - (t.length - q.length) * 0.1
      let qi = 0
      let score = 0
      let streak = 0
      for (let ti = 0; ti < t.length && qi < q.length; ti += 1) {
        if (t[ti] === q[qi]) {
          score += 10 + streak * 5
          streak += 1
          qi += 1
        } else {
          streak = 0
        }
      }
      return qi === q.length ? score - t.length * 0.05 : -1
    }

    /** Flatten a file tree into its notes. */
    function flattenNotes(entries, into = []) {
      for (const entry of entries) {
        if (entry.isDir) flattenNotes(entry.children ?? [], into)
        else into.push(entry)
      }
      return into
    }

    /** Headings in a note, with their source line. */
    function outlineOf(text) {
      const result = []
      let fence = false
      text.split(/\r?\n/).forEach((line, index) => {
        if (FENCE_OPEN.test(line)) {
          fence = !fence
          return
        }
        if (fence) return
        const match = line.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/)
        if (match !== null) result.push({ level: match[1].length, text: match[2].trim(), line: index + 1 })
      })
      return result
    }

    /** The source line of a heading, matched by its text. */
    function headingLine(text, heading) {
      const wanted = String(heading).trim().toLowerCase()
      const outline = outlineOf(text)
      const found = outline.find(item => item.text.toLowerCase() === wanted)
        ?? outline.find(item => item.text.toLowerCase().includes(wanted))
      return found?.line ?? null
    }

    /** A rough word count that is fair to Chinese and English. */
    function wordCount(text) {
      const cjk = (text.match(/[\u3400-\u9fff\uf900-\ufaff]/g) ?? []).length
      const latin = (text.replace(/[\u3400-\u9fff\uf900-\ufaff]/g, ' ').match(/[A-Za-z0-9_']+/g) ?? []).length
      return cjk + latin
    }

    /** A compact date for the inspector and status bar. */
    function formatWhen(ms, locale) {
      if (typeof ms !== 'number' || !Number.isFinite(ms) || ms <= 0) return ''
      try {
        return new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }).format(new Date(ms))
      } catch {
        return ''
      }
    }

    /** A stable language for Intl formatting. */
    function localeName() {
      try {
        return navigator.language || 'en'
      } catch {
        return 'en'
      }
    }

    /** Friendly text for one API failure. */
    const FAILURE_KEYS = {
      'outside-vault': 'errorOutside',
      'outside-root': 'errorOutside',
      'vault-missing': 'errorVaultMissing',
      'vault-not-directory': 'errorNotDir',
      'invalid-root': 'errorInvalidRoot',
      'invalid-path': 'errorInvalidName',
      'path-missing': 'errorMissing',
      'parent-missing': 'errorParentMissing',
      exists: 'errorExists',
      'not-markdown': 'errorNotMarkdown',
      conflict: 'errorConflict',
      'too-large': 'errorTooLarge',
      binary: 'errorBinary',
      'invalid-regex': 'errorInvalidRegex',
      'invalid-name': 'errorInvalidName',
      'invalid-target': 'errorInvalidName',
      'not-a-file': 'errorNotFile',
      'not-a-directory': 'errorNotDir',
      unsupported: 'errorUnsupported',
    }

    /** Translate an API failure. */
    function failureText(t, error) {
      const key = error && typeof error.code === 'string' ? FAILURE_KEYS[error.code] : undefined
      if (key !== undefined) return t(key)
      if (error instanceof Error && error.message !== '' && !/^HTTP /u.test(error.message)) return error.message
      return t('errorGeneric')
    }

    /* ---- markdown rendering ------------------------------------------ */

    /** A fence opener: three backticks or three tildes. */
    const FENCE_OPEN = /^\s*(```|~~~)/

    /** Whether a line starts a block the paragraph collector must stop at. */
    function startsBlock(line) {
      return /^\s*$/.test(line)
        || FENCE_OPEN.test(line)
        || /^\s{0,3}#{1,6}\s+/.test(line)
        || /^\s{0,3}(?:---|\*\*\*|___)\s*$/.test(line)
        || /^\s{0,3}>/.test(line)
        || /^\s*(?:[-*+]|\d+[.)])\s+/.test(line)
        || /^\s*\|/.test(line)
    }

    /** Inline markup: images, links, wiki-links, code, emphasis, marks. */
    // Non-greedy emphasis: the content of **bold** may contain *italic*, and
    // nesting is resolved by recursing into the captured span.
    const INLINE = /!\[\[([^\]]+)\]\]|\[\[([^\]]+)\]\]|!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)|`([^`]+)`|\*\*([\s\S]+?)\*\*|__([\s\S]+?)__|~~([^~]+)~~|==([^=]+)==|\*([^*\n]+?)\*|_([^_\n]+?)_/g

    /** Split a wiki-link body into its target and its display alias. */
    function splitWiki(inner) {
      const bar = inner.indexOf('|')
      if (bar < 0) return { target: inner.trim(), alias: '' }
      return { target: inner.slice(0, bar).trim(), alias: inner.slice(bar + 1).trim() }
    }

    /** Whether a path looks like an image the asset route can serve. */
    function isImagePath(path) {
      return /\.(png|jpe?g|gif|webp|avif|bmp|svg)$/i.test(String(path))
    }

    /** Whether a link target is already an absolute URL. */
    function isRemoteUrl(value) {
      return /^(?:https?:|data:|mailto:)/i.test(String(value))
    }

    /**
     * Render one line of inline markup.
     *
     * React nodes rather than HTML: a note is untrusted text from disk, and
     * never reaching innerHTML means a note cannot inject markup into the app.
     */
    function renderInline(text, ctx, keyBase) {
      const nodes = []
      let last = 0
      let index = 0
      // A fresh expression per call: renderInline recurses for nested emphasis,
      // and a shared global regex would have its lastIndex reset underneath.
      const pattern = new RegExp(INLINE.source, 'g')
      let match
      while ((match = pattern.exec(text)) !== null) {
        if (match.index > last) nodes.push(text.slice(last, match.index))
        last = match.index + match[0].length
        const key = keyBase + '-i' + String(index)
        index += 1
        if (match[1] !== undefined) {
          // ![[embed]]
          const { target, alias } = splitWiki(match[1])
          if (isImagePath(target)) {
            nodes.push(h('img', { key, className: 'mz-md-img', src: ctx.imageSrc(target), alt: alias || target, loading: 'lazy' }))
          } else {
            nodes.push(renderWiki(target, alias || target, ctx, key))
          }
        } else if (match[2] !== undefined) {
          const { target, alias } = splitWiki(match[2])
          nodes.push(renderWiki(target, alias || target, ctx, key))
        } else if (match[3] !== undefined) {
          const source = match[4]
          if (isImagePath(source)) {
            // A remote image is not a vault asset: fetching it through the
            // asset route would just 404 it.
            nodes.push(h('img', {
              key, className: 'mz-md-img', alt: match[3], loading: 'lazy',
              src: isRemoteUrl(source) ? source : ctx.imageSrc(source),
            }))
          } else {
            nodes.push(h('span', { key, className: 'mz-md-text' }, match[3] === '' ? source : match[3]))
          }
        } else if (match[5] !== undefined) {
          nodes.push(renderLink(match[5] === '' ? match[6] : match[5], match[6], ctx, key))
        } else if (match[7] !== undefined) {
          nodes.push(h('code', { key, className: 'mz-md-code' }, match[7]))
        } else if (match[8] !== undefined) {
          nodes.push(h('strong', { key }, renderInline(match[8], ctx, key)))
        } else if (match[9] !== undefined) {
          nodes.push(h('strong', { key }, renderInline(match[9], ctx, key)))
        } else if (match[10] !== undefined) {
          nodes.push(h('del', { key }, renderInline(match[10], ctx, key)))
        } else if (match[11] !== undefined) {
          nodes.push(h('mark', { key }, renderInline(match[11], ctx, key)))
        } else if (match[12] !== undefined) {
          nodes.push(h('em', { key }, renderInline(match[12], ctx, key)))
        } else if (match[13] !== undefined) {
          nodes.push(h('em', { key }, renderInline(match[13], ctx, key)))
        }
      }
      if (last < text.length) nodes.push(text.slice(last))
      return nodes
    }

    /** A wiki-link: resolves to a note, a heading inside one, or a missing target. */
    function renderWiki(target, alias, ctx, key) {
      const resolved = ctx.resolve(target)
      if (resolved === null) {
        return h('span', { key, className: 'mz-md-link mz-md-link-missing', title: ctx.t('unresolvedLink', { target }) }, alias)
      }
      return h('button', {
        key,
        type: 'button',
        className: 'mz-md-link',
        title: resolved.heading === null ? resolved.rel : resolved.rel + '#' + resolved.heading,
        onClick: event => { event.preventDefault(); ctx.open(resolved.path, resolved.heading) },
      }, alias)
    }

    /** A normal markdown link: notes open in a tab, URLs open in a browser. */
    function renderLink(label, target, ctx, key) {
      const value = String(target).trim()
      if (/^(?:https?:|mailto:)/i.test(value)) {
        return h('a', { key, className: 'mz-md-link', href: value, target: '_blank', rel: 'noreferrer noopener' }, label)
      }
      const note = ctx.linkToNote(value)
      if (note === null) {
        return h('span', { key, className: 'mz-md-link mz-md-link-missing', title: value }, label)
      }
      return h('button', {
        key,
        type: 'button',
        className: 'mz-md-link',
        title: note.rel,
        onClick: event => { event.preventDefault(); ctx.open(note.path, note.heading) },
      }, label)
    }

    /** Render a whole note body as React nodes. */
    function renderMarkdown(text, ctx) {
      const blocks = []
      let body = text
      // Frontmatter is not rendered, but heading anchors must still point at the
      // line the outline reports, which counts from the top of the file.
      let lineOffset = 0
      if (/^\uFEFF?---\r?\n/.test(body)) {
        const close = body.indexOf('\n---', 4)
        if (close >= 0) {
          const end = body.indexOf('\n', close + 1)
          const cut = end >= 0 ? end + 1 : body.length
          lineOffset = body.slice(0, cut).split('\n').length - 1
          body = body.slice(cut)
        }
      }
      const lines = body.split(/\r?\n/)
      let index = 0
      let block = 0
      const nextKey = () => 'b' + String(block++)

      while (index < lines.length) {
        const line = lines[index]
        if (/^\s*$/.test(line)) {
          index += 1
          continue
        }

        const fence = line.match(/^\s*(```|~~~)\s*([\w+-]*)/)
        if (fence !== null) {
          const marker = fence[1]
          const language = fence[2]
          const code = []
          index += 1
          while (index < lines.length && !new RegExp('^\\s*' + marker).test(lines[index])) {
            code.push(lines[index])
            index += 1
          }
          index += 1
          blocks.push(h(CodeBlock, { key: nextKey(), code: code.join('\n'), language, t: ctx.t }))
          continue
        }

        const heading = line.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/)
        if (heading !== null) {
          const level = heading[1].length
          const id = 'mz-h-' + String(index + 1 + lineOffset)
          blocks.push(h('h' + String(level), { key: nextKey(), id, className: 'mz-md-h mz-md-h' + String(level) },
            renderInline(heading[2], ctx, 'h' + String(index))))
          index += 1
          continue
        }

        if (/^\s{0,3}(?:---|\*\*\*|___)\s*$/.test(line)) {
          blocks.push(h('hr', { key: nextKey(), className: 'mz-md-hr' }))
          index += 1
          continue
        }

        if (/^\s{0,3}>/.test(line)) {
          const quoted = []
          while (index < lines.length && /^\s{0,3}>/.test(lines[index])) {
            quoted.push(lines[index].replace(/^\s{0,3}>\s?/, ''))
            index += 1
          }
          const callout = quoted[0].match(/^\[!(\w+)\][+-]?\s*(.*)$/)
          if (callout !== null) {
            const kind = callout[1].toLowerCase()
            const title = callout[2].trim()
            const rest = quoted.slice(1).join('\n')
            blocks.push(h('div', { key: nextKey(), className: 'mz-md-callout mz-md-callout-' + kind },
              h('div', { className: 'mz-md-callout-title' }, title === '' ? calloutLabel(ctx.t, kind) : title),
              h('div', { className: 'mz-md-callout-body' }, renderMarkdown(rest, ctx))))
          } else {
            blocks.push(h('blockquote', { key: nextKey(), className: 'mz-md-quote' }, renderMarkdown(quoted.join('\n'), ctx)))
          }
          continue
        }

        if (/^\s*\|/.test(line) && index + 1 < lines.length && /^\s*\|?[\s:-]+\|[\s:|-]*$/.test(lines[index + 1])) {
          const rows = []
          const header = splitRow(line)
          index += 2
          while (index < lines.length && /^\s*\|/.test(lines[index])) {
            rows.push(splitRow(lines[index]))
            index += 1
          }
          blocks.push(h('div', { key: nextKey(), className: 'mz-md-table-wrap' },
            h('table', { className: 'mz-md-table' },
              h('thead', null, h('tr', null, header.map((cell, cellIndex) => h('th', { key: 'th' + String(cellIndex) }, renderInline(cell, ctx, 'th' + String(cellIndex)))))),
              rows.length === 0 ? null : h('tbody', null, rows.map((row, rowIndex) => h('tr', { key: 'tr' + String(rowIndex) },
                row.map((cell, cellIndex) => h('td', { key: 'td' + String(cellIndex) }, renderInline(cell, ctx, 'td' + String(rowIndex) + '-' + String(cellIndex))))))))))
          continue
        }

        if (/^\s*(?:[-*+]|\d+[.)])\s+/.test(line)) {
          const parsed = parseList(lines, index, ctx, 0)
          blocks.push(parsed.node)
          index = parsed.next
          continue
        }

        const paragraph = []
        while (index < lines.length && !startsBlock(lines[index])) {
          paragraph.push(lines[index].trim())
          index += 1
        }
        if (paragraph.length === 0) {
          // A line that starts a block the loop did not claim: keep it as text
          // rather than dropping it.
          paragraph.push(line.trim())
          index += 1
        }
        const joined = paragraph.join('\n')
        blocks.push(h('p', { key: nextKey(), className: 'mz-md-p' },
          joined.split('\n').map((part, partIndex) => h('span', { key: 'sp' + String(partIndex) },
            partIndex === 0 ? null : h('br'),
            renderInline(part, ctx, 'p' + String(block) + '-' + String(partIndex))))))
      }
      return blocks
    }

    /** Split one table row into cells. */
    function splitRow(line) {
      return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(cell => cell.trim())
    }

    /** The localised title of a callout kind. */
    function calloutLabel(t, kind) {
      const keys = {
        note: 'calloutNote', tip: 'calloutTip', warning: 'calloutWarning', danger: 'calloutDanger',
        info: 'calloutInfo', success: 'calloutSuccess', question: 'calloutQuestion', quote: 'calloutQuote',
      }
      const key = keys[kind] ?? 'calloutNote'
      return t(key)
    }

    /**
     * Parse one list, including nested items.
     *
     * Nesting is decided by indentation, which is how both Obsidian and Common
     * Markdown write it; a continuation line belongs to the item above it.
     */
    function parseList(lines, start, ctx, depth) {
      const ordered = /^\s*\d+[.)]\s+/.test(lines[start])
      const items = []
      let index = start
      const indentOf = line => line.match(/^\s*/)[0].replace(/\t/g, '  ').length
      const baseIndent = indentOf(lines[start])
      while (index < lines.length) {
        const line = lines[index]
        if (/^\s*$/.test(line)) {
          const next = index + 1
          if (next < lines.length && /^\s*(?:[-*+]|\d+[.)])\s+/.test(lines[next]) && indentOf(lines[next]) >= baseIndent) {
            index = next
            continue
          }
          break
        }
        if (!/^\s*(?:[-*+]|\d+[.)])\s+/.test(line)) break
        if (indentOf(line) < baseIndent) break
        if (indentOf(line) > baseIndent) break
        if (/^\s*(?:[-*+]|\d+[.)])\s+/.test(line) && /^\s*\d+[.)]\s+/.test(line) !== ordered) {
          // A different marker at the same level starts a new list.
          break
        }
        const content = line.replace(/^\s*(?:[-*+]|\d+[.)])\s+/, '')
        const task = content.match(/^\[([ xX])\]\s+(.*)$/)
        const itemLines = []
        index += 1
        while (index < lines.length) {
          const follow = lines[index]
          if (/^\s*$/.test(follow)) break
          if (/^\s*(?:[-*+]|\d+[.)])\s+/.test(follow)) break
          if (startsBlock(follow)) break
          itemLines.push(follow.trim())
          index += 1
        }
        const firstText = task === null ? content : task[2]
        const parts = [renderInline(firstText, ctx, 'li' + String(items.length))]
        if (itemLines.length > 0) parts.push(' ', renderInline(itemLines.join(' '), ctx, 'li2' + String(items.length)))
        items.push(h('li', { key: 'li' + String(items.length), className: task === null ? 'mz-md-li' : 'mz-md-li mz-md-task' },
          task === null ? null : h('span', { className: 'mz-md-check', 'aria-hidden': true }, /[xX]/.test(task[1]) ? '☑' : '☐'),
          parts))
        if (index < lines.length && /^\s*$/.test(lines[index])) {
          const ahead = lines[index + 1]
          if (ahead === undefined || !/^\s*(?:[-*+]|\d+[.)])\s+/.test(ahead) || indentOf(ahead) !== baseIndent) break
          index += 1
        }
      }
      const tag = ordered ? 'ol' : 'ul'
      return { node: h(tag, { key: 'list' + String(start) + '-' + String(depth), className: 'mz-md-list' }, items), next: index }
    }

    /* ---- icons -------------------------------------------------------- */

    /** Stroke glyphs, sized by CSS, coloured by currentColor. */
    const ICONS = {
      files: ['M4 3.5h5l1.8 2H20v13H4z'],
      search: ['M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13z', 'M15.4 15.4 20 20'],
      plus: ['M12 5v14', 'M5 12h14'],
      folder: ['M3.5 6.5h5l1.8 2h9.2v9.5h-16z'],
      note: ['M6 3.5h7l5 5v12H6z', 'M13 3.5V9h5'],
      close: ['M6 6l12 12', 'M18 6 6 18'],
      chevron: ['M9 5l6 7-6 7'],
      down: ['M5 9l7 6 7-6'],
      edit: ['M4 20h4L20 8l-4-4L4 16z'],
      eye: ['M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z', 'M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z'],
      split: ['M4 4.5h16v15H4z', 'M12 4.5v15'],
      list: ['M4 6h16', 'M4 12h16', 'M4 18h10'],
      link: ['M9.5 14.5 14.5 9.5', 'M11 6.5l1.6-1.6a4 4 0 0 1 5.6 5.6L16.5 12', 'M13 17.5l-1.6 1.6a4 4 0 0 1-5.6-5.6L7.5 12'],
      tag: ['M3.5 3.5h8l9 9-8.5 8.5-8.5-8.5z', 'M7.5 8.5h.01'],
      refresh: ['M20 12a8 8 0 1 1-2.4-5.7', 'M20 4v4h-4'],
      more: ['M6 12h.01', 'M12 12h.01', 'M18 12h.01'],
      trash: ['M4 7h16', 'M9 7V4.5h6V7', 'M6.5 7l1 13h9l1-13'],
      pencil: ['M4 20h4L20 8l-4-4L4 16z'],
      external: ['M14 4h6v6', 'M20 4 11 13', 'M19 14v6H4V5h6'],
      check: ['M4 12.5 9 17.5 20 6.5'],
      copy: ['M9 9h11v11H9z', 'M4 15V4h11'],
      folderOpen: ['M3.5 8.5h17l-2 9h-15z', 'M3.5 8.5V5h5l1.8 2h6.7v1.5'],
      panel: ['M3.5 4.5h17v15h-17z', 'M9 4.5v15'],
      sidebar: ['M3.5 4.5h17v15h-17z', 'M15 4.5v15'],
      vault: ['M4 7.5c0-1.4 3.6-2.5 8-2.5s8 1.1 8 2.5v9c0 1.4-3.6 2.5-8 2.5s-8-1.1-8-2.5z', 'M4 7.5c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5', 'M4 12c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5'],
      info: ['M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z', 'M12 11v6', 'M12 7.5h.01'],
      arrowLeft: ['M19 12H5', 'M11 6l-6 6 6 6'],
      arrowRight: ['M5 12h14', 'M13 6l6 6-6 6'],
    }

    /** Draw one icon. */
    function Icon({ name, size = 15 }) {
      const shapes = ICONS[name] ?? ICONS.note
      return h('svg', {
        viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor',
        strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false',
      }, shapes.map((d, index) => h('path', { key: index, d })))
    }

    /* ---- the stylesheet ----------------------------------------------- */

    const STYLES = `
.mz-root { position: relative; container-type: inline-size; display: flex; flex-direction: column; height: 100%; min-height: 0; overflow: hidden; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-base); font-size: 13.5px; line-height: 1.5; }
.mz-root *, .mz-root *::before, .mz-root *::after { box-sizing: border-box; }
.mz-topbar { flex: none; display: flex; align-items: center; gap: 8px; padding: 7px 10px; border-bottom: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); min-height: 44px; }
.mz-brand { display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1 1 220px; }
.mz-brand-mark { flex: none; display: grid; place-items: center; width: 26px; height: 26px; border-radius: 7px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent); color: var(--dsw-alias-brand-primary); }
.mz-brand-text { display: grid; min-width: 0; gap: 1px; }
.mz-brand-name { font-weight: 640; font-size: 13.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mz-brand-path { font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 10.5px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; direction: rtl; text-align: left; }
.mz-top-actions { display: flex; align-items: center; gap: 4px; flex: none; }
.mz-btn { display: inline-flex; align-items: center; justify-content: center; gap: 5px; font: inherit; font-size: 12.5px; font-weight: 550; padding: 4px 9px; min-height: 28px; border-radius: 7px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); cursor: pointer; white-space: nowrap; }
.mz-btn:hover:not([disabled]) { border-color: var(--dsw-alias-brand-primary); }
.mz-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.mz-btn[disabled] { opacity: .45; cursor: default; }
.mz-btn-primary { background: var(--dsw-alias-brand-primary); border-color: transparent; color: var(--dsw-alias-bg-base); }
.mz-btn-primary:hover:not([disabled]) { filter: brightness(1.06); }
.mz-btn-ghost { background: transparent; border-color: transparent; color: var(--dsw-alias-label-secondary); }
.mz-btn-ghost:hover:not([disabled]) { background: var(--dsw-alias-interactive-bg-hover); color: var(--dsw-alias-label-primary); border-color: transparent; }
.mz-btn-icon { width: 28px; min-width: 28px; padding: 0; }
.mz-btn-danger { color: var(--dsw-alias-state-error-primary); }
.mz-btn-danger:hover:not([disabled]) { border-color: var(--dsw-alias-state-error-primary); }
.mz-sep { width: 1px; height: 18px; background: var(--dsw-alias-border-l1); margin: 0 3px; flex: none; }
.mz-body { flex: 1 1 auto; display: flex; min-height: 0; min-width: 0; }
.mz-side { flex: none; width: 292px; display: flex; flex-direction: column; min-height: 0; border-right: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }
.mz-side[data-open="false"] { display: none; }
.mz-side-tabs { flex: none; display: flex; align-items: center; gap: 2px; padding: 6px 8px 0; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.mz-side-tab { font: inherit; font-size: 12.5px; font-weight: 560; padding: 6px 10px 7px; border: 0; border-bottom: 2px solid transparent; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; display: inline-flex; align-items: center; gap: 5px; }
.mz-side-tab[aria-selected="true"] { color: var(--dsw-alias-label-primary); border-bottom-color: var(--dsw-alias-brand-primary); }
.mz-side-tab:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }
.mz-side-tab-spacer { flex: 1 1 auto; }
.mz-side-actions { flex: none; display: flex; align-items: center; gap: 3px; padding: 6px 8px; }
.mz-filter { flex: 1 1 auto; min-width: 0; font: inherit; font-size: 12.5px; padding: 4px 8px; min-height: 28px; border-radius: 7px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); }
.mz-filter:focus-visible { outline: none; border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent); }
.mz-side-scroll { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 2px 4px 20px; }
.mz-tree { display: flex; flex-direction: column; }
.mz-node { display: flex; flex-direction: column; }
.mz-node-row { display: flex; align-items: center; gap: 4px; width: 100%; padding: 3px 6px 3px 2px; border: 0; border-radius: 6px; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; min-height: 26px; }
.mz-node-row:hover { background: var(--dsw-alias-interactive-bg-hover); }
.mz-node-row:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }
.mz-node-row[aria-current="true"] { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 14%, transparent); color: var(--dsw-alias-label-primary); }
.mz-node-row.mz-drop { outline: 2px dashed var(--dsw-alias-brand-primary); outline-offset: -2px; }
.mz-caret { flex: none; width: 16px; height: 16px; display: grid; place-items: center; color: var(--dsw-alias-label-secondary); transition: transform .12s ease; }
.mz-caret[data-open="true"] { transform: rotate(90deg); }
.mz-caret[data-empty="true"] { visibility: hidden; }
.mz-node-icon { flex: none; display: grid; place-items: center; color: var(--dsw-alias-label-secondary); width: 16px; }
.mz-node-name { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 13px; }
.mz-node-more { flex: none; width: 22px; height: 22px; display: grid; place-items: center; border: 0; border-radius: 5px; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; opacity: 0; }
.mz-node-row:hover .mz-node-more, .mz-node-more:focus-visible { opacity: 1; }
.mz-node-more:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.mz-empty { padding: 14px 10px; color: var(--dsw-alias-label-secondary); font-size: 12.5px; display: grid; gap: 8px; }
.mz-empty-actions { display: flex; gap: 6px; flex-wrap: wrap; }
.mz-main { flex: 1 1 auto; display: flex; flex-direction: column; min-width: 0; min-height: 0; background: var(--dsw-alias-bg-base); }
.mz-tabs { flex: none; display: flex; align-items: stretch; gap: 1px; min-height: 34px; padding: 0 6px; overflow-x: auto; border-bottom: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); scrollbar-width: thin; }
.mz-tab { display: inline-flex; align-items: center; gap: 6px; max-width: 220px; padding: 5px 6px 5px 10px; border: 0; border-bottom: 2px solid transparent; background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; font-size: 12.5px; cursor: pointer; white-space: nowrap; }
.mz-tab[aria-selected="true"] { color: var(--dsw-alias-label-primary); border-bottom-color: var(--dsw-alias-brand-primary); background: var(--dsw-alias-bg-base); }
.mz-tab:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }
.mz-tab-title { overflow: hidden; text-overflow: ellipsis; max-width: 168px; }
.mz-tab-close { flex: none; width: 18px; height: 18px; display: grid; place-items: center; border: 0; border-radius: 4px; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; }
.mz-tab-close:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
.mz-dot { flex: none; width: 6px; height: 6px; border-radius: 50%; background: var(--dsw-alias-state-warn-primary); }
.mz-toolbar { flex: none; display: flex; align-items: center; gap: 6px; padding: 5px 10px; border-bottom: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-base); flex-wrap: wrap; }
.mz-toolbar-spacer { flex: 1 1 auto; }
.mz-tool-path { font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 11px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 46%; }
.mz-seg { display: inline-flex; padding: 2px; gap: 2px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }
.mz-seg-btn { display: inline-flex; align-items: center; gap: 5px; font: inherit; font-size: 12px; font-weight: 550; padding: 3px 8px; min-height: 24px; border: 0; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; }
.mz-seg-btn[aria-pressed="true"] { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); box-shadow: 0 1px 2px rgba(0,0,0,.12); }
.mz-seg-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }
.mz-work { flex: 1 1 auto; display: flex; min-height: 0; min-width: 0; }
.mz-pane { flex: 1 1 50%; min-width: 0; display: flex; flex-direction: column; min-height: 0; }
.mz-pane + .mz-pane { border-left: 1px solid var(--dsw-alias-border-l1); }
.mz-editor { flex: 1 1 auto; width: 100%; min-height: 0; resize: none; border: 0; outline: none; padding: 22px clamp(16px, 4vw, 44px) 60px; background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); font-family: var(--dsw-font-mono, ui-monospace, SFMono-Regular, Menlo, monospace); font-size: 13.5px; line-height: 1.75; tab-size: 2; }
.mz-preview { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 20px clamp(16px, 4vw, 46px) 70px; }
.mz-preview-inner { max-width: 760px; margin: 0 auto; }
.mz-welcome { display: grid; gap: 10px; padding: 40px clamp(20px, 6vw, 64px); max-width: 720px; margin: 0 auto; align-content: start; }
.mz-welcome h2 { margin: 0; font-size: 22px; font-weight: 680; }
.mz-welcome p { margin: 0; color: var(--dsw-alias-label-secondary); }
.mz-welcome-actions { display: flex; gap: 8px; flex-wrap: wrap; margin: 4px 0 8px; }
.mz-recent { display: grid; gap: 2px; }
.mz-recent-item { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border: 0; border-radius: 7px; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.mz-recent-item:hover { background: var(--dsw-alias-interactive-bg-hover); }
.mz-recent-name { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mz-muted { color: var(--dsw-alias-label-secondary); font-size: 12.5px; margin: 0; }
.mz-error { color: var(--dsw-alias-state-error-primary); font-size: 12.5px; margin: 0; }
.mz-insp { flex: none; width: 268px; display: flex; flex-direction: column; min-height: 0; border-left: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); }
.mz-insp-tabs { flex: none; display: flex; gap: 2px; padding: 6px 8px 0; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.mz-insp-tab { font: inherit; font-size: 12px; font-weight: 560; padding: 5px 8px 6px; border: 0; border-bottom: 2px solid transparent; background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; }
.mz-insp-tab[aria-selected="true"] { color: var(--dsw-alias-label-primary); border-bottom-color: var(--dsw-alias-brand-primary); }
.mz-insp-scroll { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 6px 6px 24px; }
.mz-insp-item { display: flex; align-items: center; gap: 6px; width: 100%; padding: 4px 7px; border: 0; border-radius: 6px; background: transparent; color: inherit; font: inherit; font-size: 12.5px; text-align: left; cursor: pointer; }
.mz-insp-item:hover { background: var(--dsw-alias-interactive-bg-hover); }
.mz-insp-item:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }
.mz-insp-label { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mz-tag { flex: none; font-size: 10.5px; padding: 1px 7px; border-radius: 999px; border: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); }
.mz-status { flex: none; display: flex; align-items: center; gap: 10px; padding: 3px 12px; min-height: 26px; border-top: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-secondary); font-size: 11.5px; }
.mz-status-spacer { flex: 1 1 auto; }
.mz-status-item { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
.mz-badge { font-size: 10.5px; padding: 0 6px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-secondary); }
.mz-backdrop { position: absolute; inset: 0; z-index: 40; display: grid; place-items: center; padding: 20px; background: color-mix(in srgb, #000 46%, transparent); }
.mz-dialog { width: min(460px, 100%); max-height: 86%; display: flex; flex-direction: column; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); box-shadow: 0 18px 50px rgba(0,0,0,.36); overflow: hidden; }
.mz-dialog-title { padding: 13px 16px 0; margin: 0; font-size: 14.5px; font-weight: 650; }
.mz-dialog-body { padding: 8px 16px 14px; display: grid; gap: 8px; overflow: auto; }
.mz-dialog-actions { display: flex; justify-content: flex-end; gap: 8px; padding: 10px 16px; border-top: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2); }
.mz-input { font: inherit; font-size: 13px; width: 100%; padding: 6px 10px; min-height: 32px; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary); }
.mz-input:focus-visible { outline: none; border-color: var(--dsw-alias-brand-primary); box-shadow: 0 0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent); }
.mz-input-mono { font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 12px; }
.mz-menu { position: fixed; z-index: 60; min-width: 190px; padding: 4px; border-radius: 9px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); box-shadow: 0 12px 34px rgba(0,0,0,.3); }
.mz-menu-item { display: flex; align-items: center; gap: 8px; width: 100%; padding: 6px 9px; border: 0; border-radius: 6px; background: transparent; color: var(--dsw-alias-label-primary); font: inherit; font-size: 12.5px; text-align: left; cursor: pointer; }
.mz-menu-item:hover { background: var(--dsw-alias-interactive-bg-hover); }
.mz-menu-item:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }
.mz-menu-danger { color: var(--dsw-alias-state-error-primary); }
.mz-palette { width: min(560px, 100%); max-height: 74%; display: flex; flex-direction: column; border-radius: 12px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); box-shadow: 0 22px 60px rgba(0,0,0,.4); overflow: hidden; }
.mz-palette-input { font: inherit; font-size: 14px; padding: 12px 14px; border: 0; border-bottom: 1px solid var(--dsw-alias-border-l1); background: transparent; color: var(--dsw-alias-label-primary); outline: none; }
.mz-palette-list { flex: 1 1 auto; min-height: 0; overflow: auto; padding: 5px; }
.mz-palette-item { display: flex; align-items: center; gap: 9px; width: 100%; padding: 7px 9px; border: 0; border-radius: 7px; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.mz-palette-item[aria-selected="true"] { background: color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent); }
.mz-palette-main { display: grid; min-width: 0; gap: 1px; flex: 1 1 auto; }
.mz-palette-name { font-size: 13px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mz-palette-path { font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 10.5px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mz-palette-hint { padding: 7px 12px; border-top: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); font-size: 11px; background: var(--dsw-alias-bg-layer-2); }
.mz-search-form { display: grid; gap: 6px; padding: 8px; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.mz-search-meta { display: flex; align-items: center; gap: 8px; padding: 6px 8px; color: var(--dsw-alias-label-secondary); font-size: 11.5px; flex-wrap: wrap; }
.mz-check { display: inline-flex; align-items: center; gap: 4px; cursor: pointer; }
.mz-hit { display: grid; gap: 2px; width: 100%; padding: 6px 8px; border: 0; border-radius: 7px; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.mz-hit:hover { background: var(--dsw-alias-interactive-bg-hover); }
.mz-hit-title { display: flex; align-items: center; gap: 6px; font-size: 12.5px; font-weight: 580; }
.mz-hit-title span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mz-hit-snippet { color: var(--dsw-alias-label-secondary); font-size: 11.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-family: var(--dsw-font-mono, ui-monospace, monospace); }
.mz-gate { flex: 1 1 auto; display: grid; place-items: center; padding: 24px; overflow: auto; background: var(--dsw-alias-bg-base); }
.mz-gate-card { width: min(560px, 100%); display: grid; gap: 12px; padding: 22px; border-radius: 14px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); box-shadow: 0 18px 44px rgba(0,0,0,.18); }
.mz-gate-head { display: flex; align-items: center; gap: 10px; }
.mz-gate-mark { width: 38px; height: 38px; display: grid; place-items: center; border-radius: 10px; background: color-mix(in srgb, var(--dsw-alias-brand-primary) 16%, transparent); color: var(--dsw-alias-brand-primary); }
.mz-gate-title { margin: 0; font-size: 18px; font-weight: 680; }
.mz-gate-lead { margin: 0; color: var(--dsw-alias-label-secondary); font-size: 12.5px; }
.mz-gate-list { margin: 0; padding-left: 18px; color: var(--dsw-alias-label-secondary); font-size: 12.5px; display: grid; gap: 4px; }
.mz-gate-foot { margin: 0; font-size: 11.5px; color: var(--dsw-alias-label-secondary); }
.mz-row { display: flex; align-items: center; gap: 6px; }
.mz-recent-row { display: flex; align-items: center; gap: 6px; }
.mz-recent-open { flex: 1 1 auto; min-width: 0; display: flex; align-items: center; gap: 6px; padding: 5px 7px; border: 0; border-radius: 6px; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.mz-recent-open:hover { background: var(--dsw-alias-interactive-bg-hover); }
.mz-recent-path { font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 10.5px; color: var(--dsw-alias-label-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.mz-toast { position: absolute; left: 50%; bottom: 40px; transform: translateX(-50%); z-index: 50; display: flex; align-items: center; gap: 8px; padding: 7px 13px; border-radius: 9px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-overlay, var(--dsw-alias-bg-layer-2)); color: var(--dsw-alias-label-primary); font-size: 12.5px; box-shadow: 0 10px 26px rgba(0,0,0,.3); max-width: 80%; }
.mz-toast-error { border-color: var(--dsw-alias-state-error-primary); color: var(--dsw-alias-state-error-primary); }
.mz-conflict { display: flex; align-items: center; gap: 8px; padding: 7px 12px; border-bottom: 1px solid var(--dsw-alias-border-l1); background: color-mix(in srgb, var(--dsw-alias-state-warn-primary) 14%, transparent); font-size: 12.5px; flex-wrap: wrap; }
.mz-conflict-text { flex: 1 1 200px; min-width: 0; }
.mz-md-h { margin: 1.25em 0 .5em; line-height: 1.3; scroll-margin-top: 12px; }
.mz-md-h1 { font-size: 1.72em; }
.mz-md-h2 { font-size: 1.42em; }
.mz-md-h3 { font-size: 1.2em; }
.mz-md-h4 { font-size: 1.06em; }
.mz-md-h5, .mz-md-h6 { font-size: 1em; color: var(--dsw-alias-label-secondary); }
.mz-md-p { margin: .65em 0; overflow-wrap: anywhere; }
.mz-md-list { margin: .5em 0; padding-left: 1.3em; display: grid; gap: .2em; }
.mz-md-li { overflow-wrap: anywhere; }
.mz-md-task { list-style: none; margin-left: -1.1em; display: flex; align-items: baseline; gap: .4em; }
.mz-md-check { color: var(--dsw-alias-brand-primary); }
.mz-md-quote { margin: .8em 0; padding: .2em 0 .2em 1em; border-left: 3px solid var(--dsw-alias-border-l2); color: var(--dsw-alias-label-secondary); }
.mz-md-callout { margin: .9em 0; padding: .7em .95em; border-radius: 9px; border: 1px solid var(--dsw-alias-border-l1); border-left: 3px solid var(--dsw-alias-brand-primary); background: var(--dsw-alias-bg-layer-1); }
.mz-md-callout-title { font-weight: 640; font-size: 12.5px; margin-bottom: .2em; color: var(--dsw-alias-brand-primary); }
.mz-md-callout-warning, .mz-md-callout-danger { border-left-color: var(--dsw-alias-state-warn-primary); }
.mz-md-callout-warning .mz-md-callout-title, .mz-md-callout-danger .mz-md-callout-title { color: var(--dsw-alias-state-warn-primary); }
.mz-md-callout-body > :first-child { margin-top: 0; }
.mz-md-callout-body > :last-child { margin-bottom: 0; }
.mz-md-code { font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: .92em; padding: .1em .35em; border-radius: 4px; background: var(--dsw-alias-bg-layer-2); }
.mz-md-link { color: var(--dsw-alias-brand-primary); text-decoration: none; cursor: pointer; }
.mz-md-link:hover { text-decoration: underline; }
button.mz-md-link { border: 0; background: transparent; font: inherit; padding: 0; }
.mz-md-link-missing { color: var(--dsw-alias-label-secondary); text-decoration: underline dotted; }
.mz-md-hr { border: 0; border-top: 1px solid var(--dsw-alias-border-l1); margin: 1.4em 0; }
.mz-md-img { max-width: 100%; border-radius: 8px; border: 1px solid var(--dsw-alias-border-l1); }
.mz-md-table-wrap { overflow-x: auto; margin: .9em 0; }
.mz-md-table { border-collapse: collapse; width: 100%; font-size: 12.5px; }
.mz-md-table th, .mz-md-table td { border: 1px solid var(--dsw-alias-border-l1); padding: 5px 9px; text-align: left; vertical-align: top; }
.mz-md-table th { background: var(--dsw-alias-bg-layer-2); font-weight: 620; }
.mz-code-block { margin: .9em 0; border-radius: 9px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); overflow: hidden; }
.mz-code-head { display: flex; align-items: center; gap: 8px; padding: 4px 9px; border-bottom: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-secondary); font-size: 10.5px; font-family: var(--dsw-font-mono, ui-monospace, monospace); }
.mz-code-lang { flex: 1 1 auto; }
.mz-code-copy { font: inherit; font-size: 10.5px; padding: 1px 6px; border-radius: 5px; border: 1px solid var(--dsw-alias-border-l1); background: transparent; color: var(--dsw-alias-label-secondary); cursor: pointer; }
.mz-code-copy:hover { color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l2); }
.mz-code-body { margin: 0; padding: 10px 12px; overflow-x: auto; font-family: var(--dsw-font-mono, ui-monospace, monospace); font-size: 12px; line-height: 1.6; }
.mz-props { display: grid; gap: 4px; margin: 0 0 1em; padding: 9px 12px; border-radius: 9px; border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-1); font-size: 12px; }
.mz-prop { display: flex; gap: 8px; }
.mz-prop-key { flex: none; min-width: 84px; color: var(--dsw-alias-label-secondary); }
.mz-prop-value { min-width: 0; overflow-wrap: anywhere; }
.mz-empty-note { display: grid; gap: 8px; place-items: center; padding: 60px 20px; color: var(--dsw-alias-label-secondary); }
/* Container queries, not media queries: this panel runs docked beside a
   conversation and on the full page, so its container is the only width that
   means anything. */
@container (max-width: 1080px) { .mz-insp { width: 228px; } }
@container (max-width: 900px) {
  .mz-insp { position: absolute; right: 0; top: 44px; bottom: 26px; width: 262px; z-index: 30; box-shadow: -12px 0 30px rgba(0,0,0,.24); }
  .mz-side { width: 240px; }
}
@container (max-width: 700px) {
  .mz-side { position: absolute; left: 0; top: 44px; bottom: 26px; width: 250px; z-index: 31; box-shadow: 12px 0 30px rgba(0,0,0,.24); }
  /* An overlay sidebar must also be dismissible from the keyboard, so the
     toggle in the top bar is always reachable. */
  .mz-work { flex-direction: column; }
  .mz-pane + .mz-pane { border-left: 0; border-top: 1px solid var(--dsw-alias-border-l1); }
  .mz-tool-path { display: none; }
}
`
    /* ---- the file tree ------------------------------------------------ */

    /** One note or folder row, and its children when it is open. */
    function TreeNode({ node, depth, expanded, activePath, onToggle, onOpen, onMenu, onDrop, t }) {
      const [dropping, setDropping] = useState(false)
      const open = expanded.has(node.path)
      const pad = 6 + depth * 13
      const dragProps = node.isDir
        ? {}
        : {
          draggable: true,
          onDragStart: event => {
            event.dataTransfer.setData('text/plain', node.path)
            event.dataTransfer.setData('application/x-mengzi-path', node.path)
            event.dataTransfer.effectAllowed = 'move'
          },
        }
      const dropProps = node.isDir
        ? {
          onDragOver: event => {
            const types = event.dataTransfer?.types
            if (types === undefined || !Array.from(types).includes('application/x-mengzi-path')) return
            event.preventDefault()
            event.dataTransfer.dropEffect = 'move'
            setDropping(true)
          },
          onDragLeave: () => setDropping(false),
          onDrop: event => {
            event.preventDefault()
            setDropping(false)
            const source = event.dataTransfer.getData('application/x-mengzi-path')
            if (source !== '') onDrop(source, node.path)
          },
        }
        : {}
      const row = h('div', {
        className: 'mz-node-row' + (dropping ? ' mz-drop' : ''),
        style: { paddingLeft: pad },
        role: 'treeitem',
        'aria-expanded': node.isDir ? (open ? 'true' : 'false') : undefined,
        'aria-current': node.path === activePath ? 'true' : 'false',
        'aria-level': depth + 1,
        title: node.rel,
        onClick: event => {
          if (node.isDir) onToggle(node.path)
          else onOpen(node.path)
          if (event.detail === 0) {
            // Keyboard activation: nothing else to do.
          }
        },
        onKeyDown: event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            if (node.isDir) onToggle(node.path)
            else onOpen(node.path)
          }
        },
        tabIndex: 0,
        ...dropProps,
        ...dragProps,
      },
        node.isDir
          ? h('span', { className: 'mz-caret', 'data-open': open ? 'true' : 'false', 'data-empty': (node.children ?? []).length === 0 ? 'true' : 'false' },
            h(Icon, { name: 'chevron', size: 12 }))
          : h('span', { className: 'mz-caret', 'data-empty': 'true' }),
        h('span', { className: 'mz-node-icon' }, h(Icon, { name: node.isDir ? (open ? 'folderOpen' : 'folder') : 'note', size: 14 })),
        h('span', { className: 'mz-node-name' }, node.isDir ? node.name : stemOf(node.name)),
        h('button', {
          type: 'button',
          className: 'mz-node-more',
          'aria-label': t('moreActions'),
          title: t('moreActions'),
          onClick: event => { event.stopPropagation(); onMenu(event, node) },
        }, h(Icon, { name: 'more', size: 14 })))
      if (!node.isDir || !open) return h('div', { className: 'mz-node', key: node.path }, row)
      return h('div', { className: 'mz-node', key: node.path, role: 'none' },
        row,
        h('div', { className: 'mz-node', role: 'group' },
          (node.children ?? []).map(child => h(TreeNode, {
            key: child.path, node: child, depth: depth + 1, expanded, activePath, onToggle, onOpen, onMenu, onDrop, t,
          })),
          (node.children ?? []).length === 0
            ? h('p', { className: 'mz-muted', style: { paddingLeft: pad + 20, fontSize: 11.5 } }, t('filterEmpty'))
            : null))
    }

    /** The files view: filter, tree, and the empty-vault state. */
    function FilesView({ t, tree, treeState, treeError, filter, setFilter, expanded, toggle, activePath, onOpen, onMenu, onNewNote, onNewFolder, onRefresh, onDrop, onDropRoot }) {
      const [rootDropping, setRootDropping] = useState(false)
      const notes = useMemo(() => flattenNotes(tree?.entries ?? []), [tree])
      const filtered = useMemo(() => {
        const needle = filter.trim().toLowerCase()
        if (needle === '') return null
        return notes.filter(entry => {
          const target = (entry.rel + ' ' + stemOf(entry.name)).toLowerCase()
          return target.includes(needle)
        })
      }, [filter, notes])
      const total = tree?.counts ?? { notes: 0, folders: 0 }
      return h('div', {
        style: { display: 'flex', flexDirection: 'column', minHeight: 0, flex: '1 1 auto' },
        onDragOver: event => {
          const types = event.dataTransfer?.types
          if (types === undefined || !Array.from(types).includes('application/x-mengzi-path')) return
          event.preventDefault()
          setRootDropping(true)
        },
        onDragLeave: () => setRootDropping(false),
        onDrop: event => {
          const source = event.dataTransfer.getData('application/x-mengzi-path')
          setRootDropping(false)
          if (source === '') return
          event.preventDefault()
          onDropRoot(source)
        },
      },
        h('div', { className: 'mz-side-actions' },
          h('input', {
            className: 'mz-filter', value: filter, placeholder: t('filterPlaceholder'), 'aria-label': t('filterPlaceholder'),
            onChange: event => setFilter(event.target.value),
            onKeyDown: event => { if (event.key === 'Escape') setFilter('') },
          }),
          h('button', { type: 'button', className: 'mz-btn mz-btn-ghost mz-btn-icon', title: t('newNote'), 'aria-label': t('newNote'), onClick: () => onNewNote(null) },
            h(Icon, { name: 'plus', size: 15 })),
          h('button', { type: 'button', className: 'mz-btn mz-btn-ghost mz-btn-icon', title: t('newFolder'), 'aria-label': t('newFolder'), onClick: () => onNewFolder(null) },
            h(Icon, { name: 'folder', size: 15 })),
          h('button', { type: 'button', className: 'mz-btn mz-btn-ghost mz-btn-icon', title: t('retry'), 'aria-label': t('retry'), onClick: onRefresh },
            h(Icon, { name: 'refresh', size: 15 }))),
        h('div', { className: 'mz-side-scroll', style: rootDropping ? { background: 'color-mix(in srgb, var(--dsw-alias-brand-primary) 8%, transparent)' } : undefined, role: 'tree', 'aria-label': t('files') },
          treeState === 'loading' && tree === null ? h('p', { className: 'mz-empty' }, t('loading')) : null,
          treeState === 'failed' ? h('div', { className: 'mz-empty' },
            h('p', { className: 'mz-error', role: 'alert' }, treeError === '' ? t('failed') : treeError),
            h('div', { className: 'mz-empty-actions' },
              h('button', { type: 'button', className: 'mz-btn', onClick: onRefresh }, t('retry')))) : null,
          treeState === 'ready' && notes.length === 0 ? h('div', { className: 'mz-empty' },
            h('p', null, t('emptyVault')),
            h('p', { style: { fontSize: 12 } }, t('emptyVaultHint')),
            h('div', { className: 'mz-empty-actions' },
              h('button', { type: 'button', className: 'mz-btn mz-btn-primary', onClick: () => onNewNote(null) }, t('newNote')))) : null,
          filtered !== null
            ? (filtered.length === 0
              ? h('p', { className: 'mz-empty' }, t('noMatches'))
              : filtered.map(entry => h('button', {
                key: entry.path, type: 'button', className: 'mz-node-row', style: { paddingLeft: 10 },
                'aria-current': entry.path === activePath ? 'true' : 'false', title: entry.rel,
                onClick: () => onOpen(entry.path), onContextMenu: event => { event.preventDefault(); onMenu(event, entry) },
              },
                h('span', { className: 'mz-node-icon' }, h(Icon, { name: 'note', size: 14 })),
                h('span', { className: 'mz-node-name' }, stemOf(entry.name)),
                h('span', { className: 'mz-muted', style: { fontSize: 10.5, opacity: .7, flex: 'none', maxWidth: '45%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' } }, entry.rel))))
            : (tree?.entries ?? []).map(entry => h(TreeNode, {
              key: entry.path, node: entry, depth: 0, expanded, activePath, onToggle: toggle, onOpen, onMenu, onDrop, t,
            }))),
        h('div', { className: 'mz-status', style: { borderTop: '1px solid var(--dsw-alias-border-l1)', background: 'transparent', minHeight: 24, padding: '2px 9px' } },
          h('span', { className: 'mz-status-item' }, t('noteCount', { n: total.notes })),
          h('span', { className: 'mz-status-spacer' }),
          h('span', { className: 'mz-status-item' }, t('folderCount', { n: total.folders })),
          tree?.truncated === true ? h('span', { className: 'mz-badge', title: t('truncated') }, '…') : null))
    }

    /* ---- search ------------------------------------------------------- */

    /** The search view: query, options, and the result list. */
    function SearchView({ t, search, options, setOptions, onRun, onOpen }) {
      const inputRef = useRef(null)
      useEffect(() => {
        inputRef.current?.focus()
      }, [])
      const submit = event => {
        event.preventDefault()
        onRun()
      }
      return h('form', { className: 'mz-search-form', onSubmit: submit, style: { flex: '1 1 auto', minHeight: 0, gridTemplateRows: 'auto auto auto minmax(0, 1fr)' } },
        h('div', { className: 'mz-row' },
          h('input', {
            ref: inputRef, className: 'mz-filter', value: search.query, placeholder: t('searchPlaceholder'),
            'aria-label': t('searchPlaceholder'), onChange: event => search.setQuery(event.target.value),
          }),
          h('button', { type: 'submit', className: 'mz-btn mz-btn-primary', disabled: search.query.trim() === '' || search.loading },
            search.loading ? t('loading') : t('search'))),
        h('div', { className: 'mz-search-meta' },
          h('label', { className: 'mz-check' },
            h('input', { type: 'checkbox', checked: options.content, onChange: event => setOptions({ ...options, content: event.target.checked }) }),
            t('searchInContent')),
          h('label', { className: 'mz-check' },
            h('input', { type: 'checkbox', checked: options.caseSensitive, onChange: event => setOptions({ ...options, caseSensitive: event.target.checked }) }),
            t('searchCase')),
          h('label', { className: 'mz-check' },
            h('input', { type: 'checkbox', checked: options.regex, onChange: event => setOptions({ ...options, regex: event.target.checked }) }),
            t('searchRegex'))),
        h('div', { className: 'mz-search-meta' },
          search.error !== ''
            ? h('span', { className: 'mz-error', role: 'alert' }, search.error)
            : search.hasRun
              ? h('span', null, t('searchResults', { n: search.results.length }))
              : h('span', null, t('searchTip'))),
        h('div', { style: { overflow: 'auto', minHeight: 0, padding: '0 2px 16px' } },
          search.hasRun && search.results.length === 0 && search.error === ''
            ? h('p', { className: 'mz-empty' }, t('quickEmpty'))
            : search.results.map((hit, index) => h('button', {
              key: hit.path + ':' + String(index),
              type: 'button',
              className: 'mz-hit',
              title: hit.rel,
              onClick: () => onOpen(hit.path, hit.line),
            },
              h('span', { className: 'mz-hit-title' },
                h(Icon, { name: 'note', size: 13 }),
                h('span', null, hit.title)),
              h('span', { className: 'mz-hit-snippet' }, hit.snippet === '' ? hit.rel : hit.snippet),
              h('span', { className: 'mz-search-meta', style: { padding: 0 } },
                h('span', null, hit.rel),
                hit.line === null ? null : h('span', null, t('matchLine', { n: hit.line })),
                hit.matches > 0 ? h('span', null, t('matches', { n: hit.matches })) : null))),
          search.truncated ? h('p', { className: 'mz-empty' }, t('searchTruncated')) : null))
    }

    /** The left column: files or search. */
    function Sidebar(props) {
      const { t, mode, setMode, linksState, open } = props
      return h('aside', { className: 'mz-side', 'aria-label': t('sidebar'), 'data-open': open === false ? 'false' : 'true' },
        h('div', { className: 'mz-side-tabs' },
          h('button', { type: 'button', className: 'mz-side-tab', 'aria-selected': mode === 'files' ? 'true' : 'false', onClick: () => setMode('files') },
            h(Icon, { name: 'files', size: 13 }), t('files')),
          h('button', { type: 'button', className: 'mz-side-tab', 'aria-selected': mode === 'search' ? 'true' : 'false', onClick: () => setMode('search') },
            h(Icon, { name: 'search', size: 13 }), t('search')),
          h('span', { className: 'mz-side-tab-spacer' }),
          linksState === 'loading' ? h('span', { className: 'mz-badge', title: t('linksLoading') }, '…') : null),
        mode === 'files' ? h(FilesView, props) : h(SearchView, props))
    }

    /* ---- shared primitives -------------------------------------------- */

    /** A fenced code block with a copy control. */
    function CodeBlock({ code, language, t }) {
      const [copied, setCopied] = useState(false)
      const copy = async () => {
        try {
          await navigator.clipboard.writeText(code)
          setCopied(true)
          window.setTimeout(() => setCopied(false), 1400)
        } catch {
          setCopied(false)
        }
      }
      return h('div', { className: 'mz-code-block' },
        h('div', { className: 'mz-code-head' },
          h('span', { className: 'mz-code-lang' }, language === '' ? '' : language),
          h('button', { type: 'button', className: 'mz-code-copy', onClick: () => void copy() },
            copied ? t('codeCopied') : t('codeCopy'))),
        h('pre', { className: 'mz-code-body' }, h('code', null, code)))
    }

    /** Escape-to-close for a modal surface. */
    function useModal(onClose) {
      useEffect(() => {
        const listener = event => {
          if (event.key === 'Escape') {
            event.preventDefault()
            onClose()
          }
        }
        document.addEventListener('keydown', listener, true)
        return () => document.removeEventListener('keydown', listener, true)
      }, [onClose])
    }

    /** A centred dialog on the panel's own backdrop. */
    function Modal({ title, children, actions, onClose, wide }) {
      useModal(onClose)
      return h('div', { className: 'mz-backdrop', onMouseDown: event => { if (event.target === event.currentTarget) onClose() } },
        h('div', { className: 'mz-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, style: wide === true ? { width: 'min(680px, 100%)' } : undefined },
          h('h3', { className: 'mz-dialog-title' }, title),
          h('div', { className: 'mz-dialog-body' }, children),
          h('div', { className: 'mz-dialog-actions' }, actions)))
    }

    /** A dialog that asks for one short string. */
    function PromptDialog({ title, label, hint, initial, confirmLabel, onConfirm, onCancel, t, selectStem }) {
      const [value, setValue] = useState(initial ?? '')
      const inputRef = useRef(null)
      useModal(onCancel)
      useEffect(() => {
        const input = inputRef.current
        if (input === null) return
        input.focus()
        const stem = selectStem === true ? value.replace(/\.(md|markdown|mdx)$/i, '') : value
        try {
          input.setSelectionRange(0, stem.length)
        } catch {
          // A detached input has no selection; focus alone is enough.
        }
      }, [])
      const submit = () => {
        const trimmed = value.trim()
        if (trimmed === '') return
        onConfirm(trimmed)
      }
      return h(Modal, {
        title,
        onClose: onCancel,
        actions: [
          h('button', { key: 'cancel', type: 'button', className: 'mz-btn', onClick: onCancel }, t('cancel')),
          h('button', { key: 'ok', type: 'button', className: 'mz-btn mz-btn-primary', disabled: value.trim() === '', onClick: submit }, confirmLabel ?? t('confirm')),
        ],
      },
        label === undefined ? null : h('label', { className: 'mz-muted', htmlFor: 'mz-prompt' }, label),
        h('input', {
          id: 'mz-prompt', ref: inputRef, className: 'mz-input', value,
          onChange: event => setValue(event.target.value),
          onKeyDown: event => {
            if (event.key === 'Enter') {
              event.preventDefault()
              submit()
            }
          },
        }),
        hint === undefined ? null : h('p', { className: 'mz-muted' }, hint))
    }

    /** A yes/no dialog for a destructive action. */
    function ConfirmDialog({ title, body, confirmLabel, onConfirm, onCancel, t }) {
      useModal(onCancel)
      return h(Modal, {
        title,
        onClose: onCancel,
        actions: [
          h('button', { key: 'cancel', type: 'button', className: 'mz-btn', onClick: onCancel }, t('cancel')),
          h('button', { key: 'ok', type: 'button', className: 'mz-btn mz-btn-primary', onClick: onConfirm }, confirmLabel ?? t('confirm')),
        ],
      }, h('p', { className: 'mz-muted' }, body))
    }

    /** A row menu anchored near the click. */
    function ContextMenu({ at, items, onClose }) {
      const ref = useRef(null)
      useEffect(() => {
        const close = event => {
          if (ref.current !== null && event.target instanceof Node && ref.current.contains(event.target)) return
          onClose()
        }
        const key = event => { if (event.key === 'Escape') onClose() }
        document.addEventListener('mousedown', close, true)
        document.addEventListener('keydown', key, true)
        return () => {
          document.removeEventListener('mousedown', close, true)
          document.removeEventListener('keydown', key, true)
        }
      }, [onClose])
      const width = 200
      const height = items.length * 32 + 12
      const left = Math.max(6, Math.min(at.x, (window.innerWidth || 1024) - width - 8))
      const top = Math.max(6, Math.min(at.y, (window.innerHeight || 768) - height - 8))
      return h('div', { ref, className: 'mz-menu', style: { left, top }, role: 'menu' },
        items.map((item, index) => (item.separator === true
          ? h('div', { key: index, className: 'mz-sep', style: { height: 1, width: '100%', margin: '4px 0' } })
          : h('button', {
            key: index,
            type: 'button',
            role: 'menuitem',
            className: 'mz-menu-item' + (item.danger === true ? ' mz-menu-danger' : ''),
            onClick: () => { onClose(); item.run() },
          },
            item.icon === undefined ? null : h(Icon, { name: item.icon, size: 14 }),
            h('span', null, item.label)))))
    }

    /** A transient status line. */
    function Toast({ toast, onDismiss }) {
      useEffect(() => {
        if (toast === null) return undefined
        const timer = window.setTimeout(onDismiss, toast.error === true ? 6000 : 2600)
        return () => window.clearTimeout(timer)
      }, [toast, onDismiss])
      if (toast === null) return null
      return h('div', { className: 'mz-toast' + (toast.error === true ? ' mz-toast-error' : ''), role: toast.error === true ? 'alert' : 'status' },
        h(Icon, { name: toast.error === true ? 'info' : 'check', size: 14 }),
        h('span', null, toast.message))
    }

    /* ---- the vault gate ----------------------------------------------- */

    /**
     * The first screen: choose a vault.
     *
     * Browsing and adopting are separate actions in the frame, and this follows
     * that: the picker returns a path, the Open button adopts it.
     */
    function Gate({ recent, busy, error, initial, onOpen, onPick, onForget, t }) {
      // Pre-fill from the frame's project folder when it has one: it is a good
      // guess, but adopting it is still the user's click.
      const [draft, setDraft] = useState(initial ?? '')
      const submit = () => {
        const value = draft.trim()
        if (value === '') return
        onOpen(value)
      }
      return h('div', { className: 'mz-root' },
        h('style', null, STYLES),
        h('div', { className: 'mz-gate' },
          h('div', { className: 'mz-gate-card' },
            h('div', { className: 'mz-gate-head' },
              h('span', { className: 'mz-gate-mark' }, h(Icon, { name: 'vault', size: 20 })),
              h('div', null,
                h('h2', { className: 'mz-gate-title' }, t('gateTitle')),
                h('p', { className: 'mz-gate-lead' }, t('gateLead')))),
            h('ul', { className: 'mz-gate-list' },
              h('li', null, t('gateBullet1')),
              h('li', null, t('gateBullet2')),
              h('li', null, t('gateBullet3'))),
            h('div', { className: 'mz-row' },
              h('input', {
                className: 'mz-input mz-input-mono', value: draft, placeholder: t('vaultPlaceholder'),
                'aria-label': t('vaultPlaceholder'), spellCheck: false,
                onChange: event => setDraft(event.target.value),
                onKeyDown: event => { if (event.key === 'Enter') submit() },
              })),
            h('div', { className: 'mz-row' },
              h('button', { type: 'button', className: 'mz-btn mz-btn-primary', disabled: busy || draft.trim() === '', onClick: submit },
                busy ? t('loading') : t('openVault')),
              h('button', { type: 'button', className: 'mz-btn', onClick: onPick }, t('pickFolder'))),
            h('p', { className: 'mz-muted' }, t('vaultHint')),
            error === '' ? null : h('p', { className: 'mz-error', role: 'alert' }, error),
            recent.length === 0 ? null : h('div', { style: { display: 'grid', gap: 4, marginTop: 4 } },
              h('p', { className: 'mz-muted', style: { fontWeight: 600 } }, t('recentVaults')),
              recent.map(entry => h('div', { key: entry.path, className: 'mz-recent-row' },
                h('button', { type: 'button', className: 'mz-recent-open', title: entry.path, onClick: () => onOpen(entry.path) },
                  h(Icon, { name: 'folder', size: 14 }),
                  h('span', { style: { display: 'grid', minWidth: 0, gap: 1 } },
                    h('span', { className: 'mz-recent-name' }, entry.name),
                    h('span', { className: 'mz-recent-path' }, entry.path))),
                h('button', {
                  type: 'button', className: 'mz-btn mz-btn-ghost mz-btn-icon', title: t('forgetVault'),
                  'aria-label': t('forgetVault'), onClick: () => onForget(entry.path),
                }, h(Icon, { name: 'close', size: 13 }))))),
            h('p', { className: 'mz-gate-foot' }, t('gateFoot')))))
    }

    /* ---- tabs --------------------------------------------------------- */

    /** The open-note tab strip. */
    function TabStrip({ docs, activePath, onActivate, onClose, t }) {
      if (docs.length === 0) return null
      return h('div', { className: 'mz-tabs', role: 'tablist', 'aria-label': t('files') },
        docs.map(doc => h('div', {
          key: doc.path,
          className: 'mz-tab',
          role: 'tab',
          'aria-selected': doc.path === activePath ? 'true' : 'false',
          tabIndex: doc.path === activePath ? 0 : -1,
          title: doc.rel,
          onClick: () => onActivate(doc.path),
          onKeyDown: event => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              onActivate(doc.path)
            }
          },
          onAuxClick: event => {
            if (event.button === 1) {
              event.preventDefault()
              onClose(doc.path)
            }
          },
        },
          doc.dirty ? h('span', { className: 'mz-dot', 'aria-label': t('unsaved') }) : h('span', { className: 'mz-caret', 'data-empty': 'true' }),
          h('span', { className: 'mz-tab-title' }, stemOf(doc.name)),
          h('button', {
            type: 'button', className: 'mz-tab-close', title: t('closeTab'), 'aria-label': t('closeTab'),
            onClick: event => { event.stopPropagation(); onClose(doc.path) },
          }, h(Icon, { name: 'close', size: 11 })))))
    }

    /* ---- editor and preview ------------------------------------------- */

    /** The text editor for the active note. */
    function EditorPane({ text, onChange, onSave, readOnly, textareaRef, t }) {
      return h('div', { className: 'mz-pane' },
        h('textarea', {
          ref: textareaRef,
          className: 'mz-editor',
          value: text,
          spellCheck: false,
          readOnly,
          'aria-label': t('edit'),
          placeholder: t('welcomeLead'),
          onChange: event => onChange(event.target.value),
          onKeyDown: event => {
            if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
              event.preventDefault()
              onSave()
              return
            }
            if (event.key === 'Tab') {
              event.preventDefault()
              const target = event.currentTarget
              const start = target.selectionStart
              const end = target.selectionEnd
              const next = text.slice(0, start) + '  ' + text.slice(end)
              onChange(next)
              window.requestAnimationFrame(() => {
                target.selectionStart = start + 2
                target.selectionEnd = start + 2
              })
            }
          },
        }))
    }

    /** The rendered preview for the active note. */
    function PreviewPane({ text, ctx, scrollRef, readOnly, t }) {
      const blocks = useMemo(() => renderMarkdown(text, ctx), [text, ctx])
      return h('div', { className: 'mz-pane' },
        h('div', { className: 'mz-preview', ref: scrollRef },
          h('div', { className: 'mz-preview-inner' }, blocks,
            readOnly ? h('p', { className: 'mz-muted', style: { marginTop: 24 } }, t('readonlyFile')) : null)))
    }

    /** The toolbar above the editing surface. */
    function EditorToolbar({ doc, view, setView, onSave, saveState, onMenu, inspectorOpen, toggleInspector, t }) {
      return h('div', { className: 'mz-toolbar' },
        h('span', { className: 'mz-tool-path', title: doc?.path ?? '' }, doc?.rel ?? t('noActiveNote')),
        h('span', { className: 'mz-toolbar-spacer' }),
        doc === null ? null : h('span', { className: 'mz-muted', style: { fontSize: 11.5 } },
          saveState === 'saving' ? t('saving') : saveState === 'dirty' ? t('unsaved') : doc.dirty ? t('unsaved') : t('saved')),
        doc === null || doc.readOnly ? null : h('button', { type: 'button', className: 'mz-btn mz-btn-icon', title: t('save'), 'aria-label': t('save'), onClick: onSave },
          h(Icon, { name: 'check', size: 15 })),
        h('div', { className: 'mz-seg', role: 'group', 'aria-label': t('preview') },
          h('button', { type: 'button', className: 'mz-seg-btn', 'aria-pressed': view === 'edit' ? 'true' : 'false', title: t('edit'), onClick: () => setView('edit') },
            h(Icon, { name: 'edit', size: 13 }), t('edit')),
          h('button', { type: 'button', className: 'mz-seg-btn', 'aria-pressed': view === 'split' ? 'true' : 'false', title: t('split'), onClick: () => setView('split') },
            h(Icon, { name: 'split', size: 13 }), t('split')),
          h('button', { type: 'button', className: 'mz-seg-btn', 'aria-pressed': view === 'preview' ? 'true' : 'false', title: t('preview'), onClick: () => setView('preview') },
            h(Icon, { name: 'eye', size: 13 }), t('preview'))),
        h('button', {
          type: 'button', className: 'mz-btn mz-btn-ghost mz-btn-icon', style: { opacity: inspectorOpen ? 1 : .6 },
          title: t('outline'), 'aria-label': t('outline'), onClick: toggleInspector,
        }, h(Icon, { name: 'panel', size: 15 })),
        doc === null ? null : h('button', {
          type: 'button', className: 'mz-btn mz-btn-ghost mz-btn-icon', title: t('moreActions'), 'aria-label': t('moreActions'),
          onClick: event => onMenu(event, { path: doc.path, rel: doc.rel, name: doc.name, isDir: false }),
        }, h(Icon, { name: 'more', size: 15 })))
    }

    /* ---- the inspector ------------------------------------------------ */

    /** Outline, backlinks and tags for the active note. */
    function Inspector({ t, tab, setTab, outline, onHeading, backlinks, tags, onOpen, onTag, state, hidden }) {
      const body = tab === 'outline'
        ? (outline.length === 0
          ? h('p', { className: 'mz-empty' }, t('noOutline'))
          : outline.map((item, index) => h('button', {
            key: 'o' + String(index),
            type: 'button',
            className: 'mz-insp-item',
            style: { paddingLeft: 7 + (item.level - 1) * 11 },
            title: item.text,
            onClick: () => onHeading(item.line),
          },
            h('span', { className: 'mz-insp-label' }, item.text))))
        : tab === 'backlinks'
          ? (backlinks.length === 0
            ? h('p', { className: 'mz-empty' }, t('noBacklinks'))
            : backlinks.map(entry => h('button', {
              key: entry.path, type: 'button', className: 'mz-insp-item', title: entry.rel,
              onClick: () => onOpen(entry.path, null),
            },
              h(Icon, { name: 'note', size: 13 }),
              h('span', { className: 'mz-insp-label' }, entry.title || stemOf(entry.name)))))
          : (tags.length === 0
            ? h('p', { className: 'mz-empty' }, t('noTags'))
            : tags.map(entry => h('button', {
              key: entry.tag, type: 'button', className: 'mz-insp-item', title: '#' + entry.tag,
              onClick: () => onTag(entry.tag),
            },
              h('span', { className: 'mz-tag' }, '#' + entry.tag),
              h('span', { className: 'mz-insp-label' }),
              h('span', { className: 'mz-badge' }, String(entry.count)))))
      return h('aside', { className: 'mz-insp', hidden, 'aria-label': t('outline') },
        h('div', { className: 'mz-insp-tabs', role: 'tablist' },
          h('button', { type: 'button', className: 'mz-insp-tab', 'aria-selected': tab === 'outline' ? 'true' : 'false', onClick: () => setTab('outline') }, t('outline')),
          h('button', { type: 'button', className: 'mz-insp-tab', 'aria-selected': tab === 'backlinks' ? 'true' : 'false', onClick: () => setTab('backlinks') }, t('backlinks')),
          h('button', { type: 'button', className: 'mz-insp-tab', 'aria-selected': tab === 'tags' ? 'true' : 'false', onClick: () => setTab('tags') }, t('tags'))),
        h('div', { className: 'mz-insp-scroll' },
          state === 'loading' ? h('p', { className: 'mz-empty' }, t('linksLoading')) : null,
          state === 'failed' ? h('p', { className: 'mz-empty mz-error' }, t('linksFailed')) : null,
          state === 'ready' ? body : null))
    }

    /* ---- the quick switcher ------------------------------------------- */

    /** A command-palette style note switcher. */
    function QuickSwitcher({ t, notes, onOpen, onClose }) {
      const [query, setQuery] = useState('')
      const [cursor, setCursor] = useState(0)
      const inputRef = useRef(null)
      const listRef = useRef(null)
      useModal(onClose)
      useEffect(() => {
        inputRef.current?.focus()
      }, [])
      const ranked = useMemo(() => {
        if (query.trim() === '') return notes.slice(0, 40)
        const scored = []
        for (const note of notes) {
          const score = Math.max(fuzzyScore(query, stemOf(note.name)), fuzzyScore(query, note.rel) - 60)
          if (score < 0) continue
          scored.push({ note, score })
        }
        scored.sort((left, right) => right.score - left.score)
        return scored.slice(0, 40).map(item => item.note)
      }, [notes, query])
      useEffect(() => {
        setCursor(0)
      }, [query])
      useEffect(() => {
        const list = listRef.current
        if (list === null) return
        const active = list.querySelector('[aria-selected="true"]')
        if (active !== null && typeof active.scrollIntoView === 'function') active.scrollIntoView({ block: 'nearest' })
      }, [cursor, ranked])
      const choose = index => {
        const note = ranked[index]
        if (note === undefined) return
        onClose()
        onOpen(note.path, null)
      }
      return h('div', { className: 'mz-backdrop', onMouseDown: event => { if (event.target === event.currentTarget) onClose() } },
        h('div', { className: 'mz-palette', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('quickTitle') },
          h('input', {
            ref: inputRef, className: 'mz-palette-input', value: query, placeholder: t('quickPlaceholder'),
            'aria-label': t('quickPlaceholder'), 'aria-controls': 'mz-quick-list', role: 'combobox', 'aria-expanded': 'true',
            onChange: event => setQuery(event.target.value),
            onKeyDown: event => {
              if (event.key === 'ArrowDown') {
                event.preventDefault()
                setCursor(value => Math.min(value + 1, Math.max(0, ranked.length - 1)))
              } else if (event.key === 'ArrowUp') {
                event.preventDefault()
                setCursor(value => Math.max(0, value - 1))
              } else if (event.key === 'Enter') {
                event.preventDefault()
                choose(cursor)
              }
            },
          }),
          h('div', { className: 'mz-palette-list', id: 'mz-quick-list', ref: listRef, role: 'listbox' },
            ranked.length === 0
              ? h('p', { className: 'mz-empty' }, t('quickEmpty'))
              : ranked.map((note, index) => h('button', {
                key: note.path,
                type: 'button',
                role: 'option',
                'aria-selected': index === cursor ? 'true' : 'false',
                className: 'mz-palette-item',
                onMouseEnter: () => setCursor(index),
                onClick: () => choose(index),
              },
                h(Icon, { name: 'note', size: 14 }),
                h('span', { className: 'mz-palette-main' },
                  h('span', { className: 'mz-palette-name' }, stemOf(note.name)),
                  h('span', { className: 'mz-palette-path' }, note.rel))))),
          h('div', { className: 'mz-palette-hint' }, t('quickHint'))))
    }

    /* ---- the welcome / empty state ------------------------------------ */

    /** The right pane when no note is open. */
    function Welcome({ t, recent, onOpen, onNew, onQuick, onSearch, notes }) {
      return h('div', { className: 'mz-pane', style: { overflow: 'auto' } },
        h('div', { className: 'mz-welcome' },
          h('h2', null, t('welcomeTitle')),
          h('p', null, t('welcomeLead')),
          h('div', { className: 'mz-welcome-actions' },
            h('button', { type: 'button', className: 'mz-btn mz-btn-primary', onClick: onNew }, h(Icon, { name: 'plus', size: 14 }), t('newNote')),
            h('button', { type: 'button', className: 'mz-btn', onClick: onQuick }, h(Icon, { name: 'search', size: 14 }), t('openQuick')),
            h('button', { type: 'button', className: 'mz-btn', onClick: onSearch }, h(Icon, { name: 'search', size: 14 }), t('searchVault'))),
          recent.length === 0 ? null : h('div', null,
            h('p', { className: 'mz-muted', style: { fontWeight: 600, marginBottom: 4 } }, t('recentNotes')),
            h('div', { className: 'mz-recent' },
              recent.map(entry => h('button', {
                key: entry.path, type: 'button', className: 'mz-recent-item', title: entry.path,
                onClick: () => onOpen(entry.path, null),
              },
                h(Icon, { name: 'note', size: 14 }),
                h('span', { className: 'mz-recent-name' }, stemOf(entry.name)),
                h('span', { className: 'mz-muted', style: { fontSize: 11 } }, entry.rel))))),
          h('div', { style: { marginTop: 10 } },
            h('p', { className: 'mz-muted', style: { fontWeight: 600, marginBottom: 4 } }, t('shortcuts')),
            h('div', { className: 'mz-muted', style: { display: 'grid', gap: 3, fontSize: 12 } },
              h('span', null, '⌘/Ctrl + S — ' + t('shortcutSave')),
              h('span', null, '⌘/Ctrl + O — ' + t('shortcutQuick')),
              h('span', null, '⌘/Ctrl + F — ' + t('shortcutSearch')))),
          h('p', { className: 'mz-muted', style: { fontSize: 11.5, marginTop: 6 } },
            t('noteCount', { n: notes.length }))))
    }

    /** The status bar under everything. */
    function StatusBar({ t, doc, text, saveState, linksState, view }) {
      return h('div', { className: 'mz-status' },
        h('span', { className: 'mz-status-item' },
          saveState === 'saving' ? t('saving') : doc?.dirty ? t('unsaved') : t('saved')),
        h('span', { className: 'mz-status-spacer' }),
        doc === null ? null : h('span', { className: 'mz-status-item' }, t('words') + ' ' + String(wordCount(text))),
        doc === null ? null : h('span', { className: 'mz-status-item' }, t('chars') + ' ' + String(text.length)),
        doc === null ? null : h('span', { className: 'mz-status-item' }, t('updated', { when: formatWhen(doc.mtime, localeName()) })),
        linksState === 'failed' ? h('span', { className: 'mz-status-item mz-error' }, t('linksFailed')) : null,
        doc === null ? null : h('span', { className: 'mz-status-item' }, view === 'edit' ? t('edit') : view === 'split' ? t('split') : t('preview')))
    }

    /* ---- the workbench ------------------------------------------------ */

    /** Read the recent-vault list, tolerating an older or corrupt value. */
    function readRecent() {
      const value = readJson(STORE.recent, [])
      if (!Array.isArray(value)) return []
      return value.filter(entry => entry !== null && typeof entry === 'object' && typeof entry.path === 'string' && entry.path !== '')
    }

    /** The business panel. */
    function Panel({ workbench, sessionId, actions, t }) {
      const frameFolder = typeof actions?.folder === 'string' ? actions.folder : ''

      // The vault is always an explicit choice: nothing is read from disk until
      // the user names a directory on the gate.
      const [vault, setVault] = useState(() => {
        const stored = readStore(STORE.vault)
        return typeof stored === 'string' ? stored.trim() : ''
      })
      const [recent, setRecent] = useState(readRecent)
      const [gateBusy, setGateBusy] = useState(false)
      const [gateError, setGateError] = useState('')

      const [tree, setTree] = useState(null)
      const [treeState, setTreeState] = useState('idle')
      const [treeError, setTreeError] = useState('')
      const [expanded, setExpanded] = useState(() => {
        const value = readJson(STORE.expanded, [])
        return new Set(Array.isArray(value) ? value.filter(item => typeof item === 'string') : [])
      })
      const [filter, setFilter] = useState('')

      const [docs, setDocs] = useState([])
      const [activePath, setActivePath] = useState('')
      const [saveState, setSaveState] = useState('saved')
      const [conflict, setConflict] = useState(null)
      const [openError, setOpenError] = useState('')

      const [view, setView] = useState(() => {
        const stored = readStore(STORE.view)
        return stored === 'edit' || stored === 'preview' || stored === 'split' ? stored : 'split'
      })
      const [mode, setMode] = useState('files')
      const [sidebarOpen, setSidebarOpen] = useState(() => readStore(STORE.sidebar) !== '0')
      const [inspectorOpen, setInspectorOpen] = useState(() => readStore(STORE.inspector) !== '0')
      const [inspectorTab, setInspectorTab] = useState('outline')
      const [paletteOpen, setPaletteOpen] = useState(false)
      const [menu, setMenu] = useState(null)
      const [dialog, setDialog] = useState(null)
      const [toast, setToast] = useState(null)
      const [indexToken, setIndexToken] = useState(0)

      const [linksState, setLinksState] = useState('idle')
      const [linkFiles, setLinkFiles] = useState([])
      const [linkTags, setLinkTags] = useState([])
      const [linkError, setLinkError] = useState('')

      const [searchQuery, setSearchQuery] = useState('')
      const [searchResults, setSearchResults] = useState([])
      const [searchLoading, setSearchLoading] = useState(false)
      const [searchError, setSearchError] = useState('')
      const [searchHasRun, setSearchHasRun] = useState(false)
      const [searchTruncated, setSearchTruncated] = useState(false)
      const [searchOptions, setSearchOptions] = useState({ content: true, caseSensitive: false, regex: false })

      const editorRef = useRef(null)
      const previewRef = useRef(null)
      const pendingScroll = useRef(null)
      const bootRef = useRef(false)

      const announce = useCallback((message, error = false) => {
        setToast({ message, error, at: Date.now() })
      }, [])

      /* ---- vault ----------------------------------------------------- */

      /** Remember a vault at the front of the recent list. */
      const remember = useCallback((path, name) => {
        setRecent(current => {
          const next = [{ path, name }, ...current.filter(entry => entry.path !== path)].slice(0, 8)
          writeJson(STORE.recent, next)
          return next
        })
      }, [])

      /** Validate and adopt a vault directory. */
      const adoptVault = useCallback(async rawPath => {
        const path = String(rawPath ?? '').trim()
        if (path === '') return
        setGateBusy(true)
        setGateError('')
        try {
          const info = await api.vault(path)
          setVault(info.root)
          writeStore(STORE.vault, info.root)
          bootRef.current = false
          remember(info.root, info.name)
          setDocs([])
          setActivePath('')
          setTree(null)
          setConflict(null)
          try {
            await actions?.setFolder?.(info.root)
          } catch {
            // The frame keeps its own folder; the vault still opens.
          }
        } catch (error) {
          setGateError(failureText(t, error))
        } finally {
          setGateBusy(false)
        }
      }, [actions, remember, t])

      /** Ask the Host for a directory, then adopt it. */
      const pickVault = useCallback(async () => {
        setGateError('')
        if (typeof actions?.pickFolder !== 'function') {
          setGateError(t('noPicker'))
          return
        }
        try {
          const picked = await actions.pickFolder()
          if (picked === null || picked === undefined || picked === '') return
          await adoptVault(picked)
        } catch (error) {
          setGateError(error instanceof Error && error.message !== '' ? error.message : t('failed'))
        }
      }, [actions, adoptVault, t])

      /** Forget a remembered vault. */
      const forgetVault = useCallback(path => {
        setRecent(current => {
          const next = current.filter(entry => entry.path !== path)
          writeJson(STORE.recent, next)
          return next
        })
      }, [])

      /** Leave the current vault, keeping it in the recent list. */
      const changeVault = useCallback(() => {
        setVault('')
        writeStore(STORE.vault, '')
        bootRef.current = false
        setDocs([])
        setActivePath('')
        setTree(null)
        setTreeState('idle')
        setGateError('')
      }, [])

      /* ---- tree and link index --------------------------------------- */

      const loadTree = useCallback(async root => {
        if (root === '') return
        setTreeState('loading')
        setTreeError('')
        try {
          const value = await api.tree(root)
          setTree(value)
          setTreeState('ready')
        } catch (error) {
          setTree(null)
          setTreeError(failureText(t, error))
          setTreeState('failed')
        }
      }, [t])

      const loadLinks = useCallback(async root => {
        if (root === '') return
        setLinksState('loading')
        try {
          const value = await api.links(root)
          setLinkFiles(Array.isArray(value.files) ? value.files : [])
          setLinkTags(Array.isArray(value.tags) ? value.tags : [])
          setLinksState('ready')
          setLinkError('')
        } catch (error) {
          setLinkError(failureText(t, error))
          setLinksState('failed')
        }
      }, [t])

      useEffect(() => {
        if (vault === '') {
          setTreeState('idle')
          return
        }
        void loadTree(vault)
      }, [vault, loadTree])

      useEffect(() => {
        if (vault === '') {
          setLinksState('idle')
          return
        }
        const timer = window.setTimeout(() => { void loadLinks(vault) }, 120)
        return () => window.clearTimeout(timer)
      }, [vault, indexToken, loadLinks])

      /** Persist the expanded folder set. */
      const persistExpanded = useCallback(next => {
        writeJson(STORE.expanded, [...next])
      }, [])

      /** Open or close one folder in the tree. */
      const toggleFolder = useCallback(path => {
        setExpanded(current => {
          const next = new Set(current)
          if (next.has(path)) next.delete(path)
          else next.add(path)
          persistExpanded(next)
          return next
        })
      }, [persistExpanded])

      /** Make sure a folder is open, so a created note is visible. */
      const revealFolder = useCallback(path => {
        if (path === '' || path === vault) return
        const chain = []
        let cursor = path
        while (cursor !== '' && cursor !== vault && isInsidePath(vault, cursor)) {
          chain.push(cursor)
          const parent = dirName(cursor)
          if (parent === cursor) break
          cursor = parent
        }
        setExpanded(current => {
          const next = new Set(current)
          for (const item of chain) next.add(item)
          persistExpanded(next)
          return next
        })
      }, [persistExpanded, vault])

      /* ---- documents ------------------------------------------------- */

      const activeDoc = useMemo(() => docs.find(doc => doc.path === activePath) ?? null, [docs, activePath])

      /** Put one document in the tab strip. */
      const pushDoc = useCallback(doc => {
        setDocs(current => {
          if (current.some(item => item.path === doc.path)) return current
          const next = [...current, doc]
          if (next.length > 20) next.shift()
          writeJson(STORE.tabs, next.map(item => item.path))
          return next
        })
        setActivePath(doc.path)
      }, [])

      /** Open a note by absolute path. */
      const openNote = useCallback(async (path, anchor) => {
        if (vault === '' || typeof path !== 'string' || path === '') return
        setOpenError('')
        const existing = docs.find(doc => doc.path === path)
        if (existing !== undefined) {
          setActivePath(path)
          if (anchor !== null && anchor !== undefined) pendingScroll.current = anchor
          return
        }
        try {
          const value = await api.read(vault, path)
          pushDoc({
            path: value.path,
            rel: relativeTo(vault, value.path),
            name: value.name,
            text: value.text,
            savedText: value.text,
            mtime: value.mtime,
            readOnly: value.markdown !== true,
          })
          if (anchor !== null && anchor !== undefined) pendingScroll.current = anchor
          remember(vault, baseName(vault))
        } catch (error) {
          setOpenError(failureText(t, error))
          announce(failureText(t, error), true)
        }
      }, [announce, docs, pushDoc, remember, t, vault])

      /** Save one document, atomically and without clobbering a disk change. */
      const saveDoc = useCallback(async (doc, text) => {
        if (vault === '' || doc.readOnly) return false
        setSaveState('saving')
        try {
          const result = await api.write(vault, doc.path, text, doc.mtime)
          setDocs(current => current.map(item => (item.path === doc.path
            ? { ...item, savedText: text, mtime: result.mtime }
            : item)))
          setSaveState('saved')
          setConflict(current => (current !== null && current.path === doc.path ? null : current))
          setIndexToken(value => value + 1)
          return true
        } catch (error) {
          if (error.code === 'conflict') {
            setConflict({ path: doc.path, diskMtime: typeof error.mtime === 'number' ? error.mtime : null })
            setSaveState('dirty')
            announce(t('conflictTitle'), true)
          } else {
            setSaveState('dirty')
            announce(failureText(t, error), true)
          }
          return false
        }
      }, [announce, t, vault])

      /** A manual save of the active note. */
      const saveActive = useCallback(() => {
        if (activeDoc === null) return
        void saveDoc(activeDoc, activeDoc.text)
      }, [activeDoc, saveDoc])

      // Autosave: a note that is ahead of its saved text saves itself, except
      // while a disk conflict is waiting for the user's decision.
      useEffect(() => {
        if (activeDoc === null || activeDoc.readOnly) return undefined
        if (activeDoc.text === activeDoc.savedText) return undefined
        if (conflict !== null && conflict.path === activeDoc.path) return undefined
        const timer = window.setTimeout(() => { void saveDoc(activeDoc, activeDoc.text) }, 900)
        return () => window.clearTimeout(timer)
      }, [activeDoc, conflict, saveDoc])

      /** Edit the active note's buffer. */
      const editActive = useCallback(text => {
        if (activeDoc === null) return
        setDocs(current => current.map(doc => (doc.path === activeDoc.path ? { ...doc, text } : doc)))
        setSaveState('dirty')
      }, [activeDoc])

      /** Close one tab, saving first so nothing is lost silently. */
      const closeDoc = useCallback(async path => {
        const doc = docs.find(item => item.path === path)
        if (doc === undefined) return
        if (!doc.readOnly && doc.text !== doc.savedText) {
          const saved = await saveDoc(doc, doc.text)
          if (!saved) return
        }
        setDocs(current => {
          const index = current.findIndex(item => item.path === path)
          const next = current.filter(item => item.path !== path)
          writeJson(STORE.tabs, next.map(item => item.path))
          if (path === activePath) {
            const neighbour = next[Math.max(0, index - 1)]
            setActivePath(neighbour?.path ?? '')
          }
          return next
        })
      }, [activePath, docs, saveDoc])

      /* ---- file operations ------------------------------------------- */

      /** Re-read the tree and the link index after a mutation. */
      const afterMutation = useCallback(async () => {
        await loadTree(vault)
        setIndexToken(value => value + 1)
      }, [loadTree, vault])

      /** Create a note or a folder next to, or inside, a node. */
      const createEntry = useCallback(async (kind, dir, name) => {
        if (vault === '') return
        const safe = kind === 'folder' ? folderName(name) : noteName(name)
        if (safe === null) {
          announce(t('errorInvalidName'), true)
          return
        }
        const parent = dir === null || dir === undefined ? vault : dir
        const target = joinPath(parent, safe)
        try {
          const created = await api.create(vault, target, kind, kind === 'note' ? '' : undefined)
          setDialog(null)
          await afterMutation()
          revealFolder(parent)
          if (kind === 'note') {
            pushDoc({
              path: created.path,
              rel: relativeTo(vault, created.path),
              name: created.name,
              text: '',
              savedText: '',
              mtime: created.mtime,
              readOnly: false,
            })
            announce(t('createdNote'))
          } else {
            announce(t('createdFolder'))
          }
        } catch (error) {
          announce(failureText(t, error), true)
        }
      }, [afterMutation, announce, pushDoc, revealFolder, t, vault])

      /** Rename a note or folder, carrying open tabs with it. */
      const renameEntry = useCallback(async (node, name) => {
        if (vault === '' || node === null) return
        const safe = node.isDir ? folderName(name) : noteName(name)
        if (safe === null) {
          announce(t('errorInvalidName'), true)
          return
        }
        const parent = dirName(node.path)
        const target = joinPath(parent, safe)
        if (target === node.path) {
          setDialog(null)
          return
        }
        try {
          const result = await api.rename(vault, node.path, target)
          setDialog(null)
          const remap = value => {
            if (value === node.path) return result.to
            if (isInsidePath(node.path, value)) return result.to + value.slice(node.path.length)
            return value
          }
          setDocs(current => current.map(doc => {
            const nextPath = remap(doc.path)
            if (nextPath === doc.path) return doc
            return { ...doc, path: nextPath, rel: relativeTo(vault, nextPath), name: baseName(nextPath) }
          }))
          setActivePath(current => remap(current))
          setExpanded(current => {
            const next = new Set()
            for (const item of current) next.add(remap(item))
            persistExpanded(next)
            return next
          })
          await afterMutation()
          announce(t('renamedTo', { name: baseName(result.to) }))
        } catch (error) {
          announce(failureText(t, error), true)
        }
      }, [afterMutation, announce, persistExpanded, t, vault])

      /** Move a note or folder into a folder (drag and drop). */
      const moveEntry = useCallback(async (source, targetDir) => {
        if (vault === '' || source === targetDir) return
        const parent = dirName(source)
        if (parent === targetDir) return
        if (isInsidePath(source, targetDir)) {
          announce(t('errorInvalidName'), true)
          return
        }
        const target = joinPath(targetDir, baseName(source))
        try {
          const result = await api.rename(vault, source, target)
          setDocs(current => current.map(doc => {
            if (doc.path !== source && !isInsidePath(source, doc.path)) return doc
            const nextPath = result.to + doc.path.slice(source.length)
            return { ...doc, path: nextPath, rel: relativeTo(vault, nextPath), name: baseName(nextPath) }
          }))
          setActivePath(current => (current === source || isInsidePath(source, current)
            ? result.to + current.slice(source.length)
            : current))
          revealFolder(targetDir)
          await afterMutation()
          announce(t('movedTo', { rel: relativeTo(vault, result.to) }))
        } catch (error) {
          announce(failureText(t, error), true)
        }
      }, [afterMutation, announce, revealFolder, t, vault])

      /** Move a note or folder to the vault trash. */
      const deleteEntry = useCallback(async node => {
        if (vault === '' || node === null) return
        try {
          const removed = await api.remove(vault, node.path)
          setDialog(null)
          setDocs(current => {
            const next = current.filter(doc => doc.path !== node.path && !isInsidePath(node.path, doc.path))
            writeJson(STORE.tabs, next.map(doc => doc.path))
            return next
          })
          setActivePath(current => (current === node.path || isInsidePath(node.path, current) ? '' : current))
          await afterMutation()
          announce(t('deletedToTrash', { rel: removed.rel }))
        } catch (error) {
          announce(failureText(t, error), true)
        }
      }, [afterMutation, announce, t, vault])

      /** Copy a path to the clipboard. */
      const copyPath = useCallback(async path => {
        try {
          await navigator.clipboard.writeText(path)
          announce(t('copied'))
        } catch {
          announce(t('clipboardFailed'), true)
        }
      }, [announce, t])

      /* ---- search ---------------------------------------------------- */

      /** Run a full-text search over the vault. */
      const runSearch = useCallback(async (override) => {
        const query = (override ?? searchQuery).trim()
        if (vault === '' || query === '') return
        setSearchLoading(true)
        setSearchError('')
        setMode('search')
        try {
          const value = await api.search(vault, query, searchOptions)
          setSearchResults(Array.isArray(value.results) ? value.results : [])
          setSearchTruncated(value.truncated === true)
          setSearchHasRun(true)
        } catch (error) {
          setSearchResults([])
          setSearchHasRun(true)
          setSearchError(failureText(t, error))
        } finally {
          setSearchLoading(false)
        }
      }, [searchOptions, searchQuery, t, vault])

      /** Search for one tag. */
      const searchTag = useCallback(tag => {
        const query = '#' + tag
        setSearchQuery(query)
        setMode('search')
        void runSearch(query)
      }, [runSearch])

      /* ---- menus and dialogs ----------------------------------------- */

      /** Open the row menu for a node. */
      const openMenu = useCallback((event, node) => {
        event.preventDefault()
        event.stopPropagation()
        const items = node.isDir
          ? [
            { label: t('menuNewNote'), icon: 'plus', run: () => setDialog({ kind: 'newNote', dir: node.path }) },
            { label: t('menuNewFolder'), icon: 'folder', run: () => setDialog({ kind: 'newFolder', dir: node.path }) },
            { separator: true },
            { label: t('menuRename'), icon: 'pencil', run: () => setDialog({ kind: 'rename', node }) },
            { label: t('menuCopy'), icon: 'copy', run: () => void copyPath(node.path) },
            { label: t('menuDelete'), icon: 'trash', danger: true, run: () => setDialog({ kind: 'delete', node }) },
          ]
          : [
            { label: t('menuOpen'), icon: 'note', run: () => void openNote(node.path, null) },
            { label: t('menuRename'), icon: 'pencil', run: () => setDialog({ kind: 'rename', node }) },
            { label: t('menuCopy'), icon: 'copy', run: () => void copyPath(node.path) },
            { separator: true },
            { label: t('menuDelete'), icon: 'trash', danger: true, run: () => setDialog({ kind: 'delete', node }) },
          ]
        setMenu({ at: { x: event.clientX || 0, y: event.clientY || 0 }, items })
      }, [copyPath, openNote, t])

      /* ---- derived data ---------------------------------------------- */

      const notes = useMemo(() => flattenNotes(tree?.entries ?? []), [tree])

      const lookup = useMemo(() => {
        const byRel = new Map()
        const byName = new Map()
        for (const note of notes) {
          const rel = note.rel.toLowerCase()
          byRel.set(rel, note)
          byRel.set(rel.replace(/\.(md|markdown|mdx)$/i, ''), note)
          const name = stemOf(note.name).toLowerCase()
          if (!byName.has(name)) byName.set(name, note)
        }
        return { byRel, byName }
      }, [notes])

      /** Link lookups shared by the preview's inline renderer. */
      const linkToNote = useCallback((value, currentPath) => {
        if (vault === '') return null
        let target = String(value).trim()
        let heading = null
        const hash = target.indexOf('#')
        if (hash >= 0) {
          heading = target.slice(hash + 1).trim() || null
          target = target.slice(0, hash)
        }
        if (target === '') return null
        const fromDir = currentPath === undefined || currentPath === '' ? '' : dirName(relativeTo(vault, currentPath))
        const rel = resolveRelative(fromDir, target).replace(/^\/+/, '').toLowerCase()
        const note = lookup.byRel.get(rel)
          ?? lookup.byRel.get(rel.replace(/\.(md|markdown|mdx)$/i, ''))
          ?? lookup.byName.get(stemOf(baseName(rel)))
          ?? null
        if (note === null) return null
        return { path: note.path, rel: note.rel, heading }
      }, [lookup, vault])

      /** The inline-rendering context for one note. */
      const previewCtx = useMemo(() => ({
        t,
        open: (path, heading) => { void openNote(path, heading) },
        resolve: value => linkToNote(value, activeDoc?.path ?? ''),
        linkToNote: value => linkToNote(value, activeDoc?.path ?? ''),
        imageSrc: value => {
          const fromDir = activeDoc === null ? '' : dirName(relativeTo(vault, activeDoc.path))
          const rel = resolveRelative(fromDir, value).replace(/^\/+/, '')
          const url = new URL(API + '/asset', document.baseURI)
          url.searchParams.set('root', vault)
          url.searchParams.set('path', joinPath(vault, rel))
          return url.href
        },
      }), [activeDoc, linkToNote, openNote, t, vault])

      /** The active note's headings. */
      const outline = useMemo(() => (activeDoc === null ? [] : outlineOf(activeDoc.text)), [activeDoc])

      /** Notes whose links point at the active note. */
      const backlinks = useMemo(() => {
        if (activeDoc === null) return []
        return linkFiles.filter(file => file.path !== activeDoc.path
          && Array.isArray(file.links)
          && file.links.some(link => link.path === activeDoc.path))
      }, [activeDoc, linkFiles])

      /** Every tag in the vault, by frequency. */
      const tags = useMemo(() => {
        if (linkTags.length > 0) return linkTags
        const counts = new Map()
        for (const file of linkFiles) {
          for (const tag of Array.isArray(file.tags) ? file.tags : []) {
            counts.set(tag, (counts.get(tag) ?? 0) + 1)
          }
        }
        return [...counts.entries()].map(([tag, count]) => ({ tag, count })).sort((left, right) => right.count - left.count)
      }, [linkFiles, linkTags])

      /** Recently opened notes that still exist. */
      const recentNotes = useMemo(() => {
        const stored = readJson(STORE.recentNotes, [])
        if (!Array.isArray(stored)) return []
        const alive = new Set(notes.map(note => note.path))
        return stored.filter(entry => entry !== null && typeof entry === 'object' && alive.has(entry.path)).slice(0, 6)
      }, [notes, activePath])

      const persistRecent = useCallback(doc => {
        const stored = readJson(STORE.recentNotes, [])
        const list = Array.isArray(stored) ? stored.filter(entry => entry !== null && typeof entry === 'object' && entry.path !== doc.path) : []
        writeJson(STORE.recentNotes, [{ path: doc.path, rel: doc.rel, name: doc.name }, ...list].slice(0, 10))
      }, [])

      /* ---- effects --------------------------------------------------- */

      // Remember a note as recent when it becomes active.
      useEffect(() => {
        if (activeDoc !== null) persistRecent(activeDoc)
      }, [activeDoc?.path])

      // Restore the tabs from the last session, once per vault.
      useEffect(() => {
        if (vault === '' || bootRef.current) return
        bootRef.current = true
        const stored = readJson(STORE.tabs, [])
        if (!Array.isArray(stored)) return
        const paths = stored.filter(item => typeof item === 'string' && item !== '').slice(0, 8)
        if (paths.length === 0) return
        void (async () => {
          for (const path of paths) {
            try {
              const value = await api.read(vault, path)
              pushDoc({
                path: value.path,
                rel: relativeTo(vault, value.path),
                name: value.name,
                text: value.text,
                savedText: value.text,
                mtime: value.mtime,
                readOnly: value.markdown !== true,
              })
            } catch {
              // A note that moved or vanished simply is not restored.
            }
          }
          setActivePath(current => (current === '' ? paths[0] ?? '' : current))
        })()
      }, [pushDoc, vault])

      // Scroll the editor or the preview to a requested anchor.
      useEffect(() => {
        const anchor = pendingScroll.current
        if (anchor === null || activeDoc === null) return
        pendingScroll.current = null
        if (typeof anchor === 'string') {
          const container = previewRef.current
          const id = 'mz-h-' + String(headingLine(activeDoc.text, anchor) ?? 0)
          const node = container === null ? null : container.querySelector('#' + CSS.escape(id))
          if (node !== null && typeof node.scrollIntoView === 'function') node.scrollIntoView({ block: 'start' })
          return
        }
        if (typeof anchor === 'number' && anchor > 0) {
          const textarea = editorRef.current
          if (textarea === null) return
          const lines = activeDoc.text.split(/\r?\n/)
          let offset = 0
          for (let index = 0; index < Math.min(anchor - 1, lines.length); index += 1) offset += lines[index].length + 1
          textarea.focus()
          try {
            textarea.setSelectionRange(offset, offset)
            textarea.scrollTop = Math.max(0, (anchor - 3) * 22)
          } catch {
            // A read-only or detached editor has no selection.
          }
        }
      }, [activeDoc, view])

      // Keyboard: the palette and search are the two every editor has.
      useEffect(() => {
        const listener = event => {
          const meta = event.metaKey || event.ctrlKey
          if (!meta) return
          const key = event.key.toLowerCase()
          if (key === 'p' || key === 'o') {
            event.preventDefault()
            setPaletteOpen(true)
          } else if (key === 'f') {
            event.preventDefault()
            setMode('search')
          }
        }
        document.addEventListener('keydown', listener)
        return () => document.removeEventListener('keydown', listener)
      }, [])

      // Persist the small UI choices.
      useEffect(() => {
        writeStore(STORE.view, view)
      }, [view])

      useEffect(() => {
        writeStore(STORE.inspector, inspectorOpen ? '1' : '0')
      }, [inspectorOpen])

      useEffect(() => {
        writeStore(STORE.sidebar, sidebarOpen ? '1' : '0')
      }, [sidebarOpen])

      /* ---- render ---------------------------------------------------- */

      if (vault === '') {
        return h(Gate, {
          recent, busy: gateBusy, error: gateError, initial: frameFolder,
          onOpen: path => void adoptVault(path),
          onPick: () => void pickVault(), onForget: forgetVault, t,
        })
      }

      const dirty = activeDoc !== null && !activeDoc.readOnly && activeDoc.text !== activeDoc.savedText
      const conflictHere = conflict !== null && activeDoc !== null && conflict.path === activeDoc.path

      const editorPane = activeDoc === null ? null : h(EditorPane, {
        key: 'editor-' + activeDoc.path,
        text: activeDoc.text,
        readOnly: activeDoc.readOnly,
        textareaRef: editorRef,
        onChange: editActive,
        onSave: saveActive,
        t,
      })

      const previewPane = activeDoc === null ? null : h(PreviewPane, {
        key: 'preview-' + activeDoc.path,
        text: activeDoc.text, ctx: previewCtx, scrollRef: previewRef, readOnly: activeDoc.readOnly, t,
      })

      const work = activeDoc === null
        ? h(Welcome, {
          t, notes, recent: recentNotes,
          onOpen: (path, anchor) => void openNote(path, anchor),
          onNew: () => setDialog({ kind: 'newNote', dir: null }),
          onQuick: () => setPaletteOpen(true),
          onSearch: () => setMode('search'),
        })
        : h('div', { className: 'mz-work' },
          view === 'preview' ? previewPane : view === 'edit' ? editorPane : [editorPane, previewPane])

      const topbar = h('header', { className: 'mz-topbar' },
        h('div', { className: 'mz-brand' },
          h('span', { className: 'mz-brand-mark' }, h(Icon, { name: 'vault', size: 16 })),
          h('div', { className: 'mz-brand-text' },
            h('span', { className: 'mz-brand-name' }, tree?.name ?? workbench?.panelTitle ?? t('title')),
            h('span', { className: 'mz-brand-path', title: vault }, vault))),
        h('div', { className: 'mz-top-actions' },
          h('button', {
            type: 'button', className: 'mz-btn mz-btn-ghost mz-btn-icon',
            title: sidebarOpen ? t('hideSidebar') : t('showSidebar'),
            'aria-label': sidebarOpen ? t('hideSidebar') : t('showSidebar'),
            'aria-pressed': sidebarOpen ? 'true' : 'false',
            onClick: () => setSidebarOpen(value => !value),
          }, h(Icon, { name: 'sidebar', size: 15 })),
          h('button', { type: 'button', className: 'mz-btn mz-btn-icon', title: t('newNote'), 'aria-label': t('newNote'), onClick: () => setDialog({ kind: 'newNote', dir: null }) },
            h(Icon, { name: 'plus', size: 15 })),
          h('button', { type: 'button', className: 'mz-btn mz-btn-icon', title: t('quickTitle'), 'aria-label': t('quickTitle'), onClick: () => setPaletteOpen(true) },
            h(Icon, { name: 'search', size: 15 })),
          h('button', {
            type: 'button', className: 'mz-btn mz-btn-icon', title: t('searchVault'), 'aria-label': t('searchVault'),
            onClick: () => setMode('search'),
          }, h(Icon, { name: 'list', size: 15 })),
          h('span', { className: 'mz-sep' }),
          h('button', { type: 'button', className: 'mz-btn mz-btn-ghost mz-btn-icon', title: t('retry'), 'aria-label': t('retry'), onClick: () => void loadTree(vault) },
            h(Icon, { name: 'refresh', size: 15 })),
          h('button', { type: 'button', className: 'mz-btn', title: t('changeVault'), onClick: changeVault },
            h(Icon, { name: 'folder', size: 14 }), t('changeVault'))))

      const conflictBanner = conflictHere
        ? h('div', { className: 'mz-conflict', role: 'alert' },
          h(Icon, { name: 'info', size: 14 }),
          h('span', { className: 'mz-conflict-text' }, t('conflictTitle') + ' · ' + t('conflictBody')),
          h('button', {
            type: 'button', className: 'mz-btn',
            onClick: () => {
              void (async () => {
                try {
                  const value = await api.read(vault, activeDoc.path)
                  setDocs(current => current.map(doc => (doc.path === activeDoc.path
                    ? { ...doc, text: value.text, savedText: value.text, mtime: value.mtime }
                    : doc)))
                  setConflict(null)
                  setSaveState('saved')
                } catch (error) {
                  announce(failureText(t, error), true)
                }
              })()
            },
          }, t('conflictReload')),
          h('button', {
            type: 'button', className: 'mz-btn mz-btn-primary',
            onClick: () => {
              setConflict(null)
              setDocs(current => current.map(doc => (doc.path === activeDoc.path
                ? { ...doc, mtime: conflict?.diskMtime ?? doc.mtime }
                : doc)))
            },
          }, t('conflictOverwrite')))
        : null

      const dialogNode = dialog === null
        ? null
        : dialog.kind === 'newNote'
          ? h(PromptDialog, {
            title: t('newNote'), label: t('newNoteLabel'), hint: t('newNoteHint'),
            initial: '', confirmLabel: t('confirm'), t,
            onConfirm: name => void createEntry('note', dialog.dir, name),
            onCancel: () => setDialog(null),
          })
          : dialog.kind === 'newFolder'
            ? h(PromptDialog, {
              title: t('newFolder'), label: t('newFolderLabel'), hint: t('newFolderHint'),
              initial: '', confirmLabel: t('confirm'), t,
              onConfirm: name => void createEntry('folder', dialog.dir, name),
              onCancel: () => setDialog(null),
            })
            : dialog.kind === 'rename'
              ? h(PromptDialog, {
                title: t('rename'), label: t('renameLabel'), hint: t('renameHint'),
                initial: dialog.node.name, confirmLabel: t('confirm'), t, selectStem: !dialog.node.isDir,
                onConfirm: name => void renameEntry(dialog.node, name),
                onCancel: () => setDialog(null),
              })
              : h(ConfirmDialog, {
                title: t('deleteTitle'),
                body: t('deleteBody', { name: stemOf(dialog.node.name) }),
                confirmLabel: t('deleteConfirm'), t,
                onConfirm: () => void deleteEntry(dialog.node),
                onCancel: () => setDialog(null),
              })

      return h('div', { className: 'mz-root' },
        h('style', null, STYLES),
        topbar,
        openError === '' ? null : h('div', { className: 'mz-conflict', role: 'alert' },
          h(Icon, { name: 'info', size: 14 }),
          h('span', { className: 'mz-conflict-text' }, openError),
          h('button', { type: 'button', className: 'mz-btn', onClick: () => setOpenError('') }, t('close'))),
        h('div', { className: 'mz-body' },
          h(Sidebar, {
            t, mode, setMode, open: sidebarOpen,
            tree, treeState, treeError,
            filter, setFilter,
            expanded, toggle: toggleFolder,
            activePath,
            onOpen: path => void openNote(path, null),
            onMenu: openMenu,
            onNewNote: dir => setDialog({ kind: 'newNote', dir }),
            onNewFolder: dir => setDialog({ kind: 'newFolder', dir }),
            onRefresh: () => void loadTree(vault),
            onDrop: (source, target) => void moveEntry(source, target),
            onDropRoot: source => void moveEntry(source, vault),
            search: {
              query: searchQuery, setQuery: setSearchQuery, results: searchResults,
              loading: searchLoading, error: searchError, hasRun: searchHasRun, truncated: searchTruncated,
            },
            options: searchOptions, setOptions: setSearchOptions,
            onRun: () => void runSearch(),
            linksState,
          }),
          h('div', { className: 'mz-main' },
            h(TabStrip, {
              docs, activePath,
              onActivate: path => setActivePath(path),
              onClose: path => void closeDoc(path),
              t,
            }),
            h(EditorToolbar, {
              doc: activeDoc, view, setView, onSave: saveActive, saveState,
              onMenu: openMenu, inspectorOpen,
              toggleInspector: () => setInspectorOpen(value => !value),
              t,
            }),
            conflictBanner,
            activeDoc !== null && activeDoc.readOnly
              ? h('div', { className: 'mz-conflict' }, h(Icon, { name: 'info', size: 14 }), h('span', { className: 'mz-conflict-text' }, t('notMarkdown')))
              : null,
            work),
          h(Inspector, {
            t, hidden: !inspectorOpen,
            tab: inspectorTab, setTab: setInspectorTab,
            outline,
            onHeading: line => {
              if (view === 'edit') {
                const textarea = editorRef.current
                if (textarea !== null) {
                  const lines = activeDoc?.text.split(/\r?\n/) ?? []
                  let offset = 0
                  for (let index = 0; index < Math.min(line - 1, lines.length); index += 1) offset += lines[index].length + 1
                  textarea.focus()
                  try {
                    textarea.setSelectionRange(offset, offset)
                    textarea.scrollTop = Math.max(0, (line - 3) * 22)
                  } catch {
                    // Nothing to scroll in a detached editor.
                  }
                }
                return
              }
              const container = previewRef.current
              const node = container === null ? null : container.querySelector('#mz-h-' + String(line))
              if (node !== null && typeof node.scrollIntoView === 'function') node.scrollIntoView({ block: 'start' })
            },
            backlinks: backlinks.map(file => ({ path: file.path, rel: file.rel, name: file.name, title: file.title })),
            tags,
            onOpen: (path, anchor) => void openNote(path, anchor),
            onTag: searchTag,
            state: linksState,
          })),
        h(StatusBar, {
          t, doc: activeDoc, text: activeDoc?.text ?? '',
          saveState: dirty && saveState === 'saved' ? 'dirty' : saveState,
          linksState, view,
        }),
        paletteOpen ? h(QuickSwitcher, {
          t, notes,
          onOpen: (path, anchor) => void openNote(path, anchor),
          onClose: () => setPaletteOpen(false),
        }) : null,
        menu === null ? null : h(ContextMenu, { at: menu.at, items: menu.items, onClose: () => setMenu(null) }),
        dialogNode,
        h(Toast, { toast, onDismiss: () => setToast(null) }))
    }

    return {
      inject: ['workbenches', 'locale'],
      // The package's own test surface: pure helpers and components, so a test
      // can render the real panel without standing up a browser. The frame
      // reads only `inject` and `apply`.
      __test: {
        Panel, Gate, TreeNode, TabStrip, EditorPane, PreviewPane, Inspector,
        StatusBar, Welcome, Sidebar, QuickSwitcher, CodeBlock,
        renderMarkdown, renderInline, outlineOf, headingLine, fuzzyScore,
        noteName, folderName, relativeTo, resolveRelative, splitWiki,
        stemOf, wordCount, baseName, dirName, joinPath, STYLES,
      },
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'dsh-nx-mengzi: dictionaries')
        const t = ctx.locale.bind(NS)
        // Close over the binding so a language change re-renders the panel
        // without re-registering the workbench.
        const Bound = props => Panel({ ...props, t })

        ctx.effect(() => ctx.workbenches.register({
          id: 'dsh-nx-mengzi',
          title: t('title'),
          panelTitle: t('panelTitle'),
          description: t('description'),
          icon: 'book',
          // The workbench brings its own top bar, sidebar and status bar, so the
          // frame keeps nothing but its header and gives the panel the height.
          frame: 'body',
        }, Bound), 'dsh-nx-mengzi: workbench')
      },
    }
  },
})
