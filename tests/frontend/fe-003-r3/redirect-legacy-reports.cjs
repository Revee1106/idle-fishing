// Redirects writes targeting historical reports/frontend/* (except FE-003-R3) into REDIRECT_LEGACY_REPORTS_DIR
// so running historical Node/Chrome regression suites never modifies frozen/archived report files.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { syncBuiltinESMExports } = require('node:module');

const reportFrontendRoot = path.resolve(process.cwd(), 'reports', 'frontend') + path.sep;
const r3Root = path.resolve(process.cwd(), 'reports', 'frontend', 'FE-003-R3') + path.sep;
const redirectRoot = process.env.REDIRECT_LEGACY_REPORTS_DIR;
if (!redirectRoot) throw new Error('REDIRECT_LEGACY_REPORTS_DIR not set');

function mapPath(target) {
  if (typeof target !== 'string' && !(target instanceof URL)) return target;
  const abs = path.resolve(target instanceof URL ? target.pathname.replace(/^\/([A-Za-z]:)/, '$1') : target);
  const absLower = abs.toLowerCase();
  const frontLower = reportFrontendRoot.toLowerCase();
  const r3Lower = r3Root.toLowerCase();
  if ((absLower + path.sep).startsWith(frontLower) || absLower.startsWith(frontLower)) {
    if ((absLower + path.sep).startsWith(r3Lower) || absLower.startsWith(r3Lower)) {
      return target;
    }
    const rel = abs.slice(reportFrontendRoot.length);
    const mapped = path.join(redirectRoot, rel);
    fs.mkdirSync.__orig.call(fs, path.dirname(mapped), { recursive: true });
    fs.appendFileSync.__orig.call(fs, path.join(redirectRoot, 'redirect.log'), `${abs} -> ${mapped}\n`);
    return mapped;
  }
  return target;
}

for (const m of ['mkdirSync', 'writeFileSync', 'appendFileSync', 'createWriteStream', 'rmSync', 'unlinkSync']) {
  const orig = fs[m];
  const wrapped = function (target, ...args) {
    return orig.call(fs, mapPath(target), ...args);
  };
  wrapped.__orig = orig;
  fs[m] = wrapped;
}
const origCopy = fs.copyFileSync;
fs.copyFileSync = function (src, dst, ...rest) {
  return origCopy.call(fs, src, mapPath(dst), ...rest);
};
fs.mkdirSync.__orig.call(fs, redirectRoot, { recursive: true });
syncBuiltinESMExports();
