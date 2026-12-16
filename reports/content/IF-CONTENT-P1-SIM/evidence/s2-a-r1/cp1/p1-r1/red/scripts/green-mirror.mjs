// GREEN mirrors: run the same six RED scenarios against the F01-F06 repaired code in E:\idle-fishing-sim.
const SIM = 'file:///E:/idle-fishing-sim/apps/simulator/if-content-p1/s2/r1/cp1/';
const group = process.argv[2];
const load = name => import(SIM + name + '.ts');

if (group === 'f01') {
  const { compareCallRecords } = await load('pair');
  const base = fn => ({ seq: 1, fn, side: 'REF', inputHashBefore: 'h', inputHashAfter: 'h',
    args: { versionsFingerprint: 'vf', ...(fn === 'tryStart' ? { permit: true } : {}),
      ...(fn === 'applyCommand' ? { command: { type: 'START_FISHING' } } : {}),
      ...(fn === 'settleAttempt' ? { attemptId: 'a:attempt:1' } : {}) },
    result: { ok: true, data: { state: 'S' } } });
  for (const fn of ['tryStart', 'applyCommand', 'settleAttempt']) {
    compareCallRecords('green ' + fn, [base(fn)], [{ ...base(fn), side: 'OBS' }]);
    console.log(fn, 'both-missing optional args: OK (no crash)');
  }
  try {
    compareCallRecords('permit', [base('tryStart')],
      [{ ...base('tryStart'), side: 'OBS', args: { ...base('tryStart').args, permit: false } }]);
    console.log('UNEXPECTED: permit mismatch accepted'); process.exitCode = 1;
  } catch (error) {
    console.log('permit mismatch rejected:', /permit differs/.test(error.message));
  }
}

if (group === 'f02') {
  const { root, evidenceRoot } = await load('run');
  const expected = 'E:\\idle-fishing-sim\\reports\\content\\IF-CONTENT-P1-SIM\\evidence\\s2-a-r1\\cp1';
  console.log('new root         =', root);
  console.log('new evidenceRoot =', evidenceRoot);
  console.log('matches fixed evidence tree:', evidenceRoot.toLowerCase() === expected.toLowerCase());
}

if (group === 'f03') {
  const { assertBudgetProjection } = await load('run');
  const prior = [{ unit: 'x', runId: 'x', domains: 10, virtualMs: 122400000, replayVirtualMs: 0, shadowVirtualMs: 0,
    terminals: 8300, replayTerminals: 0, shadowTerminals: 0, wallMs: 0, evidenceBytes: 0, searchWords: 0 }];
  try {
    assertBudgetProjection(prior, { domains: 2, wallMs: 1, virtualMs: 1, terminals: 1 });
    console.log('UNEXPECTED: virtual/terminal caps not enforced'); process.exitCode = 1;
  } catch (error) {
    console.log('projection past virtual/terminal caps rejected:', /virtual time cap/.test(error.message));
  }
}

if (group === 'f04') {
  const { canonicalHash } = await load('hash');
  const { replaySettlements } = await load('replay');
  const settlement = { attemptId: 'e:attempt:1', at: 5, outcome: 'SUCCESS', xp: '0', goldDelta: '0', referenceBaitGold: '0' };
  const input = { cursorMs: 0, stateRevision: '0', recentSettlements: [], ledger: [],
    fishing: { lastTerminalAttemptSeq: '0' } };
  const output = { ...input, cursorMs: 10 };
  const rows = [
    { kind: 'advance-checkpoint', runId: 'r', side: 'OBS', domainKey: 'k', engineCallId: 1,
      inputHash: canonicalHash(input), inputStateJson: JSON.stringify(input) },
    { kind: 'candidate', runId: 'r', side: 'OBS', domainKey: 'k', engineCallId: 1, event: 1,
      settlement, mustCommit: true, beforeStateSha256: canonicalHash(input), afterStateSha256: canonicalHash(output) },
  ];
  const production = { settleAttempt: () => ({ ok: true, data: { state: output, settlement, mustCommit: true } }),
    tryStart: () => { throw new Error('no'); }, applyCommand: () => { throw new Error('no'); },
    advanceUntil: () => { throw new Error('no'); } };
  const result = replaySettlements(production, { get: () => undefined, current: () => ({}) },
    { identity: { runId: 'r', side: 'OBS', domainKey: 'k' }, rows }, { wallMs: 5000 });
  console.log('same settlement shape in/out replay matched:', result.matched, 'settlements:', result.settlements);
}

if (group === 'f05') {
  const { terminalState, searchStreamWindow } = await load('c06');
  const { canonicalHash } = await load('hash');
  const { randomApi, STREAM_SPECIES, STREAM_INDIVIDUAL, STREAM_CAPTURE } = await import('@idle-fishing/game-core/random');
  const words = (stream, count) => {
    let cursor = { algorithm: 'XOSHIRO128SS_V1', streams: {} };
    const out = [];
    for (let i = 0; i < count; i++) { const s = randomApi.next(cursor, 89, stream); out.push(s.u); cursor = s.state; }
    return out;
  };
  const speciesWords = words(STREAM_SPECIES, 6);
  const probe = { startState: { rng: { algorithm: 'XOSHIRO128SS_V1', streams: {} } } };
  const findings = {
    species: { offset: 0, word: speciesWords[0], populationId: 'p' },
    individual: { offset: 0, words: words(STREAM_INDIVIDUAL, 3), grade: 'NORMAL', weightG: 1, colorId: 'normal' },
    capture: { offset: 0, words: words(STREAM_CAPTURE, 5), firstFailure: null, physicalPass: true },
    words: 9, wallMs: 0,
  };
  const built = terminalState(probe, findings);
  console.log('(a) offset-0 absent streams stay absent:', Object.keys(built.rng.streams).length === 0,
    'canonicalHash ok:', /^[0-9a-f]{64}$/.test(canonicalHash(built)));
  const hit = searchStreamWindow({ algorithm: 'XOSHIRO128SS_V1', streams: {} }, 89, STREAM_SPECIES, 1,
    { wordsLeft: 200000, wallStarted: Date.now(), wallMs: 60000, maxOffset: 9999 },
    window => (window[0] === speciesWords[1] ? { hit: true } : undefined));
  console.log('(b) consecutive search finds the offset-1 window at:', hit.offset);
}

if (group === 'f06') {
  const { auditDomain } = await load('trace');
  const start = { gold: '0', goldIn: '0', goldOut: '0', xp: '0', terminal: '0', points: '0', unspent: '0', claims: 0 };
  const tail = [
    { kind: 'candidate', runId: 'r', side: 'OBS', domainKey: 'k', epoch: 'e', event: 1, origin: 'COMMAND',
      before: start, after: { ...start, gold: '5', goldIn: '5' },
      entries: [{ id: 'g1', at: 1, delta: '5', balanceAfter: '5', reason: 'SALE' }] },
  ];
  const identity = { runId: 'r', side: 'OBS', domainKey: 'k' };
  console.log('(a) tail pending reported as partial:', auditDomain(identity, tail).complete === false);
  const twoAttempts = [
    { kind: 'candidate', runId: 'r', side: 'OBS', domainKey: 'k', epoch: 'e', event: 1, origin: 'SETTLEMENT',
      before: start, after: { ...start, gold: '5', goldIn: '5', terminal: '1' },
      entries: [{ id: 'g1', at: 5, delta: '5', balanceAfter: '5', reason: 'SALE' }],
      settlement: { attemptId: 'e:attempt:1', at: 5, outcome: 'SUCCESS', xp: '0', goldDelta: '5', referenceBaitGold: '0' } },
    { kind: 'confirmed', runId: 'r', side: 'OBS', domainKey: 'k', epoch: 'e', afterEvent: 0, through: 1,
      revision: '2', expected: '1', assets: { ...start, gold: '5', goldIn: '5', terminal: '1' } },
    { kind: 'candidate', runId: 'r', side: 'OBS', domainKey: 'k', epoch: 'e', event: 2, origin: 'SETTLEMENT',
      before: { ...start, gold: '5', goldIn: '5', terminal: '1' }, after: { ...start, gold: '5', goldIn: '5', terminal: '2' },
      entries: [], settlement: { attemptId: 'e:attempt:2', at: 5, outcome: 'SUCCESS', xp: '0', goldDelta: '0', referenceBaitGold: '0' } },
    { kind: 'confirmed', runId: 'r', side: 'OBS', domainKey: 'k', epoch: 'e', afterEvent: 1, through: 2,
      revision: '3', expected: '2', assets: { ...start, gold: '5', goldIn: '5', terminal: '2' } },
  ];
  const audit = auditDomain(identity, twoAttempts);
  console.log('(b) same-time different attempts accepted:', audit.confirmedTerminals === 2, 'complete:', audit.complete);
}
