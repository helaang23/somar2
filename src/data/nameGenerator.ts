import { CULTURES } from './cultures';
import type { CultureId, HeroCharacter, SettlementDef, TraitId } from './types';

function pick<T>(arr: T[], seed?: number): T {
  const idx = seed !== undefined ? Math.abs(seed) % arr.length : Math.floor(Math.random() * arr.length);
  return arr[idx];
}

export function generatePersonName(culture: CultureId, gender: 'male' | 'female', seed?: number): string {
  const c = CULTURES[culture];
  const first = gender === 'male' ? pick(c.maleNames, seed) : pick(c.femaleNames, seed);
  const pre = pick(c.surnamePrefix, seed !== undefined ? seed + 3 : undefined);
  const suf = pick(c.surnameSuffix, seed !== undefined ? seed + 7 : undefined);
  return `${first} ${pre}${suf}`;
}

export function getRulingTitle(culture: CultureId, gender: 'male' | 'female'): string {
  return CULTURES[culture].rulingTitle[gender];
}

export function getNobleTitle(culture: CultureId, gender: 'male' | 'female'): string {
  return CULTURES[culture].nobleTitle[gender];
}

export function getMilitaryTitle(culture: CultureId): string {
  return CULTURES[culture].militaryTitle;
}

export function getExonym(speakerCulture: CultureId, targetCulture: CultureId): string {
  return CULTURES[speakerCulture].exonyms[targetCulture] || CULTURES[targetCulture].name;
}

export function generateDynamicEpithet(hero: Pick<HeroCharacter, 'traits' | 'renown' | 'skills'>): string {
  const entries = Object.entries(hero.traits) as [TraitId, number][];
  const highest = entries.sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))[0];
  if (hero.renown >= 600) return 'the Sun-Crowned';
  if (hero.skills.smithing.level >= 75) return 'the Forge-Hand';
  if (hero.skills.bow.level >= 75) return 'the Hawk-Eyed';
  if (highest && highest[1] >= 2) {
    switch (highest[0]) {
      case 'honor': return 'the Oathkeeper';
      case 'mercy': return 'the Gentle';
      case 'valor': return 'the Fearless';
      case 'generosity': return 'the Open-Handed';
      case 'calculating': return 'the Far-Sighted';
    }
  }
  if (highest && highest[1] <= -2) {
    return highest[0] === 'honor' ? 'the Red-Bannered' : 'the Stern';
  }
  return 'of Solmar';
}

export function generateChildName(
  parentACulture: CultureId,
  parentBCulture: CultureId,
  gender: 'male' | 'female',
  parentBSurname: string
): string {
  const primary = Math.random() < 0.55 ? parentACulture : parentBCulture;
  const first = gender === 'male'
    ? pick(CULTURES[primary].maleNames)
    : pick(CULTURES[primary].femaleNames);
  const surnamePart = parentBSurname.split(' ').slice(1).join(' ') || `${pick(CULTURES[parentBCulture].surnamePrefix)}${pick(CULTURES[parentBCulture].surnameSuffix)}`;
  return `${first} ${surnamePart}`;
}

export function applyLayeredConquestName(settlement: SettlementDef, conquerorCulture: CultureId): string {
  const prefixes: Record<CultureId, string> = {
    aurelia: 'Nova-',
    brevand: 'Val-',
    qazari: 'Al-',
    gaeloc: 'Dun-',
    volgrad: 'Grad-',
    khorgan: 'Ordu-',
    skarheim: 'Fjord-',
  };
  const baseName = settlement.name.replace(/^(Nova-|Val-|Al-|Dun-|Grad-|Ordu-|Fjord-)/, '');
  const nextName = `${prefixes[conquerorCulture]}${baseName}`;
  if (!settlement.formerNames.includes(settlement.name)) {
    settlement.formerNames.push(settlement.name);
  }
  return nextName;
}
