import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(__dirname, '../../../..');
const gameConfig = await import(
  'file:///' + join(REPO_ROOT, 'packages/game-config/dist/index.js').replace(/\\/g, '/')
);

const { GAME_CONFIG_SCHEMA, validateGameConfigShape } = gameConfig;
const seed = JSON.parse(readFileSync(join(__dirname, 'schema-inputs.json'), 'utf8'));
const base = seed.cases.find((entry) => entry.name === 'base').value;

const clone = (value) => JSON.parse(JSON.stringify(value));
const defineOwn = (target, key, value) => {
  Object.defineProperty(target, key, { value, enumerable: true, configurable: true, writable: true });
};
const issues = (value) => validateGameConfigShape(value, '/config').map((issue) => [issue.code, issue.path]);

const nullProto = (value) => {
  if (Array.isArray(value)) return value.map(nullProto);
  if (value !== null && typeof value === 'object') {
    const out = Object.create(null);
    for (const key of Object.keys(value)) out[key] = nullProto(value[key]);
    return out;
  }
  return value;
};

const cases = [];
const add = (name, value) => {
  const actual = issues(value);
  cases.push({ name, value, actual });
  return actual;
};

add('base', clone(base));
add('extra', { ...clone(base), title: 'extra' });
add('branch-field', { ...clone(base), initial: { ...clone(base.initial), toLocaleString: 'label' } });
add('missing', { ...clone(base), initial: {} });

for (const name of ['toLocaleString', 'toString', 'valueOf', 'hasOwnProperty', 'isPrototypeOf', 'propertyIsEnumerable']) {
  add(`fixed-${name}`, { ...clone(base), initial: { ...clone(base.initial), [name]: 'label' } });
  add(`dict-legal-${name}`, {
    ...clone(base),
    cosmetics: { ...clone(base.cosmetics), [name]: { id: name, kind: 'TITLE', nameKey: 'name.x' } },
  });
}

for (const name of ['__proto__', 'constructor', 'prototype']) {
  const fixed = clone(base);
  defineOwn(fixed.initial, name, 'label');
  add(`fixed-${name}`, fixed);
  const dict = clone(base);
  defineOwn(dict.cosmetics, name, { id: name, kind: 'TITLE', nameKey: 'name.x' });
  add(`dict-forbidden-${name}`, dict);
}

add('dict-illegal-a~slashes', {
  ...clone(base),
  cosmetics: { ...clone(base.cosmetics), 'a~/b': { id: 'a~/b', kind: 'TITLE', nameKey: 'name.x' } },
});
add('dict-legal-normal', {
  ...clone(base),
  cosmetics: { ...clone(base.cosmetics), 'cosmetic.title': { id: 'cosmetic.title', kind: 'TITLE', nameKey: 'name.x' } },
});
add('null-proto-base', nullProto(clone(base)));

writeFileSync(join(__dirname, 'schema-cases.json'), JSON.stringify({ schema: GAME_CONFIG_SCHEMA, cases }, null, 2) + '\n');
console.log(`schema cases: ${cases.length}; base issues: ${cases[0].actual.length}`);
