/**
 * Minimal JSON Schema Draft 2020-12 interpreter (project subset).
 *
 * Supported keywords: $ref (local $defs), type, const, enum, oneOf, properties,
 * required, additionalProperties, propertyNames, items, prefixItems, minItems,
 * maxItems, uniqueItems, pattern, minLength, minimum, maximum, exclusiveMinimum,
 * exclusiveMaximum, minProperties.
 *
 * Non-standard annotation: `x-idKeys: true` only changes the diagnostic code for
 * dictionary-key pattern failures (ID_INVALID); it does not change validation.
 */
import type { ConfigIssue } from '@idle-fishing/contracts';
import { hasOwn, isForbiddenKey, isPlainObject, makeIssue, pointer } from './util.ts';

export type JsonSchema = Record<string, unknown>;

const MAX_DEPTH = 256;
const patternCache = new Map<string, RegExp>();

function regexpOf(pattern: string): RegExp {
  let cached = patternCache.get(pattern);
  if (cached === undefined) {
    cached = new RegExp(pattern);
    patternCache.set(pattern, cached);
  }
  return cached;
}

function typeMatches(type: string, value: unknown): boolean {
  switch (type) {
    case 'object':
      return isPlainObject(value);
    case 'array':
      return Array.isArray(value);
    case 'string':
      return typeof value === 'string';
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'integer':
      return typeof value === 'number' && Number.isFinite(value) && Number.isInteger(value);
    case 'boolean':
      return typeof value === 'boolean';
    case 'null':
      return value === null;
    default:
      return false;
  }
}

function deepEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== typeof b) return false;
  if (a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const other = b as unknown[];
    if (a.length !== other.length) return false;
    for (let i = 0; i < a.length; i += 1) if (!deepEqual(a[i], other[i])) return false;
    return true;
  }
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const keys = Object.keys(left);
  if (keys.length !== Object.keys(right).length) return false;
  for (const key of keys) {
    if (!Object.prototype.hasOwnProperty.call(right, key)) return false;
    if (!deepEqual(left[key], right[key])) return false;
  }
  return true;
}

export class JsonSchemaValidator {
  private readonly defs: Readonly<Record<string, JsonSchema>>;
  private readonly maxDepth: number;

  constructor(defs: Readonly<Record<string, JsonSchema>>, maxDepth = MAX_DEPTH) {
    this.defs = defs;
    this.maxDepth = maxDepth;
  }

  validate(schema: JsonSchema, value: unknown, path: string): ConfigIssue[] {
    const issues: ConfigIssue[] = [];
    this.walk(schema, value, path, 0, new Set<object>(), issues);
    return issues;
  }

  private resolve(schema: JsonSchema): JsonSchema {
    let current = schema;
    let hops = 0;
    while (typeof current.$ref === 'string') {
      hops += 1;
      if (hops > 32) return current;
      const ref = current.$ref;
      const name = ref.startsWith('#/$defs/') ? ref.slice('#/$defs/'.length) : null;
      const target = name !== null && hasOwn(this.defs, name) ? this.defs[name] : undefined;
      if (target === undefined) return current;
      current = target;
    }
    return current;
  }

  private walk(
    schema: JsonSchema,
    value: unknown,
    path: string,
    depth: number,
    seen: Set<object>,
    issues: ConfigIssue[]
  ): void {
    if (depth > this.maxDepth) {
      issues.push(makeIssue(path, 'SCHEMA_DEPTH', `schema nesting exceeds ${this.maxDepth}`));
      return;
    }
    const node = this.resolve(schema);

    if (node.type !== undefined) {
      const types = Array.isArray(node.type) ? (node.type as string[]) : [node.type as string];
      if (!types.some((type) => typeMatches(type, value))) {
        issues.push(makeIssue(path, 'SCHEMA_TYPE', `expected ${types.join('|')}`));
        return;
      }
    }
    if (hasOwn(node, 'const') && !deepEqual(node.const, value)) {
      issues.push(makeIssue(path, 'SCHEMA_CONST', `must equal ${String(node.const)}`));
    }
    if (Array.isArray(node.enum) && !node.enum.some((entry) => deepEqual(entry, value))) {
      issues.push(makeIssue(path, 'SCHEMA_ENUM', 'value is not in enum'));
    }

    if (isPlainObject(value)) {
      if (seen.has(value)) {
        issues.push(makeIssue(path, 'SCHEMA_CYCLE', 'circular reference is not allowed'));
        return;
      }
      seen.add(value);
      this.validateObject(node, value, path, depth, seen, issues);
      seen.delete(value);
    } else if (Array.isArray(value)) {
      if (seen.has(value)) {
        issues.push(makeIssue(path, 'SCHEMA_CYCLE', 'circular reference is not allowed'));
        return;
      }
      seen.add(value);
      this.validateArray(node, value, path, depth, seen, issues);
      seen.delete(value);
    } else {
      this.validateScalar(node, value, path, issues);
    }

    if (Array.isArray(node.oneOf)) {
      this.validateOneOf(node, node.oneOf as JsonSchema[], value, path, depth, seen, issues);
    }
  }

  private validateScalar(node: JsonSchema, value: unknown, path: string, issues: ConfigIssue[]): void {
    if (typeof value === 'number') {
      if (Object.is(value, -0)) issues.push(makeIssue(path, 'SCHEMA_NUMBER', 'negative zero is not allowed'));
      if (Number.isInteger(value) && !Number.isSafeInteger(value)) {
        issues.push(makeIssue(path, 'SCHEMA_NUMBER', 'unsafe integer is not allowed'));
      }
      if (node.type === 'integer' && !Number.isInteger(value)) issues.push(makeIssue(path, 'SCHEMA_NUMBER', 'expected integer'));
      if (typeof node.minimum === 'number' && value < node.minimum) issues.push(makeIssue(path, 'SCHEMA_NUMBER', `must be >= ${node.minimum}`));
      if (typeof node.maximum === 'number' && value > node.maximum) issues.push(makeIssue(path, 'SCHEMA_NUMBER', `must be <= ${node.maximum}`));
      if (typeof node.exclusiveMinimum === 'number' && !(value > node.exclusiveMinimum)) {
        issues.push(makeIssue(path, 'SCHEMA_NUMBER', `must be > ${node.exclusiveMinimum}`));
      }
      if (typeof node.exclusiveMaximum === 'number' && !(value < node.exclusiveMaximum)) {
        issues.push(makeIssue(path, 'SCHEMA_NUMBER', `must be < ${node.exclusiveMaximum}`));
      }
    }
    if (typeof value === 'string') {
      if (typeof node.minLength === 'number' && value.length < node.minLength) {
        issues.push(makeIssue(path, 'SCHEMA_STRING', `length must be >= ${node.minLength}`));
      }
      if (typeof node.pattern === 'string' && !regexpOf(node.pattern).test(value)) {
        const code = typeof node['x-patternCode'] === 'string' ? (node['x-patternCode'] as string) : 'SCHEMA_PATTERN';
        issues.push(makeIssue(path, code, 'string does not match pattern'));
      }
    }
  }

  private validateObject(
    node: JsonSchema,
    value: Record<string, unknown>,
    path: string,
    depth: number,
    seen: Set<object>,
    issues: ConfigIssue[]
  ): void {
    const properties = (node.properties ?? {}) as Record<string, JsonSchema>;
    const additional = node.additionalProperties;
    const propertyNames = node.propertyNames as JsonSchema | undefined;
    const keys = Object.keys(value);
    if (typeof node.minProperties === 'number' && keys.length < node.minProperties) {
      issues.push(makeIssue(path, 'SCHEMA_OBJECT', `must have at least ${node.minProperties} properties`));
    }
    for (const key of keys) {
      const keyPath = pointer(path, key);
      if (isForbiddenKey(key)) {
        issues.push(makeIssue(keyPath, 'FORBIDDEN_KEY', `forbidden key ${key}`));
        continue;
      }
      if (propertyNames !== undefined && typeof propertyNames.pattern === 'string' && !regexpOf(propertyNames.pattern).test(key)) {
        const code = node['x-idKeys'] === true ? 'ID_INVALID' : 'SCHEMA_PROPERTY_NAME';
        issues.push(makeIssue(keyPath, code, `invalid property name ${JSON.stringify(key)}`));
      }
      // Only a Schema-own declaration counts; inherited names such as
      // `toLocaleString` are ordinary unknown fields for fixed objects.
      const declared = hasOwn(properties, key) ? properties[key] : undefined;
      if (declared !== undefined) {
        this.walk(declared, value[key], keyPath, depth + 1, seen, issues);
        continue;
      }
      if (additional === false) {
        issues.push(makeIssue(keyPath, 'SCHEMA_UNKNOWN_FIELD', `unknown field ${key}`));
      } else if (isPlainObject(additional)) {
        this.walk(additional, value[key], keyPath, depth + 1, seen, issues);
      }
    }
    if (Array.isArray(node.required)) {
      for (const requiredKey of node.required as string[]) {
        if (!Object.prototype.hasOwnProperty.call(value, requiredKey)) {
          issues.push(makeIssue(pointer(path, requiredKey), 'SCHEMA_REQUIRED', `missing required field ${requiredKey}`));
        }
      }
    }
  }

  private validateArray(
    node: JsonSchema,
    value: unknown[],
    path: string,
    depth: number,
    seen: Set<object>,
    issues: ConfigIssue[]
  ): void {
    for (let index = 0; index < value.length; index += 1) {
      if (!(index in value)) {
        issues.push(makeIssue(pointer(path, index), 'SCHEMA_SPARSE', 'sparse array hole is not allowed'));
        continue;
      }
      if (value[index] === undefined) {
        issues.push(makeIssue(pointer(path, index), 'SCHEMA_TYPE', 'undefined array element is not allowed'));
      }
    }
    if (typeof node.minItems === 'number' && value.length < node.minItems) issues.push(makeIssue(path, 'SCHEMA_ARRAY', `must have at least ${node.minItems} items`));
    if (typeof node.maxItems === 'number' && value.length > node.maxItems) issues.push(makeIssue(path, 'SCHEMA_ARRAY', `must have at most ${node.maxItems} items`));
    if (Array.isArray(node.prefixItems)) {
      const prefix = node.prefixItems as JsonSchema[];
      for (let index = 0; index < Math.min(prefix.length, value.length); index += 1) {
        if (!(index in value)) continue;
        this.walk(prefix[index]!, value[index], pointer(path, index), depth + 1, seen, issues);
      }
    }
    const items = node.items;
    const start = Array.isArray(node.prefixItems) ? (node.prefixItems as JsonSchema[]).length : 0;
    if (isPlainObject(items)) {
      for (let index = start; index < value.length; index += 1) {
        if (!(index in value)) continue;
        this.walk(items as JsonSchema, value[index], pointer(path, index), depth + 1, seen, issues);
      }
    } else if (items === false) {
      for (let index = start; index < value.length; index += 1) {
        if (!(index in value)) continue;
        issues.push(makeIssue(pointer(path, index), 'SCHEMA_ARRAY', 'additional items are not allowed'));
      }
    }
    if (node.uniqueItems === true) {
      const seenValues = new Set<string>();
      for (let index = 0; index < value.length; index += 1) {
        if (!(index in value)) continue;
        let key: string;
        try {
          key = JSON.stringify(value[index]);
        } catch {
          key = `#${index}`;
        }
        if (seenValues.has(key)) issues.push(makeIssue(pointer(path, index), 'SCHEMA_UNIQUE', 'array items must be unique'));
        seenValues.add(key);
      }
    }
  }

  private validateOneOf(
    node: JsonSchema,
    branches: JsonSchema[],
    value: unknown,
    path: string,
    depth: number,
    seen: Set<object>,
    issues: ConfigIssue[]
  ): void {
    // Fast path: a const discriminator selects exactly one branch. This avoids
    // exponential re-walking of recursive unions (e.g. Condition trees).
    const selected = this.selectBranchByConst(branches, value);
    if (selected !== undefined) {
      this.walk(selected, value, path, depth + 1, seen, issues);
      return;
    }
    if (isPlainObject(value)) {
      const field = this.findDiscriminatorField(branches);
      if (
        field !== null &&
        Object.prototype.hasOwnProperty.call(value, field) &&
        !this.isKnownTagValue(branches, field, value[field])
      ) {
        issues.push(makeIssue(pointer(path, field), 'SCHEMA_UNION_TAG', `unknown union tag ${JSON.stringify(value[field])}`));
        return;
      }
    }
    const results = branches.map((branch) => {
      const branchIssues: ConfigIssue[] = [];
      this.walk(branch, value, path, depth + 1, seen, branchIssues);
      return { ok: !branchIssues.some((issue) => issue.severity === 'ERROR') };
    });
    const validCount = results.filter((result) => result.ok).length;
    if (validCount === 1) return;
    issues.push(makeIssue(path, validCount > 1 ? 'SCHEMA_ONEOF' : 'SCHEMA_ONEOF', 'value does not match exactly one oneOf branch'));
  }

  private findDiscriminatorField(branches: JsonSchema[]): string | null {
    for (const branch of branches) {
      const resolved = this.resolve(branch);
      const properties = (resolved.properties ?? {}) as Record<string, JsonSchema>;
      for (const [key, propertySchema] of Object.entries(properties)) {
        if (hasOwn(this.resolve(propertySchema), 'const')) return key;
      }
    }
    return null;
  }

  /**
   * Standard oneOf equivalence for the const fast path. A branch is selected
   * only when every schema-own `const` property of that branch is present and
   * equal in the value and no other branch fully matches. Branches that declare
   * no own `const` cannot be ruled out by discriminators, so selection is
   * skipped and the union falls back to full branch evaluation.
   */
  private selectBranchByConst(branches: JsonSchema[], value: unknown): JsonSchema | undefined {
    if (!isPlainObject(value)) return undefined;
    let selected: JsonSchema | undefined;
    for (const branch of branches) {
      const resolved = this.resolve(branch);
      const properties = (resolved.properties ?? {}) as Record<string, JsonSchema>;
      let consts = 0;
      let matches = true;
      for (const [key, propertySchema] of Object.entries(properties)) {
        const property = this.resolve(propertySchema);
        if (!hasOwn(property, 'const')) continue;
        consts += 1;
        if (!Object.prototype.hasOwnProperty.call(value, key) || !deepEqual(property.const, value[key])) {
          matches = false;
          break;
        }
      }
      if (consts === 0) return undefined;
      if (!matches) continue;
      if (selected !== undefined) return undefined;
      selected = branch;
    }
    return selected;
  }

  /** True when the tag value equals a const declared for `field` by any branch. */
  private isKnownTagValue(branches: JsonSchema[], field: string, value: unknown): boolean {
    for (const branch of branches) {
      const resolved = this.resolve(branch);
      const properties = (resolved.properties ?? {}) as Record<string, JsonSchema>;
      const propertySchema = hasOwn(properties, field) ? properties[field] : undefined;
      if (propertySchema === undefined) continue;
      const property = this.resolve(propertySchema);
      if (hasOwn(property, 'const') && deepEqual(property.const, value)) return true;
    }
    return false;
  }
}
