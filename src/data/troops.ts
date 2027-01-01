import EXTRA from './db/troops.json';
import type { CultureId, DamageType, TroopArchetype, TroopDef, WeaponKind, ZoneArmor } from './types';

/**
 * Tier table shared by every faction. Nothing in combat reads a tier directly: strength comes only
 * from these physical numbers, so a tier 1 levy really is thirty points of steel short of a champion.
 */
export const TIER_STATS = [
  { hp: 58, armor: [2, 8], skill: [8, 18], damage: 15, shield: 0, mount: 80, mountArmor: 0, wage: [0, 1], upgrade: 12 },
  { hp: 68, armor: [6, 18], skill: [20, 35], damage: 22, shield: 0, mount: 100, mountArmor: 4, wage: [1, 2], upgrade: 25 },
  { hp: 75, armor: [25, 45], skill: [45, 65], damage: 28, shield: 70, mount: 120, mountArmor: 8, wage: [3, 3], upgrade: 50 },
  { hp: 82, armor: [55, 85], skill: [70, 95], damage: 36, shield: 110, mount: 150, mountArmor: 14, wage: [5, 6], upgrade: 95 },
  { hp: 90, armor: [95, 130], skill: [100, 130], damage: 46, shield: 150, mount: 185, mountArmor: 24, wage: [8, 9], upgrade: 160 },
  { hp: 98, armor: [140, 185], skill: [135, 175], damage: 58, shield: 190, mount: 220, mountArmor: 36, wage: [12, 13], upgrade: 260 },
  { hp: 108, armor: [170, 210], skill: [200, 260], damage: 72, shield: 230, mount: 260, mountArmor: 50, wage: [17, 19], upgrade: 0 },
] as const;

/** Share of the armour rating carried by each part of the body; heavier kits also cover the limbs. */
export function spreadArmor(total: number): ZoneArmor {
  const cover = Math.min(1, total / 160);
  const body = 0.44 - cover * 0.12;
  const head = 0.24 + cover * 0.02;
  const arms = 0.14 + cover * 0.06;
  const r = (v: number): number => Math.round(v * 10) / 10;
  return { head: r(total * head), body: r(total * body), arms: r(total * arms), legs: r(total * (1 - body - head - arms)) };
}

interface ArchStats {
  /** 0..1 position inside the tier's armour range. */
  armor: number;
  skill: number;
  damage: number;
  type: DamageType;
  shield: boolean;
  mounted: boolean;
  ammo: number;
  speed: number;
  reach: number;
  role: TroopDef['role'];
}

const ARCH: Record<TroopArchetype, ArchStats> = {
  recruit: { armor: 0.5, skill: 0.4, damage: 1, type: 'cut', shield: false, mounted: false, ammo: 0, speed: 92, reach: 1.9, role: 'infantry' },
  footman: { armor: 0.55, skill: 0.5, damage: 1, type: 'cut', shield: true, mounted: false, ammo: 0, speed: 94, reach: 1.9, role: 'infantry' },
  marksman: { armor: 0.15, skill: 0.5, damage: 0.92, type: 'pierce', shield: false, mounted: false, ammo: 20, speed: 90, reach: 1.8, role: 'archer' },
  shield: { armor: 0.7, skill: 0.55, damage: 1, type: 'cut', shield: true, mounted: false, ammo: 0, speed: 96, reach: 1.9, role: 'infantry' },
  shock: { armor: 0.55, skill: 0.65, damage: 1.34, type: 'cut', shield: false, mounted: false, ammo: 0, speed: 78, reach: 2.6, role: 'infantry' },
  archer: { armor: 0.15, skill: 0.75, damage: 0.94, type: 'pierce', shield: false, mounted: false, ammo: 24, speed: 88, reach: 1.8, role: 'archer' },
  crossbow: { armor: 0.35, skill: 0.55, damage: 1.3, type: 'pierce', shield: true, mounted: false, ammo: 16, speed: 52, reach: 1.8, role: 'archer' },
  skirmisher: { armor: 0.2, skill: 0.65, damage: 1.25, type: 'pierce', shield: true, mounted: false, ammo: 5, speed: 84, reach: 1.9, role: 'archer' },
  cavalry: { armor: 0.65, skill: 0.6, damage: 1.06, type: 'pierce', shield: true, mounted: true, ammo: 0, speed: 86, reach: 3, role: 'cavalry' },
  horse_archer: { armor: 0.25, skill: 0.7, damage: 0.86, type: 'pierce', shield: false, mounted: true, ammo: 26, speed: 92, reach: 1.9, role: 'horse_archer' },
  mariner: { armor: 0.45, skill: 0.6, damage: 1.06, type: 'cut', shield: true, mounted: false, ammo: 0, speed: 95, reach: 1.9, role: 'infantry' },
  noble_foot: { armor: 0.75, skill: 0.7, damage: 1.36, type: 'cut', shield: true, mounted: false, ammo: 0, speed: 82, reach: 2.5, role: 'infantry' },
  noble_archer: { armor: 0.1, skill: 0.95, damage: 1.02, type: 'pierce', shield: false, mounted: false, ammo: 30, speed: 94, reach: 1.9, role: 'archer' },
};

type Bi = readonly [en: string, id: string];
type LineId = 'shield' | 'shock' | 'archer' | 'crossbow' | 'skirmisher' | 'cavalry' | 'horse_archer' | 'mariner';

interface CultureTroops {
  recruit: Bi;
  footman: Bi;
  marksman: Bi;
  /** Rank words for tier 4 and tier 5 of common lines. */
  ranks: [Bi, Bi];
  lines: Partial<Record<LineId, Bi>>;
  noble: { arch: TroopArchetype; names: [Bi, Bi, Bi, Bi, Bi] };
  helmets: [TroopDef['helmetStyle'], TroopDef['helmetStyle'], TroopDef['helmetStyle'], TroopDef['helmetStyle'], TroopDef['helmetStyle'], TroopDef['helmetStyle']];
  arms: Partial<Record<TroopArchetype, [WeaponKind, Bi]>>;
}

const ROSTER: Record<CultureId, CultureTroops> = {
  aurelia: {
    recruit: ['Valtaran Levy', 'Wajib Militer Valtara'], footman: ['Forum Guard', 'Penjaga Forum'], marksman: ['Road Bowman', 'Pemanah Jalan Raya'],
    ranks: [['Veteran', 'Veteran'], ['Palatine', 'Istana']],
    lines: { shield: ['Sun Shieldman', 'Perisai Surya'], shock: ['Menavlion Bearer', 'Pembawa Menavlion'], archer: ['Cohort Archer', 'Pemanah Kohort'], crossbow: ['Cohort Arbalester', 'Pemanah Silang Kohort'], cavalry: ['Relay Lancer', 'Penombak Berkuda Pos'], skirmisher: ['Frontier Javelineer', 'Pelempar Lembing Perbatasan'], mariner: ['Dromon Marine', 'Marinir Dromon'] },
    noble: { arch: 'cavalry', names: [['Senate Page', 'Pemuda Senat'], ['Villa Rider', 'Penunggang Vila'], ['Gilded Rider', 'Penunggang Emas'], ['Sunclad Lancer', 'Penombak Berzirah Surya'], ['Twin-Sun Champion', 'Jawara Surya Kembar']] },
    helmets: ['none', 'conical', 'nasal', 'nasal', 'spangen', 'winged'],
    arms: { footman: ['sword_1h', ['Short Spathion', 'Spathion Pendek']], shield: ['sword_1h', ['Spathion', 'Spathion']], shock: ['polearm_2h', ['Menavlion', 'Menavlion']] },
  },
  brevand: {
    recruit: ['Valley Peasant', 'Petani Lembah'], footman: ['Timber Militia', 'Milisi Kayu'], marksman: ['Village Crossbowman', 'Pemanah Silang Desa'],
    ranks: [['Sworn', 'Tersumpah'], ['Iron', 'Besi']],
    lines: { shield: ['Keep Sergeant', 'Sersan Benteng'], shock: ['Voulge Sergeant', 'Sersan Voulge'], crossbow: ['Oak Arbalester', 'Pemanah Silang Ek'], archer: ['Hedge Bowman', 'Pemanah Pagar'], cavalry: ['Mounted Sergeant', 'Sersan Berkuda'], skirmisher: ['Valley Darter', 'Pelempar Lembing Lembah'], mariner: ['Roundship Boarder', 'Penyerbu Kapal Bundar'] },
    noble: { arch: 'cavalry', names: [['Squire', 'Abdi Ksatria'], ['Household Rider', 'Penunggang Keluarga'], ['Heraldic Knight', 'Ksatria Heraldik'], ['Oath Knight', 'Ksatria Sumpah'], ['Iron-Oak Paladin', 'Paladin Ek Besi']] },
    helmets: ['none', 'nasal', 'nasal', 'spangen', 'great', 'great'],
    arms: { recruit: ['spear', ['Ash Spear', 'Tombak Kayu Abu']], marksman: ['crossbow', ['Light Crossbow', 'Busur Silang Ringan']], shock: ['polearm_2h', ['Voulge', 'Voulge']], shield: ['axe_1h', ['Sergeant Axe', 'Kapak Sersan']] },
  },
  qazari: {
    recruit: ['Dune Volunteer', 'Sukarelawan Gurun'], footman: ['Bazaar Watchman', 'Penjaga Pasar'], marksman: ['Oasis Slinger-Bow', 'Pemanah Oasis'],
    ranks: [['Seasoned', 'Berpengalaman'], ['Gilded', 'Berlapis Emas']],
    lines: { shield: ['Amber Shieldman', 'Perisai Ambar'], shock: ['Palace Glaiveman', 'Pemegang Glaive Istana'], archer: ['Sand Archer', 'Pemanah Pasir'], skirmisher: ['Dune Skirmisher', 'Pelempar Lembing Gurun'], cavalry: ['Oasis Outrider', 'Pengintai Berkuda Oasis'], horse_archer: ['Mirage Rider', 'Pemanah Berkuda Fatamorgana'], mariner: ['Ghurab Marine', 'Marinir Ghurab'] },
    noble: { arch: 'cavalry', names: [['Emir\'s Ward', 'Asuhan Emir'], ['Silk Rider', 'Penunggang Sutra'], ['Amber Lancer', 'Penombak Ambar'], ['Faris of the Sands', 'Faris Padang Pasir'], ['Sultan\'s Sunblade', 'Pedang Surya Sultan']] },
    helmets: ['none', 'turban', 'turban', 'turban', 'turban', 'turban'],
    arms: { recruit: ['sword_1h', ['Curved Knife', 'Pisau Lengkung']], footman: ['sword_1h', ['Scimitar', 'Skimitar']], shield: ['sword_1h', ['Broad Scimitar', 'Skimitar Lebar']], shock: ['polearm_2h', ['Palace Glaive', 'Glaive Istana']] },
  },
  gaeloc: {
    recruit: ['Highland Youth', 'Pemuda Dataran Tinggi'], footman: ['Clan Spearman', 'Tombak Klan'], marksman: ['Glen Hunter', 'Pemburu Lembah'],
    ranks: [['Oathbound', 'Terikat Sumpah'], ['Mist-Sworn', 'Sumpah Kabut']],
    lines: { shield: ['Hearth Warden', 'Penjaga Perapian'], shock: ['Falx Reaver', 'Penebas Falx'], archer: ['Pine Longbowman', 'Pemanah Panjang Pinus'], skirmisher: ['Crag Javelineer', 'Pelempar Lembing Tebing'], cavalry: ['Moor Scout', 'Pengintai Padang Rawa'], mariner: ['Birlinn Oarsman', 'Pendayung Birlinn'] },
    noble: { arch: 'noble_archer', names: [['Chieftain\'s Kin', 'Kerabat Kepala Klan'], ['Yew Apprentice', 'Murid Busur Yew'], ['Yew Archer', 'Pemanah Yew'], ['Stag Warden', 'Penjaga Rusa'], ['Warden of the Mist', 'Penjaga Kabut Agung']] },
    helmets: ['none', 'hood', 'hood', 'hood', 'conical', 'hood'],
    arms: { recruit: ['axe_1h', ['Billhook', 'Sabit Kebun']], footman: ['spear', ['Clan Spear', 'Tombak Klan']], shock: ['sword_2h', ['Highland Falx', 'Falx Dataran Tinggi']], shield: ['sword_1h', ['Clan Sword', 'Pedang Klan']] },
  },
  volgrad: {
    recruit: ['River Woodsman', 'Penebang Tepi Sungai'], footman: ['Palisade Axeman', 'Kapak Palisade'], marksman: ['Birch Bowman', 'Pemanah Birch'],
    ranks: [['Hardened', 'Tangguh'], ['Winter', 'Musim Dingin']],
    lines: { shield: ['Frost Shieldman', 'Perisai Embun Beku'], shock: ['Bardiche Breaker', 'Penghancur Bardiche'], archer: ['Snow Hunter', 'Pemburu Salju'], skirmisher: ['Ice Javelineer', 'Pelempar Lembing Es'], cavalry: ['Boyar Rider', 'Penunggang Boyar'], mariner: ['River Raider', 'Perompak Sungai'] },
    noble: { arch: 'noble_foot', names: [['Boyar\'s Son', 'Putra Boyar'], ['Hall Guard', 'Penjaga Balairung'], ['White-Timber Guard', 'Penjaga Kayu Putih'], ['Ice Druzhina', 'Druzhina Es'], ['Unbroken Champion', 'Jawara Tak Terpatahkan']] },
    helmets: ['none', 'conical', 'nasal', 'spangen', 'spangen', 'spangen'],
    arms: { recruit: ['axe_1h', ['Hatchet', 'Kapak Kecil']], footman: ['axe_1h', ['Broad Axe', 'Kapak Lebar']], shield: ['axe_1h', ['War Axe', 'Kapak Perang']], shock: ['axe_2h', ['Bardiche', 'Bardiche']], mariner: ['axe_1h', ['River Axe', 'Kapak Sungai']], noble_foot: ['axe_2h', ['Great Bardiche', 'Bardiche Agung']] },
  },
  khorgan: {
    recruit: ['Steppe Herder', 'Penggembala Stepa'], footman: ['Camp Guard', 'Penjaga Perkemahan'], marksman: ['Pasture Archer', 'Pemanah Padang'],
    ranks: [['Blooded', 'Teruji'], ['Sky', 'Langit']],
    lines: { shield: ['Wagon Shieldman', 'Perisai Kereta'], shock: ['Glaive Runner', 'Pelari Glaive'], archer: ['Recurve Archer', 'Pemanah Rekurva'], skirmisher: ['Plains Javelineer', 'Pelempar Lembing Dataran'], cavalry: ['Horizon Lancer', 'Penombak Cakrawala'], horse_archer: ['Wind Archer', 'Pemanah Berkuda Angin'] },
    noble: { arch: 'horse_archer', names: [['Noyan\'s Youth', 'Pemuda Noyan'], ['Wolf Rider', 'Penunggang Serigala'], ['Banner Rider', 'Penunggang Panji'], ['Tumen Guard', 'Pengawal Tumen'], ['Horizon Champion', 'Jawara Cakrawala']] },
    helmets: ['none', 'conical', 'conical', 'spangen', 'spangen', 'winged'],
    arms: { recruit: ['spear', ['Herding Spear', 'Tombak Gembala']], footman: ['sword_1h', ['Steppe Saber', 'Pedang Stepa']], shield: ['sword_1h', ['Steppe Saber', 'Pedang Stepa']], shock: ['polearm_2h', ['Steppe Glaive', 'Glaive Stepa']] },
  },
  skarheim: {
    recruit: ['Fjord Thrall-Free', 'Orang Bebas Fjord'], footman: ['Oar Hand', 'Pendayung Fjord'], marksman: ['Seal Hunter', 'Pemburu Anjing Laut'],
    ranks: [['Storm', 'Badai'], ['Raven', 'Gagak']],
    lines: { shield: ['Shore Shieldman', 'Perisai Pantai'], shock: ['Dane-Axe Reaver', 'Penjarah Kapak Panjang'], archer: ['Skerry Archer', 'Pemanah Karang'], skirmisher: ['Axe Thrower', 'Pelempar Kapak'], cavalry: ['Coast Rider', 'Penunggang Pesisir'], mariner: ['Drakkar Raider', 'Penyerbu Drakkar'] },
    noble: { arch: 'noble_foot', names: [['Jarl\'s Hearthling', 'Anak Perapian Jarl'], ['Longhall Guard', 'Penjaga Balai Panjang'], ['Shield-Sworn', 'Sumpah Perisai'], ['Raven Huskarl', 'Huskarl Gagak'], ['Tide Champion', 'Jawara Pasang']] },
    helmets: ['none', 'conical', 'nasal', 'spangen', 'spangen', 'spangen'],
    arms: { recruit: ['axe_1h', ['Hand Axe', 'Kapak Tangan']], footman: ['axe_1h', ['Hand Axe', 'Kapak Tangan']], shield: ['axe_1h', ['Bearded Axe', 'Kapak Janggut']], shock: ['axe_2h', ['Dane Axe', 'Kapak Dane']], skirmisher: ['throwing_axe', ['Throwing Axes', 'Kapak Lempar']], mariner: ['axe_1h', ['Boarding Axe', 'Kapak Serbu']], noble_foot: ['axe_2h', ['Raven Great Axe', 'Kapak Agung Gagak']] },
  },
};

const DEFAULT_ARMS: Record<TroopArchetype, [WeaponKind, Bi]> = {
  recruit: ['sword_1h', ['Notched Sword', 'Pedang Sumbing']], footman: ['sword_1h', ['Militia Sword', 'Pedang Milisi']], marksman: ['bow', ['Hunting Bow', 'Busur Berburu']],
  shield: ['sword_1h', ['Arming Sword', 'Pedang Tempur']], shock: ['axe_2h', ['Great Axe', 'Kapak Besar']], archer: ['bow', ['War Bow', 'Busur Perang']],
  crossbow: ['crossbow', ['Arbalest', 'Arbalest']], skirmisher: ['javelin', ['Javelins', 'Lembing']], cavalry: ['lance', ['Lance', 'Tombak Kavaleri']],
  horse_archer: ['bow', ['Composite Bow', 'Busur Komposit']], mariner: ['sword_1h', ['Boarding Sword', 'Pedang Serbu']], noble_foot: ['axe_2h', ['Great Axe', 'Kapak Besar']],
  noble_archer: ['bow', ['Yew Longbow', 'Busur Panjang Yew']],
};

/** English and Indonesian names, merged into the translation table. */
export const TROOP_NAMES: Record<string, Bi> = {};
export const TROOP_WEAPON_NAMES: Record<string, Bi> = {};
export const TROOPS: Record<string, TroopDef> = {};

const lerp = (r: readonly [number, number] | readonly number[], t: number): number => r[0] + (r[1] - r[0]) * t;

function make(id: string, culture: CultureId, tier: number, archetype: TroopArchetype, branch: TroopDef['branch'], name: Bi, upgradeTo: string[], helmet: TroopDef['helmetStyle'], arms?: [WeaponKind, Bi], tweak: Partial<TroopDef> = {}): TroopDef {
  const t = TIER_STATS[tier];
  const a = ARCH[archetype];
  const [kind, weapon] = arms ?? ROSTER[culture].arms[archetype] ?? DEFAULT_ARMS[archetype];
  const armor = Math.round(lerp(t.armor, a.armor));
  const skill = Math.round(lerp(t.skill, a.skill));
  const second = Math.round(skill * 0.7);
  const ranged = a.ammo > 0;
  const damageType: DamageType = kind.startsWith('mace') ? 'blunt' : kind === 'spear' || kind === 'lance' ? 'pierce' : ranged && kind !== 'throwing_axe' ? 'pierce' : a.type === 'pierce' && !ranged ? 'pierce' : 'cut';
  const damage = Math.round(t.damage * a.damage * (damageType === 'blunt' ? 0.8 : 1));
  const oneHand = !['axe_2h', 'sword_2h', 'polearm_2h', 'mace_2h'].includes(kind);
  // Two-handed nobles sling the shield on their back: it guards against arrows from behind only
  const shieldHp = a.shield ? t.shield : 0;
  const def: TroopDef = {
    id, name: name[0], culture, tier, branch, archetype, role: a.role,
    isMariner: archetype === 'mariner' || culture === 'skarheim', requiresHorse: a.mounted,
    hp: t.hp, armor, zones: spreadArmor(armor), skill,
    mountHp: a.mounted ? t.mount : 0, mountArmor: a.mounted ? t.mountArmor : 0,
    weaponSpeed: a.speed, reach: a.reach, ammo: a.ammo, meleeDamage: ranged ? Math.round(t.damage * 0.78) : damage,
    weaponName: weapon[0], weaponKind: kind, damage, damageType, hasShield: a.shield && shieldHp > 0, shieldHp,
    mounted: a.mounted, speed: a.mounted ? 7.9 - tier * 0.08 : 4.9 - armor * 0.0035 + skill * 0.0012,
    wage: archetype === 'recruit' ? 1 : Math.round(lerp(t.wage, a.mounted || branch === 'noble' ? 1 : 0.4)),
    upgradeCost: upgradeTo.length ? t.upgrade * (a.mounted ? 1.3 : 1) : 0, upgradeTo, helmetStyle: helmet,
    skills: {
      riding: a.mounted ? skill : Math.round(skill * 0.3), athletics: a.mounted ? second : skill,
      bow: kind === 'bow' ? skill : Math.round(skill * 0.25), crossbow: kind === 'crossbow' ? skill : Math.round(skill * 0.25), throwing: a.role === 'archer' && archetype === 'skirmisher' ? skill : Math.round(skill * 0.35),
      oneHanded: oneHand && !ranged && kind !== 'lance' && kind !== 'spear' ? skill : second, twoHanded: ['axe_2h', 'sword_2h', 'mace_2h'].includes(kind) ? skill : Math.round(skill * 0.5), polearm: ['polearm_2h', 'lance', 'spear'].includes(kind) ? skill : Math.round(skill * 0.6),
    },
    ...tweak,
  };
  TROOPS[id] = def;
  TROOP_NAMES[id] = name;
  TROOP_WEAPON_NAMES[id] = weapon;
  return def;
}

(Object.keys(ROSTER) as CultureId[]).forEach((c) => {
  const r = ROSTER[c];
  const foot: LineId[] = ['shield', 'shock', 'cavalry', 'mariner'];
  const shot: LineId[] = ['archer', 'crossbow', 'skirmisher', 'horse_archer'];
  const have = (l: LineId[]): LineId[] => l.filter((x) => r.lines[x]);
  make(`${c}_t1`, c, 1, 'recruit', 'common', r.recruit, [`${c}_t2_foot`, `${c}_t2_shot`], r.helmets[0]);
  make(`${c}_t2_foot`, c, 2, 'footman', 'common', r.footman, have(foot).map((l) => `${c}_t3_${l}`), r.helmets[1]);
  make(`${c}_t2_shot`, c, 2, 'marksman', 'common', r.marksman, have(shot).map((l) => `${c}_t3_${l}`), r.helmets[1]);
  [...have(foot), ...have(shot)].forEach((l) => {
    const stem = r.lines[l]!;
    [3, 4, 5].forEach((tier) => {
      const rank = tier > 3 ? r.ranks[tier - 4] : null;
      const name: Bi = rank ? [`${rank[0]} ${stem[0]}`, `${stem[1]} ${rank[1]}`] : stem;
      make(`${c}_t${tier}_${l}`, c, tier, l, l === 'mariner' ? 'mariner' : 'common', name, tier < 5 ? [`${c}_t${tier + 1}_${l}`] : [], l === 'mariner' && tier < 5 ? 'conical' : r.helmets[tier - 1]);
    });
  });
  r.noble.names.forEach((name, i) => make(`${c}_n${i + 2}`, c, i + 2, r.noble.arch, 'noble', name, i < 4 ? [`${c}_n${i + 3}`] : [], r.helmets[i + 1]));
});

const bandit = (id: string, c: CultureId, tier: number, arch: TroopArchetype, name: Bi, helmet: TroopDef['helmetStyle'], arms: [WeaponKind, Bi], tweak: Partial<TroopDef> = {}): void => {
  const def = make(id, c, tier, arch, 'bandit', name, tier === 1 ? [`${c}_t2_foot`] : [], helmet, arms, tweak);
  def.wage = tier;
};
bandit('bandit_looter', 'aurelia', 1, 'recruit', ['Arsantara Looter', 'Penjarah Arsantara'], 'none', ['mace_1h', ['Iron Club', 'Pentungan Besi']], { hp: 65, armor: 8, zones: spreadArmor(8) });
bandit('bandit_mountain', 'brevand', 2, 'footman', ['Red-Hill Raider', 'Perampok Bukit Merah'], 'nasal', ['axe_1h', ['Notched Axe', 'Kapak Sumbing']]);
bandit('bandit_forest', 'gaeloc', 2, 'marksman', ['Mist Poacher', 'Pemburu Gelap Kabut'], 'hood', ['bow', ['Hunting Bow', 'Busur Berburu']]);
bandit('bandit_desert', 'qazari', 2, 'cavalry', ['Caravan Highwayman', 'Begal Karavan'], 'turban', ['sword_1h', ['Rusty Saber', 'Pedang Karatan']]);
bandit('bandit_steppe', 'khorgan', 2, 'horse_archer', ['Shadow Rider', 'Penunggang Bayangan'], 'conical', ['bow', ['Steppe Shortbow', 'Busur Pendek Stepa']]);
bandit('bandit_deserter', 'aurelia', 3, 'shield', ['Broken-Banner Deserter', 'Desertir Panji Patah'], 'nasal', ['sword_1h', ['Worn Spathion', 'Spathion Usang']]);
bandit('bandit_corsair', 'qazari', 3, 'mariner', ['Sahran Bay Corsair', 'Korsair Teluk Sahran'], 'turban', ['sword_1h', ['Corsair Scimitar', 'Skimitar Korsair']]);
bandit('bandit_sea', 'skarheim', 3, 'mariner', ['Northern Sea-Hound', 'Anjing Laut Utara'], 'spangen', ['axe_1h', ['Salt-Worn Axe', 'Kapak Asin']]);

/** Villagers, militia, minor clans, seasoned outlaws and hired swords come from the generated roster. */
interface ExtraRow { id: string; culture: string; tier: number; arch: string; branch: string; name: string[]; up: string[]; helmet: string; arms: [string, string[]]; clan?: string }
(EXTRA as unknown as ExtraRow[]).forEach((x) => {
  const def = make(x.id, x.culture as CultureId, x.tier, x.arch as TroopArchetype, x.branch as TroopDef['branch'], [x.name[0], x.name[1]], x.up, x.helmet as TroopDef['helmetStyle'], [x.arms[0] as WeaponKind, [x.arms[1][0], x.arms[1][1]]]);
  if (x.clan) def.clan = x.clan;
  if (x.branch === 'mercenary') def.wage = Math.round(def.wage * 1.5);
  if (x.branch === 'minor') def.wage = Math.round(def.wage * 1.2);
  if (x.branch === 'villager') def.wage = 0;
});
// A looter may still be taught the drill of the line, but can now also rise among his own
['looter', 'mountain', 'forest', 'desert', 'steppe', 'deserter', 'corsair', 'sea'].forEach((b) => { const d = TROOPS[`bandit_${b}`]; d.upgradeTo = [...d.upgradeTo, `bandit_${b}_2`]; d.upgradeCost = TIER_STATS[d.tier].upgrade; });
export const MERCENARIES = Object.values(TROOPS).filter((t) => t.branch === 'mercenary');
/** Units a realm's own towns and villages raise. */
export const isRegular = (t: TroopDef): boolean => t.branch === 'common' || t.branch === 'noble' || t.branch === 'mariner';

/** Troop ids used by version 1 saves. */
export const LEGACY_TROOPS: Record<string, string> = {
  aurelia_t1_rec: 'aurelia_t1', aurelia_t2_inf: 'aurelia_t2_foot', aurelia_t2_arc: 'aurelia_t2_shot', aurelia_t3_legion: 'aurelia_t3_shield', aurelia_t3_scout: 'aurelia_t3_cavalry',
  aurelia_t4_vet: 'aurelia_t4_shield', aurelia_t4_xbow: 'aurelia_t4_crossbow', aurelia_t5_palatine: 'aurelia_t5_shock', aurelia_n4_cata: 'aurelia_n6', aurelia_m_dromon: 'aurelia_t3_mariner',
  brevand_t1_rec: 'brevand_t1', brevand_t3_xbow: 'brevand_t3_crossbow', brevand_t4_foot: 'brevand_t4_shock', brevand_n5_knight: 'brevand_n6',
  qazari_t1_rec: 'qazari_t1', qazari_t3_skirm: 'qazari_t3_skirmisher', qazari_t3_cav: 'qazari_t3_cavalry', qazari_t4_lancer: 'qazari_n5',
  gaeloc_t1_rec: 'gaeloc_t1', gaeloc_t3_bow: 'gaeloc_n4', gaeloc_t3_falx: 'gaeloc_t4_shock', gaeloc_n6_fian: 'gaeloc_n6',
  volgrad_t1_rec: 'volgrad_t1', volgrad_t3_hunter: 'volgrad_t3_archer', volgrad_t4_wall: 'volgrad_n5', volgrad_m_raider: 'volgrad_t3_mariner',
  khorgan_t1_rec: 'khorgan_t1', khorgan_t4_harc: 'khorgan_t4_horse_archer', khorgan_n6_guard: 'khorgan_n6',
  skarheim_t1_rec: 'skarheim_t1', skarheim_t3_reaver: 'skarheim_t3_mariner', skarheim_t4_huscarl: 'skarheim_n5',
};

/** What a village or town of this culture offers: levies always, better men by standing. */
export const levyOf = (c: CultureId): string => `${c}_t1`;
export const nobleRootOf = (c: CultureId): string => `${c}_n2`;
