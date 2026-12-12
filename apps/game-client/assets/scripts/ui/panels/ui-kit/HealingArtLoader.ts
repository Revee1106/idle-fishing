/**
 * FE-UI-001 Async SpriteFrame Resource Loader for `assets/resources/ui/**`.
 *
 * Loads split watercolor backgrounds, character poses, decorative cat, props,
 * fish specimen icons, nav icons, and 9-slice UI kit textures without blocking
 * scene boot or crashing if a build target excludes `resources/ui` from staging.
 */
import { isValid, resources, SpriteFrame } from 'cc';

export type HealingArtKey =
  | 'bg_pond_scene'
  | 'bg_river_scene'
  | 'fg_reeds'
  | 'char_angler_idle'
  | 'char_angler_cast'
  | 'char_angler_fight'
  | 'char_angler_rest'
  | 'char_cat_sleep'
  | 'prop_basket'
  | 'prop_bobber'
  | 'fish_carp'
  | 'fish_crucian'
  | 'fish_bass'
  | 'fish_bitterling'
  | 'fish_catfish'
  | 'fish_minnow'
  | 'fish_koi'
  | 'icon_nav_home'
  | 'icon_nav_keep'
  | 'icon_nav_gear'
  | 'icon_nav_shop'
  | 'icon_nav_collection'
  | 'icon_coin'
  | 'icon_report'
  | 'icon_policy'
  | 'icon_settings'
  | 'icon_bait'
  | 'ui_card_cream'
  | 'ui_well_linen'
  | 'ui_pill_frosted'
  | 'ui_btn_mint'
  | 'ui_btn_gold'
  | 'ui_btn_coral'
  | 'ui_btn_neutral'
  | 'ui_btn_disabled'
  | 'ui_signpost_wood'
  | 'ui_progress_track'
  | 'ui_progress_fill';

const ART_RESOURCE_PATHS: Readonly<Record<HealingArtKey, string>> = {
  bg_pond_scene: 'ui/bg/bg_pond_scene/spriteFrame',
  bg_river_scene: 'ui/bg/bg_river_scene/spriteFrame',
  fg_reeds: 'ui/bg/fg_reeds/spriteFrame',
  char_angler_idle: 'ui/chars/char_angler_idle/spriteFrame',
  char_angler_cast: 'ui/chars/char_angler_cast/spriteFrame',
  char_angler_fight: 'ui/chars/char_angler_fight/spriteFrame',
  char_angler_rest: 'ui/chars/char_angler_rest/spriteFrame',
  char_cat_sleep: 'ui/chars/char_cat_sleep/spriteFrame',
  prop_basket: 'ui/chars/prop_basket/spriteFrame',
  prop_bobber: 'ui/chars/prop_bobber/spriteFrame',
  fish_carp: 'ui/fish/fish_carp/spriteFrame',
  fish_crucian: 'ui/fish/fish_crucian/spriteFrame',
  fish_bass: 'ui/fish/fish_bass/spriteFrame',
  fish_bitterling: 'ui/fish/fish_bitterling/spriteFrame',
  fish_catfish: 'ui/fish/fish_catfish/spriteFrame',
  fish_minnow: 'ui/fish/fish_minnow/spriteFrame',
  fish_koi: 'ui/fish/fish_koi/spriteFrame',
  icon_nav_home: 'ui/icons/icon_nav_home/spriteFrame',
  icon_nav_keep: 'ui/icons/icon_nav_keep/spriteFrame',
  icon_nav_gear: 'ui/icons/icon_nav_gear/spriteFrame',
  icon_nav_shop: 'ui/icons/icon_nav_shop/spriteFrame',
  icon_nav_collection: 'ui/icons/icon_nav_collection/spriteFrame',
  icon_coin: 'ui/icons/icon_coin/spriteFrame',
  icon_report: 'ui/icons/icon_report/spriteFrame',
  icon_policy: 'ui/icons/icon_policy/spriteFrame',
  icon_settings: 'ui/icons/icon_settings/spriteFrame',
  icon_bait: 'ui/icons/icon_bait/spriteFrame',
  ui_card_cream: 'ui/kit/ui_card_cream/spriteFrame',
  ui_well_linen: 'ui/kit/ui_well_linen/spriteFrame',
  ui_pill_frosted: 'ui/kit/ui_pill_frosted/spriteFrame',
  ui_btn_mint: 'ui/kit/ui_btn_mint/spriteFrame',
  ui_btn_gold: 'ui/kit/ui_btn_gold/spriteFrame',
  ui_btn_coral: 'ui/kit/ui_btn_coral/spriteFrame',
  ui_btn_neutral: 'ui/kit/ui_btn_neutral/spriteFrame',
  ui_btn_disabled: 'ui/kit/ui_btn_disabled/spriteFrame',
  ui_signpost_wood: 'ui/kit/ui_signpost_wood/spriteFrame',
  ui_progress_track: 'ui/kit/ui_progress_track/spriteFrame',
  ui_progress_fill: 'ui/kit/ui_progress_fill/spriteFrame',
};

export function resolveSpeciesArtKey(speciesId: string): HealingArtKey {
  const s = speciesId.toLowerCase();
  if (s.includes('carp') || s.includes('liyu') || s.includes('li')) return 'fish_carp';
  if (s.includes('crucian') || s.includes('jiyu') || s.includes('ji')) return 'fish_crucian';
  if (s.includes('bass') || s.includes('perch') || s.includes('lu') || s.includes('mandarin') || s.includes('gui')) return 'fish_bass';
  if (s.includes('bitterling') || s.includes('pangpi')) return 'fish_bitterling';
  if (s.includes('catfish') || s.includes('yellow') || s.includes('nian') || s.includes('sang')) return 'fish_catfish';
  if (s.includes('minnow') || s.includes('maisui') || s.includes('loach')) return 'fish_minnow';
  return 'fish_carp';
}

export class HealingArtLoader {
  private readonly frames = new Map<HealingArtKey, SpriteFrame>();
  private readonly listeners = new Set<() => void>();
  private disposed = false;
  private started = false;

  startLoadAll(): void {
    if (this.disposed || this.started) return;
    this.started = true;
    const keys = Object.keys(ART_RESOURCE_PATHS) as HealingArtKey[];
    for (const key of keys) {
      this.loadOne(key, ART_RESOURCE_PATHS[key]);
    }
  }

  private loadOne(key: HealingArtKey, path: string): void {
    try {
      resources.load(path, SpriteFrame, (err, frame) => {
        if (this.disposed) return;
        if (!err && frame && isValid(frame, true)) {
          this.frames.set(key, frame);
          this.notify();
        }
      });
    } catch {
      // Gracefully stay in fallback mode if resources bundle does not include ui/.
    }
  }

  getFrame(key: HealingArtKey): SpriteFrame | null {
    const f = this.frames.get(key);
    if (!f || !isValid(f, true)) return null;
    return f;
  }

  getLoadedCount(): number {
    return this.frames.size;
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

  private notify(): void {
    for (const listener of Array.from(this.listeners)) {
      try {
        listener();
      } catch {
        // Isolate observer errors.
      }
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.listeners.clear();
    this.frames.clear();
  }
}
