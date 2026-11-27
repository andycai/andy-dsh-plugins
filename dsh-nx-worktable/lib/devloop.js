/**
 * The development loop for a workbench: notice that its files changed, and
 * reload it without restarting Harness.
 *
 * Two facts make this possible and both come from the Host rather than from
 * guessing:
 *
 * - `pluginManager.listBundles()` reports the `source` spec a profile
 *   dependency was installed from, so a linked workbench's directory is known.
 * - a bundle can be disabled and enabled again, which disposes its Host half and
 *   re-evaluates it from disk.
 *
 * Nothing here watches files: a watcher per workbench would keep a handle open
 * for every installed package. The page asks a cheap question while a workbench
 * is on screen, and stops when it is not.
 */

import { readFile, stat } from 'node:fs/promises'
import { isAbsolute, resolve } from 'node:path'

/** Files a workbench's rendered output depends on. */
const WATCHED = ['client.js', 'index.js', 'package.json']

/** A bundle's spec is a path once `link:`/`file:` is removed. */
function pathOfSpec(spec) {
  if (typeof spec !== 'string' || spec === '') return undefined
  const bare = spec.replace(/^(?:link|file):/u, '').trim()
  return isAbsolute(bare) ? bare : undefined
}

/**
 * Read the package directory behind one installed bundle.
 * @param {{ available: boolean, bundles: readonly object[] }} facts - the profile's bundles.
 * @param {string} name - the package name.
 * @returns {{ entry: object, dir: string } | undefined} the bundle and its directory.
 */
function locate(facts, name) {
  const entry = facts.bundles.find(candidate => candidate.name === name)
  if (entry === undefined) return undefined
  const dir = pathOfSpec(entry.source)
  if (dir === undefined) return undefined
  return { entry, dir }
}

/**
 * A signature of the files that decide what a workbench renders.
 *
 * Timestamps alone would report a change for a checkout that touched nothing;
 * size alone would miss an edit of the same length. Both together are cheap and
 * good enough to answer "did someone build".
 *
 * @param {string} dir - the package directory.
 * @returns {Promise<{ signature: string, files: object[], missing: string[] }>} what is on disk.
 */
export async function packageSignature(dir) {
  const files = []
  const missing = []
  for (const name of WATCHED) {
    const file = resolve(dir, name)
    try {
      const info = await stat(file)
      files.push({ file: name, mtimeMs: Math.round(info.mtimeMs), size: info.size })
    } catch {
      missing.push(name)
    }
  }
  // A manifest that cannot be read is part of the signature on purpose: a broken
  // edit should surface as "there is something to reload", not as silence.
  let manifest = ''
  try {
    manifest = await readFile(resolve(dir, 'package.json'), 'utf8')
  } catch {}
  const signature = files.map(item => `${item.file}:${String(item.mtimeMs)}:${String(item.size)}`).join('|')
    + '|' + String(manifest.length)
  return { signature, files, missing }
}

/**
 * Build the development surface for one plugin manager.
 *
 * @param {{
 *   manager: () => ({ listBundles: Function, setBundleEnabled?: Function } | undefined),
 *   bundles: () => Promise<{ available: boolean, bundles: readonly object[] }>,
 * }} deps - resolved per call so a manager appearing later is picked up.
 * @returns {{ freshness: Function, reload: Function }} the operations.
 */
export function createDevLoop(deps) {
  return {
    /**
     * What is on disk for one workbench, and whether it moved.
     * @param {string} name - the package name.
     * @returns {Promise<object>} the facts, or a typed refusal.
     */
    async freshness(name) {
      const facts = await deps.bundles()
      const found = locate(facts, name)
      if (found === undefined) {
        throw Object.assign(new Error(`${name} is not installed from a directory, so there is nothing to watch`), {
          code: 'no-source',
          status: 404,
        })
      }
      const { entry, dir } = found
      const signature = await packageSignature(dir)
      return {
        name,
        dir,
        version: entry.version,
        enabled: entry.enabled === true,
        updatable: entry.update,
        ...signature,
      }
    },

    /**
     * Dispose and re-evaluate one bundle from disk.
     *
     * Both halves are touched, in order, so a failure leaves the bundle disabled
     * rather than half-loaded — the next click can enable it again, and the
     * error says why.
     *
     * @param {string} name - the package name.
     * @returns {Promise<object>} the outcomes of the two steps.
     */
    async reload(name) {
      const manager = deps.manager()
      if (manager === undefined || typeof manager.setBundleEnabled !== 'function') {
        throw Object.assign(new Error('this profile cannot reload a bundle in place'), { code: 'no-manager', status: 503 })
      }
      const facts = await deps.bundles()
      const found = locate(facts, name)
      if (found === undefined) {
        throw Object.assign(new Error(`${name} is not installed from a directory`), { code: 'no-source', status: 404 })
      }
      const disabled = await manager.setBundleEnabled(name, false)
      const enabled = await manager.setBundleEnabled(name, true)
      return {
        name,
        disabled: disabled?.application,
        enabled: enabled?.application,
        restartRequired: enabled?.application === 'restart-required',
        // A reload is only useful if the client half is re-fetched, which the
        // page does; the Host reports what it managed on its own side.
        applied: enabled?.application === 'applied',
      }
    },
  }
}
