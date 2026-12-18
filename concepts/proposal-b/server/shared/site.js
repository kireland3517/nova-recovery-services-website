/* The same files the browser runs, so the server applies exactly the same rules. */
import '../../logic.js';
import '../../render.js';
import '../../editor/schema.js';

export const L = globalThis.NovaLogic;
export const R = globalThis.NovaRender;
export const S = globalThis.NovaSchema;
