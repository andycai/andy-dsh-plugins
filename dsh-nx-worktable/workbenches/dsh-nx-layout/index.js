/**
 * Host half of the tiling workspace.
 *
 * The workspace composes other workbenches in the browser through the frame's
 * `embed` action, so it needs no route, no storage record and no background
 * job. The file exists because a bundle's row is loaded from it, and because a
 * Host half that would rather not exist should say so instead of pretending to
 * do work.
 */

/** Stable Cordis plugin name. */
export const name = 'dsh-nx-layout'

/** This half needs no Host service. */
export const inject = []

/** Start the Host half: there is nothing to start. */
export function apply() {}
