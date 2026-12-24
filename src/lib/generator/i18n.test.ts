import { describe, it, expect } from 'vitest';
import { generateSettlement, generateLandmark, generateLair, generateDungeon } from './featureGenerator';
import { generateNameOptions, generateFactionNameOptions } from './nameGenerator';
import { PT_TEXT } from './i18n';
import { detailsToFeatureNotes } from '../featureUtils';

// English display strings that generated output must never contain
const ENGLISH_TEXT = Object.keys(PT_TEXT).filter(k => /[A-Za-z]{3,}/.test(k) && !/^[a-z_]+$/.test(k) && PT_TEXT[k] !== k);

describe('generated text is Portuguese', () => {
  it('settlement notes contain no untranslated table text', () => {
    for (const type of ['hamlet', 'village', 'city', 'castle', 'tower', 'abbey'] as const) {
      for (let i = 0; i < 40; i++) {
        const notes = detailsToFeatureNotes(generateSettlement(type).details as Record<string, unknown>);
        for (const [label, value] of Object.entries(notes)) {
          expect(ENGLISH_TEXT, `${type} ${label}: ${value}`).not.toContain(value);
          expect(label).not.toMatch(/^[a-z][A-Za-z]+$/);
        }
      }
    }
  });

  it('landmark, lair and dungeon results are translated', () => {
    for (let i = 0; i < 200; i++) {
      const notes = detailsToFeatureNotes(generateLandmark() as unknown as Record<string, unknown>);
      for (const value of Object.values(notes)) expect(ENGLISH_TEXT).not.toContain(value);
      const lair = generateLair('grassland');
      expect(ENGLISH_TEXT).not.toContain(lair.monsterType);
      expect(ENGLISH_TEXT).not.toContain(lair.layout);
      expect(ENGLISH_TEXT).not.toContain(lair.disposition);
      expect(generateDungeon().disposition).not.toBe('Neutral');
    }
  });

  it('names use Portuguese words and no English joiners', () => {
    const names = [
      ...generateNameOptions('hamlet', 30), ...generateNameOptions('village', 30),
      ...generateNameOptions('city', 30), ...generateNameOptions('castle', 30),
      ...generateNameOptions('abbey', 30), ...generateNameOptions('tower', 30),
      ...generateFactionNameOptions(30),
    ];
    for (const name of names) {
      expect(name).not.toMatch(/\b(of|the|The|Hill|Tower|Spire|Keep|Village|Town|Bay|Wood|Forest)\b/);
      expect(name).not.toMatch(/-by-|-in-|-on-the-|Trou-|Val-|Dington|thorpe/);
    }
  });
});
