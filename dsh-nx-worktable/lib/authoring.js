/**
 * The authoring side of the frame: the guide, the template, and installing a
 * workbench from a directory the user picked.
 *
 * The guide is served from this bundle so it is readable offline and matches the
 * version that is actually installed. Installing from a directory exists because
 * an author needs to try their package before publishing it anywhere; it still
 * goes through `pluginManager.installBundle`, so the same checks a published
 * install gets apply here too.
 */

import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { ScaffoldError, createWorkbench, looksLikeWorkbench, readTemplateValues } from './scaffold.js'
import { checkWorkbench } from './doctor.js'

/** Documents this bundle can serve. */
const DOCUMENTS = {
  authoring: { file: 'docs/AUTHORING.md', type: 'text/markdown; charset=utf-8' },
}

/**
 * Build the authoring operations.
 * @param {{ baseDir: string, manager: () => object | undefined, logger: object }} deps - dependencies.
 * @returns {object} the operations the API calls.
 */
export function createAuthoring(deps) {
  const templateDir = path.join(deps.baseDir, 'templates', 'workbench')

  return {
    /**
     * Read one document.
     * @param {string} name - the document id.
     * @returns {Promise<{ body: string, type: string } | undefined>} the document, when it exists.
     */
    async document(name) {
      const entry = DOCUMENTS[name]
      if (entry === undefined) return undefined
      const body = await readFile(path.join(deps.baseDir, entry.file), 'utf8')
      return { body, type: entry.type }
    },

    /** The document ids this bundle serves. */
    documents() {
      return Object.keys(DOCUMENTS)
    },

    /**
     * Create a workbench package from the template.
     * @param {{ targetDir: string, name: string, title: string, panelTitle?: string, description?: string }} input - the request.
     * @returns {Promise<object>} what was written.
     */
    async create(input) {
      const { targetDir, ...rest } = input ?? {}
      const values = readTemplateValues(rest)
      return await createWorkbench({ templateDir, targetDir, values })
    },

    /**
     * Check a workbench package without installing it.
     * @param {string} dir - absolute package directory.
     * @param {{ knownWorkbenchIds?: readonly string[] }} [options] - extra context.
     * @returns {Promise<object>} the report.
     */
    async check(dir, options = {}) {
      return await checkWorkbench(dir, {
        knownWorkbenchIds: Array.isArray(options.knownWorkbenchIds) ? options.knownWorkbenchIds : [],
      })
    },

    /**
     * Install a workbench package the user pointed at.
     * @param {string} dir - absolute directory.
     * @param {{ approvedBuilds?: string[] }} [options] - install scripts the user approved.
     * @returns {Promise<{ dir: string, change: object }>} the manager's result.
     */
    async install(dir, options = {}) {
      if (typeof dir !== 'string' || !path.isAbsolute(dir)) {
        throw new ScaffoldError('invalid-field', 'dir must be an absolute path')
      }
      if (!(await looksLikeWorkbench(dir))) {
        throw new ScaffoldError('not-a-workbench', 'that directory has no package.json declaring dsh.bundle.patch', 409)
      }
      const manager = deps.manager()
      if (manager === undefined || typeof manager.installBundle !== 'function') {
        throw Object.assign(new Error('this profile provides no plugin manager'), { code: 'no-manager', status: 503 })
      }
      const approved = Array.isArray(options.approvedBuilds)
        ? options.approvedBuilds.filter(entry => typeof entry === 'string' && entry.trim() !== '')
        : []
      const change = await manager.installBundle(dir, {
        enabled: true,
        ...(approved.length > 0 ? { approvedBuilds: approved } : {}),
      })
      return { dir, change }
    },
  }
}
