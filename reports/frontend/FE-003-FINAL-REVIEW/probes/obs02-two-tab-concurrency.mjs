/**
 * OBS-02 (reviewer-owned, independent): same-name probe concurrency across two REAL browser tabs in one
 * isolated Chrome profile, coordinated by BroadcastChannel event barriers (no fixed sleeps for ordering).
 *
 * The real `deleteDatabase` of the probe under test is held open on a peer event (deferred until the peer's
 * probe has resolved), so the enumerate -> open race and the ownership decision are deterministic instead of
 * timing-dependent.
 *
 * Phases
 *  1. Both tabs race VERIFY_READ_WRITE with the SAME explicit probe database name.
 *  2. Both tabs run the default unique-name probe concurrently.
 *  3. Tab B probes the same name while Tab A's real cleanup delete is still in flight.
 *
 * Usage: node obs02-two-tab-concurrency.mjs --compiled=<dir> --out=<json>
 */
import path from 'node:path';
import { withChrome, writeReport } from './chrome-harness.mjs';

function arg(prefix, fallback = null) {
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}
const compiledRoot = path.resolve(arg('--compiled='));
const outPath = path.resolve(arg('--out='));

const RUN_ID = `run${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
const P1 = `__idle_fishing_idb_probe__obs02_shared_${RUN_ID}`;
const P3 = `__idle_fishing_idb_probe__obs02_cleanup_${RUN_ID}`;

const pageScript = (role) => `(async () => {
  const ROLE = ${JSON.stringify(role)};
  const { WebIndexedDbFilePort } = await import('/apps/game-client/assets/scripts/platform/WebIndexedDbFilePort.js');
  const bc = new BroadcastChannel('obs02-${RUN_ID}');
  const seen = [];
  const waiters = new Set();
  const deliver = (msg) => {
    seen.push(msg);
    for (const w of [...waiters]) w(msg);
  };
  bc.onmessage = (ev) => deliver(ev.data);
  // Locally echo our own posts so a sender can satisfy its own barrier conditions
  // (BroadcastChannel never echoes to the sending context).
  const post = (m) => {
    const msg = Object.assign({ role: ROLE }, m);
    bc.postMessage(msg);
    deliver(msg);
  };
  const waitFor = (pred, label, ms = 45000) => new Promise((resolve, reject) => {
    for (const d of seen) if (pred(d)) return resolve(d);
    const timer = setTimeout(() => { waiters.delete(w); reject(new Error('barrier timeout: ' + label)); }, ms);
    const w = (d) => { if (pred(d)) { clearTimeout(timer); waiters.delete(w); resolve(d); } };
    waiters.add(w);
  });
  const barrierStart = async (phase) => {
    post({ phase, type: 'ready' });
    await waitFor((m) => m.phase === phase && m.type === 'ready' && m.role !== ROLE, 'peer-ready-' + phase);
    if (ROLE === 'A') post({ phase, type: 'go' });
    await waitFor((m) => m.phase === phase && m.type === 'go', 'go-' + phase);
  };

  const realDelete = indexedDB.deleteDatabase.bind(indexedDB);
  const installDeferredDelete = (name, phase) => {
    const state = { invoked: 0, issued: 0, resolvedBy: null, announced: 0 };
    indexedDB.deleteDatabase = function (requested) {
      if (requested !== name) return realDelete(requested);
      indexedDB.deleteDatabase = realDelete;
      state.invoked += 1;
      state.announced += 1;
      post({ phase, type: 'cleanup-announced', name });
      const proxy = { onsuccess: null, onerror: null, onblocked: null, _error: null };
      Object.defineProperty(proxy, 'error', { get() { return proxy._error; } });
      const issue = (reason) => {
        if (state.issued > 0) return;
        state.issued += 1;
        state.resolvedBy = reason;
        const rq = realDelete(name);
        rq.addEventListener('success', (ev) => proxy.onsuccess?.(ev));
        rq.addEventListener('blocked', (ev) => proxy.onblocked?.(ev));
        rq.addEventListener('error', () => { proxy._error = rq.error; proxy.onerror?.(new Event('error')); });
      };
      const cap = setTimeout(() => issue('cap-timeout'), 2000);
      waitFor((m) => m.phase === phase && m.type === 'peer-finished', 'peer-finished-' + phase)
        .then(() => { clearTimeout(cap); issue('peer-finished'); })
        .catch(() => { clearTimeout(cap); issue('barrier-error'); });
      return proxy;
    };
    return state;
  };

  const snapshotAll = async (names) => {
    const out = {};
    for (const name of names) {
      out[name] = await new Promise((resolve) => {
        const req = indexedDB.open(name);
        req.onupgradeneeded = () => { try { req.transaction.abort(); } catch {} };
        req.onerror = () => resolve({ openError: true });
        req.onsuccess = () => {
          const db = req.result;
          const stores = Array.from(db.objectStoreNames).sort();
          if (stores.length === 0) { db.close(); resolve({ stores, data: {} }); return; }
          const tx = db.transaction(stores, 'readonly');
          const pending = stores.map((s) => [s, tx.objectStore(s).getAllKeys(), tx.objectStore(s).getAll()]);
          tx.oncomplete = () => {
            const data = {};
            for (const [s, k, v] of pending) {
              const ks = k.result || []; const vs = v.result || [];
              data[s] = {};
              for (let i = 0; i < ks.length; i += 1) data[s][String(ks[i])] = vs[i];
            }
            db.close();
            resolve({ stores, data });
          };
          tx.onerror = () => { db.close(); resolve({ stores, error: true }); };
        };
      });
    }
    return out;
  };
  const seedDb = (name, storeName, entries) => new Promise((resolve, reject) => {
    const del = realDelete(name);
    del.onsuccess = del.onerror = del.onblocked = () => {
      const req = indexedDB.open(name, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(storeName)) db.createObjectStore(storeName);
      };
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction(storeName, 'readwrite');
        const st = tx.objectStore(storeName);
        for (const [k, v] of entries) st.put(v, k);
        tx.oncomplete = () => { db.close(); resolve(); };
        tx.onerror = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    };
  });

  const BUSINESS = ['idle_fishing_fs_v1', 'idle_fishing_fe003_dev_v1', 'idle_fishing_prod_v1'];
  const out = { role: ROLE, phases: {}, errors: [] };
  try {
    if (ROLE === 'A') {
      await seedDb('idle_fishing_fs_v1', 'files', [['save_slot_0.json', 'OBS02_S0_SENTINEL']]);
      await seedDb('idle_fishing_fe003_dev_v1', 'files', [['dev.fe003.web.persistent/save_slot_0.json', 'OBS02_DEV_SENTINEL']]);
      await seedDb('idle_fishing_prod_v1', 'files', [['prod.web.main/save_slot_0.json', 'OBS02_PROD_SENTINEL']]);
      post({ phase: 0, type: 'seeded' });
    }
    await waitFor((m) => m.phase === 0 && m.type === 'seeded', 'peer-seeded');
    const port = new WebIndexedDbFilePort({ databaseName: 'idle_fishing_prod_v1', storageDomain: 'prod.web.main' });
    out.businessBefore = await snapshotAll(BUSINESS);

    // Phase 1
    await barrierStart(1);
    const d1 = installDeferredDelete('${P1}', 1);
    const p1 = await port.probeAvailability({ mode: 'VERIFY_READ_WRITE', probeDatabaseName: '${P1}', cleanupTimeoutMs: 6000 });
    out.phases.p1 = { report: p1, deleteState: d1 };
    post({ phase: 1, type: 'peer-finished' });
    await waitFor((m) => m.phase === 1 && m.type === 'peer-finished' && m.role !== ROLE, 'peer-finished-1');
    await new Promise((r) => setTimeout(r, 250));
    out.phases.p1DbsAfterBoth = (await indexedDB.databases()).map((d) => d.name);

    // Phase 2
    await barrierStart(2);
    const p2 = await port.probeAvailability({ mode: 'VERIFY_READ_WRITE', cleanupTimeoutMs: 6000 });
    out.phases.p2 = { report: p2 };
    await new Promise((r) => setTimeout(r, 250));
    out.phases.p2DbsAfterBoth = (await indexedDB.databases()).map((d) => d.name);

    // Phase 3
    await barrierStart(3);
    if (ROLE === 'A') {
      const d3 = installDeferredDelete('${P3}', 3);
      const p3 = await port.probeAvailability({ mode: 'VERIFY_READ_WRITE', probeDatabaseName: '${P3}', cleanupTimeoutMs: 6000 });
      out.phases.p3 = { role: 'A', report: p3, deleteState: d3 };
      post({ phase: 3, type: 'peer-finished' });
      await waitFor((m) => m.phase === 3 && m.type === 'peer-finished' && m.role !== ROLE, 'peer-finished-3');
    } else {
      await waitFor((m) => m.phase === 3 && m.type === 'cleanup-announced', 'cleanup-announced');
      const p3 = await port.probeAvailability({ mode: 'VERIFY_READ_WRITE', probeDatabaseName: '${P3}', cleanupTimeoutMs: 6000 });
      out.phases.p3 = { role: 'B', report: p3, sawCleanupAnnounced: true };
      post({ phase: 3, type: 'peer-finished' });
      await waitFor((m) => m.phase === 3 && m.type === 'peer-finished' && m.role !== ROLE, 'peer-finished-3');
    }
    await new Promise((r) => setTimeout(r, 300));
    out.phases.p3FinalDbs = (await indexedDB.databases()).map((d) => d.name);
    out.businessAfter = await snapshotAll(BUSINESS);
    out.finalDbs = (await indexedDB.databases()).map((d) => d.name).sort();
  } catch (err) {
    out.errors.push(String(err && err.message ? err.message : err));
    out.finalDbs = (await indexedDB.databases()).map((d) => d.name).sort();
  } finally {
    bc.close();
  }
  return out;
})()`;

const tabResult = await withChrome({
  staticRoot: compiledRoot,
  tabs: 2,
  fn: async ({ tabs: [a, b] }) => {
    const [ra, rb] = await Promise.all([a.eval(pageScript('A'), 240000), b.eval(pageScript('B'), 240000)]);
    return { A: ra, B: rb };
  },
});

const A = tabResult.A;
const B = tabResult.B;
const p1Reports = [A.phases?.p1?.report, B.phases?.p1?.report].filter(Boolean);
const p1Owners = p1Reports.filter((r) => r.createdDatabase === true);
const p1Losers = p1Reports.filter((r) => r.createdDatabase === false);
const p3A = A.phases?.p3?.role === 'A' ? A.phases.p3 : B.phases?.p3?.role === 'A' ? B.phases.p3 : null;
const p3B = A.phases?.p3?.role === 'B' ? A.phases.p3 : B.phases?.p3?.role === 'B' ? B.phases.p3 : null;

const assertions = {
  'no_page_errors': A.errors.length === 0 && B.errors.length === 0,
  'p1_both_tabs_reached_probe': p1Reports.length === 2,
  'p1_exactly_one_owner_created_probe_db': p1Owners.length === 1,
  'p1_owner_real_delete_completed_as_DELETED':
    p1Owners.length === 1 && p1Owners[0].cleanupSucceeded === true && p1Owners[0].cleanupStatus === 'DELETED',
  'p1_loser_rejected_as_existing_target_without_touching':
    p1Losers.length === 1 &&
    p1Losers[0].cleanupStatus === 'SKIPPED_NOT_OWNED' &&
    p1Losers[0].cleanupSucceeded === false &&
    p1Losers[0].wroteData === false &&
    p1Losers[0].available === false,
  'p1_shared_name_removed_after_both_probes': (A.phases?.p1DbsAfterBoth || []).includes(P1) === false && (B.phases?.p1DbsAfterBoth || []).includes(P1) === false,
  'p2_both_default_unique_probes_succeeded':
    A.phases?.p2?.report?.available === true &&
    B.phases?.p2?.report?.available === true &&
    A.phases?.p2?.report?.cleanupSucceeded === true &&
    B.phases?.p2?.report?.cleanupSucceeded === true,
  'p2_unique_names_differ':
    A.phases?.p2?.report?.probeDatabaseName !== B.phases?.p2?.report?.probeDatabaseName,
  'p2_no_residual_probe_dbs': (A.phases?.p2DbsAfterBoth || []).filter((n) => n.startsWith('__idle_fishing_idb_probe__')).length === 0,
  'p3_owner_probe_succeeded_with_real_delete':
    p3A?.report?.available === true && p3A?.report?.cleanupStatus === 'DELETED' && p3A?.deleteState?.announced === 1,
  'p3_peer_call_during_inflight_cleanup_rejected_without_touching':
    p3B?.report?.createdDatabase === false &&
    p3B?.report?.cleanupSucceeded === false &&
    p3B?.report?.cleanupStatus === 'SKIPPED_NOT_OWNED',
  'p3_no_residual_cleanup_db': (A.phases?.p3FinalDbs || []).includes(P3) === false && (B.phases?.p3FinalDbs || []).includes(P3) === false,
  'business_data_unchanged_in_both_tabs':
    JSON.stringify(A.businessBefore) === JSON.stringify(A.businessAfter) &&
    JSON.stringify(B.businessBefore) === JSON.stringify(B.businessAfter),
  'business_sentinels_intact':
    A.businessAfter?.['idle_fishing_fs_v1']?.data?.files?.['save_slot_0.json'] === 'OBS02_S0_SENTINEL' &&
    A.businessAfter?.['idle_fishing_fe003_dev_v1']?.data?.files?.['dev.fe003.web.persistent/save_slot_0.json'] === 'OBS02_DEV_SENTINEL' &&
    A.businessAfter?.['idle_fishing_prod_v1']?.data?.files?.['prod.web.main/save_slot_0.json'] === 'OBS02_PROD_SENTINEL',
  'zero_residual_probe_dbs_overall':
    (A.finalDbs || []).filter((n) => n.startsWith('__idle_fishing_idb_probe__')).length === 0 &&
    (B.finalDbs || []).filter((n) => n.startsWith('__idle_fishing_idb_probe__')).length === 0,
};

writeReport(outPath, {
  schema: 'fe003-review-obs02-two-tab-concurrency-v1',
  executedAtUtc: new Date().toISOString(),
  runId: RUN_ID,
  sharedProbeName: P1,
  cleanupProbeName: P3,
  assertions,
  raw: tabResult,
});
