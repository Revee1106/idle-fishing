/**
 * Node 24 synchronous module hook mapping `'cc'` to the Node-only test shim.
 */
import { registerHooks } from 'node:module';

const shimUrl = new URL('./cc-test-shim.mjs', import.meta.url).href;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'cc') {
      return { url: shimUrl, shortCircuit: true };
    }
    return nextResolve(specifier, context);
  },
});
