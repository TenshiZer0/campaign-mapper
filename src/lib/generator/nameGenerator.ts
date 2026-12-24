// ============================================
// NAME GENERATOR
// ============================================
// Structure codes (BA, EA, D-by-sea...) stay English because the table uses
// them; the names they produce are Portuguese.

import type { SettlementType } from './types';
import { rollOnTable, pickRandom, d30 } from './tableSystem';
import {
  NAME_STRUCTURE,
  NAME_COMPONENTS,
  CASTLE_NAME_FIRST,
  CASTLE_NAME_SECOND,
  ABBEY_NAME_PREFIXES,
  SAINTS,
} from './tables/names';
import {
  PT_NAME_PARTS,
  PT_CASTLE_FIRST,
  PT_CASTLE_SECOND,
  PT_SAINTS,
  PT_ABBEY_PREFIXES,
} from './i18n';

type Pick = (letter: string) => string;

/**
 * Pick a random component from a named list, in Portuguese
 */
function pickComponent(letter: string): string {
  const components = NAME_COMPONENTS[letter];
  if (!components) {
    console.warn(`Unknown name component: ${letter}`);
    return '';
  }
  const english = pickRandom(components);
  return PT_NAME_PARTS[english] ?? english;
}

/**
 * How each structure code reads in Portuguese. Letters: A building, B noun,
 * C first name, D city name, E adjective, F settlement type, G direction, H nature.
 */
const STRUCTURE_TEMPLATES: Record<string, (c: Pick) => string> = {
  BA: c => `${c('A')} do ${c('B')}`,
  BF: c => `${c('F')} do ${c('B')}`,
  BHF: c => `${c('F')} do ${c('B')} do ${c('H')}`,
  BH: c => `${c('H')} do ${c('B')}`,
  CA: c => `${c('A')} de ${c('C')}`,
  CF: c => `${c('F')} de ${c('C')}`,
  CH: c => `${c('H')} de ${c('C')}`,
  D: c => c('D'),
  DA: c => `${c('A')} de ${c('D')}`,
  DF: c => `${c('F')} de ${c('D')}`,
  DH: c => `${c('H')} de ${c('D')}`,
  EA: c => `${c('A')} ${c('E')}`,
  EB: c => `${c('B')} ${c('E')}`,
  ED: c => `${c('D')} ${c('E')}`,
  EF: c => `${c('F')} ${c('E')}`,
  EH: c => `${c('H')} ${c('E')}`,
  GB: c => `${c('G')} do ${c('B')}`,
  GD: c => `${c('G')} de ${c('D')}`,
};

/** Structures built from a city name with their own endings */
const SUFFIX_TEMPLATES: Record<string, (c: Pick) => string> = {
  'D-by-sea': c => `${c('D')} à Beira-Mar`,
  'D-in-D': c => `${c('D')} em ${c('D')}`,
  'D-le-D': c => `Além-${c('D')}`,
  'D-les-bains': c => `${c('D')} das Termas`,
  'D-on-the-hill': c => `${c('D')} na Colina`,
  Dington: c => `${c('D')}ópolis`,
  Dsby: c => `${c('D')}burgo`,
  Dthorpe: c => `${c('D')}vila`,
  Dton: c => `Porto ${c('D')}`,
  'Trou-au-D': c => `Buraco do ${c('D')}`,
  'Trou-de-D': c => `Buraco de ${c('D')}`,
  'Val-D': c => `Vale de ${c('D')}`,
};

/**
 * Generate a settlement name using the structure tables
 */
export function generateSettlementName(): string {
  const result = rollOnTable(NAME_STRUCTURE);
  return buildNameFromStructure(result.value);
}

/**
 * Build a name from a structure code (BA, BF, D-by-sea, Dington, ...)
 */
function buildNameFromStructure(structure: string): string {
  const suffix = SUFFIX_TEMPLATES[structure];
  if (suffix) return suffix(pickComponent);

  const template = STRUCTURE_TEMPLATES[structure];
  if (template) return template(pickComponent);

  // Unknown code: join its parts in order
  return Array.from(structure)
    .filter(letter => NAME_COMPONENTS[letter])
    .map(letter => pickComponent(letter))
    .join(' ');
}

/**
 * Generate a castle name: "{second} {first}", e.g. "Salto Negro"
 */
export function generateCastleName(): string {
  const first = pickRandom(CASTLE_NAME_FIRST);
  const second = pickRandom(CASTLE_NAME_SECOND);
  return `${PT_CASTLE_SECOND[second] ?? second} ${PT_CASTLE_FIRST[first] ?? first}`;
}

/**
 * Generate an abbey name
 */
export function generateAbbeyName(): string {
  // 80% chance of a saint's abbey, 20% other prefix
  const roll = d30();

  if (roll <= 24) {
    const saint = pickRandom(SAINTS);
    return `Abadia de ${PT_SAINTS[saint] ?? saint}`;
  }
  const prefix = pickRandom(ABBEY_NAME_PREFIXES);
  return PT_ABBEY_PREFIXES[prefix] ?? prefix;
}

/**
 * Generate a tower name (named after an adjective, a noun, a person or a place)
 */
export function generateTowerName(): string {
  const patterns = [
    () => `Pico ${pickComponent('E')}`,            // "Pico Negro"
    () => `Torre do ${pickComponent('B')}`,        // "Torre do Lobo"
    () => `Torre de ${pickComponent('C')}`,        // "Torre de João"
    () => `Trono ${pickComponent('E')}`,           // "Trono Dourado"
    () => `Trono do ${pickComponent('B')}`,        // "Trono do Lobo"
  ];

  return pickRandom(patterns)();
}

/**
 * Generate a name appropriate for a settlement type
 */
export function generateNameForSettlement(type: SettlementType): string {
  switch (type) {
    case 'castle':
      return generateCastleName();
    case 'abbey':
      return generateAbbeyName();
    case 'tower':
      return generateTowerName();
    case 'hamlet':
    case 'village':
    case 'city':
    default:
      return generateSettlementName();
  }
}

/**
 * Generate multiple name options for user to choose from
 */
export function generateNameOptions(type: SettlementType, count: number = 5): string[] {
  const names: string[] = [];
  const usedNames = new Set<string>();

  while (names.length < count) {
    const name = generateNameForSettlement(type);
    if (!usedNames.has(name)) {
      usedNames.add(name);
      names.push(name);
    }
  }

  return names;
}

/**
 * Faction name parts (masculine, so they agree with the adjectives and nouns)
 */
const FACTION_PREFIXES = [
  'Irmandade do', 'Ordem do', 'Liga do', 'Guilda do', 'Conselho do',
  'Cavaleiros do', 'Senhores do', 'Filhos do', 'Clã do',
];

const FACTION_TYPES = [
  'Conselho', 'Pacto', 'Sindicato', 'Juramento', 'Círculo',
  'Concílio', 'Clã', 'Culto', 'Conclave', 'Acordo',
];

/**
 * Generate a faction name
 */
export function generateFactionName(): string {
  const patterns = [
    // "Irmandade do Lobo Negro"
    () => `${pickRandom(FACTION_PREFIXES)} ${pickComponent('B')} ${pickComponent('E')}`,
    // "Ordem do Lobo"
    () => `Ordem do ${pickComponent('B')}`,
    // "Casa Galgar"
    () => `Casa ${pickComponent('D')}`,
    // "Pacto do Lobo"
    () => `${pickRandom(FACTION_TYPES)} do ${pickComponent('B')}`,
    // "Pacto Negro"
    () => `${pickRandom(FACTION_TYPES)} ${pickComponent('E')}`,
    // "Cavaleiros de Vanau"
    () => `Cavaleiros de ${pickComponent('D')}`,
    // "O Conselho de Galgar"
    () => `O ${pickRandom(FACTION_TYPES)} de ${pickComponent('D')}`,
    // "Clã do Carvalho"
    () => `${pickRandom(FACTION_PREFIXES)} ${pickComponent('B')}`,
  ];

  return pickRandom(patterns)();
}

/**
 * Generate multiple faction name options
 */
export function generateFactionNameOptions(count: number = 5): string[] {
  const names: string[] = [];
  const usedNames = new Set<string>();

  while (names.length < count) {
    const name = generateFactionName();
    if (!usedNames.has(name)) {
      usedNames.add(name);
      names.push(name);
    }
  }

  return names;
}

export default {
  generateSettlementName,
  generateCastleName,
  generateAbbeyName,
  generateTowerName,
  generateNameForSettlement,
  generateNameOptions,
  generateFactionName,
  generateFactionNameOptions,
};
