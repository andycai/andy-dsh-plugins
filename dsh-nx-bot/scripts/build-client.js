/**
 * Assemble client.js from src/part*.js.
 *
 * The frame loads one file per bundle, so the browser half is authored as
 * fragments and concatenated here. Run it after changing a part:
 *
 *   node scripts/build-client.js
 */

import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = dirname(here)
const dir = join(root, 'src')
const parts = readdirSync(dir)
  .filter(name => /^part\d+\.js$/.test(name))
  .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]))

if (parts.length === 0) throw new Error('no src/part*.js found')

const body = parts.map(name => readFileSync(join(dir, name), 'utf8')).join('\n')
writeFileSync(join(root, 'client.js'), body, 'utf8')
console.log('client.js written from ' + parts.join(', '))