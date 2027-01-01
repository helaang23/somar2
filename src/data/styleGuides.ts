import { WEAPON_FORMS, formKey, gradeOf, type Metal, type WeaponForm } from './forms';
import { ITEMS } from './items';
import type { CultureId, ItemDef, TroopDef, WeaponKind } from './types';

type Pair = readonly [en: string, id: string];
/** The visual language of one realm: what its smiths, weavers and breeders make, and what they never make. */
export interface CultureStyleGuide {
  id: CultureId;
  materials: { armour: Metal; trim: Metal; leather: number; wood: number; cloth: number };
  /** Main, second, metal accent and shade, as in the realm's dress and heraldry. */
  palette: readonly [string, string, string, string];
  motif: Pair;
  weapons: Pair; shields: Pair; armour: Pair; mounts: Pair;
  /** Form used for each kind of weapon when a man carries no named item. */
  arms: Partial<Record<WeaponKind, string>>;
  shield: string; helm: string; mount: string; bard: string;
}

export const CULTURE_STYLE_GUIDES: Record<CultureId, CultureStyleGuide> = {
  aurelia: {
    id: 'aurelia', materials: { armour: 'bronze', trim: 'brass', leather: 0x7a5236, wood: 0x6b4a30, cloth: 0xb9a57c }, palette: ['#55305F', '#E8DCC0', '#C9983A', '#4A1F1D'], motif: ['Sun rays, laurel and meander bands', 'Sinar surya, daun salam, dan pita meander'],
    weapons: ['Long spathion, leaf-pointed gladius, waisted pugio, ribbed bronze mace, broad menavlion, needle pilum', 'Spathion panjang, gladius berujung daun, pugio berpinggang, gada perunggu berusuk, menavlion lebar, pilum berujung jarum'],
    shields: ['Tall oval scutum with a sun face and long boss; flat round parma', 'Skutum oval tinggi bermuka surya dengan boss memanjang; parma bundar datar'],
    armour: ['Ridge helms with cheek guards and horsehair crests; segmented plate, bronze lamellar, muscled cuirass over leather strips', 'Helm berusuk dengan pelindung pipi dan jambul surai; pelat ruas, lamelar perunggu, kirana berotot di atas juntai kulit'],
    mounts: ['Tall chestnut couriers and pale cataphract chargers in bronze lames', 'Kuda kurir cokelat tinggi dan kuda katafrak pucat berzirah ruas perunggu'],
    arms: { sword_1h: 'spathion', sword_2h: 'tribune_greatsword', sword_bastard: 'tribune_greatsword', dagger: 'pugio', mace_1h: 'legion_mace', spear: 'contus', polearm_2h: 'menavlion', lance: 'contus', crossbow: 'arbalest', javelin: 'pilum' }, shield: 'scutum', helm: 'ridge_helm', mount: 'courier', bard: 'segmented',
  },
  brevand: {
    id: 'brevand', materials: { armour: 'steel', trim: 'steel', leather: 0x4a3526, wood: 0x4a3526, cloth: 0xb5a684 }, palette: ['#7F2B29', '#E8DCC0', '#2A3F72', '#2E2A28'], motif: ['Heraldry: chevrons, quarters and halves', 'Heraldik: chevron, bidang empat, dan bidang dua warna'],
    weapons: ['Cruciform arming swords with wheel pommels, flanged mace, broad sergeant axe, voulge, painted lance with pennon, heavy arbalest', 'Pedang salib berpommel roda, gada bersirip, kapak sersan lebar, voulge, tombak kuda bercat dengan panji, arbalest berat'],
    shields: ['Heater with chevron; standing pavise for crossbowmen', 'Heater bermotif chevron; pavise tegak untuk pemanah silang'],
    armour: ['Flat great helm, sugarloaf and bascinet with aventail; long mail under a heraldic surcoat, coat of plates, round spaulders', 'Helm agung datar, sugarloaf, dan bascinet beraventail; rantai panjang di bawah surcoat heraldik, mantel pelat, pelindung bahu bundar'],
    mounts: ['Heavy black destriers with feathered hooves under quartered caparisons', 'Destrier hitam besar berkaki berbulu di bawah kain kuda bidang empat'],
    arms: { sword_1h: 'arming_sword', sword_2h: 'greatsword', sword_bastard: 'broadsword', mace_1h: 'flanged_mace', axe_1h: 'sergeant_axe', polearm_2h: 'voulge', lance: 'banner_lance', crossbow: 'heavy_arbalest' }, shield: 'heater', helm: 'brevand_nasal', mount: 'courser', bard: 'caparison',
  },
  qazari: {
    id: 'qazari', materials: { armour: 'bright', trim: 'brass', leather: 0x6a4a30, wood: 0x3c2a1e, cloth: 0xc9b48a }, palette: ['#C9983A', '#F2EAD8', '#2A3F72', '#7A3322'], motif: ['Concentric rings, stripes and eight-point stars in brick, indigo and dull gold', 'Cincin konsentris, garis, dan bintang delapan dalam merah bata, indigo, dan emas kusam'],
    weapons: ['Curved saif and scimitar with hooked pommels, hooked jambiya, reed lance with a triangular pennon, light jarid, short recurved composite bow, brass star mace', 'Saif dan skimitar melengkung berpommel paruh, jambiya bengkok, tombak buluh berpanji segitiga, jarid ringan, busur komposit pendek recurve, gada bintang kuningan'],
    shields: ['Domed round shields of bronze with four bosses, or wound cane with a cone boss and tassels', 'Perisai bundar cembung dari perunggu berboss empat, atau rotan lilit berboss kerucut dan berumbai'],
    armour: ['Onion and spired helms wound with cloth over a mail aventail; brass lamellar and mirror plates over long striped coats, curled boots', 'Helm bawang dan runcing berlilit kain dengan aventail rantai; lamelar kuningan dan pelat cermin di atas jubah panjang bergaris, bot berujung lengkung'],
    mounts: ['Slender arch-necked desert horses with high tails, riding, war and pack dromedaries; quilted and scaled harness with tassels', 'Kuda gurun ramping berleher lengkung dan ekor tinggi, unta tunggang, unta perang, dan unta beban; harness berlapis dan bersisik dengan rumbai'],
    arms: { sword_1h: 'saif', sword_bastard: 'saif', sword_2h: 'saif', dagger: 'jambiya', mace_1h: 'star_mace', mace_2h: 'palace_maul', spear: 'reed_lance', polearm_2h: 'desert_glaive', lance: 'reed_lance', bow: 'desert_bow', javelin: 'jarid' }, shield: 'bronze_round', helm: 'turban_helm', mount: 'desert_barb', bard: 'tasselled',
  },
  gaeloc: {
    id: 'gaeloc', materials: { armour: 'bronze', trim: 'bronze', leather: 0x5f4027, wood: 0x7a5432, cloth: 0x8c7a58 }, palette: ['#4F6030', '#6B4528', '#B0763A', '#26382B'], motif: ['Spirals, knotwork and checked plaid', 'Spiral, simpul anyam, dan kain kotak klan'],
    weapons: ['Leaf swords with ring pommels, forward-curved falx and rhomphaia, crescent clan axe, broad boar spear, tall yew longbow', 'Pedang daun berpommel cincin, falx dan rhomphaia melengkung ke depan, kapak klan sabit, tombak babi lebar, busur yew tinggi'],
    shields: ['Small hide targe with a tooled spiral and cone boss', 'Targe kulit kecil berukir spiral dengan boss kerucut'],
    armour: ['Bronze caps, antlered and wolfskin headgear; tooled leather, short scale and studded coats with a plaid over the shoulder', 'Topi perunggu, tutup kepala bertanduk rusa dan kulit serigala; kulit ukir, sisik pendek, dan mantel paku dengan kain klan di bahu'],
    mounts: ['Shaggy hill ponies and dappled moor horses in hide and fur', 'Kuda poni bukit berbulu lebat dan kuda padang rawa totol berpelindung kulit dan bulu'],
    arms: { sword_1h: 'leaf_sword', sword_2h: 'falx', sword_bastard: 'rhomphaia', dagger: 'mist_dagger', axe_1h: 'clan_axe', axe_2h: 'clan_axe', spear: 'boar_spear', bow: 'yew_longbow', javelin: 'crag_javelin' }, shield: 'targe', helm: 'bronze_cap', mount: 'hill_pony', bard: 'hide',
  },
  volgrad: {
    id: 'volgrad', materials: { armour: 'dark', trim: 'gilt', leather: 0x4a3828, wood: 0x6a5236, cloth: 0x6b6256 }, palette: ['#54738F', '#C9CDD0', '#A3402F', '#2A2A30'], motif: ['Birch bands, crosses and fur edging', 'Pita birch, silang, dan tepian bulu'],
    weapons: ['Tall bardiche, bearded skeggox, lobed river sword, winged bear spear, bear hammer, birch-backed bow', 'Bardiche tinggi, skeggox berjanggut, pedang sungai berpommel cuping, tombak beruang bersayap, palu beruang, busur berpunggung birch'],
    shields: ['Long kite with a cross; planked river round', 'Kite panjang bersilang; perisai bundar papan sungai'],
    armour: ['Spired helms with goggles and mail; knee-long mail, dark lamellar, coats trimmed in fur', 'Helm menara dengan pelindung mata dan rantai; rantai selutut, lamelar gelap, mantel bertepi bulu'],
    mounts: ['Thick-coated taiga horses and dark druzhina chargers in black scale', 'Kuda taiga berbulu tebal dan kuda druzhina gelap bersisik hitam'],
    arms: { sword_1h: 'river_sword', sword_bastard: 'river_sword', sword_2h: 'river_sword', axe_1h: 'skeggox', axe_2h: 'bardiche', mace_1h: 'bear_mace', spear: 'bear_spear', polearm_2h: 'bardiche', lance: 'boyar_lance', bow: 'taiga_bow', javelin: 'taiga_javelin' }, shield: 'tall_kite', helm: 'spangenhelm', mount: 'taiga_horse', bard: 'scale_barding',
  },
  khorgan: {
    id: 'khorgan', materials: { armour: 'dark', trim: 'brass', leather: 0x5a3a24, wood: 0x7a2f22, cloth: 0x8a6a44 }, palette: ['#3B7470', '#D9BE8A', '#B5622C', '#7A2018'], motif: ['Red lacquer, cloud borders and horsehair', 'Pernis merah, tepian awan, dan surai kuda'],
    weapons: ['Light sabre, ball mace with a tuft, long lancer pike, steppe glaive, short bow with strong recurved ears', 'Sabre ringan, gada bulat berumbai, tombak penunggang panjang, glaive stepa, busur pendek dengan ujung recurve kuat'],
    shields: ['Small domed hide shield with a painted ring and rope rim', 'Perisai kulit cembung kecil bercincin cat dengan tepi tali'],
    armour: ['Conical helms with horsetails and lamellar neck guards; lacquered and steel lamellar over long sashed coats, fur-brimmed hats', 'Helm kerucut berjurai ekor kuda dengan pelindung leher lamelar; lamelar pernis dan baja di atas mantel panjang bersabuk kain, topi bertepi bulu'],
    mounts: ['Short, tough steppe horses with standing manes; lacquered lames', 'Kuda stepa pendek dan tangguh bersurai tegak; zirah ruas berpernis'],
    arms: { sword_1h: 'sabre', sword_bastard: 'sabre', sword_2h: 'sabre', mace_1h: 'round_mace', spear: 'lancer_pike', polearm_2h: 'steppe_glaive', lance: 'horseman_lance', bow: 'steppe_bow' }, shield: 'steppe_round', helm: 'steppe_conical', mount: 'steppe', bard: 'steppe_lamellar',
  },
  skarheim: {
    id: 'skarheim', materials: { armour: 'steel', trim: 'silver', leather: 0x4e5358, wood: 0x6a5236, cloth: 0x5a6a74 }, palette: ['#2F4F6F', '#A9B0B8', '#A3402F', '#23282C'], motif: ['Swirling limbs, boars and ravens in silver', 'Lengan berpusar, babi hutan, dan gagak dalam perak'],
    weapons: ['Bearded axe, long dane axe, broad fjord sword with a lobed pommel, seax, winged spear, thrown skegg axes', 'Kapak berjanggut, kapak dane panjang, pedang fjord lebar berpommel cuping, seax, tombak bersayap, kapak lempar skegg'],
    shields: ['Wide flat linden rounds with leather rims, quartered or swirling', 'Perisai bundar linden lebar bertepi kulit, bidang empat atau berpusar'],
    armour: ['Spectacle helms, some with a boar crest; mail with crossed straps, seal leather, bear and wool mantles', 'Helm kacamata, sebagian berjambul babi hutan; rantai bertali silang, kulit anjing laut, mantel beruang dan wol'],
    mounts: ['Stocky dun fjord horses with clipped manes and dappled greys', 'Kuda fjord kekar kecokelatan bersurai pangkas dan kuda kelabu totol'],
    arms: { sword_1h: 'fjord_sword', sword_bastard: 'fjord_sword', sword_2h: 'fjord_sword', dagger: 'seax', axe_1h: 'bearded_axe', axe_2h: 'dane_axe', spear: 'winged_spear', polearm_2h: 'winged_spear', lance: 'winged_spear', throwing_axe: 'throwing_axe' }, shield: 'linden', helm: 'spectacle', mount: 'fjord', bard: 'northern',
  },
};

/** Shapes any smith may make where the realm has none of its own. */
const PLAIN: Partial<Record<WeaponKind, string>> = { sword_1h: 'shortsword', sword_bastard: 'bastard_sword', sword_2h: 'bastard_sword', dagger: 'knife', mace_1h: 'flanged', mace_2h: 'war_hammer', axe_1h: 'hatchet', axe_2h: 'great_axe', spear: 'war_spear', polearm_2h: 'war_spear', lance: 'lance', bow: 'hunting_bow', crossbow: 'light_crossbow', sling: 'sling', javelin: 'javelin', throwing_axe: 'throwing_axe', throwing_knife: 'throwing_knife', stones: 'stones' };
export const armOf = (c: CultureId, kind: WeaponKind, tier: number): string => `${CULTURE_STYLE_GUIDES[c].arms[kind] ?? PLAIN[kind] ?? 'shortsword'}.${gradeOf(tier)}`;
export const plainArm = (kind: WeaponKind): WeaponForm | undefined => WEAPON_FORMS[PLAIN[kind] ?? ''];

export type KitSlot = 'weapon' | 'shield' | 'head' | 'body' | 'cape' | 'hands' | 'legs' | 'mount' | 'harness';
export interface TroopKit { items: Partial<Record<KitSlot, ItemDef>>; /** Slots for which the realm has no piece of its own yet. */ borrowed: KitSlot[] }
/** Sellswords and brigands take what they find. */
export const crossesRealms = (d: Pick<TroopDef, 'branch'>): boolean => d.branch === 'mercenary' || d.branch === 'bandit';

const shelf = new Map<string, ItemDef[]>();
const stock = (slot: KitSlot, kind?: WeaponKind): ItemDef[] => {
  const key = `${slot}|${kind ?? ''}`;
  let l = shelf.get(key);
  if (!l) { l = Object.values(ITEMS).filter((i) => i.category === slot && (slot !== 'weapon' || i.weaponKind === kind)); shelf.set(key, l); }
  return l;
};
const hash = (s: string): number => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };
const kits = new Map<string, TroopKit>();
/** What a soldier wears and carries: real pieces from his own realm's smiths, of his own rank. */
export function troopKit(d: TroopDef): TroopKit {
  let k = kits.get(d.id);
  if (k) return k;
  k = { items: {}, borrowed: [] };
  const tier = Math.min(6, Math.max(1, d.tier));
  const take = (slot: KitSlot, kind?: WeaponKind, fits: (i: ItemDef) => boolean = () => true): void => {
    const all = stock(slot, kind).filter(fits);
    const own = all.filter((i) => i.culture === d.culture);
    const free = crossesRealms(d) ? all : own;
    // A rank never wears finery above it; the nearest lesser piece serves where a tier is missing
    const near = (l: ItemDef[]): ItemDef[] => { const gap = Math.min(...l.map((i) => Math.abs(i.tier - tier) + (i.tier > tier ? 2 : 0))); return l.filter((i) => Math.abs(i.tier - tier) + (i.tier > tier ? 2 : 0) === gap); };
    let pool = near(free);
    if (!pool.length) { pool = near(all.filter((i) => !i.culture)); k!.borrowed.push(slot); }
    if (pool.length) k!.items[slot] = pool[hash(`${d.id}|${slot}`) % pool.length];
  };
  take('weapon', d.weaponKind);
  if (d.hasShield) take('shield');
  if (d.helmetStyle !== 'none') take('head', undefined, (i) => (tier >= 3 ? i.armorMaterial !== 'cloth' : true));
  take('body', undefined, (i) => (tier >= 3 ? i.armorMaterial !== 'cloth' && (d.role !== 'archer' && d.role !== 'horse_archer' || i.armorMaterial !== 'plate') : true));
  // Metal on hands and shins comes with rank
  const humble = (i: ItemDef): boolean => tier >= 3 || i.armorMaterial === 'cloth' || i.armorMaterial === 'leather' || !i.armorMaterial;
  if (tier >= 2) take('hands', undefined, humble);
  take('legs', undefined, humble);
  if (tier >= 3) take('cape');
  if (d.mounted) { take('mount', undefined, (i) => i.mountClass !== 'pack'); if (tier >= 3) take('harness'); }
  kits.set(d.id, k);
  return k;
}

/** Shapes worn and carried, slot by slot, as short keys the mesh cache can hold. */
export interface FormSet { arm?: string; shield?: string; helm?: string; body?: string; cape?: string; hands?: string; legs?: string; mount?: string; bard?: string; slung?: (string | undefined)[] }
const ranks = new Map<string, FormSet>();
/** What a man of this realm and rank usually wears, for figures no troop entry stands behind: guards, lords, brigands. */
export function rankForms(culture: CultureId, tier: number): FormSet {
  const key = `${culture}|${tier}`;
  let f = ranks.get(key);
  if (!f) {
    const at = Math.min(6, Math.max(1, tier));
    const best = (slot: KitSlot): string | undefined => {
      const l = stock(slot).filter((i) => i.culture === culture && i.tier <= at && (at < 3 || i.armorMaterial !== 'cloth')).sort((a, b) => b.tier - a.tier || (b.armor ?? 0) - (a.armor ?? 0) || a.id.localeCompare(b.id));
      return l[0] ? formKey(l[0]) : undefined;
    };
    f = { helm: best('head'), body: best('body'), cape: at >= 3 ? best('cape') : undefined, hands: at >= 2 ? best('hands') : undefined, legs: best('legs') };
    ranks.set(key, f);
  }
  return f;
}
const sets = new Map<string, FormSet>();
export function troopForms(d: TroopDef): FormSet {
  let s = sets.get(d.id);
  if (!s) {
    const { items: i, borrowed } = troopKit(d);
    const key = (x?: ItemDef): string | undefined => (x ? formKey(x) : undefined);
    // Where no local piece exists yet, the shape still follows the realm's own style
    const arm = borrowed.includes('weapon') ? armOf(d.culture, d.weaponKind, d.tier) : key(i.weapon);
    s = { arm, shield: key(i.shield), helm: key(i.head), body: key(i.body), cape: key(i.cape), hands: key(i.hands), legs: key(i.legs), mount: key(i.mount), bard: key(i.harness) };
    sets.set(d.id, s);
  }
  return s;
}
