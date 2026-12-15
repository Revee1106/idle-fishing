/**
 * CP2-B contiguous test ports (SAVE/clock/identity/ad), adapted from the
 * BE-008 test-only ports. No production wiring; ports are injected through the
 * real GameApplication options.
 */

export class FakeClock {
  constructor(start) {
    this.wall = start;
    this.mono = 0;
  }

  wallNowMs() {
    return this.wall;
  }

  monotonicNowMs() {
    return this.mono;
  }

  advance(ms) {
    this.wall += ms;
    this.mono += ms;
  }
}

export class FakeIdentity {
  constructor(seed = 89) {
    this.counter = 0;
    this.seed = seed;
  }

  newId() {
    this.counter += 1;
    return `cp2b.id.${this.counter}`;
  }

  seed32() {
    return this.seed;
  }
}

export class MemorySave {
  constructor() {
    this.loadResult = { kind: 'EMPTY' };
    this.nextCommit = 'OK';
    this.calls = [];
    this.commitCount = 0;
    this.revision = 0n;
    this.committed = null;
    this.lastCandidate = null;
    this.candidates = [];
  }

  async beginEpoch(epoch) {
    this.calls.push(`beginEpoch:${epoch}`);
    this.revision = 0n;
    this.committed = null;
    return { ok: true, data: undefined };
  }

  async load() {
    this.calls.push('load');
    return this.loadResult;
  }

  async commit(state, expectedRevision) {
    this.calls.push(`commit:${state.saveEpoch}:${expectedRevision ?? 'null'}`);
    this.lastCandidate = JSON.parse(JSON.stringify(state));
    this.candidates.push(this.lastCandidate);
    const mode = this.nextCommit;
    this.nextCommit = 'OK';
    if (mode === 'FAILED') return { kind: 'FAILED', detail: 'INJECTED_FAILED' };
    this.commitCount += 1;
    this.revision += 1n;
    this.committed = { epoch: state.saveEpoch, revision: this.revision.toString(), state: JSON.parse(JSON.stringify(state)) };
    return { kind: 'COMMITTED', revision: this.revision.toString() };
  }

  async recover() {
    this.calls.push('recover');
    if (!this.committed) return { outcome: 'FAILED', reason: 'IO_UNAVAILABLE' };
    return {
      outcome: 'RECOVERED_VALID',
      save: {
        kind: 'VALID', state: JSON.parse(JSON.stringify(this.committed.state)), schemaVersion: 1,
        epoch: this.committed.epoch, revision: this.committed.revision, recovered: false,
      },
    };
  }

  async clear() {
    this.calls.push('clear');
    return { ok: true, data: undefined };
  }
}

export class ProbeAdCoordinator {
  constructor() {
    this.targets = [];
    this.calls = 0;
    this.available = true;
  }

  isAvailable() {
    return this.available;
  }

  async beginAd(target) {
    this.calls += 1;
    this.targets.push(target);
    return { ok: true, data: { adRequestId: `cp2b.ad.${this.targets.length}` } };
  }
}
