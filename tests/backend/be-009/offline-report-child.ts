import { offlineApp, hour, start } from './offline-fixture.ts';

const directory = process.argv[2];
if (!directory) process.exit(79);
let wall = start;
const { app } = await offlineApp(directory, () => wall);
const initialized = await app.initialize();
if (!initialized.ok) process.exit(78);
const meta = app.read.commandMetadata();
const started = await app.dispatch({
  seq: meta.nextSeq, expectedRevision: meta.revision, command: { type: 'START_FISHING' },
});
if (!started.ok) process.exit(78);
if (!(await app.onHide()).ok) process.exit(78);
wall += 8 * hour;
const shown = await app.onShow();
if (!shown.ok) process.exit(78);
// Exit after the confirmed report transaction but before any report read.
process.exit(77);
