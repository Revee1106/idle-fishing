/**
 * FE-001 Work Package A: Minimal formal page registry, navigation stack, and paired lifecycle guard.
 * - Supports register, enter/navigate, back, replace, idempotent re-entry, and destroy cleanup.
 * - Guarantees every mounted page instance gets a unique context permanently invalidated on exit/destroy
 *   (returning to the same pageId creates a fresh mount context and never revives an exited context).
 */

export type ShellPageId =
  | 'boot'
  | 'home'
  | 'worldmap'
  | 'gear'
  | 'stats'
  | 'shop'
  | 'warehouse'
  | 'aquarium'
  | 'policies'
  | 'collection'
  | 'ads'
  | 'recovery'
  | 'deleted'
  | 'reports';

export type UnsubscribeFn = () => void;

export interface ShellPageContext {
  readonly pageId: ShellPageId;
  readonly mountId: number;
  trackCleanup(fn: UnsubscribeFn): void;
  isDisposed(): boolean;
}

export interface ShellPageDefinition {
  readonly id: ShellPageId;
  onEnter(ctx: ShellPageContext): void;
  onReenter?(ctx: ShellPageContext): void;
  onExit?(): void;
  onDestroy?(): void;
}

export interface ShellNavigationEvent {
  readonly kind: 'ENTER' | 'REENTER' | 'BACK' | 'REPLACE' | 'DESTROY';
  readonly from: ShellPageId | null;
  readonly to: ShellPageId | null;
  readonly stackDepth: number;
}

interface ActiveMountRecord {
  readonly mountId: number;
  readonly pageId: ShellPageId;
  active: boolean;
  readonly cleanups: UnsubscribeFn[];
  readonly context: ShellPageContext;
}

export class ShellRouter {
  private readonly pages = new Map<ShellPageId, ShellPageDefinition>();
  private readonly stack: ShellPageId[] = [];
  private readonly listeners = new Set<(ev: ShellNavigationEvent) => void>();
  private readonly history: ShellNavigationEvent[] = [];
  private currentMount: ActiveMountRecord | null = null;
  private nextMountId = 1;
  private disposed = false;

  register(page: ShellPageDefinition): void {
    if (this.disposed) {
      throw new Error('Cannot register page on destroyed ShellRouter');
    }
    this.pages.set(page.id, page);
  }

  hasPage(id: ShellPageId): boolean {
    return this.pages.has(id);
  }

  getCurrentId(): ShellPageId | null {
    return this.stack.length > 0 ? this.stack[this.stack.length - 1] : null;
  }

  getStack(): readonly ShellPageId[] {
    return [...this.stack];
  }

  getHistory(): readonly ShellNavigationEvent[] {
    return [...this.history];
  }

  isDisposed(): boolean {
    return this.disposed;
  }

  subscribe(listener: (ev: ShellNavigationEvent) => void): UnsubscribeFn {
    if (this.disposed) {
      return () => {};
    }
    this.listeners.add(listener);
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      this.listeners.delete(listener);
    };
  }

  navigate(targetId: ShellPageId): boolean {
    if (this.disposed) return false;
    const next = this.pages.get(targetId);
    if (!next) return false;

    const current = this.getCurrentId();
    if (current === targetId && this.currentMount && this.currentMount.active) {
      next.onReenter?.(this.currentMount.context);
      this.emit({ kind: 'REENTER', from: current, to: targetId, stackDepth: this.stack.length });
      return true;
    }

    if (current !== null) {
      this.exitCurrentMount();
    }

    this.stack.push(targetId);
    const mount = this.createMount(targetId);
    this.currentMount = mount;
    next.onEnter(mount.context);
    this.emit({ kind: 'ENTER', from: current, to: targetId, stackDepth: this.stack.length });
    return true;
  }

  replace(targetId: ShellPageId): boolean {
    if (this.disposed) return false;
    const next = this.pages.get(targetId);
    if (!next) return false;

    const current = this.getCurrentId();
    if (current === targetId && this.currentMount && this.currentMount.active) {
      next.onReenter?.(this.currentMount.context);
      this.emit({ kind: 'REENTER', from: current, to: targetId, stackDepth: this.stack.length });
      return true;
    }

    if (current !== null) {
      this.exitCurrentMount();
      this.stack.pop();
    }

    this.stack.push(targetId);
    const mount = this.createMount(targetId);
    this.currentMount = mount;
    next.onEnter(mount.context);
    this.emit({ kind: 'REPLACE', from: current, to: targetId, stackDepth: this.stack.length });
    return true;
  }

  back(): boolean {
    if (this.disposed || this.stack.length <= 1) return false;
    const current = this.stack.pop()!;
    this.exitCurrentMount();
    const prevId = this.stack[this.stack.length - 1];
    const prev = this.pages.get(prevId);
    if (prev) {
      const mount = this.createMount(prevId);
      this.currentMount = mount;
      prev.onEnter(mount.context);
    }
    this.emit({ kind: 'BACK', from: current, to: prevId, stackDepth: this.stack.length });
    return true;
  }

  destroy(): void {
    if (this.disposed) return;
    const current = this.getCurrentId();
    this.exitCurrentMount();
    this.disposed = true;
    for (const page of Array.from(this.pages.values())) {
      try {
        page.onDestroy?.();
      } catch {
        // Isolate page destroy faults so all pages still tear down cleanly.
      }
    }
    this.stack.length = 0;
    this.emit({ kind: 'DESTROY', from: current, to: null, stackDepth: 0 });
    this.listeners.clear();
  }

  private createMount(pageId: ShellPageId): ActiveMountRecord {
    const mountId = this.nextMountId++;
    const record: ActiveMountRecord = {
      mountId,
      pageId,
      active: true,
      cleanups: [],
      context: {
        pageId,
        mountId,
        trackCleanup: (fn: UnsubscribeFn) => {
          if (this.disposed || !record.active) {
            try {
              fn();
            } catch {
              // Ignore cleanup fault on permanently disposed mount context.
            }
            return;
          }
          record.cleanups.push(fn);
        },
        isDisposed: () => this.disposed || !record.active,
      },
    };
    return record;
  }

  private exitCurrentMount(): void {
    const mount = this.currentMount;
    if (!mount) return;
    this.currentMount = null;
    mount.active = false;
    const fns = mount.cleanups.splice(0, mount.cleanups.length);
    for (const fn of fns) {
      try {
        fn();
      } catch {
        // Isolate individual unsubscribe errors.
      }
    }
    const page = this.pages.get(mount.pageId);
    try {
      page?.onExit?.();
    } catch {
      // Isolate exit hook error.
    }
  }

  private emit(ev: ShellNavigationEvent): void {
    this.history.push(ev);
    for (const listener of Array.from(this.listeners)) {
      try {
        listener(ev);
      } catch {
        // Isolate observer exceptions.
      }
    }
  }
}
