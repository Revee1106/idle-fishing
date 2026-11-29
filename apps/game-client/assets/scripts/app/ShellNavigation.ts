/**
 * FE-001 Work Package A: Minimal formal page registry, navigation stack, and paired lifecycle guard.
 * - Supports register, enter/navigate, back, replace, idempotent re-entry, and destroy cleanup.
 * - Guarantees every mounted page unsubscribes all registered cleanup callbacks on exit/destroy.
 */

export type ShellPageId = 'boot' | 'home' | 'recovery' | 'deleted' | 'reports';

export type UnsubscribeFn = () => void;

export interface ShellPageContext {
  readonly pageId: ShellPageId;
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

export class ShellRouter {
  private readonly pages = new Map<ShellPageId, ShellPageDefinition>();
  private readonly stack: ShellPageId[] = [];
  private readonly cleanupsByPage = new Map<ShellPageId, UnsubscribeFn[]>();
  private readonly listeners = new Set<(ev: ShellNavigationEvent) => void>();
  private readonly history: ShellNavigationEvent[] = [];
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
    if (current === targetId) {
      const ctx = this.createContext(targetId);
      next.onReenter?.(ctx);
      this.emit({ kind: 'REENTER', from: current, to: targetId, stackDepth: this.stack.length });
      return true;
    }

    if (current !== null) {
      this.exitPage(current);
    }

    this.stack.push(targetId);
    const ctx = this.createContext(targetId);
    next.onEnter(ctx);
    this.emit({ kind: 'ENTER', from: current, to: targetId, stackDepth: this.stack.length });
    return true;
  }

  replace(targetId: ShellPageId): boolean {
    if (this.disposed) return false;
    const next = this.pages.get(targetId);
    if (!next) return false;

    const current = this.getCurrentId();
    if (current === targetId) {
      const ctx = this.createContext(targetId);
      next.onReenter?.(ctx);
      this.emit({ kind: 'REENTER', from: current, to: targetId, stackDepth: this.stack.length });
      return true;
    }

    if (current !== null) {
      this.exitPage(current);
      this.stack.pop();
    }

    this.stack.push(targetId);
    const ctx = this.createContext(targetId);
    next.onEnter(ctx);
    this.emit({ kind: 'REPLACE', from: current, to: targetId, stackDepth: this.stack.length });
    return true;
  }

  back(): boolean {
    if (this.disposed || this.stack.length <= 1) return false;
    const current = this.stack.pop()!;
    this.exitPage(current);
    const prevId = this.stack[this.stack.length - 1];
    const prev = this.pages.get(prevId);
    if (prev) {
      const ctx = this.createContext(prevId);
      prev.onEnter(ctx);
    }
    this.emit({ kind: 'BACK', from: current, to: prevId, stackDepth: this.stack.length });
    return true;
  }

  destroy(): void {
    if (this.disposed) return;
    const current = this.getCurrentId();
    if (current !== null) {
      this.exitPage(current);
    }
    this.disposed = true;
    for (const page of Array.from(this.pages.values())) {
      this.runCleanups(page.id);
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

  private createContext(pageId: ShellPageId): ShellPageContext {
    if (!this.cleanupsByPage.has(pageId)) {
      this.cleanupsByPage.set(pageId, []);
    }
    return {
      pageId,
      trackCleanup: (fn: UnsubscribeFn) => {
        if (this.disposed || this.getCurrentId() !== pageId) {
          try {
            fn();
          } catch {
            // Ignore cleanup fault on already-exited page.
          }
          return;
        }
        this.cleanupsByPage.get(pageId)!.push(fn);
      },
      isDisposed: () => this.disposed || this.getCurrentId() !== pageId,
    };
  }

  private exitPage(pageId: ShellPageId): void {
    this.runCleanups(pageId);
    const page = this.pages.get(pageId);
    try {
      page?.onExit?.();
    } catch {
      // Isolate exit hook error.
    }
  }

  private runCleanups(pageId: ShellPageId): void {
    const fns = this.cleanupsByPage.get(pageId);
    if (!fns || fns.length === 0) return;
    this.cleanupsByPage.set(pageId, []);
    for (const fn of fns) {
      try {
        fn();
      } catch {
        // Isolate individual unsubscribe errors.
      }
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
