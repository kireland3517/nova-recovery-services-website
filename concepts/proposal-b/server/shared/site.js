/* The same files the browser runs, so the server applies exactly the same rules.
   Each one either sets a global (practice copy) or is packaged as a module (production build); take whichever happened. */
import './use-logic.js';
import '../../render.js';
import * as schema from '../../editor/schema.js';

export const L = globalThis.NovaLogic;
export const R = globalThis.NovaRender;
export const S = globalThis.NovaSchema || schema.default;
