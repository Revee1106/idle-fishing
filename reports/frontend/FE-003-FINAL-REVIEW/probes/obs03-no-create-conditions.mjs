/**
 * OBS-03 (reviewer-owned, independent): NO_CREATE probe must create/modify/write NOTHING across hostile
 * conditions, verified against a canonical snapshot of every seeded database (version + object stores + all
 * key/value payloads) taken with a create-free opener, before and after each case.
 *
 *  a) target database absent
 *  b) target database present with the formal store
 *  c) enumeration lies "absent" while the database really exists (state changed between enumerate and open)
 *  d) enumeration lies "present" while the database is really absent (open must abort the upgrade)
 *  e) existing database at a NEWER version than the port's version (VersionError path)
 *  f) blocked open: a real second connection holds a lower version so the upgrade is really blocked
 *  g) unexpected object stores (extra store beside the formal store / only a foreign store)
 *  h) indexedDB.databases() unavailable
 *
 * Usage: node obs03-no-create-conditions.mjs --compiled=<dir> --out=<json>
 */
import path from 'node:path';
import { withChrome, writeReport } from './chrome-harness.mjs';

function arg(prefix, fallback = null) {
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}
const compiledRoot = path.resolve(arg('--compiled='));
const outPath = path.resolve(arg('--out='));

const result = await withChrome({
  staticRoot: compiledRoot,
  tabs: 1,
  fn: async ({ tabs: [cdp] }) =>
    cdp.eval(`(async () => {
  const { WebIndexedDbFilePort } = await import('/apps/game-client/assets/scripts/platform/WebIndexedDbFilePort.js');
  const realOpen = indexedDB.open.bind(indexedDB);
  const realDelete = indexedDB.deleteDatabase.bind(indexedDB);
  const realDatabases = indexedDB.databases.bind(indexedDB);
  const SEEDED = ['idle_fishing_prod_v1', 'obs03_newer_version', 'obs03_extra_stores', 'obs03_foreign_only', 'obs03_blocked_open'];

  const createDb = (name, version, stores) => new Promise((resolve, reject) => {
    const rq = realOpen(name, version);
    rq.onupgradeneeded = () => {
      const db = rq.result;
      for (const s of stores) if (!db.objectStoreNames.contains(s)) db.createObjectStore(s);
    };
    rq.onsuccess = () => { rq.result.close(); resolve(); };
    rq.onerror = () => reject(rq.error);
    rq.onblocked = () => reject(new Error('seed blocked'));
  });
  const putEntries = (name, store, entries) => new Promise((resolve, reject) => {
    const rq = realOpen(name);
    rq.onerror = () => reject(rq.error);
    rq.onsuccess = () => {
      const db = rq.result;
      const tx = db.transaction(store, 'readwrite');
      for (const [k, v] of entries) tx.objectStore(store).put(v, k);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => reject(tx.error);
    };
  });
  const deleteDb = (name) => new Promise((resolve) => {
    const rq = realDelete(name);
    rq.onsuccess = rq.onerror = rq.onblocked = () => resolve();
  });

  // Create-free inspection: aborts any upgrade so a missing database is never created by the snapshot itself.
  const inspect = (name) => Promise.race([
    new Promise((resolve) => {
      const rq = realOpen(name);
      rq.onupgradeneeded = () => {
        const version = rq.result.version;
        try { rq.transaction.abort(); } catch {}
        setTimeout(() => resolve({ exists: false, version }), 0);
      };
      rq.onblocked = () => resolve({ exists: true, openBlocked: true });
      rq.onerror = () => resolve({ exists: false, openError: true });
      rq.onsuccess = () => {
        const db = rq.result;
        const version = db.version;
        const stores = Array.from(db.objectStoreNames).sort();
        if (stores.length === 0) { db.close(); resolve({ exists: true, version, stores, data: {} }); return; }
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
          resolve({ exists: true, version, stores, data });
        };
        tx.onerror = () => { db.close(); resolve({ exists: true, version, stores, error: true }); };
      };
    }),
    new Promise((resolve) => setTimeout(() => resolve({ inspectTimeout: true }), 4000)),
  ]);

  const snapshotSeeded = async () => {
    const out = {};
    for (const name of SEEDED) out[name] = await inspect(name);
    return out;
  };

  const cases = {};
  const portAbsent = new WebIndexedDbFilePort({ databaseName: 'obs03_absent', storageDomain: 'prod.web.main' });
  const portPresent = new WebIndexedDbFilePort({ databaseName: 'idle_fishing_prod_v1', storageDomain: 'prod.web.main' });
  const portNewer = new WebIndexedDbFilePort({ databaseName: 'obs03_newer_version', storageDomain: 'prod.web.main' });
  const portExtra = new WebIndexedDbFilePort({ databaseName: 'obs03_extra_stores', storageDomain: 'prod.web.main' });
  const portForeignOnly = new WebIndexedDbFilePort({ databaseName: 'obs03_foreign_only', storageDomain: 'prod.web.main' });
  const portBlocked = new WebIndexedDbFilePort({ databaseName: 'obs03_blocked_open', storageDomain: 'prod.web.main' });

  await deleteDb('idle_fishing_prod_v1');
  await createDb('idle_fishing_prod_v1', 1, ['files']);
  await putEntries('idle_fishing_prod_v1', 'files', [['prod.web.main/save_slot_0.json', 'OBS03_PROD_SENTINEL']]);
  await deleteDb('obs03_newer_version');
  await createDb('obs03_newer_version', 3, ['files']);
  await putEntries('obs03_newer_version', 'files', [['obs03_newer/save_slot_0.json', 'OBS03_NEWER_SENTINEL']]);
  await deleteDb('obs03_extra_stores');
  await createDb('obs03_extra_stores', 1, ['files', 'other']);
  await putEntries('obs03_extra_stores', 'files', [['obs03_extra/save_slot_0.json', 'OBS03_EXTRA_FILES_SENTINEL']]);
  await putEntries('obs03_extra_stores', 'other', [['foreign_key', 'OBS03_EXTRA_SENTINEL']]);
  await deleteDb('obs03_foreign_only');
  await createDb('obs03_foreign_only', 1, ['other']);
  await putEntries('obs03_foreign_only', 'other', [['foreign_key', 'OBS03_FOREIGN_ONLY_SENTINEL']]);
  await deleteDb('obs03_blocked_open');
  await createDb('obs03_blocked_open', 1, ['files']);
  await putEntries('obs03_blocked_open', 'files', [['obs03_blocked/save_slot_0.json', 'OBS03_BLOCKED_SENTINEL']]);

  // (a) absent
  let before = await snapshotSeeded();
  const a = await portAbsent.probeAvailability();
  let after = await snapshotSeeded();
  cases.a = {
    report: a,
    unchanged: JSON.stringify(before) === JSON.stringify(after),
    dbStillAbsent: (await inspect('obs03_absent')).exists === false,
  };

  // (b) present
  before = await snapshotSeeded();
  const b = await portPresent.probeAvailability();
  after = await snapshotSeeded();
  cases.b = { report: b, unchanged: JSON.stringify(before) === JSON.stringify(after) };

  // (c) enumeration lies "absent" while the database really exists
  indexedDB.databases = async () => (await realDatabases()).filter((d) => d.name !== 'idle_fishing_prod_v1');
  before = await snapshotSeeded();
  const c = await portPresent.probeAvailability();
  after = await snapshotSeeded();
  indexedDB.databases = realDatabases;
  cases.c = { report: c, unchanged: JSON.stringify(before) === JSON.stringify(after) };

  // (d) enumeration lies "present" while the database is really absent
  indexedDB.databases = async () => [{ name: 'obs03_absent', version: 1 }];
  before = await snapshotSeeded();
  const d = await portAbsent.probeAvailability();
  after = await snapshotSeeded();
  indexedDB.databases = realDatabases;
  cases.d = {
    report: d,
    unchanged: JSON.stringify(before) === JSON.stringify(after),
    dbStillAbsent: (await inspect('obs03_absent')).exists === false,
  };

  // (e) newer existing version than the port requests
  before = await snapshotSeeded();
  const e = await portNewer.probeAvailability();
  after = await snapshotSeeded();
  cases.e = { report: e, unchanged: JSON.stringify(before) === JSON.stringify(after) };

  // (f) blocked open: real connection holds v1 while the port's open is forced to v2
  let blockedEvents = 0;
  const held = await new Promise((resolve, reject) => {
    const rq = realOpen('obs03_blocked_open', 1);
    rq.onerror = () => reject(rq.error);
    rq.onsuccess = () => resolve(rq.result);
  });
  const heldVersion = held.version;
  indexedDB.open = function (name, version) {
    if (name === 'obs03_blocked_open') {
      const rq = realOpen(name, 2);
      rq.addEventListener('blocked', () => { blockedEvents += 1; });
      return rq;
    }
    return realOpen(name, version);
  };
  before = await snapshotSeeded();
  const f = await portBlocked.probeAvailability();
  try { held.close(); } catch {}
  await new Promise((r) => setTimeout(r, 600));
  indexedDB.open = realOpen;
  after = await snapshotSeeded();
  const afterRelease = await snapshotSeeded();
  cases.f = {
    report: f,
    unchanged: JSON.stringify(before) === JSON.stringify(after),
    blockedEvents,
    heldVersion,
    versionAfterRelease: afterRelease['obs03_blocked_open']?.version ?? null,
    storesAfterRelease: afterRelease['obs03_blocked_open']?.stores ?? null,
    sentinelAfterRelease: afterRelease['obs03_blocked_open']?.data?.files?.['obs03_blocked/save_slot_0.json'] ?? null,
  };

  // (g1) extra store beside the formal store
  before = await snapshotSeeded();
  const g1 = await portExtra.probeAvailability();
  after = await snapshotSeeded();
  cases.g1 = { report: g1, unchanged: JSON.stringify(before) === JSON.stringify(after) };

  // (g2) only a foreign store (formal store missing)
  before = await snapshotSeeded();
  const g2 = await portForeignOnly.probeAvailability();
  after = await snapshotSeeded();
  cases.g2 = { report: g2, unchanged: JSON.stringify(before) === JSON.stringify(after) };

  // (h) indexedDB.databases() unavailable
  indexedDB.databases = undefined;
  before = await snapshotSeeded();
  const h = await portPresent.probeAvailability();
  const hAbsent = await portAbsent.probeAvailability();
  after = await snapshotSeeded();
  indexedDB.databases = realDatabases;
  cases.h = { report: h, reportAbsent: hAbsent, unchanged: JSON.stringify(before) === JSON.stringify(after) };

  const finalInventory = {};
  for (const name of SEEDED) finalInventory[name] = await inspect(name);
  finalInventory['obs03_absent'] = await inspect('obs03_absent');
  return { cases, finalInventory };
})()`),
});

const c = result.cases;
const noSideEffects = (x) => Boolean(x && x.report) && x.report.createdDatabase === false && x.report.wroteData === false;
const assertions = {
  'a_absent_db_no_create': noSideEffects(c.a) && c.a.unchanged === true && c.a.dbStillAbsent === true,
  'a_absent_db_reports_not_probed':
    c.a.report.available === true && c.a.report.databaseExists === false && c.a.report.writable === 'NOT_PROBED',
  'b_present_db_no_write': noSideEffects(c.b) && c.b.unchanged === true && c.b.report.databaseExists === true,
  'c_stale_absent_enumeration_no_side_effects': noSideEffects(c.c) && c.c.unchanged === true,
  'd_stale_present_enumeration_aborts_without_create':
    noSideEffects(c.d) && c.d.unchanged === true && c.d.dbStillAbsent === true && c.d.report.available === false,
  'e_version_mismatch_fails_without_side_effects':
    noSideEffects(c.e) && c.e.unchanged === true && c.e.report.available === false && c.e.report.accessible === false,
  'f_blocked_open_fails_without_side_effects':
    noSideEffects(c.f) && c.f.unchanged === true && c.f.report.available === false && c.f.blockedEvents >= 1,
  'f_blocked_open_did_not_upgrade_version': c.f.heldVersion === 1 && c.f.versionAfterRelease === 1,
  'g1_extra_store_untouched': noSideEffects(c.g1) && c.g1.unchanged === true,
  'g2_foreign_only_store_not_created': noSideEffects(c.g2) && c.g2.unchanged === true,
  'h_databases_api_unavailable_no_side_effects':
    noSideEffects(c.h) &&
    noSideEffects({ report: c.h.reportAbsent }) &&
    c.h.report.databaseExists === 'UNKNOWN' &&
    c.h.report.accessible === 'UNKNOWN_WITHOUT_CREATE' &&
    c.h.unchanged === true,
  'business_sentinel_intact':
    result.finalInventory['idle_fishing_prod_v1']?.data?.files?.['prod.web.main/save_slot_0.json'] === 'OBS03_PROD_SENTINEL',
  'newer_version_sentinel_intact':
    result.finalInventory['obs03_newer_version']?.data?.files?.['obs03_newer/save_slot_0.json'] === 'OBS03_NEWER_SENTINEL',
  'blocked_open_sentinel_intact':
    result.finalInventory['obs03_blocked_open']?.data?.files?.['obs03_blocked/save_slot_0.json'] === 'OBS03_BLOCKED_SENTINEL',
  'absent_target_never_created': result.finalInventory['obs03_absent']?.exists === false,
};

writeReport(outPath, {
  schema: 'fe003-review-obs03-no-create-conditions-v1',
  executedAtUtc: new Date().toISOString(),
  assertions,
  raw: result,
});
