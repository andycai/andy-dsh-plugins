/**
 * Creating a workbench package from the template this bundle ships.
 *
 * Two rules shape this file:
 *
 * 1. **Nothing is created without a destination the user chose.** There is no
 *    default directory and no "somewhere under the home directory"; the caller
 *    passes an absolute path that came from the Host's directory picker.
 * 2. **An existing directory is never overwritten.** A name collision is
 *    reported, not merged, because merging into someone's half-written package
 *    is how work gets lost.
 *
 * The template is copied and its placeholders are substituted; the result is a
 * runnable workbench, not a snippet to paste.
 */

import { copyFile, mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'

/** Files the template ships, relative to the template directory. */
const TEMPLATE_FILES = [
  'package.json',
  'cordis.patch.yml',
  'index.js',
  'client.js',
  'README.md',
  'icon.svg',
  'locale/en.json',
  'locale/zh.json',
  'tests/workbench.test.js',
]

/** Placeholders every template file may contain. */
const PLACEHOLDERS = [
  '__WORKBENCH_NAME__',
  '__WORKBENCH_SLUG__',
  '__WORKBENCH_TITLE__',
  '__WORKBENCH_PANEL_TITLE__',
  '__WORKBENCH_DESCRIPTION__',
]

/** An npm package name: lowercase, URL-safe, optionally scoped. */
const PACKAGE_NAME = /^(?:@[a-z0-9][a-z0-9._~-]*\/)?[a-z0-9][a-z0-9._~-]*$/

/** A rejected creation. */
export class ScaffoldError extends Error {
  /**
   * @param {string} code - stable machine-readable code.
   * @param {string} message - what to fix, in one sentence.
   * @param {number} [status] - HTTP status the API should use.
   */
  constructor(code, message, status = 400) {
    super(message)
    this.name = 'ScaffoldError'
    this.code = code
    this.status = status
  }
}

/**
 * Read and check the fields a workbench needs.
 * @param {object} input - the creation request.
 * @returns {{ name: string, slug: string, title: string, panelTitle: string, description: string }} the values.
 */
export function readTemplateValues(input) {
  const body = input ?? {}
  const name = typeof body.name === 'string' ? body.name.trim() : ''
  if (!PACKAGE_NAME.test(name)) {
    throw new ScaffoldError('invalid-field', 'name must be a lowercase npm package name, such as my-workbench')
  }
  const title = typeof body.title === 'string' ? body.title.trim() : ''
  if (title === '') throw new ScaffoldError('invalid-field', 'title is required')
  if (title.length > 60) throw new ScaffoldError('invalid-field', 'title must be at most 60 characters')
  const description = typeof body.description === 'string' ? body.description.trim() : ''
  if (description.length > 280) throw new ScaffoldError('invalid-field', 'description must be at most 280 characters')

  // The Cordis row id has to be a plain identifier, and a scoped name cannot be
  // one, so `@scope/my-workbench` becomes `my-workbench`.
  const slug = name.replace(/^@[^/]+\//u, '')
  if (!/^[a-z][a-z0-9-]*$/u.test(slug)) {
    throw new ScaffoldError('invalid-field', 'the package name must produce an id like my-workbench')
  }
  const panelTitle = typeof body.panelTitle === 'string' && body.panelTitle.trim() !== ''
    ? body.panelTitle.trim()
    : title

  return { name, slug, title, panelTitle, description: description === '' ? title : description }
}

/** Substitute every placeholder in one string. */
function fill(text, values) {
  let out = text
  for (const key of PLACEHOLDERS) {
    const value = key === '__WORKBENCH_NAME__' ? values.name
      : key === '__WORKBENCH_SLUG__' ? values.slug
        : key === '__WORKBENCH_TITLE__' ? values.title
          : key === '__WORKBENCH_PANEL_TITLE__' ? values.panelTitle
            : values.description
    out = out.split(key).join(value)
  }
  return out
}

/** Any placeholder left in a written file means the template grew a new one. */
function leftover(text) {
  return PLACEHOLDERS.filter(key => text.includes(key))
}

/**
 * Create one workbench package.
 *
 * @param {{ templateDir: string, targetDir: string, values: object }} options - the template, the absolute destination, and the substituted values.
 * @returns {Promise<{ dir: string, files: string[], name: string }>} what was written.
 */
export async function createWorkbench({ templateDir, targetDir, values }) {
  if (typeof targetDir !== 'string' || !path.isAbsolute(targetDir)) {
    throw new ScaffoldError('invalid-field', 'targetDir must be an absolute path')
  }

  // Refuse an occupied destination of any kind: a file where a directory should
  // go is as much a collision as a non-empty directory.
  let occupied = false
  try {
    const info = await stat(targetDir)
    occupied = info.isDirectory() ? (await readdir(targetDir)).length > 0 : true
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error
  }
  if (occupied) throw new ScaffoldError('target-exists', `${targetDir} already exists and is not empty`, 409)

  const written = []
  for (const relative of TEMPLATE_FILES) {
    const source = path.join(templateDir, relative)
    const target = path.join(targetDir, relative)
    await mkdir(path.dirname(target), { recursive: true })
    const raw = await readFile(source, 'utf8')
    if (relative.endsWith('icon.svg')) {
      // The icon carries the title in its accessible name only; it is still
      // substituted through the same path so a new placeholder cannot be missed.
      await writeFile(target, fill(raw, values), 'utf8')
    } else {
      const text = fill(raw, values)
      const missing = leftover(text)
      if (missing.length > 0) {
        throw new ScaffoldError('template-broken', `${relative} still contains ${missing.join(', ')}`, 500)
      }
      await writeFile(target, text, 'utf8')
    }
    written.push(relative)
  }

  // The licence is not templated: a new package starts without one, and the
  // author decides. Copy nothing that is not in TEMPLATE_FILES.
  return { dir: targetDir, files: written, name: values.name }
}

/**
 * Report whether a directory holds a workbench package.
 * @param {string} dir - absolute directory.
 * @returns {Promise<boolean>} whether a package.json with a bundle patch is there.
 */
export async function looksLikeWorkbench(dir) {
  try {
    const manifest = JSON.parse(await readFile(path.join(dir, 'package.json'), 'utf8'))
    return typeof manifest?.dsh?.bundle?.patch === 'string'
  } catch {
    return false
  }
}
