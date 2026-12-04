/**
 * FE-002 Replaceable Code-First Theme Tokens & Dev Display Key Mapping.
 *
 * Visual layout, color tokens, and labels are intentionally isolated here so future
 * art/font/localization packages can replace them cleanly without touching business wiring.
 */
import { Color } from 'cc';

export const GAME_THEME = {
  bg: new Color(14, 24, 38, 255),
  headerBg: new Color(20, 35, 54, 255),
  cardBg: new Color(26, 44, 66, 255),
  cardAltBg: new Color(34, 56, 82, 255),
  navBg: new Color(16, 28, 44, 255),
  navBtn: new Color(40, 62, 88, 255),
  navBtnActive: new Color(24, 134, 196, 255),
  primaryBtn: new Color(24, 134, 196, 255),
  successBtn: new Color(26, 138, 102, 255),
  warnBtn: new Color(192, 118, 28, 255),
  dangerBtn: new Color(182, 54, 62, 255),
  neutralBtn: new Color(68, 88, 112, 255),
  disabledBtn: new Color(54, 66, 80, 255),
  accentText: new Color(76, 201, 252, 255),
  primaryText: new Color(241, 245, 249, 255),
  mutedText: new Color(156, 174, 196, 255),
  successText: new Color(64, 220, 160, 255),
  warnText: new Color(252, 200, 56, 255),
  dangerText: new Color(252, 118, 118, 255),
  progressTrack: new Color(20, 32, 48, 255),
  progressFill: new Color(56, 189, 248, 255),
} as const;

const DEV_KEY_LABELS: Readonly<Record<string, string>> = {
  'name.rod.basic': '基础竹竿',
  'name.rod.plus': '进阶碳素竿',
  'name.rod.special': '秘境特制竿',
  'name.line.basic': '基础尼龙线',
  'name.line.plus': '高强编织线',
  'name.bait.free': '免费通用饵',
  'name.bait.consumable': '精制红虫饵',
  'name.bait.reusable': '金属亮片拟饵',
  'name.region.pond': '静水鱼塘',
  'name.region.river': '清溪河湾',
  'name.region.secret': '幽渊秘境',
  'name.species.carp': '池塘鲤鱼',
  'name.species.perch': '深水鲈鱼',
  'name.species.abyss': '渊影奇鱼',
  'name.species.hidden': '幻鳞秘鱼',
  'hint.carp.pond': '常见于静水浅滩，昼夜皆可垂钓',
  'hint.perch.deep': '栖息于较深水域，需要更长鱼线与深水竿',
  'hint.abyss.unknown': '传闻栖息于未知特殊水域',
  'name.achievement.catch1': '初尝鱼获（捕获 1 条）',
  'name.achievement.catch5': '熟能生巧（捕获 5 条）',
  'name.achievement.complex': '进阶钓手（复合条件）',
  'name.achievement.hidden': '隐藏大师成就',
  'log.discovery.secret': '发现隐秘深渊水域线索',
  'position.pond.shore': '鱼塘岸边（近/浅）',
  'position.pond.deep': '鱼塘深区（远/深）',
  'position.river.bank': '河湾浅滩（近/浅）',
  'position.secret.abyss': '秘境深渊',
  'tank.basic': '基础淡水缸',
  'tank.premium': '豪华淡水缸',
  'tank.salt': '海水观赏缸',
  'tank.deep': '深渊特殊缸',
  'warehouse.0': '初始鱼护（8格）',
  'warehouse.1': '扩充鱼箱（25格）',
  'warehouse.2': '大型冷库（60格）',
  'slot.0': '初始缸位（1槽）',
  'slot.1': '扩展缸位（2槽）',
  'slot.2': '展厅缸位（3槽）',
  normal: '普通体色',
  gold: '金色异色',
};

export function localizeKey(key: string): string {
  return DEV_KEY_LABELS[key] ?? key;
}
