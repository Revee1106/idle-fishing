// Reviewer preload: redirect any write under <cwd>/reports/frontend/ into $REVIEW_REDIRECT_ROOT,
// so candidate scripts with hard-coded evidence paths never touch tracked historical evidence.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { syncBuiltinESMExports } = require('node:module');

const reportRoot = path.resolve(process.cwd(), 'reports', 'frontend') + path.sep;
const redirectRoot = process.env.REVIEW_REDIRECT_ROOT;
if (!redirectRoot) throw new Error('REVIEW_REDIRECT_ROOT not set');

function map(target) {
  if (typeof target !== 'string' && !(target instanceof URL)) return target;
  const abs = path.resolve(target instanceof URL ? target.pathname.replace(/^\/([A-Za-z]:)/, '$1') : target);
  if ((abs + path.sep).toLowerCase().startsWith(reportRoot.toLowerCase()) || abs.toLowerCase().startsWith(reportRoot.toLowerCase())) {
    const mapped = path.join(redirectRoot, abs.slice(reportRoot.length - 1));
    fs.appendFileSync.__orig.call(fs, path.join(redirectRoot, 'redirect.log'), `${abs} -> ${mapped}\n`);
    return mapped;
  }
  return target;
}
for (const m of ['mkdirSync', 'writeFileSync', 'appendFileSync', 'createWriteStream', 'rmSync', 'unlinkSync']) {
  const orig = fs[m];
  const wrapped = function (target, ...args) { return orig.call(fs, map(target), ...args); };
  wrapped.__orig = orig;
  fs[m] = wrapped;
}
const origCopy = fs.copyFileSync;
fs.copyFileSync = function (src, dst, ...rest) { return origCopy.call(fs, src, map(dst), ...rest); };
fs.mkdirSync.__orig.call(fs, redirectRoot, { recursive: true });
syncBuiltinESMExports();
