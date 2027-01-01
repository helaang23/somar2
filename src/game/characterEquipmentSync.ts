import { CULTURES } from '../data/cultures';
import { formKey, helmStyle } from '../data/forms';
import { rankForms } from '../data/styleGuides';
import { ITEMS } from '../data/items';
import type { EquipSlot, HeroCharacter, ItemDef, LoadoutType, NpcHero, TroopDef, WeaponKind } from '../data/types';
import { CULTURE_PROFILES, weighted } from '../data/cultureProfiles';
import { appearanceOf, faceFromSeed, rng } from '../three/faceDna';
import type { BodyLook, GearLook, HorseSpec } from './CharacterGeometry';
import type { SoldierOptions } from './CharacterRigManager';
import { TWO_HANDED_KINDS, type ItemLookup } from './combatMath';

const WEAPONS: EquipSlot[] = ['weapon0', 'weapon1', 'weapon2', 'weapon3'];

/** Which helmet mesh a head piece uses. */
export function helmetOf(it?: ItemDef): NonNullable<TroopDef['helmetStyle']> {
  if (!it) return 'none';
  return helmStyle(formKey(it), it.armorMaterial === 'cloth' ? 'cap' : 'nasal') ?? 'none';
}
export function bodyOf(it?: ItemDef): BodyLook {
  if (!it) return 'tunic';
  if (it.armorMaterial === 'plate') return it.quality === 'legendary' ? 'gilded' : 'plate';
  if (it.armorMaterial === 'lamellar' || it.armorMaterial === 'scale') return 'lamellar';
  if (it.armorMaterial === 'mail') return 'mail';
  if (it.armorMaterial === 'leather') return 'leather';
  return (it.armor ?? 0) >= 12 ? 'gambeson' : 'tunic';
}
export const capeOf = (it?: ItemDef): GearLook['cape'] => (!it ? 'none' : it.armorMaterial === 'mail' ? 'mail' : it.armorMaterial === 'lamellar' || it.armorMaterial === 'plate' ? 'pauldrons' : 'wool');
export const handsOf = (it?: ItemDef): GearLook['hands'] => (!it ? 'bare' : it.armorMaterial === 'plate' ? 'plate' : it.armorMaterial === 'cloth' ? 'wraps' : 'leather');
export const legsOf = (it?: ItemDef): GearLook['legs'] => (!it ? 'bare' : it.armorMaterial === 'plate' || it.armorMaterial === 'mail' ? 'greaves' : (it.armor ?? 0) >= 6 ? 'boots' : 'shoes');
export const BREEDS: Record<string, HorseSpec['breed']> = { mount_mule: 'mule', mount_rouncy: 'rouncy', mount_steppe: 'steppe', mount_destrier: 'destrier' };

export interface LookOptions {
  loadout?: LoadoutType;
  /** Weapon slot in hand; null shows everything sheathed. */
  drawn?: number | null;
  onFoot?: boolean;
  portrait?: boolean;
  colors?: { cloth: string; trim: string };
}

/**
 * The one place that turns equipment into a body. Every scene (inventory stage, character screen,
 * dialogue, map, arena, field and siege) builds the hero from this, so they can never disagree.
 */
export function heroLook(hero: HeroCharacter, find: ItemLookup = (id) => ITEMS[id], o: LookOptions = {}): SoldierOptions {
  const kit = hero.loadouts[o.loadout ?? hero.activeLoadout];
  const at = (s: EquipSlot): ItemDef | undefined => (kit[s] ? find(kit[s]!) : undefined);
  const carried = WEAPONS.map(at);
  const arms = carried.map((it, i) => ({ it, i })).filter((x) => x.it && x.it.category !== 'shield');
  const shieldItem = carried.find((it) => it?.category === 'shield');
  const drawn = o.drawn === null ? undefined : (arms.find((x) => x.i === (o.drawn ?? -1)) ?? arms[0]);
  const kind: WeaponKind = drawn?.it?.weaponKind ?? 'sword_1h';
  const bothHands = TWO_HANDED_KINDS.includes(kind);
  const mount = o.onFoot ? undefined : at('mount');
  const harness = at('harness');
  const body = at('body');
  const slung = arms.filter((x) => x !== drawn).map((x) => x.it!).filter((i) => !['stones', 'sling', 'throwing_knife'].includes(i.weaponKind!));
  const key = (it?: ItemDef): string | undefined => (it ? formKey(it) : undefined);
  return {
    culture: hero.culture,
    clothColor: o.colors?.cloth, secondaryColor: o.colors?.trim,
    helmetStyle: helmetOf(at('head')),
    weaponKind: kind, unarmed: !drawn, hasShield: !!drawn && !!shieldItem && !bothHands,
    mounted: !!mount, breed: mount ? BREEDS[mount.id] ?? 'rouncy' : undefined,
    tack: harness ? (harness.armorMaterial === 'leather' ? 'saddle' : 'barding') : 'none',
    armorTier: Math.max(1, body?.tier ?? 1),
    face: hero.appearance.dna, detailedPortrait: o.portrait,
    look: {
      body: bodyOf(body), cape: capeOf(at('cape')), hands: handsOf(at('hands')), legs: legsOf(at('legs')),
      shieldOnBack: !!shieldItem && (!drawn || bothHands),
      slung: slung.map((x) => x.weaponKind!),
    },
    forms: { arm: key(drawn?.it), shield: key(shieldItem), helm: key(at('head')), body: key(body), cape: key(at('cape')), hands: key(at('hands')), legs: key(at('legs')), mount: key(mount), bard: key(harness), slung: slung.map(key) },
  };
}

/** Changes whenever anything visible changes, so scenes know when to rebuild the rig. */
export const lookKey = (o: SoldierOptions): string => JSON.stringify(o);

/** What the people of a realm wear on their heads and backs when no one is fighting. */
export function civilDress(h: Pick<NpcHero, 'seed' | 'culture' | 'gender' | 'age'>): { helmetStyle: NonNullable<TroopDef['helmetStyle']>; body: BodyLook } {
  const r = rng(h.seed ^ 0x2f6b);
  const p = CULTURE_PROFILES[h.culture].hairAndBeardStyles;
  return { helmetStyle: h.age < 13 ? 'none' : weighted(p.headwear[h.gender], r()), body: r() < p.longRobes ? 'robe' : 'tunic' };
}

/** A noble, companion or merchant, dressed for their rank and culture. */
export function npcLook(h: Pick<NpcHero, 'seed' | 'culture' | 'gender' | 'age' | 'role'>, colors?: { cloth: string; trim: string }): SoldierOptions {
  const face = faceFromSeed(h.seed, h.culture, h.gender, h.age);
  const dress = civilDress(h);
  // Lords and ladies show their faces at court
  const plain = !['ruler', 'lord', 'lady'].includes(h.role);
  const rank = h.role === 'ruler' ? 'gilded' : h.role === 'lord' ? 'lamellar' : h.role === 'companion' ? 'leather' : h.role === 'bandit' ? 'gambeson' : dress.body;
  const pal = CULTURES[h.culture].palette;
  // Those who rule wear what their own realm's finest smiths make
  const fine = h.role === 'ruler' || h.role === 'lord' ? rankForms(h.culture, h.role === 'ruler' ? 6 : 5) : undefined;
  return {
    culture: h.culture, face, unarmed: true, helmetStyle: h.role === 'bandit' && h.seed % 2 ? 'cap' : plain ? dress.helmetStyle : 'none', armorTier: 3,
    clothColor: colors?.cloth ?? pal.clothTint, secondaryColor: colors?.trim ?? pal.secondary,
    look: { body: rank as BodyLook, cape: h.role === 'ruler' ? 'pauldrons' : h.role === 'lord' ? 'fur' : h.role === 'companion' ? 'wool' : 'none', hands: 'leather', legs: 'boots', slung: h.role === 'companion' || h.role === 'lord' ? ['sword_1h'] : [] },
    forms: fine && { body: fine.body, hands: fine.hands, legs: fine.legs },
  };
}
export { appearanceOf };
