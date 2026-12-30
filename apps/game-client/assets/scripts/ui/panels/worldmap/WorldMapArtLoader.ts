/**
 * FE-UI-002 B5-B Dedicated Lazy Resource Loader for `resources/ui/worldmap/**`.
 *
 * Isolates world map textures from boot-time `HealingArtLoader` so:
 * - Opening the game does NOT eagerly decode the world map backdrop.
 * - Load failures surface explicit `'FAILED'` status with `retry()` support
 *   (allowing playable warm-paper list degradation instead of blocking UI).
 * - Monotonic `generation` guard ensures late callbacks after leave/retry/dispose
 *   NEVER overwrite current state or resurrect released SpriteFrames.
 */
import { isValid, resources, SpriteFrame } from 'cc';

export type WorldMapArtKey = 'worldmap_valley_base' | 'worldmap_water_ruler';
export type WorldMapArtLoadStatus = 'IDLE' | 'LOADING' | 'READY' | 'FAILED';

const WORLDMAP_ART_PATHS: Readonly<Record<WorldMapArtKey, string>> = {
  worldmap_valley_base: 'ui/worldmap/worldmap_valley_base/spriteFrame',
  worldmap_water_ruler: 'ui/worldmap/worldmap_water_ruler/spriteFrame',
};

export type WorldMapLoadFn = (
  resourcePath: string,
  cb: (err: Error | null, frame: SpriteFrame | null) => void
) => void;

export interface WorldMapArtLoaderOptions {
  readonly loadOverride?: WorldMapLoadFn;
}

export class WorldMapArtLoader {
  private readonly frames = new Map<WorldMapArtKey, SpriteFrame>();
  private readonly listeners = new Set<() => void>();
  private readonly loadFn: WorldMapLoadFn;
  private status: WorldMapArtLoadStatus = 'IDLE';
  private lastErrorMessage = '';
  private generation = 0;
  private disposed = false;

  constructor(options: WorldMapArtLoaderOptions = {}) {
    this.loadFn =
      options.loadOverride ??
      ((resourcePath, cb) => {
        try {
          resources.load(resourcePath, SpriteFrame, (err, asset) => {
            cb(err ?? null, asset ?? null);
          });
        } catch (err) {
          cb(err instanceof Error ? err : new Error(String(err)), null);
        }
      });
  }

  getStatus(): WorldMapArtLoadStatus {
    return this.status;
  }

  getLastErrorMessage(): string {
    return this.lastErrorMessage;
  }

  getFrame(key: WorldMapArtKey): SpriteFrame | null {
    const f = this.frames.get(key);
    if (!f) return null;
    if (typeof isValid === 'function' && !isValid(f, true)) {
      this.frames.delete(key);
      return null;
    }
    return f;
  }

  subscribe(listener: () => void): () => void {
    if (this.disposed) return () => {};
    this.listeners.add(listener);
    let active = true;
    return () => {
      if (!active) return;
      active = false;
      this.listeners.delete(listener);
    };
  }

  ensureLoaded(): void {
    if (this.disposed) return;
    if (this.status === 'READY' || this.status === 'LOADING') return;
    this.startLoad();
  }

  retry(): void {
    if (this.disposed) return;
    this.startLoad();
  }

  private startLoad(): void {
    this.generation += 1;
    const gen = this.generation;
    this.status = 'LOADING';
    this.lastErrorMessage = '';
    this.emit();

    const keys = Object.keys(WORLDMAP_ART_PATHS) as WorldMapArtKey[];
    let remaining = keys.length;
    let failed = false;

    for (const key of keys) {
      const resourcePath = WORLDMAP_ART_PATHS[key];
      this.loadFn(resourcePath, (err, asset) => {
        if (this.disposed || gen !== this.generation) return;
        if (err || !asset) {
          failed = true;
          this.lastErrorMessage = '地图画面加载失败，请稍后重试';
        } else {
          this.frames.set(key, asset);
        }
        remaining -= 1;
        if (remaining === 0) {
          this.status = failed || !this.frames.has('worldmap_valley_base') ? 'FAILED' : 'READY';
          this.emit();
        }
      });
    }
  }

  releaseUnused(): void {
    this.generation += 1;
    this.frames.clear();
    if (this.status !== 'IDLE') {
      this.status = 'IDLE';
      this.emit();
    }
  }

  private emit(): void {
    for (const l of Array.from(this.listeners)) {
      try {
        l();
      } catch {
        // Isolate observer errors
      }
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.generation += 1;
    this.frames.clear();
    this.listeners.clear();
  }
}
