/**
 * REWORK-03 adjacent-boundary self-audit against the built dist artifact.
 * Each fix gets its boundary matrix re-executed through the published package
 * entry (not the test harness) and any expected/actual disagreement exits 1.
 */
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const ROOT = 'E:\\idle-fishing-be001-rework03';
const url = (rel) => pathToFileURL(ROOT + '\\' + rel).href;

const fixtures = await import(url('tests/backend/be-001/config-fixtures.ts'));
const gameConfig = await import(url('packages/game-config/dist/index.js'));

const { validateConfig, validateGameConfigShape } = gameConfig;
const { cloneJson, makePack, mutatePack, rawParsed } = fixtures;

const FORMAL = { experiment: false };
const all = () => ({ type: 'ALL', children: [] });
const stat = (cmp, value) => ({ type: 'STAT', key: 'attempts', cmp, value });
const not = (child) => ({ type: 'NOT', child });

function run(mutator) {
  return validateConfig(rawParsed(mutatePack(mutator, FORMAL)), 'RELEASE');
}
function issuesOf(result) {
  return result.ok ? result.data.issues : result.error.issues;
}
function has(result, code, path) {
  return issuesOf(result).some((issue) => issue.severity === 'ERROR' && issue.code === code && (path === undefined || issue.path === path));
}
function withConfig(mutator) {
  const config = cloneJson(makePack(FORMAL).config);
  mutator(config);
  return config;
}
function addGatedPosition(config, eligibility) {
  config.regions['region.lake'] = { ...cloneJson(config.regions['region.pond']), id: 'region.lake', nameKey: 'name.region.lake', eventIds: [] };
  config.positions['position.lake.dock'] = { ...cloneJson(config.positions['position.pond.shore']), id: 'position.lake.dock', regionId: 'region.lake' };
  config.populations['population.lake.carp'] = {
    ...cloneJson(config.populations['population.pond.carp']),
    id: 'population.lake.carp',
    positionId: 'position.lake.dock',
    eligibility,
  };
}
function addHeavy(config, eligibility, fightMs = 500000) {
  config.timing.fight.maxWorkMs = 500000;
  config.species['species.heavy'] = {
    ...cloneJson(config.species['species.carp']),
    id: 'species.heavy',
    nameKey: 'name.species.heavy',
    combat: { ...cloneJson(config.species['species.carp'].combat), fightBaseMs: { points: [{ x: 50, y: fightMs }, { x: 199, y: fightMs }] } },
  };
  config.populations['population.pond.heavy'] = {
    ...cloneJson(config.populations['population.pond.carp']),
    id: 'population.pond.heavy',
    speciesId: 'species.heavy',
    eligibility,
  };
}
function setCurve(config, points) {
  config.species['species.carp'].combat.fightBaseMs = { points };
}

const checks = [];
function check(group, name, expected, actual) {
  checks.push({ group, name, expected, actual, ok: expected === actual });
}

// R3-N01 boundaries
check('N01', 'NOT(LTE 5) non-initial position accepted', true, run((c) => addGatedPosition(c, not(stat('LTE', '5')))).ok);
check('N01', 'NOT(LTE 0) non-initial position accepted', true, run((c) => addGatedPosition(c, not(stat('LTE', '0')))).ok);
check('N01', 'GTE 0 only population accepted', true, run((c) => addGatedPosition(c, stat('GTE', '0'))).ok);
check('N01', 'NOT(GTE 0) remains permanently empty', true, has(run((c) => addGatedPosition(c, not(stat('GTE', '0')))), 'CFG02_EMPTY_POOL', '/config/positions/position.lake.dock'));
check('N01', 'LTE 5 atom remains satisfiable', true, run((c) => addGatedPosition(c, stat('LTE', '5'))).ok);
check('N01', 'EQ 0 atom remains satisfiable', true, run((c) => addGatedPosition(c, stat('EQ', '0'))).ok);
check('N01', 'NOT(LTE 0) heavy reachable hits CFG04', true, has(run((c) => addHeavy(c, not(stat('LTE', '0')))), 'CFG04_STAGE_WORK', '/config/timing/fight'));
check('N01', 'WEATHER-gated heavy stays conservative (CFG04)', true, has(run((c) => addHeavy(c, { type: 'WEATHER', id: 'clear' })), 'CFG04_STAGE_WORK', '/config/timing/fight'));
check('N01', 'EQUIPMENT-gated heavy stays conservative (CFG04)', true, has(run((c) => addHeavy(c, { type: 'EQUIPMENT_OWNED', id: 'rod.special' })), 'CFG04_STAGE_WORK', '/config/timing/fight'));
check('N01', 'NOT(LEVEL 1) heavy excluded from CFG04 bound', false, has(run((c) => addHeavy(c, not({ type: 'LEVEL', min: '1' }))), 'CFG04_STAGE_WORK'));
check('N01', 'initial STAT LTE 0 remains catchable', true, run((c) => { c.populations['population.pond.carp'].eligibility = stat('LTE', '0'); }).ok);
check('N01', 'initial NOT(STAT LTE 0) is not catchable', true, has(run((c) => { c.populations['population.pond.carp'].eligibility = not(stat('LTE', '0')); }), 'CFG02_NO_CATCHABLE_FISH', '/config/initial/positionId'));

// R3-N02 boundaries
check('N02', 'curve entirely left of domain clamps high -> CFG04', true, has(run((c) => { c.timing.fight.maxWorkMs = 500000; setCurve(c, [{ x: 1, y: 500000 }]); }), 'CFG04_STAGE_WORK', '/config/timing/fight'));
check('N02', 'curve entirely right of domain clamps high -> CFG04', true, has(run((c) => { c.timing.fight.maxWorkMs = 500000; setCurve(c, [{ x: 500, y: 500000 }]); }), 'CFG04_STAGE_WORK', '/config/timing/fight'));
check('N02', 'clamped constant 54000 equals 60000 boundary -> legal', true, (() => { const r = run((c) => { c.timing.fight.maxWorkMs = 100000; setCurve(c, [{ x: 1, y: 54000 }]); }); return r.ok && !has(r, 'CFG04_STAGE_WORK'); })());
check('N02', 'clamped constant 54001 over boundary -> CFG04', true, has(run((c) => { c.timing.fight.maxWorkMs = 100000; setCurve(c, [{ x: 1, y: 54001 }]); }), 'CFG04_STAGE_WORK', '/config/timing/fight'));
check('N02', 'interior control peak 54001 over boundary -> CFG04', true, has(run((c) => { c.timing.fight.maxWorkMs = 100000; setCurve(c, [{ x: 50, y: 1000 }, { x: 120, y: 54001 }, { x: 199, y: 1000 }]); }), 'CFG04_STAGE_WORK', '/config/timing/fight'));
check('N02', 'zero extra fight work stays legal', true, run((c) => setCurve(c, [{ x: 1, y: 0 }])).ok);
check('N02', 'default work curve stays legal', true, run(() => {}).ok);

// R3-N03 boundaries
const eventCases = [
  ['EXTRA', { id: 'event.extra', category: 'EXTRA', trigger: 'AFTER_SETTLEMENT', eligibility: all(), chance: 0.1, rewardId: 'reward.one' }, true],
  ['DISCOVERY', { id: 'event.disc', category: 'DISCOVERY', trigger: 'AFTER_SETTLEMENT', eligibility: all(), chance: 0.1, rewardId: 'reward.one' }, true],
  ['unknown category', { id: 'event.bad', category: 'NOPE', eligibility: all() }, false],
  ['wrong trigger', { id: 'event.bad', category: 'DISCOVERY', trigger: 'BEFORE_DRAW', eligibility: all(), chance: 0.1, rewardId: 'reward.one' }, false],
  ['missing trigger', { id: 'event.bad', category: 'DISCOVERY', eligibility: all(), chance: 0.1, rewardId: 'reward.one' }, false],
];
for (const [name, event, expectedValid] of eventCases) {
  const config = withConfig((c) => {
    c.rewards['reward.one'] = { id: 'reward.one', items: [{ type: 'GOLD', amount: '10' }] };
    c.events[event.id] = event;
  });
  const issues = validateGameConfigShape(cloneJson(config), '/config');
  const shapeValid = !issues.some((issue) => issue.severity === 'ERROR');
  check('N03', `shape ${name}: ${expectedValid ? 'valid' : 'invalid'}`, expectedValid, shapeValid);
}
check('N03', 'wrong category reports SCHEMA_UNION_TAG', true, (() => {
  const config = withConfig((c) => { c.events['event.bad'] = { id: 'event.bad', category: 'NOPE', eligibility: all() }; });
  return validateGameConfigShape(cloneJson(config), '/config').some((issue) => issue.code === 'SCHEMA_UNION_TAG' && issue.path === '/config/events/event.bad/category');
})());

// R3-N04 boundaries
for (const channel of ['speciesBounds', 'gradeBounds', 'colorBounds']) {
  check('N04', `${channel} {0,0} -> CFG03_BOUNDS`, true, has(run((c) => { c.probability[channel] = { min: 0, max: 0 }; }), 'CFG03_BOUNDS', `/config/probability/${channel}`));
  check('N04', `${channel} {0,2} legal`, true, run((c) => { c.probability[channel] = { min: 0, max: 2 }; }).ok);
  check('N04', `${channel} {2,2} legal`, true, run((c) => { c.probability[channel] = { min: 2, max: 2 }; }).ok);
}
check('N04', 'activityBounds {0,0} stays rejected', true, has(run((c) => { c.probability.activityBounds = { min: 0, max: 0 }; }), 'CFG03_BOUNDS', '/config/probability/activityBounds'));
check('N04', 'timing.activity {0,0} stays rejected', true, has(run((c) => { c.timing.activity = { min: 0, max: 0 }; }), 'CFG04_DURATION_ORDER', '/config/timing/activity'));
check('N04', 'explicit zero weights stay legal', true, run((c) => {
  c.populations['population.pond.zero'] = { ...cloneJson(c.populations['population.pond.carp']), id: 'population.pond.zero', baseWeight: 0 };
  c.species['species.carp'].bands[0].baseWeight = 0;
}).ok);

const failures = checks.filter((entry) => !entry.ok);
for (const entry of checks) {
  console.log(`[${entry.ok ? 'PASS' : 'FAIL'}] ${entry.group} ${entry.name}: expected=${entry.expected} actual=${entry.actual}`);
}
console.log(`SUMMARY: ${checks.length - failures.length}/${checks.length} self-review boundaries pass`);
if (failures.length > 0) process.exit(1);
