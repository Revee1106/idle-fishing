// Appends a .js extension to extensionless relative ESM specifiers in a compiled tree so Node can resolve them.
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(process.argv[2]);
if (!process.argv[2]) throw new Error('usage: patch-relative-js.mjs <compiledDir>');
let files = 0;
let rewrites = 0;
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (entry.name.endsWith('.js')) {
      files += 1;
      const before = fs.readFileSync(full, 'utf8');
      const after = before.replace(/(from\s+['"])(\.\.?\/[^'"]+?)(['"])/g, (match, p1, spec, p3) => {
        if (spec.endsWith('.js') || spec.endsWith('.mjs') || spec.endsWith('.json')) return match;
        rewrites += 1;
        return `${p1}${spec}.js${p3}`;
      });
      if (after !== before) fs.writeFileSync(full, after, 'utf8');
    }
  }
}
walk(root);
console.log(`[patch-relative-js] files=${files} rewrites=${rewrites}`);
