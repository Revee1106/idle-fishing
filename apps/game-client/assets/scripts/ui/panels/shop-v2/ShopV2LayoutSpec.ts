/**
 * FE-UI-002 B2 Shop V2 Pure Layout Spec & Helpers (Cocos-free).
 *
 * Strictly maps public `OfferView`, `EquipmentView`, and `inventory()` projections
 * to approved UI-001 `03-shop-bait-gear.png` visual descriptors without inventing
 * prices, discounts, stock limits, or new trade mechanics.
 */
import type { EquipmentView, OfferView } from '@idle-fishing/contracts';
import { localizeKey } from '../../GameTheme';
import type { HealingArtKey } from '../ui-kit/HealingArtLoader';

export type ShopCategory = 'ALL' | 'BAIT' | 'GEAR';

export const SHOP_V2_LAYOUT = {
  panelWidth: 700,
  panelHeight: 910,
  awningWidth: 680,
  awningHeight: 146,
  offerCardWidth: 676,
  offerCardHeight: 96,
  cardsPerPage: 4,
  iconWellSize: 64,
  iconSize: 54,
} as const;

export const NEXT_WAREHOUSE_TIER: Readonly<Record<string, string>> = {
  'warehouse.0': 'warehouse.1',
  'warehouse.1': 'warehouse.2',
};

export const NEXT_SLOT_TIER: Readonly<Record<string, string>> = {
  'slot.0': 'slot.1',
  'slot.1': 'slot.2',
};

export function resolveNextWarehouseTier(warehouseTierId: string): string | null {
  return NEXT_WAREHOUSE_TIER[warehouseTierId] ?? null;
}

export function resolveNextSlotTier(tankCount: number, knownSlotTierId: string | null): string | null {
  if (knownSlotTierId) {
    return NEXT_SLOT_TIER[knownSlotTierId] ?? null;
  }
  return tankCount >= 2 ? 'slot.2' : 'slot.1';
}

export function filterShopOffers(
  offers: readonly OfferView[],
  catalog: readonly EquipmentView[],
  category: ShopCategory
): OfferView[] {
  if (category === 'ALL') return [...offers];
  return offers.filter((o) => {
    const eq = catalog.find((e) => e.id === o.item.id && e.kind === o.item.kind);
    const isConsumableBait = o.item.kind === 'BAIT' && eq?.baitKind !== 'REUSABLE';
    return category === 'BAIT' ? isConsumableBait : !isConsumableBait;
  });
}

export function resolveShopItemArtKey(
  item: OfferView['item'],
  eq: EquipmentView | undefined
): HealingArtKey {
  const lower = item.id.toLowerCase();
  if (item.kind === 'ROD') {
    return lower.includes('basic') ? 'gear_v2_rod_basic' : 'gear_v2_rod_plus';
  }
  if (item.kind === 'LINE') {
    return lower.includes('basic') ? 'gear_v2_line_basic' : 'gear_v2_line_plus';
  }
  if (eq?.baitKind === 'REUSABLE' || lower.includes('reusable') || lower.includes('lure')) {
    return 'shop_v2_bait_lure';
  }
  if (eq?.baitKind === 'FREE' || lower.includes('free')) {
    return 'gear_v2_bait_free';
  }
  return 'shop_v2_bait_worm';
}

export function isOfferConsumableBait(
  offer: OfferView,
  eq: EquipmentView | undefined
): boolean {
  return offer.item.kind === 'BAIT' && eq?.baitKind !== 'REUSABLE' && eq?.baitKind !== 'FREE';
}

export interface ShopOfferDescriptor {
  readonly iconKey: HealingArtKey;
  readonly title: string;
  readonly spec: string;
  readonly tagText: string;
  readonly tagTone: 'MINT' | 'LINEN' | 'CORAL';
  readonly priceText: string;
  readonly isConsumableBait: boolean;
  readonly canBuyOne: boolean;
  readonly canBuyFive: boolean;
}

export function describeShopOffer(
  offer: OfferView,
  eq: EquipmentView | undefined,
  baitStock: Readonly<Record<string, string>>
): ShopOfferDescriptor {
  const rawName = localizeKey(eq?.nameKey ?? `name.${offer.item.id}`);
  const title = rawName === `name.${offer.item.id}` ? localizeKey(offer.item.id) : rawName;
  const iconKey = resolveShopItemArtKey(offer.item, eq);

  if (offer.item.kind === 'BAIT') {
    if (eq?.baitKind === 'REUSABLE') {
      const tagText = offer.owned
        ? '✓ 已拥有'
        : !offer.eligible
          ? '尚未解锁'
          : !offer.canAfford
            ? '金币不足'
            : '永久拟饵';
      const tagTone: ShopOfferDescriptor['tagTone'] = offer.owned
        ? 'MINT'
        : !offer.eligible || !offer.canAfford
          ? 'CORAL'
          : 'LINEN';
      return {
        iconKey,
        title,
        spec: `永久拟饵 · 诱鱼效果 ${eq.attraction ?? 1}x`,
        tagText,
        tagTone,
        priceText: offer.owned ? '已在装备库' : `${offer.price} 金`,
        isConsumableBait: false,
        canBuyOne: !offer.owned,
        canBuyFive: false,
      };
    }

    const stockStr = baitStock[offer.item.id] ?? eq?.stock ?? '0';
    const stockNum = Number(stockStr);
    const attrText = eq?.attraction ? `诱鱼 ${eq.attraction}x` : '消耗型鱼饵';
    return {
      iconKey,
      title,
      spec: `消耗型鱼饵 · ${attrText}`,
      tagText: `当前持有：${stockStr} 个`,
      tagTone: stockNum > 0 ? 'MINT' : 'LINEN',
      priceText: `${offer.price} 金/个`,
      isConsumableBait: true,
      canBuyOne: true,
      canBuyFive: true,
    };
  }

  if (offer.item.kind === 'ROD') {
    const tagText = offer.owned
      ? '✓ 已拥有'
      : !offer.eligible
        ? '尚未解锁'
        : !offer.canAfford
          ? '金币不足'
          : '可购买';
    const tagTone: ShopOfferDescriptor['tagTone'] = offer.owned
      ? 'MINT'
      : !offer.eligible || !offer.canAfford
        ? 'CORAL'
        : 'LINEN';
    const spec = eq
      ? `抛投 ${eq.maxCastM ?? '-'}m · 水深 ${eq.maxDepthM ?? '-'}m · ${eq.capacityN ?? '-'}N`
      : '钓竿装备';
    return {
      iconKey,
      title,
      spec,
      tagText,
      tagTone,
      priceText: offer.owned ? '已在装备库' : `${offer.price} 金`,
      isConsumableBait: false,
      canBuyOne: !offer.owned,
      canBuyFive: false,
    };
  }

  const tagText = offer.owned
    ? '✓ 已拥有'
    : !offer.eligible
      ? '尚未解锁'
      : !offer.canAfford
        ? '金币不足'
        : '可购买';
  const tagTone: ShopOfferDescriptor['tagTone'] = offer.owned
    ? 'MINT'
    : !offer.eligible || !offer.canAfford
      ? 'CORAL'
      : 'LINEN';
  const spec = eq ? `线长 ${eq.lengthM ?? '-'}m · 承重 ${eq.capacityN ?? '-'}N` : '鱼线装备';
  return {
    iconKey,
    title,
    spec,
    tagText,
    tagTone,
    priceText: offer.owned ? '已在装备库' : `${offer.price} 金`,
    isConsumableBait: false,
    canBuyOne: !offer.owned,
    canBuyFive: false,
  };
}
