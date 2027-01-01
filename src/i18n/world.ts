import LAWS from '../data/db/policies.json';
import { WORKSHOP_TYPES } from '../data/items';
import { EXONYMS, HOUSE_WORDS } from '../data/nameGenerator';
import { SHIP_TEXT } from '../data/naval';
import { PERK_TEXT } from '../data/skills';
import { RIVERS } from '../data/terrain';
import { WANDERER_TEXT } from '../data/world';
import type { Table } from './core';

const from = <T,>(rows: readonly T[], f: (r: T) => [string, string, string][]): Table => Object.fromEntries(rows.flatMap(f).map(([k, en, id]) => [k, [en, id] as const]));

/** Texts that live beside their data: perks, wanderers, hulls, laws, workshops, rivers, houses. */
export const WORLD_TEXT: Table = {
  ...WANDERER_TEXT, ...SHIP_TEXT, ...HOUSE_WORDS, ...EXONYMS,
  ...Object.fromEntries(Object.entries(PERK_TEXT).map(([k, v]) => [`perk.${k}`, v])),
  ...from(LAWS, (l) => [[`policy.${l.id}`, l.en, l.ind], [`policy.${l.id}.d`, l.den, l.did]]),
  ...from(WORKSHOP_TYPES, (w) => [[`workshop.${w.type}`, w.en, w.ind]]),
  ...from(RIVERS, (r) => [[`river.${r.id}`, r.en, r.ind]]),
  'skill.mariner': ['Mariner', 'Pelaut'], 'skill.boatswain': ['Boatswain', 'Serang Kapal'], 'skill.shipmaster': ['Shipmaster', 'Nakhoda'],
  'skill.mariner.d': ['Fighting on deck and going over the rail first.', 'Bertarung di geladak dan melompati pagar kapal lebih dulu.'], 'skill.boatswain.d': ['Crew spirit and hull care. Grows from high morale at sea and from repairs, never from being hit.', 'Semangat awak dan perawatan lambung. Tumbuh dari moral tinggi di laut dan perbaikan, bukan dari terkena serangan.'], 'skill.shipmaster.d': ['Faster sailing, safer storms, wider sight at sea.', 'Berlayar lebih cepat, badai lebih aman, pandangan laut lebih luas.'],
  'role.navigator': ['Navigator', 'Mualim'], 'role.first_mate': ['First Mate', 'Kelasi Kepala'],
  'role.navigator.d': ['Uses Shipmaster: +5% sail speed for every 100 skill.', 'Memakai Nakhoda: +5% laju layar tiap 100 keahlian.'], 'role.first_mate.d': ['Uses Boatswain: −25% hull damage for every 100 skill, and better sea morale.', 'Memakai Serang Kapal: −25% kerusakan lambung tiap 100 keahlian, dan moral laut lebih baik.'],
  'perkrole.Personal': ['Personal', 'Pribadi'], 'perkrole.Captain': ['Captain', 'Kapten'], 'perkrole.Governor': ['Governor', 'Gubernur'], 'perkrole.Leader': ['Party leader', 'Pemimpin pasukan'], 'perkrole.Role': ['Clan role', 'Peran klan'],
  'char.choose': ['Choose one of two at each rung', 'Pilih satu dari dua di tiap tingkat'], 'char.other': ['The other path was taken', 'Jalan lain sudah dipilih'],
  'eff.night_pen': ['Night slowdown {v}', 'Perlambatan malam {v}'], 'eff.bribe_cut': ['Bribes and fines cheaper by {v}', 'Suap dan denda lebih murah {v}'], 'eff.prisoner_cap': ['Prisoner limit {v}', 'Batas tawanan {v}'], 'eff.horse_save': ['Chance to keep a fallen war mount {v}', 'Peluang tunggangan perang selamat {v}'], 'eff.morale_wounded': ['Morale while nursing wounded {v}', 'Moral saat merawat yang luka {v}'], 'eff.siege_speed': ['Siege works {v} faster', 'Pekerjaan kepung {v} lebih cepat'],
  'eff.deck_dmg': ['Damage on deck {v}', 'Damage di geladak {v}'], 'eff.deck_armor': ['Troop armour on deck {v}', 'Zirah pasukan di geladak {v}'], 'eff.boarding': ['Boarding speed {v}', 'Laju naik kapal musuh {v}'], 'eff.sea_morale': ['Morale at sea {v}', 'Moral di laut {v}'], 'eff.ship_repair': ['Hull repair {v}', 'Perbaikan lambung {v}'], 'eff.hull_guard': ['Hull damage taken reduced by {v}', 'Kerusakan lambung berkurang {v}'], 'eff.yard_speed': ['Shipyard restock {v}', 'Pengisian galangan {v}'], 'eff.crew_cap': ['Crew aboard {v}', 'Awak kapal {v}'], 'eff.sea_food': ['Food lasts longer at sea {v}', 'Makanan lebih awet di laut {v}'],
  'eff.sail_speed': ['Sail speed {v}', 'Laju layar {v}'], 'eff.ship_cargo': ['Ship cargo {v}', 'Muatan kapal {v}'], 'eff.storm_guard': ['Storm slowdown reduced by {v}', 'Perlambatan badai berkurang {v}'], 'eff.harbour_tax': ['Harbour tariffs {v}', 'Tarif pelabuhan {v}'], 'eff.sea_sight': ['Sight at sea {v}', 'Pandangan di laut {v}'], 'eff.ram_force': ['Ramming force {v}', 'Tenaga tubruk {v}'],
  'epithet.oathbreaker': ['the Oathbreaker', 'Si Pemecah Sumpah'], 'epithet.bay': ['Conqueror of the Bay', 'Penakluk Teluk'], 'epithet.gate': ['Keeper of the Gate', 'Penjaga Gerbang'], 'epithet.ironhand': ['the Iron Hand', 'Si Tangan Besi'], 'epithet.silk': ['the Silk Merchant', 'Pedagang Sutera'],
  'name.titled': ['{title} {name}', '{title} {name}'], 'name.office': ['{title} {name}, {office} of {realm}', '{title} {name}, {office} {realm}'], 'name.former': ['formerly: {name}', 'sebelumnya: {name}'],
  'log.renamed': ['{old} is now called {place}.', '{old} kini disebut {place}.'],
  'building.militia_grounds': ['Militia Grounds', 'Lapangan Milisi'], 'building.civic': ['Civic Hall', 'Balai Kota'], 'building.aqueduct': ['Aqueduct', 'Saluran Air'], 'building.waterworks': ['Waterworks', 'Pengairan'],
  'terrain.steppe': ['Steppe', 'Stepa'], 'terrain.river': ['River ford', 'Arungan sungai'],
  'branch.villager': ['Villager', 'Warga desa'], 'branch.militia': ['Militia', 'Milisi'], 'branch.caravan': ['Caravan guard', 'Penjaga karavan'], 'branch.minor': ['Minor clan', 'Klan kecil'], 'branch.mercenary': ['Mercenary', 'Tentara bayaran'],
};
