import type { ConfigSnapshot, DeepReadonly, Condition, Id } from '@idle-fishing/contracts';
import { isContentId } from '../random/streams.ts';
import { configFault } from './world-time.ts';

export interface EnvironmentConditionContext {
  regionId?: Id;
  dayPhaseId?: Id;
  weatherId?: Id;
}

type ContextKey = keyof EnvironmentConditionContext;
type Predicate = (context: EnvironmentConditionContext) => boolean;

export function environmentReferences(config: ConfigSnapshot): Record<ContextKey, ReadonlySet<Id>> {
  const weatherIds = new Set<Id>();
  for (const profile of Object.values(config.weather)) {
    if (!profile?.durationGameMs) throw configFault('missing weather duration table');
    for (const id of Object.keys(profile.durationGameMs)) weatherIds.add(id);
  }
  return {
    regionId: new Set(Object.keys(config.regions)),
    dayPhaseId: new Set(config.world.dayPhases.map((phase) => phase.id)),
    weatherId: weatherIds,
  };
}

export function compileEnvironmentCondition(
  condition: DeepReadonly<Condition>,
  references: ReturnType<typeof environmentReferences>,
): Predicate {
  let nodes = 0;
  const required = new Set<ContextKey>();
  function compile(node: DeepReadonly<Condition>, depth: number): Predicate {
    if (++nodes > 1024) throw configFault('environment condition exceeds 1024 nodes');
    if (depth > 32) throw configFault('environment condition exceeds 32 levels');
    if (!node || typeof node !== 'object') throw configFault('invalid environment condition node');
    switch (node.type) {
      case 'ALL':
      case 'ANY': {
        if (!Array.isArray(node.children)) throw configFault('invalid environment condition children');
        const children = Array.from(node.children, (child) => compile(child, depth + 1));
        return node.type === 'ALL'
          ? (ctx) => children.every((child) => child(ctx))
          : (ctx) => children.some((child) => child(ctx));
      }
      case 'NOT': {
        const child = compile(node.child, depth + 1);
        return (ctx) => !child(ctx);
      }
      case 'CURRENT_REGION':
      case 'DAY_PHASE':
      case 'WEATHER': {
        const field = { CURRENT_REGION: 'regionId', DAY_PHASE: 'dayPhaseId', WEATHER: 'weatherId' } as const;
        const key = field[node.type];
        const id = node.id;
        if (!isContentId(id) || !references[key].has(id)) {
          throw configFault(`unresolved environment condition reference: ${node.type} ${String(id)}`);
        }
        required.add(key);
        return (ctx) => ctx[key] === id;
      }
      default:
        throw configFault(`condition ${node.type} is unavailable for environment events`);
    }
  }
  const predicate = compile(condition, 1);
  return (context) => {
    for (const key of required) {
      const value = context?.[key];
      if (!isContentId(value) || !references[key].has(value)) {
        throw configFault(`missing or invalid environment context: ${key}`);
      }
    }
    return predicate(context);
  };
}

export function evaluateEnvironmentCondition(
  config: ConfigSnapshot,
  condition: DeepReadonly<Condition>,
  context: EnvironmentConditionContext,
): boolean {
  if (!config?.weather || !config.regions) throw configFault('missing environment condition references');
  if (!Array.isArray(config.world?.dayPhases)) throw configFault('missing environment day phase references');
  return compileEnvironmentCondition(condition, environmentReferences(config))(context);
}
