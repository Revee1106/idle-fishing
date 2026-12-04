import { createProductionFishingEngine } from '../../../packages/game-core/src/engine/index.ts';
import { hour, offlineApp, start } from './offline-fixture.ts';

const directory = process.argv[2];
const engine = createProductionFishingEngine();
const { app } = await offlineApp(directory, () => start + 8 * hour, {
  ...engine,
  advanceUntil(state, target, context) {
    if (context.mode === 'OFFLINE' && state.cursorMs === start + 3 * hour) {
      let uncommitted = state;
      while (uncommitted.cursorMs < start + 4 * hour) {
        const advanced = engine.advanceUntil(uncommitted, start + 4 * hour, context);
        if (!advanced.ok || advanced.data.state.cursorMs <= uncommitted.cursorMs) process.exit(77);
        uncommitted = advanced.data.state;
      }
      console.log(JSON.stringify({
        interruptedAt: uncommitted.cursorMs, checkpoint: state.offline?.settledUntil,
        id: state.offline?.id, target: state.offline?.target, deadline: state.offline?.deadline,
      }));
      process.exit(76);
    }
    return engine.advanceUntil(state, target, context);
  },
});
const result = await app.initialize();
console.error(JSON.stringify(result));
process.exit(75);
