/**
 * Checking an installed workbench.
 *
 * Every rule here exists because it cost time while building this frame:
 *
 * - a plugin that reads an undeclared service throws in `apply`, and Cordis
 *   reports it nowhere the user can see — the whole client half just does not
 *   appear (this frame shipped that bug twice);
 * - a workbench whose `id` is not its package name is persisted under a key no
 *   bundle claims, so it looks installed and cannot be found;
 * - a locale missing a key renders `undefined` to the user;
 * - a package whose `files` omits `client.js` installs fine and registers
 *   nothing.
 *
 * The checks read the package on disk — no install, no activation, no network —
 * and report each finding with what to fix. Nothing is repaired.
 */

import { readFile, readdir, stat } from 'node:fs/promises'
import path from 'node:path'

/** How many bytes of `client.js` a check will parse. */
const MAX_CLIENT_BYTES = 4 * 1024 * 1024

/**
 * `ctx.x` names that are not services, so reading them needs no declaration.
 *
 * These are Context's own members: the lifecycle, event and scope API every
 * plugin has by virtue of having a context. Flagging them would make the check
 * useless — every real plugin calls `ctx.effect`.
 */
const CONTEXT_MEMBERS = new Set([
  'effect', 'inject', 'get', 'set', 'provide', 'on', 'emit', 'parallel', 'waterfall',
  'bail', 'serial', 'logger', 'plugin', 'scope', 'registry', 'reflect', 'root', 'fiber',
  'isolate', 'once', 'off', 'accessor', 'mixin', 'runtime', 'extend', 'plugin',
])

/**
 * Collect `ctx.<name>` reads in a client module.
 *
 * A regex, not a parser: the file is the user's, it may use any syntax, and the
 * question asked here is narrow — which `ctx.x` names appear. False positives
 * are possible and are reported as findings to check, not as failures.
 *
 * @param {string} source - the module's text.
 * @returns {string[]} the service names read.
 */
export function serviceReads(source) {
  const names = new Set()
  // ctx.x and this.ctx.x, but not `ctx.get('x')` (that form is already explicit).
  for (const match of source.matchAll(/\b(?:this\.)?ctx\.([A-Za-z_$][\w$]*)/gu)) {
    names.add(match[1])
  }
  // ctx.inject(['a', 'b'], ...) declarations count as declarations.
  return [...names]
}

/**
 * Collect the services a client module declares.
 * @param {string} source - the module's text.
 * @returns {string[]} the declared service names.
 */
export function declaredServices(source) {
  const declared = new Set()
  for (const match of source.matchAll(/\binject\s*:\s*\[([^\]]*)\]/gu)) {
    for (const part of match[1].split(',')) {
      const name = part.trim().replace(/^['"`]|['"`]$/gu, '')
      if (name !== '') declared.add(name)
    }
  }
  // A nested ctx.inject(['x'], …) is an optional read, which is legal undeclared.
  for (const match of source.matchAll(/ctx\.inject\(\s*\[([^\]]*)\]/gu)) {
    for (const part of match[1].split(',')) {
      const name = part.trim().replace(/^['"`]|['"`]$/gu, '')
      if (name !== '') declared.add(name)
    }
  }
  return [...declared]
}

/**
 * Read a JSON file, reporting a parse failure instead of throwing.
 * @param {string} file - absolute path.
 * @returns {Promise<{ value?: unknown, error?: string }>} the parsed value or the reason.
 */
async function readJson(file) {
  try {
    return { value: JSON.parse(await readFile(file, 'utf8')) }
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) }
  }
}

/** Whether a relative path exists inside a directory. */
async function existsInside(dir, relative) {
  try {
    await stat(path.join(dir, relative))
    return true
  } catch {
    return false
  }
}

/**
 * Check one workbench package.
 *
 * @param {string} dir - the package directory.
 * @param {{ locale?: string, knownWorkbenchIds?: readonly string[] }} [options] - extra context.
 * @returns {Promise<{ dir: string, name: string | null, ok: boolean, findings: object[] }>} the report.
 */
export async function checkWorkbench(dir, options = {}) {
  const findings = []
  const add = (level, code, message) => { findings.push({ level, code, message }) }

  if (typeof dir !== 'string' || !path.isAbsolute(dir)) {
    return {
      dir: String(dir),
      name: null,
      ok: false,
      findings: [{ level: 'error', code: 'invalid-dir', message: 'a package directory (an absolute path) is required' }],
    }
  }

  let entries
  try {
    entries = await readdir(dir)
  } catch (error) {
    return {
      dir,
      name: null,
      ok: false,
      findings: [{
        level: 'error',
        code: 'unreadable',
        message: `the directory cannot be read: ${error instanceof Error ? error.message : String(error)}`,
      }],
    }
  }
  if (entries.length === 0) {
    return {
      dir, name: null, ok: false,
      findings: [{ level: 'error', code: 'empty', message: 'the directory is empty' }],
    }
  }

  /* ---- the manifest ---- */
  const manifestResult = await readJson(path.join(dir, 'package.json'))
  if (manifestResult.error !== undefined) {
    return {
      dir, name: null, ok: false,
      findings: [{ level: 'error', code: 'manifest', message: `package.json does not parse: ${manifestResult.error}` }],
    }
  }
  const manifest = manifestResult.value
  const name = typeof manifest?.name === 'string' ? manifest.name : null
  if (name === null) add('error', 'manifest-name', 'package.json has no name')
  if (typeof manifest?.version !== 'string' || !/^\d+\.\d+\.\d+/u.test(manifest.version)) {
    add('error', 'manifest-version', 'package.json needs a semver version')
  }
  if (manifest?.dsh?.bundle?.patch === undefined) {
    add('error', 'manifest-patch', 'package.json has no dsh.bundle.patch, so the Host never loads it')
  }
  if (manifest?.dsh?.client === undefined) {
    add('error', 'manifest-client', 'package.json has no dsh.client, so the browser half never loads')
  } else if (manifest.dsh.client.platform !== undefined && manifest.dsh.client.platform !== 'web') {
    add('error', 'manifest-platform', `dsh.client.platform is ${String(manifest.dsh.client.platform)}; only "web" loads in the browser`)
  }

  /* ---- declared entry points have to be inside the package ---- */
  const patch = manifest?.dsh?.bundle?.patch
  if (typeof patch === 'string' && !(await existsInside(dir, patch.replace(/^\.\//u, '')))) {
    add('error', 'patch-missing', `the patch file ${patch} is not in the package`)
  }
  const files = Array.isArray(manifest?.files) ? manifest.files : undefined
  if (files !== undefined && !files.some(entry => entry.includes('client'))) {
    add('error', 'files-client', 'the files list omits the browser half, so a published package would not contain it')
  }

  /* ---- the browser half ---- */
  const clientFile = path.join(dir, 'client.js')
  let clientSource
  try {
    const info = await stat(clientFile)
    if (info.size > MAX_CLIENT_BYTES) {
      add('warn', 'client-large', `client.js is ${String(Math.round(info.size / 1024))} KiB; the check only reads its first part`)
    }
    clientSource = (await readFile(clientFile, 'utf8')).slice(0, MAX_CLIENT_BYTES)
  } catch {
    add('error', 'client-missing', 'client.js is missing, so the workbench never registers')
  }

  if (clientSource !== undefined) {
    const declared = new Set(declaredServices(clientSource))
    // A service this module provides is not a read of someone else's.
    const provided = new Set(
      [...clientSource.matchAll(/provide\(\s*['"`]([^'"`]+)['"`]/gu)].map(match => match[1]),
    )
    const undeclared = serviceReads(clientSource)
      .filter(name => !declared.has(name) && !provided.has(name) && !CONTEXT_MEMBERS.has(name))
    for (const service of undeclared) {
      add('error', 'undeclared-service',
        `reads ctx.${service} without declaring it; Cordis throws in apply and the whole client half disappears — add it to inject`)
    }

    // The descriptor id has to be the package name: the frame persists ownership
    // under it. Only the id handed to register() is examined — every other `id:`
    // in a module belongs to something else.
    const registerIds = [...clientSource.matchAll(/register\(\s*\{[^}]*?\bid\s*:\s*['"`]([^'"`]+)['"`]/gu)]
      .map(match => match[1])
    if (registerIds.length === 0) {
      // The id is often built from a constant, so a quoted occurrence of the
      // package name anywhere in the module counts as verified; only a module
      // that never mentions its own name is worth asking about.
      const mentioned = name !== null
        && (clientSource.includes(`'${name}'`) || clientSource.includes(`"${name}"`) || clientSource.includes(`\`${name}\``))
      if (!mentioned) {
        add('warn', 'register-id', 'no literal descriptor id beside register({ id: … }) and the package name never appears; confirm the id is a plain string')
      }
    } else {
      for (const id of new Set(registerIds)) {
        if (name !== null && !id.includes('${') && id !== name) {
          add('warn', 'id-not-package', `registers the id "${id}" but the package is "${name}"; the frame persists ownership by package name`)
        }
      }
    }
    const registers = /register\s*\(/u.test(clientSource)
    if (!registers) {
      add('error', 'no-register', 'client.js never calls register(), so no workbench appears')
    } else if (!/ctx\.effect\(\s*\(\s*\)\s*=>/u.test(clientSource)) {
      add('warn', 'no-effect', 'register() is not wrapped in ctx.effect(); the workbench is not removed when the plugin unloads')
    }
  }

  /* ---- the locales ---- */
  const locales = ['en', 'zh']
  const keysByLocale = {}
  for (const locale of locales) {
    const result = await readJson(path.join(dir, 'locale', `${locale}.json`))
    if (result.error !== undefined) {
      add('warn', `locale-${locale}`, `locale/${locale}.json is missing or does not parse`)
      continue
    }
    const meta = result.value?.meta
    if (meta === undefined) {
      add('warn', `locale-${locale}`, `locale/${locale}.json has no meta block, so the plugin list shows the package name`)
      continue
    }
    keysByLocale[locale] = Object.keys(meta).sort()
  }
  const [first, second] = locales.map(locale => keysByLocale[locale])
  if (first !== undefined && second !== undefined && first.join(',') !== second.join(',')) {
    add('warn', 'locale-parity', `locale key sets differ: en=[${first.join(', ')}] zh=[${second.join(', ')}]`)
  }

  /* ---- a workbench that this profile already knows under another id ---- */
  const known = options.knownWorkbenchIds ?? []
  if (name !== null && known.length > 0 && !known.includes(name) && known.includes(name.replace(/^@[^/]+\//u, ''))) {
    add('warn', 'id-collision', `another workbench already uses the id "${name.replace(/^@[^/]+\//u, '')}"`)
  }

  return {
    dir,
    name,
    ok: !findings.some(entry => entry.level === 'error'),
    findings,
  }
}
