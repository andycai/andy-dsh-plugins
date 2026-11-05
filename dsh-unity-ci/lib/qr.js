/**
 * QR codes for artifact install URLs.
 *
 * QA's most common action is "scan the code and install", so the build center
 * renders a real, scannable QR from the same URL the download button uses.
 * The encoder is the MIT-licensed qrcode-generator vendored under vendor/.
 */

import qrcode from '../vendor/qrcode.js'

const cache = new Map()
const CACHE_LIMIT = 120

/**
 * Render one URL as an SVG QR code.
 * @param {string} text - content to encode.
 * @param {{ size?: number, margin?: number, label?: string }} [options] - rendering knobs.
 * @returns {string} an SVG document.
 */
export function qrSvg(text, options = {}) {
  const size = Math.max(96, Math.min(640, Math.round(options.size ?? 220)))
  const margin = Math.max(1, Math.min(8, Math.round(options.margin ?? 4)))
  const key = `${text}|${String(size)}|${String(margin)}`
  const cached = cache.get(key)
  if (cached !== undefined) return cached

  const qr = qrcode(0, 'M')
  qr.addData(text)
  qr.make()
  const count = qr.getModuleCount()
  const total = count + margin * 2
  const parts = []
  // Merge horizontal runs so the path stays small for a 29–37 module code.
  for (let row = 0; row < count; row += 1) {
    let start = -1
    for (let column = 0; column <= count; column += 1) {
      const dark = column < count && qr.isDark(row, column)
      if (dark && start < 0) start = column
      if (!dark && start >= 0) {
        const x = start + margin
        const y = row + margin
        parts.push(`M${String(x)} ${String(y)}h${String(column - start)}v1h-${String(column - start)}z`)
        start = -1
      }
    }
  }
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${String(size)}" height="${String(size)}" viewBox="0 0 ${String(total)} ${String(total)}" role="img" aria-label="QR code">`,
    `<rect width="${String(total)}" height="${String(total)}" fill="#ffffff"/>`,
    `<path d="${parts.join('')}" fill="#0b0f14"/>`,
    '</svg>',
  ].join('')
  if (cache.size >= CACHE_LIMIT) {
    const first = cache.keys().next().value
    if (first !== undefined) cache.delete(first)
  }
  cache.set(key, svg)
  return svg
}
