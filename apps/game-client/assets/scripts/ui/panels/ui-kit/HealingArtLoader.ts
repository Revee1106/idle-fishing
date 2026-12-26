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
  | 'ui_progress_fill'
  | 'home_v2_bg_pond'
  | 'home_v2_bg_river'
  | 'home_v2_bg_sky_extend'
  | 'home_v2_fg_cattails'
  | 'home_v2_fg_reeds_right'
  | 'home_v2_char_idle'
  | 'home_v2_char_cast'
  | 'home_v2_char_fight'
  | 'home_v2_char_rest'
  | 'home_v2_prop_cat'
  | 'home_v2_prop_basket'
  | 'home_v2_prop_bobber'
  | 'home_v2_icon_coin'
  | 'home_v2_icon_report'
  | 'home_v2_icon_policy'
  | 'home_v2_icon_settings'
  | 'home_v2_icon_rod'
  | 'home_v2_icon_line'
  | 'home_v2_icon_bait'
  | 'home_v2_icon_basket'
  | 'home_v2_icon_medal'
  | 'home_v2_icon_nav_home'
  | 'home_v2_icon_nav_gear'
  | 'home_v2_icon_nav_shop'
  | 'home_v2_icon_nav_collection'
  | 'home_v2_ui_signpost'
  | 'home_v2_ui_player_pill'
  | 'home_v2_ui_lv_circle'
  | 'home_v2_ui_util_circle'
  | 'home_v2_ui_toast'
  | 'home_v2_ui_progress_pill'
  | 'home_v2_ui_loadout_pill'
  | 'home_v2_ui_btn_mint'
  | 'home_v2_ui_btn_gold'
  | 'home_v2_ui_btn_coral'
  | 'home_v2_ui_btn_keep'
  | 'home_v2_ui_btn_keep_full'
  | 'home_v2_ui_nav_bar'
  | 'home_v2_ui_nav_active'
  | 'home_v2_ui_progress_track'
  | 'home_v2_ui_progress_fill'
  | 'wh_v2_header_water'
  | 'wh_v2_icon_wave'
  | 'wh_v2_icon_crown'
  | 'wh_v2_icon_shield'
  | 'wh_v2_icon_lock'
  | 'wh_v2_icon_tank'
  | 'wh_v2_icon_sparkle'
  | 'wh_v2_panel_paper'
  | 'wh_v2_banner_recovery'
  | 'wh_v2_banner_alert'
  | 'wh_v2_card_common'
  | 'wh_v2_card_uncommon'
  | 'wh_v2_card_rare'
  | 'wh_v2_card_gold'
  | 'wh_v2_bottom_dock'
  | 'wh_v2_cap_track'
  | 'wh_v2_cap_fill'
  | 'wh_v2_pill_mint'
  | 'wh_v2_pill_cream'
  | 'wh_v2_pill_gold'
  | 'wh_v2_pill_coral'
  | 'wh_v2_pill_disabled'
  | 'wh_v2_aura_variant'
  | 'gear_v2_cutaway_pond'
  | 'gear_v2_cutaway_river'
  | 'gear_v2_rod_basic'
  | 'gear_v2_rod_plus'
  | 'gear_v2_line_basic'
  | 'gear_v2_line_plus'
  | 'gear_v2_bait_free'
  | 'gear_v2_stage_card'
  | 'gear_v2_row_card'
  | 'gear_v2_row_card_draft'
  | 'gear_v2_icon_well'
  | 'gear_v2_region_pin'
  | 'gear_v2_spot_pill_active'
  | 'gear_v2_spot_pill_idle'
  | 'gear_v2_admit_ok'
  | 'gear_v2_admit_fail'
  | 'shop_v2_awning_header'
  | 'shop_v2_bait_worm'
  | 'shop_v2_bait_lure'
  | 'shop_v2_expand_basket'
  | 'shop_v2_expand_tank'
  | 'shop_v2_offer_card'
  | 'shop_v2_offer_card_selected'
  | 'shop_v2_tag_mint'
  | 'shop_v2_tag_linen'
  | 'shop_v2_tag_coral'
  | 'shop_v2_gold_pill'
  | 'aq_v2_tank_fresh'
  | 'aq_v2_tank_salt'
  | 'aq_v2_tank_special'
  | 'aq_v2_tank_empty'
  | 'aq_v2_icon_water_fresh'
  | 'aq_v2_icon_water_salt'
  | 'aq_v2_icon_water_special'
  | 'aq_v2_bubble'
  | 'aq_v2_tab_active'
  | 'aq_v2_tab_idle'
  | 'aq_v2_tab_dashed'
  | 'aq_v2_fish_card'
  | 'aq_v2_fish_card_sel'
  | 'aq_v2_pure_pill'
  | 'col_v2_enc_header'
  | 'col_v2_rec_header'
  | 'col_v2_silhouette_fish'
  | 'col_v2_icon_trophy'
  | 'col_v2_icon_fish_mark'
  | 'col_v2_icon_scope_global'
  | 'col_v2_icon_scope_species'
  | 'col_v2_icon_scope_region'
  | 'col_v2_icon_scope_color'
  | 'col_v2_spec_card'
  | 'col_v2_spec_card_undisc'
  | 'col_v2_rec_row'
  | 'col_v2_rec_row_sel'
  | 'col_v2_trophy_banner'
  | 'b4_report_crest'
  | 'b4_postcard_frame'
  | 'b4_pill_well'
  | 'b4_pill_highlight'
  | 'b4_card_cream'
  | 'b4_card_danger'
  | 'b4_dialog_frame'
  | 'b4_icon_fish'
  | 'b4_icon_star'
  | 'b4_icon_coin'
  | 'b4_icon_basket'
  | 'b4_icon_clock'
  | 'b4_icon_sparkle'
  | 'b4_icon_shield_ok'
  | 'b4_icon_shield_warn'
  | 'b4_icon_danger'
  | 'b4_icon_ad_locked'
  | 'b4_icon_tips'
  | 'b4_icon_postcard'
  | 'b4_welcome_backdrop'
  | 'b4_leaf_sprig'
  | 'b4_inner_dotted_box';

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
  fish_carp: 'ui/home-v2/fish/fish_carp_v2/spriteFrame',
  fish_crucian: 'ui/home-v2/fish/fish_crucian_v2/spriteFrame',
  fish_bass: 'ui/home-v2/fish/fish_bass_v2/spriteFrame',
  fish_bitterling: 'ui/home-v2/fish/fish_bitterling_v2/spriteFrame',
  fish_catfish: 'ui/home-v2/fish/fish_catfish_v2/spriteFrame',
  fish_minnow: 'ui/home-v2/fish/fish_minnow_v2/spriteFrame',
  fish_koi: 'ui/home-v2/fish/fish_koi_v2/spriteFrame',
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
  home_v2_bg_pond: 'ui/home-v2/bg/bg_home_pond_v2/spriteFrame',
  home_v2_bg_river: 'ui/home-v2/bg/bg_home_river_v2/spriteFrame',
  home_v2_bg_sky_extend: 'ui/home-v2/bg/bg_sky_extend_v2/spriteFrame',
  home_v2_fg_cattails: 'ui/home-v2/bg/fg_cattails_left_v2/spriteFrame',
  home_v2_fg_reeds_right: 'ui/home-v2/bg/fg_reeds_right_v2/spriteFrame',
  home_v2_char_idle: 'ui/home-v2/chars/char_angler_idle_v2/spriteFrame',
  home_v2_char_cast: 'ui/home-v2/chars/char_angler_cast_v2/spriteFrame',
  home_v2_char_fight: 'ui/home-v2/chars/char_angler_fight_v2/spriteFrame',
  home_v2_char_rest: 'ui/home-v2/chars/char_angler_rest_v2/spriteFrame',
  home_v2_prop_cat: 'ui/home-v2/props/prop_cat_sleep_v2/spriteFrame',
  home_v2_prop_basket: 'ui/home-v2/props/prop_basket_v2/spriteFrame',
  home_v2_prop_bobber: 'ui/home-v2/props/prop_bobber_v2/spriteFrame',
  home_v2_icon_coin: 'ui/home-v2/icons/icon_v2_coin/spriteFrame',
  home_v2_icon_report: 'ui/home-v2/icons/icon_v2_report/spriteFrame',
  home_v2_icon_policy: 'ui/home-v2/icons/icon_v2_policy/spriteFrame',
  home_v2_icon_settings: 'ui/home-v2/icons/icon_v2_settings/spriteFrame',
  home_v2_icon_rod: 'ui/home-v2/icons/icon_v2_rod/spriteFrame',
  home_v2_icon_line: 'ui/home-v2/icons/icon_v2_line/spriteFrame',
  home_v2_icon_bait: 'ui/home-v2/icons/icon_v2_bait/spriteFrame',
  home_v2_icon_basket: 'ui/home-v2/icons/icon_v2_basket/spriteFrame',
  home_v2_icon_medal: 'ui/home-v2/icons/icon_v2_medal_record/spriteFrame',
  home_v2_icon_nav_home: 'ui/home-v2/icons/icon_v2_nav_home/spriteFrame',
  home_v2_icon_nav_gear: 'ui/home-v2/icons/icon_v2_nav_gear/spriteFrame',
  home_v2_icon_nav_shop: 'ui/home-v2/icons/icon_v2_nav_shop/spriteFrame',
  home_v2_icon_nav_collection: 'ui/home-v2/icons/icon_v2_nav_collection/spriteFrame',
  home_v2_ui_signpost: 'ui/home-v2/kit/ui_home_signpost_v2/spriteFrame',
  home_v2_ui_player_pill: 'ui/home-v2/kit/ui_home_player_pill_v2/spriteFrame',
  home_v2_ui_lv_circle: 'ui/home-v2/kit/ui_home_lv_circle_v2/spriteFrame',
  home_v2_ui_util_circle: 'ui/home-v2/kit/ui_home_util_circle_v2/spriteFrame',
  home_v2_ui_toast: 'ui/home-v2/kit/ui_home_toast_parchment_v2/spriteFrame',
  home_v2_ui_progress_pill: 'ui/home-v2/kit/ui_home_progress_pill_v2/spriteFrame',
  home_v2_ui_loadout_pill: 'ui/home-v2/kit/ui_home_loadout_pill_v2/spriteFrame',
  home_v2_ui_btn_mint: 'ui/home-v2/kit/ui_home_btn_mint_v2/spriteFrame',
  home_v2_ui_btn_gold: 'ui/home-v2/kit/ui_home_btn_gold_v2/spriteFrame',
  home_v2_ui_btn_coral: 'ui/home-v2/kit/ui_home_btn_coral_v2/spriteFrame',
  home_v2_ui_btn_keep: 'ui/home-v2/kit/ui_home_btn_keep_v2/spriteFrame',
  home_v2_ui_btn_keep_full: 'ui/home-v2/kit/ui_home_btn_keep_full_v2/spriteFrame',
  home_v2_ui_nav_bar: 'ui/home-v2/kit/ui_home_nav_bar_v2/spriteFrame',
  home_v2_ui_nav_active: 'ui/home-v2/kit/ui_home_nav_active_v2/spriteFrame',
  home_v2_ui_progress_track: 'ui/home-v2/kit/ui_home_progress_track_v2/spriteFrame',
  home_v2_ui_progress_fill: 'ui/home-v2/kit/ui_home_progress_fill_v2/spriteFrame',
  wh_v2_header_water: 'ui/warehouse-v2/bg/wh_v2_header_water/spriteFrame',
  wh_v2_icon_wave: 'ui/warehouse-v2/icons/wh_v2_icon_wave/spriteFrame',
  wh_v2_icon_crown: 'ui/warehouse-v2/icons/wh_v2_icon_crown/spriteFrame',
  wh_v2_icon_shield: 'ui/warehouse-v2/icons/wh_v2_icon_shield/spriteFrame',
  wh_v2_icon_lock: 'ui/warehouse-v2/icons/wh_v2_icon_lock/spriteFrame',
  wh_v2_icon_tank: 'ui/warehouse-v2/icons/wh_v2_icon_tank/spriteFrame',
  wh_v2_icon_sparkle: 'ui/warehouse-v2/icons/wh_v2_icon_sparkle/spriteFrame',
  wh_v2_panel_paper: 'ui/warehouse-v2/kit/wh_v2_panel_paper/spriteFrame',
  wh_v2_banner_recovery: 'ui/warehouse-v2/kit/wh_v2_banner_recovery/spriteFrame',
  wh_v2_banner_alert: 'ui/warehouse-v2/kit/wh_v2_banner_alert/spriteFrame',
  wh_v2_card_common: 'ui/warehouse-v2/kit/wh_v2_card_common/spriteFrame',
  wh_v2_card_uncommon: 'ui/warehouse-v2/kit/wh_v2_card_uncommon/spriteFrame',
  wh_v2_card_rare: 'ui/warehouse-v2/kit/wh_v2_card_rare/spriteFrame',
  wh_v2_card_gold: 'ui/warehouse-v2/kit/wh_v2_card_gold/spriteFrame',
  wh_v2_bottom_dock: 'ui/warehouse-v2/kit/wh_v2_bottom_dock/spriteFrame',
  wh_v2_cap_track: 'ui/warehouse-v2/kit/wh_v2_cap_track/spriteFrame',
  wh_v2_cap_fill: 'ui/warehouse-v2/kit/wh_v2_cap_fill/spriteFrame',
  wh_v2_pill_mint: 'ui/warehouse-v2/kit/wh_v2_pill_mint/spriteFrame',
  wh_v2_pill_cream: 'ui/warehouse-v2/kit/wh_v2_pill_cream/spriteFrame',
  wh_v2_pill_gold: 'ui/warehouse-v2/kit/wh_v2_pill_gold/spriteFrame',
  wh_v2_pill_coral: 'ui/warehouse-v2/kit/wh_v2_pill_coral/spriteFrame',
  wh_v2_pill_disabled: 'ui/warehouse-v2/kit/wh_v2_pill_disabled/spriteFrame',
  wh_v2_aura_variant: 'ui/warehouse-v2/kit/wh_v2_aura_variant/spriteFrame',
  gear_v2_cutaway_pond: 'ui/gear-v2/bg/gear_v2_cutaway_pond/spriteFrame',
  gear_v2_cutaway_river: 'ui/gear-v2/bg/gear_v2_cutaway_river/spriteFrame',
  gear_v2_rod_basic: 'ui/gear-v2/icons/gear_v2_rod_basic/spriteFrame',
  gear_v2_rod_plus: 'ui/gear-v2/icons/gear_v2_rod_plus/spriteFrame',
  gear_v2_line_basic: 'ui/gear-v2/icons/gear_v2_line_basic/spriteFrame',
  gear_v2_line_plus: 'ui/gear-v2/icons/gear_v2_line_plus/spriteFrame',
  gear_v2_bait_free: 'ui/gear-v2/icons/gear_v2_bait_free/spriteFrame',
  gear_v2_stage_card: 'ui/gear-v2/kit/gear_v2_stage_card/spriteFrame',
  gear_v2_row_card: 'ui/gear-v2/kit/gear_v2_row_card/spriteFrame',
  gear_v2_row_card_draft: 'ui/gear-v2/kit/gear_v2_row_card_draft/spriteFrame',
  gear_v2_icon_well: 'ui/gear-v2/kit/gear_v2_icon_well/spriteFrame',
  gear_v2_region_pin: 'ui/gear-v2/kit/gear_v2_region_pin/spriteFrame',
  gear_v2_spot_pill_active: 'ui/gear-v2/kit/gear_v2_spot_pill_active/spriteFrame',
  gear_v2_spot_pill_idle: 'ui/gear-v2/kit/gear_v2_spot_pill_idle/spriteFrame',
  gear_v2_admit_ok: 'ui/gear-v2/kit/gear_v2_admit_ok/spriteFrame',
  gear_v2_admit_fail: 'ui/gear-v2/kit/gear_v2_admit_fail/spriteFrame',
  shop_v2_awning_header: 'ui/shop-v2/bg/shop_v2_awning_header/spriteFrame',
  shop_v2_bait_worm: 'ui/shop-v2/icons/shop_v2_bait_worm/spriteFrame',
  shop_v2_bait_lure: 'ui/shop-v2/icons/shop_v2_bait_lure/spriteFrame',
  shop_v2_expand_basket: 'ui/shop-v2/icons/shop_v2_expand_basket/spriteFrame',
  shop_v2_expand_tank: 'ui/shop-v2/icons/shop_v2_expand_tank/spriteFrame',
  shop_v2_offer_card: 'ui/shop-v2/kit/shop_v2_offer_card/spriteFrame',
  shop_v2_offer_card_selected: 'ui/shop-v2/kit/shop_v2_offer_card_selected/spriteFrame',
  shop_v2_tag_mint: 'ui/shop-v2/kit/shop_v2_tag_mint/spriteFrame',
  shop_v2_tag_linen: 'ui/shop-v2/kit/shop_v2_tag_linen/spriteFrame',
  shop_v2_tag_coral: 'ui/shop-v2/kit/shop_v2_tag_coral/spriteFrame',
  shop_v2_gold_pill: 'ui/shop-v2/kit/shop_v2_gold_pill/spriteFrame',
  aq_v2_tank_fresh: 'ui/aquarium-v2/bg/aq_v2_tank_fresh/spriteFrame',
  aq_v2_tank_salt: 'ui/aquarium-v2/bg/aq_v2_tank_salt/spriteFrame',
  aq_v2_tank_special: 'ui/aquarium-v2/bg/aq_v2_tank_special/spriteFrame',
  aq_v2_tank_empty: 'ui/aquarium-v2/bg/aq_v2_tank_empty/spriteFrame',
  aq_v2_icon_water_fresh: 'ui/aquarium-v2/icons/aq_v2_icon_water_fresh/spriteFrame',
  aq_v2_icon_water_salt: 'ui/aquarium-v2/icons/aq_v2_icon_water_salt/spriteFrame',
  aq_v2_icon_water_special: 'ui/aquarium-v2/icons/aq_v2_icon_water_special/spriteFrame',
  aq_v2_bubble: 'ui/aquarium-v2/icons/aq_v2_bubble/spriteFrame',
  aq_v2_tab_active: 'ui/aquarium-v2/kit/aq_v2_tab_active/spriteFrame',
  aq_v2_tab_idle: 'ui/aquarium-v2/kit/aq_v2_tab_idle/spriteFrame',
  aq_v2_tab_dashed: 'ui/aquarium-v2/kit/aq_v2_tab_dashed/spriteFrame',
  aq_v2_fish_card: 'ui/aquarium-v2/kit/aq_v2_fish_card/spriteFrame',
  aq_v2_fish_card_sel: 'ui/aquarium-v2/kit/aq_v2_fish_card_sel/spriteFrame',
  aq_v2_pure_pill: 'ui/aquarium-v2/kit/aq_v2_pure_pill/spriteFrame',
  col_v2_enc_header: 'ui/collection-v2/bg/col_v2_enc_header/spriteFrame',
  col_v2_rec_header: 'ui/collection-v2/bg/col_v2_rec_header/spriteFrame',
  col_v2_silhouette_fish: 'ui/collection-v2/icons/col_v2_silhouette_fish/spriteFrame',
  col_v2_icon_trophy: 'ui/collection-v2/icons/col_v2_icon_trophy/spriteFrame',
  col_v2_icon_fish_mark: 'ui/collection-v2/icons/col_v2_icon_fish_mark/spriteFrame',
  col_v2_icon_scope_global: 'ui/collection-v2/icons/col_v2_icon_scope_global/spriteFrame',
  col_v2_icon_scope_species: 'ui/collection-v2/icons/col_v2_icon_scope_species/spriteFrame',
  col_v2_icon_scope_region: 'ui/collection-v2/icons/col_v2_icon_scope_region/spriteFrame',
  col_v2_icon_scope_color: 'ui/collection-v2/icons/col_v2_icon_scope_color/spriteFrame',
  col_v2_spec_card: 'ui/collection-v2/kit/col_v2_spec_card/spriteFrame',
  col_v2_spec_card_undisc: 'ui/collection-v2/kit/col_v2_spec_card_undisc/spriteFrame',
  col_v2_rec_row: 'ui/collection-v2/kit/col_v2_rec_row/spriteFrame',
  col_v2_rec_row_sel: 'ui/collection-v2/kit/col_v2_rec_row_sel/spriteFrame',
  col_v2_trophy_banner: 'ui/collection-v2/kit/col_v2_trophy_banner/spriteFrame',
  b4_report_crest: 'ui/b4/bg/b4_report_crest/spriteFrame',
  b4_postcard_frame: 'ui/b4/kit/b4_postcard_frame/spriteFrame',
  b4_pill_well: 'ui/b4/kit/b4_pill_well/spriteFrame',
  b4_pill_highlight: 'ui/b4/kit/b4_pill_highlight/spriteFrame',
  b4_card_cream: 'ui/b4/kit/b4_card_cream/spriteFrame',
  b4_card_danger: 'ui/b4/kit/b4_card_danger/spriteFrame',
  b4_dialog_frame: 'ui/b4/kit/b4_dialog_frame/spriteFrame',
  b4_icon_fish: 'ui/b4/icons/b4_icon_fish/spriteFrame',
  b4_icon_star: 'ui/b4/icons/b4_icon_star/spriteFrame',
  b4_icon_coin: 'ui/b4/icons/b4_icon_coin/spriteFrame',
  b4_icon_basket: 'ui/b4/icons/b4_icon_basket/spriteFrame',
  b4_icon_clock: 'ui/b4/icons/b4_icon_clock/spriteFrame',
  b4_icon_sparkle: 'ui/b4/icons/b4_icon_sparkle/spriteFrame',
  b4_icon_shield_ok: 'ui/b4/icons/b4_icon_shield_ok/spriteFrame',
  b4_icon_shield_warn: 'ui/b4/icons/b4_icon_shield_warn/spriteFrame',
  b4_icon_danger: 'ui/b4/icons/b4_icon_danger/spriteFrame',
  b4_icon_ad_locked: 'ui/b4/icons/b4_icon_ad_locked/spriteFrame',
  b4_icon_tips: 'ui/b4/icons/b4_icon_tips/spriteFrame',
  b4_icon_postcard: 'ui/b4/icons/b4_icon_postcard/spriteFrame',
  b4_welcome_backdrop: 'ui/b4/bg/b4_welcome_backdrop/spriteFrame',
  b4_leaf_sprig: 'ui/b4/icons/b4_leaf_sprig/spriteFrame',
  b4_inner_dotted_box: 'ui/b4/kit/b4_inner_dotted_box/spriteFrame',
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
