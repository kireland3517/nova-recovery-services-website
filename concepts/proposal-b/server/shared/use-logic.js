/* A production build packages logic.js as a module instead of letting it set the global that render.js reads. */
import * as logic from '../../logic.js';
if (!globalThis.NovaLogic) globalThis.NovaLogic = logic.default;
