import type {
  BanditFactionDef,
  CultureDef,
  CultureId,
  KingdomDef,
  MinorClanDef,
  TroopDef,
} from './types';
import { TROOPS, isRegular } from './troops';

export const LORE_SUMMARY = {
  title: 'The Broken Road of Arsantara',
  subtitle: 'Retaknya Jalan Arsantara',
  body: 'Once every road of Arsantara was paved by Valtara and led back to it. The empire grew old, the roads broke, and six peoples learned to stand alone: the knights of Aurelmont, the caravans of Sahrani, the archers of Brennoc, the riders of Orghun, the jarls of Hravnir, and Valtara itself, which has not forgotten what it was.',
};

export const CULTURES: Record<CultureId, CultureDef> = {
  aurelia: {
    id: 'aurelia',
    name: 'Valtara',
    subtitle: 'Empire of the Paved Roads',
    description:
      'Disciplined legions, domed citadels, and maritime dromons carrying the memory of an empire that once held all Arsantara.',
    surnamePrefix: ['Ost', 'Val', 'Peth', 'Vor', 'Luc', 'Aul', 'Mar'],
    surnameSuffix: ['ia', 'ra', 'en', 'us', 'on', 'is'],
    maleNames: ['Marcello', 'Lucan', 'Octar', 'Varro', 'Casian', 'Drusel', 'Aurelio', 'Silvan'],
    femaleNames: ['Livena', 'Octara', 'Silvia', 'Valtara', 'Casia', 'Drusena', 'Marcia', 'Valera'],
    rulingTitle: { male: 'Kaisar', female: 'Kaisarina' },
    nobleTitle: { male: 'Archon', female: 'Archoness' },
    militaryTitle: 'Imperator-Marshal',
    exonyms: {
      aurelia: 'Valtarans',
      brevand: 'Frankish Lords',
      qazari: 'Dune Princes',
      gaeloc: 'Moor Clans',
      volgrad: 'Frost Varangs',
      khorgan: 'Steppe Riders',
      skarheim: 'North Corsairs',
    },
    shipName: 'Dromon Valtaris',
    shipType: 'dromon',
    signatureWeapons: ['Spathion', 'Menavlion Arsantara'],
    feats: [
      { label: 'Siege Works & Building +15%', positive: true, key: 'siege_work', value: 0.15 },
      { label: 'Garrison Wage -20%', positive: true, key: 'garrison_wage', value: -0.2 },
      { label: 'Army Influence Gain +25%', positive: true, key: 'army_influence', value: 0.25 },
      { label: 'Village Growth -20%', positive: false, key: 'village_growth', value: -0.2 },
    ],
    palette: { primary: '#55305F', secondary: '#E8DCC0', accent: '#C9983A', clothTint: '#55305F' },
    hasMariner: true,
  },
  brevand: {
    id: 'brevand',
    name: 'Aurelmont',
    subtitle: 'Kingdom of Oath & Stone',
    description:
      'Chivalric heavy cavalry, tall stone castles, and disciplined arbalests forged along the fertile south-western vale.',
    surnamePrefix: ['de ', 'du ', 'd\''],
    surnameSuffix: ['Meroc', 'Valmont', 'Croix', 'Brant', 'Sorel', 'Alden', 'Verr'],
    maleNames: ['Alaric', 'Guiscard', 'Raoul', 'Thibaut', 'Roland', 'Hugues', 'Aymeric', 'Gautier'],
    femaleNames: ['Isabeau', 'Aveline', 'Mathilde', 'Clarisse', 'Eloise', 'Beatrix', 'Rosamund', 'Yolande'],
    rulingTitle: { male: 'King', female: 'Queen' },
    nobleTitle: { male: 'Baron', female: 'Baroness' },
    militaryTitle: 'Banner-Knight',
    exonyms: {
      aurelia: 'Old Imperials',
      brevand: 'Aurelmonters',
      qazari: 'Southern Emirs',
      gaeloc: 'Woodlanders',
      volgrad: 'Boyar Folk',
      khorgan: 'Horse Lords',
      skarheim: 'Sea Wolves',
    },
    shipName: 'Bastion Roundship',
    shipType: 'roundship',
    signatureWeapons: ['Aurelmont Broadsword', 'Heavy Arbalest'],
    feats: [
      { label: 'Mercenary Income +15%', positive: true, key: 'merc_income', value: 0.15 },
      { label: 'Troop Experience +10%', positive: true, key: 'troop_xp', value: 0.1 },
      { label: 'Battle Renown +5%', positive: true, key: 'battle_renown', value: 0.05 },
      { label: 'Lord Army Influence Cost +20%', positive: false, key: 'army_cost', value: 0.2 },
    ],
    palette: { primary: '#7F2B29', secondary: '#E8DCC0', accent: '#2A3F72', clothTint: '#7F2B29' },
    hasMariner: true,
  },
  qazari: {
    id: 'qazari',
    name: 'Sahrani',
    subtitle: 'Emirate of the Wells',
    description:
      'Swift desert skirmishers, curved blades, gilded spice harbors, and sweeping lateen-rigged war galleys.',
    surnamePrefix: ['Banu-', 'Al-', 'Ibn-'],
    surnameSuffix: ['Hulyan', 'Sahran', 'Zahir', 'Mansur', 'Rashed', 'Tariq', 'Samir'],
    maleNames: ['Zafar', 'Harun', 'Idris', 'Salim', 'Tariq', 'Nadir', 'Qasim', 'Rashad'],
    femaleNames: ['Layla', 'Zahra', 'Amira', 'Nadira', 'Samira', 'Yasmin', 'Safiya', 'Farida'],
    rulingTitle: { male: 'Emir', female: 'Emirah' },
    nobleTitle: { male: 'Shaykh', female: 'Shaykhah' },
    militaryTitle: 'Amir-Al-Jund',
    exonyms: {
      aurelia: 'Western Rum',
      brevand: 'Iron Franks',
      qazari: 'Sons of Sahran',
      gaeloc: 'Pine Archers',
      volgrad: 'Snow Kings',
      khorgan: 'Eastern Winds',
      skarheim: 'Red Sails',
    },
    shipName: 'Ghurab Al-Sahran',
    shipType: 'ghurab',
    signatureWeapons: ['Sahrani Scimitar', 'Desert Javelins'],
    feats: [
      { label: 'Caravan Cost -30%', positive: true, key: 'caravan_cost', value: -0.3 },
      { label: 'Trade Penalty -10%', positive: true, key: 'trade_penalty', value: -0.1 },
      { label: 'Desert Speed Penalty 0%', positive: true, key: 'desert_speed', value: 0 },
      { label: 'Troop Wage +5%', positive: false, key: 'troop_wage', value: 0.05 },
    ],
    palette: { primary: '#C9983A', secondary: '#F2EAD8', accent: '#2A3F72', clothTint: '#C9983A' },
    hasMariner: true,
  },
  gaeloc: {
    id: 'gaeloc',
    name: 'Brennoc',
    subtitle: 'Clans of the Deep Wood',
    description:
      'Peerless foot longbowmen and curved falx champions who vanish into towering cedar and pine forests.',
    surnamePrefix: ['fen-', 'mac-', 'ap-'],
    surnameSuffix: ['Dorn', 'Cairn', 'Rowan', 'Lann', 'Brenn', 'Vane', 'Gael'],
    maleNames: ['Brennan', 'Fael', 'Cormag', 'Dugan', 'Ewan', 'Lorcan', 'Morrag', 'Niall'],
    femaleNames: ['Aine', 'Brigha', 'Caitrin', 'Deirdra', 'Eithne', 'Fiona', 'Maeva', 'Niamh'],
    rulingTitle: { male: 'High Chief', female: 'High Chief' },
    nobleTitle: { male: 'Chieftain', female: 'Lady-Chief' },
    militaryTitle: 'Warden-Champion',
    exonyms: {
      aurelia: 'Stone Builders',
      brevand: 'Lowland Riders',
      qazari: 'Sun Merchants',
      gaeloc: 'Highlanders',
      volgrad: 'Shield Folk',
      khorgan: 'Plain Striders',
      skarheim: 'Oar Men',
    },
    shipName: 'Birlinn Brennoc',
    shipType: 'birlinn',
    signatureWeapons: ['Brennoc Yew Longbow', 'Highland Falx'],
    feats: [
      { label: 'Forest Speed Penalty -50%', positive: true, key: 'forest_speed', value: -0.5 },
      { label: 'Forest Sight +15%', positive: true, key: 'forest_sight', value: 0.15 },
      { label: 'Daily Militia +1', positive: true, key: 'daily_militia', value: 1 },
      { label: 'Settlement Build Rate -10%', positive: false, key: 'build_rate', value: -0.1 },
    ],
    palette: { primary: '#4F6030', secondary: '#6B4528', accent: '#B0763A', clothTint: '#4F6030' },
    hasMariner: true,
  },
  volgrad: {
    id: 'volgrad',
    name: 'Jernhand',
    subtitle: 'Inland Clans of Hravnir',
    description:
      'Stalwart shield-walls, heavy bardiches, and snow-hardened boyars governing vast grain plains and frozen rivers.',
    surnamePrefix: ['Vol', 'Mor', 'Kov', 'Bel', 'Dan', 'Yar', 'Ost'],
    surnameSuffix: ['kovich', 'novich', 'sky', 'ov', 'in', 'enko'],
    maleNames: ['Dmitri', 'Yuri', 'Bogdan', 'Soren', 'Ilya', 'Marek', 'Vasili', 'Oleg'],
    femaleNames: ['Katya', 'Svetla', 'Anastas', 'Milena', 'Daria', 'Vespera', 'Irina', 'Yana'],
    rulingTitle: { male: 'Great Jarl', female: 'Great Jarl' },
    nobleTitle: { male: 'Boyar', female: 'Boyarina' },
    militaryTitle: 'Druzhina Lord',
    exonyms: {
      aurelia: 'Gold Emperors',
      brevand: 'Steel Barons',
      qazari: 'Silk Lords',
      gaeloc: 'Pine Wardens',
      volgrad: 'Jernhand Folk',
      khorgan: 'Arrow Storms',
      skarheim: 'Ice Raiders',
    },
    shipName: 'Lodya Es',
    shipType: 'lodya',
    signatureWeapons: ['Jernhand Bardiche', 'Kite Shield'],
    feats: [
      { label: 'No Snow Slowdown', positive: true, key: 'snow_speed', value: 1 },
      { label: 'Village Grain +10%', positive: true, key: 'village_grain', value: 0.1 },
      { label: 'Army Gather Influence -50%', positive: true, key: 'army_gather_cost', value: -0.5 },
      { label: 'Decision Relation Penalty +20%', positive: false, key: 'decision_penalty', value: 0.2 },
    ],
    palette: { primary: '#54738F', secondary: '#C9CDD0', accent: '#A3402F', clothTint: '#54738F' },
    hasMariner: true,
  },
  khorgan: {
    id: 'khorgan',
    name: 'Orghun',
    subtitle: 'Khaganate of the Endless Grass',
    description:
      'Peerless composite horse archers and lamellar lancers who sweep across the golden eastern grasslands.',
    surnamePrefix: ['Ur', 'Bay', 'Qar', 'Tem', 'Bor', 'Alt', 'Tog'],
    surnameSuffix: ['khun', 'dar', 'gai', 'an', 'jin', 'ul'],
    maleNames: ['Temur', 'Arslan', 'Batukh', 'Orghen', 'Kharan', 'Togrul', 'Bayan', 'Subar'],
    femaleNames: ['Altani', 'Sarnai', 'Khulan', 'Oyuna', 'Borte', 'Narana', 'Tsetseg', 'Saran'],
    rulingTitle: { male: 'Khagan', female: 'Khatun' },
    nobleTitle: { male: 'Noyan', female: 'Begum' },
    militaryTitle: 'Tumen Commander',
    exonyms: {
      aurelia: 'Walled Ones',
      brevand: 'Iron Hooves',
      qazari: 'Oasis Folk',
      gaeloc: 'Tree Walkers',
      volgrad: 'River Towns',
      khorgan: 'Orghun Riders',
      skarheim: 'Salt Men',
    },
    shipName: 'Steppe Wagon (No Native Fleet)',
    shipType: 'none',
    signatureWeapons: ['Composite Recurve Bow', 'Steppe Glaive'],
    feats: [
      { label: 'Mounted Upgrade Cost -10%', positive: true, key: 'mounted_upgrade', value: -0.1 },
      { label: 'Animal Production +25%', positive: true, key: 'animal_prod', value: 0.25 },
      { label: 'Town Tax -20%', positive: false, key: 'town_tax', value: -0.2 },
      { label: 'No Native Mariner Branch', positive: false, key: 'no_mariner', value: 1 },
    ],
    palette: { primary: '#3B7470', secondary: '#D9BE8A', accent: '#B5622C', clothTint: '#3B7470' },
    hasMariner: false,
  },
  skarheim: {
    id: 'skarheim',
    name: 'Hravnir',
    subtitle: 'Jarldom of the Raven Fjords',
    description:
      'Amphibious shield-raiders piloting raven-prowed Drakkars. Every warrior is trained at sea and needs no mount to advance.',
    surnamePrefix: ['Thor', 'Ulf', 'Bjorn', 'Sig', 'Hald', 'Ragn', 'Astr'],
    surnameSuffix: ['son', 'sen', 'dottir', 'heim', 'beard', 'shield'],
    maleNames: ['Hrafn', 'Eirik', 'Bjarni', 'Sigurd', 'Torsten', 'Ulfar', 'Leif', 'Gunnar'],
    femaleNames: ['Astrid', 'Freydis', 'Sigrun', 'Ingrid', 'Hilda', 'Ragnhild', 'Solveig', 'Thyra'],
    rulingTitle: { male: 'Great Jarl', female: 'Great Jarl' },
    nobleTitle: { male: 'Jarl', female: 'Jarlina' },
    militaryTitle: 'Hersir',
    exonyms: {
      aurelia: 'Marble Kings',
      brevand: 'Tower Men',
      qazari: 'Sun Sailers',
      gaeloc: 'Hill Singers',
      volgrad: 'Fur Lords',
      khorgan: 'Grass Riders',
      skarheim: 'Raven Kin',
    },
    shipName: 'Drakkar Gagak',
    shipType: 'drakkar',
    signatureWeapons: ['Bearded Dane Axe', 'Round Raven Shield'],
    feats: [
      { label: 'Raid Speed +20%', positive: true, key: 'raid_speed', value: 0.2 },
      { label: 'Caravan & Village Loot +30%', positive: true, key: 'loot_bonus', value: 0.3 },
      { label: 'Fighting Afloat +10%', positive: true, key: 'sea_combat', value: 0.1 },
      { label: 'River & Coast Ship Speed +10%', positive: true, key: 'ship_speed', value: 0.1 },
      { label: 'Land Army Cohesion Loss +30%', positive: false, key: 'cohesion_loss', value: 0.3 },
    ],
    palette: { primary: '#2F4F6F', secondary: '#A9B0B8', accent: '#A3402F', clothTint: '#2F4F6F' },
    hasMariner: true,
    allMariners: true,
  },
};

export const INITIAL_KINGDOMS: KingdomDef[] = [
  {
    id: 'aurelia_north', name: 'Valtara Empire', shortName: 'Valtara', culture: 'aurelia', rulerName: 'Marcello Valtar', rulerGender: 'male', clanName: 'Valtar',
    banner: { pattern: 'halved', primaryColor: '#55305F', secondaryColor: '#E8DCC0', emblem: 'eagle', emblemColor: '#E0B95A', motto: 'Hukum Melampaui Pedang' },
    lore: 'Heirs of the empire that once counted every road in Arsantara; its law is older than any of its walls.',
    homeSettlementId: 'town_valtaris', atWarWith: ['khorgan'], policies: ['senate', 'magistrates'], tribute: {},
  },
  {
    id: 'brevand', name: 'Kingdom of Aurelmont', shortName: 'Aurelmont', culture: 'brevand', rulerName: 'Isabeau Aurelmont', rulerGender: 'female', clanName: 'Aurelmont',
    banner: { pattern: 'quartered', primaryColor: '#7F2B29', secondaryColor: '#E8DCC0', emblem: 'crown', emblemColor: '#E9C977', motto: 'Besi Tidak Membungkuk' },
    lore: 'Oath-bound knights and tall stone castles above the richest vale of the south-west.',
    homeSettlementId: 'town_aurelmont', atWarWith: ['gaeloc'], policies: ['feudal_inheritance', 'noble_retinues'], tribute: {},
  },
  {
    id: 'qazari', name: 'Emirate of Sahrani', shortName: 'Sahrani', culture: 'qazari', rulerName: 'Harun Sahran', rulerGender: 'male', clanName: 'Sahran',
    banner: { pattern: 'sunburst', primaryColor: '#C9983A', secondaryColor: '#F2EAD8', emblem: 'crescent', emblemColor: '#2A3F72', motto: 'Sumur Ini Milik Kami' },
    lore: 'Caravan princes who hold the wells, the silver mines and the southern sea roads.',
    homeSettlementId: 'town_sahranabad', atWarWith: [], policies: ['state_monopolies', 'bailiffs'], tribute: {},
  },
  {
    id: 'gaeloc', name: 'Clans of Brennoc', shortName: 'Brennoc', culture: 'gaeloc', rulerName: 'Maeva Brennoc', rulerGender: 'female', clanName: 'Brennoc',
    banner: { pattern: 'cross', primaryColor: '#4F6030', secondaryColor: '#6B4528', emblem: 'stag', emblemColor: '#E8D3A0', motto: 'Akar Menembus Batu' },
    lore: 'Forest clans bound by oath alone, whose longbows are heard before they are seen.',
    homeSettlementId: 'town_brennoch', atWarWith: ['brevand'], policies: ['trial_by_jury', 'land_grants'], tribute: {},
  },
  {
    id: 'khorgan', name: 'Orghun Khaganate', shortName: 'Orghun', culture: 'khorgan', rulerName: 'Temur Orghun', rulerGender: 'male', clanName: 'Orghun',
    banner: { pattern: 'sunburst', primaryColor: '#3B7470', secondaryColor: '#D9BE8A', emblem: 'wolf', emblemColor: '#F4DDA0', motto: 'Cakrawala Adalah Rumah' },
    lore: 'Riders of the north-eastern grass who measure land in days of gallop.',
    homeSettlementId: 'town_orghul', atWarWith: ['aurelia_north'], policies: ['military_coronae', 'noble_retinues'], tribute: {},
  },
  {
    id: 'skarheim', name: 'Jarldom of Hravnir', shortName: 'Hravnir', culture: 'skarheim', rulerName: 'Sigurd Hravn', rulerGender: 'male', clanName: 'Hravn',
    banner: { pattern: 'chevron', primaryColor: '#2F4F6F', secondaryColor: '#A9B0B8', emblem: 'raven', emblemColor: '#E3E6E4', motto: 'Bawa Ombak, Bawa Perak' },
    lore: 'Fjord jarls and the Jernhand clans of the inland snow, sworn to one Great Jarl.',
    homeSettlementId: 'town_kaldvik', atWarWith: [], policies: ['war_taxes', 'military_coronae'], tribute: {},
  },
];

export const MINOR_CLANS: MinorClanDef[] = [
  { id: 'mc_zahir', name: 'Bani Zahir', culture: 'qazari', leader: 'Zahir al-Rih', specialty: 'Desert Skirmishers', feePerDay: 95, troopId: 'mc_zahir_2', strength: 42, hiredBy: null },
  { id: 'mc_briar', name: 'Kompi Lonceng', culture: 'brevand', leader: 'Isolde Clochemont', specialty: 'Bell Company Crossbows', feePerDay: 110, troopId: 'mc_briar_2', strength: 38, hiredBy: null },
  { id: 'mc_taring', name: 'Kompi Taring Emas', culture: 'brevand', leader: 'Garrick', specialty: 'Heavy Shock Infantry', feePerDay: 140, troopId: 'mc_taring_2', strength: 46, hiredBy: 'brevand' },
  { id: 'mc_eleuth', name: 'Eleutherai', culture: 'aurelia', leader: 'Lyra of Corvessa', specialty: 'Imperial Exiles', feePerDay: 120, troopId: 'mc_eleuth_2', strength: 40, hiredBy: 'aurelia_north' },
  { id: 'mc_bara', name: 'Ordo Bara Pucat', culture: 'aurelia', leader: 'Vael', specialty: 'Disciplined Crossbows', feePerDay: 135, troopId: 'mc_bara_2', strength: 36, hiredBy: null },
  { id: 'mc_lesnik', name: 'Persaudaraan Lesnik', culture: 'volgrad', leader: 'Yakov the Quiet', specialty: 'Timberland Hunters', feePerDay: 90, troopId: 'mc_lesnik_2', strength: 34, hiredBy: null },
  { id: 'mc_ghulami', name: 'Korps Ghulami', culture: 'qazari', leader: 'Farid', specialty: 'Armored Guards', feePerDay: 150, troopId: 'mc_ghulami_2', strength: 44, hiredBy: 'qazari' },
  { id: 'mc_sunyi', name: 'Tangan Sunyi', culture: 'aurelia', leader: 'Selene Vex', specialty: 'Night Scouts', feePerDay: 105, troopId: 'mc_sunyi_2', strength: 32, hiredBy: null },
  { id: 'mc_kafilah', name: 'Kafilah Al-Rih', culture: 'qazari', leader: 'Hafiz ibn-Salim', specialty: 'Camel Escorts', feePerDay: 100, troopId: 'mc_kafilah_2', strength: 35, hiredBy: null },
  { id: 'mc_qara', name: 'Anak Elang', culture: 'khorgan', leader: 'Qara Noyan', specialty: 'Eagle-Child Horse Archers', feePerDay: 145, troopId: 'mc_qara_2', strength: 48, hiredBy: 'khorgan' },
  { id: 'mc_ozerki', name: 'Perompak Ozerki', culture: 'volgrad', leader: 'Ivan River-Fang', specialty: 'River Raiders', feePerDay: 95, troopId: 'mc_ozerki_2', strength: 36, hiredBy: null },
  { id: 'mc_ketujuh', name: 'Serikat Tombak Kelabu', culture: 'aurelia', leader: 'Hadrin Ferro', specialty: 'Grey Spear Phalanx', feePerDay: 165, troopId: 'mc_ketujuh_2', strength: 42, hiredBy: 'aurelia_north' },
  { id: 'mc_hrafn', name: 'Saudara Garam', culture: 'skarheim', leader: 'Ragna Saltborn', specialty: 'Salt Brothers of the Javelin', feePerDay: 130, troopId: 'mc_hrafn_2', strength: 44, hiredBy: 'skarheim' },
  { id: 'mc_culann', name: 'Persaudaraan Rimba', culture: 'gaeloc', leader: 'Conall mac-Bran', specialty: 'Woodland Ambushers', feePerDay: 100, troopId: 'mc_culann_2', strength: 38, hiredBy: null },
];

export const BANDIT_FACTIONS: BanditFactionDef[] = [
  { id: 'bnd_solmar', name: 'Gelandangan Arsantara', biome: 'meadow', isNaval: false, leaderTitle: 'Looter Boss', troopId: 'bandit_looter', baseSize: 10 },
  { id: 'bnd_bukit', name: 'Perampok Bukit Merah', biome: 'mountain', isNaval: false, leaderTitle: 'Red-Hill Chief', troopId: 'bandit_mountain', baseSize: 14 },
  { id: 'bnd_kabut', name: 'Pemburu Kabut', biome: 'forest', isNaval: false, leaderTitle: 'Mist Captain', troopId: 'bandit_forest', baseSize: 12 },
  { id: 'bnd_celah', name: 'Penguasa Celah Batu', biome: 'mountain', isNaval: false, leaderTitle: 'Pass Warden', troopId: 'bandit_mountain', baseSize: 15 },
  { id: 'bnd_bayangan', name: 'Kuda Bayangan', biome: 'meadow', isNaval: false, leaderTitle: 'Shadow Rider', troopId: 'bandit_steppe', baseSize: 11 },
  { id: 'bnd_fjord', name: 'Perompak Fjord', biome: 'snow', isNaval: false, leaderTitle: 'Fjord Reaver', troopId: 'bandit_sea', baseSize: 14 },
  { id: 'bnd_pecahan', name: 'Pecahan Panji', biome: 'meadow', isNaval: false, leaderTitle: 'Deserter Sergeant', troopId: 'bandit_deserter', baseSize: 16 },
  { id: 'bnd_liar', name: 'Pemburu Liar', biome: 'forest', isNaval: false, leaderTitle: 'Poacher King', troopId: 'bandit_forest', baseSize: 10 },
  { id: 'bnd_karavan', name: 'Penghadang Karavan', biome: 'desert', isNaval: false, leaderTitle: 'Dune Bandit', troopId: 'bandit_desert', baseSize: 13 },
  { id: 'bnd_korsair', name: 'Korsair Teluk Sahran', biome: 'sea', isNaval: true, leaderTitle: 'Corsair Reis', troopId: 'bandit_corsair', baseSize: 16 },
  { id: 'bnd_anjing', name: 'Anjing Laut Utara', biome: 'sea', isNaval: true, leaderTitle: 'Sea-Hound Jarl', troopId: 'bandit_sea', baseSize: 18 },
];

export { TROOPS };

export function getRecruitableTroops(culture: CultureId): TroopDef[] {
  return Object.values(TROOPS).filter(
    (t) => t.culture === culture && t.tier <= 3 && isRegular(t)
  );
}

export function getCultureTroopRoots(culture: CultureId): TroopDef[] {
  const units = Object.values(TROOPS).filter((t) => t.culture === culture && isRegular(t));
  const targeted = new Set<string>();
  units.forEach((u) => u.upgradeTo.forEach((id) => targeted.add(id)));
  const roots = units.filter((u) => !targeted.has(u.id));
  return roots.length > 0 ? roots : units.slice(0, 1);
}

