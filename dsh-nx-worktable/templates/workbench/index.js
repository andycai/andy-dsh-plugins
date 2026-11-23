/**
 * Host half of __WORKBENCH_TITLE__.
 *
 * A pure business panel needs nothing here. When the workbench needs a Host
 * service — an HTTP route, a storage record, a background job — it belongs in
 * this file, registered inside `apply` with an effect so it is removed with the
 * plugin.
 */

/** Stable Cordis plugin name. */
export const name = '__WORKBENCH_SLUG__'

/** Services this half needs; leave empty when it needs none. */
export const inject = []

/**
 * Start the Host half.
 * @param {import('@deepseek-ai/cordis').Context} ctx - Host plugin context.
 */
export function apply(ctx) {
  ctx.logger.info('__WORKBENCH_SLUG__: loaded')
}
