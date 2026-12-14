import fs from 'fs';
import path from 'path';

import { en } from '@/constants/locales/en';
import { fr } from '@/constants/locales/fr';
import { nl } from '@/constants/locales/nl';

const ROOT = path.resolve(__dirname, '../../..');

const IMPORT_HINTS = [
  'pasteLink',
  'startImport',
  'cancelImport',
  'checkImportAgain',
  'viewExistingEvent',
  'continueImport',
  'pickImportDate',
  'dismissImportReview',
  'tryAnotherImportLink',
] as const;

const locales = [
  ['en', en],
  ['fr', fr],
  ['nl', nl],
] as const;

const importStrings = (locale: (typeof locales)[number][1]): [string, string][] => [
  ...Object.entries(locale.instagramImport),
  ...IMPORT_HINTS.map((hint): [string, string] => [hint, locale.a11y.hints[hint]]),
  ['allDayUntil', locale.events.allDayUntil],
];

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sourceFiles(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

describe('Import from Instagram strings', () => {
  it.each(locales)('%s has no empty string', (_name, locale) => {
    for (const [key, value] of importStrings(locale)) {
      expect({ key, filled: typeof value === 'string' && value.trim() !== '' }).toEqual({
        key,
        filled: true,
      });
    }
  });

  it.each(locales)('%s has no hyphen or dash', (_name, locale) => {
    for (const [key, value] of importStrings(locale)) {
      expect({ key, value: value.replace(/[-‐-―]/g, '<dash>') }).toEqual({ key, value });
    }
  });

  it('has the same placeholders in the three languages', () => {
    const placeholders = (value: string) => (value.match(/\{\{\w+\}\}/g) ?? []).sort();
    for (const [key, value] of importStrings(en)) {
      const french = importStrings(fr).find(([frKey]) => frKey === key)?.[1] ?? '';
      const dutch = importStrings(nl).find(([nlKey]) => nlKey === key)?.[1] ?? '';
      expect({ key, placeholders: placeholders(french) }).toEqual({
        key,
        placeholders: placeholders(value),
      });
      expect({ key, placeholders: placeholders(dutch) }).toEqual({
        key,
        placeholders: placeholders(value),
      });
    }
  });

  it('uses every string of the section somewhere in the app', () => {
    const source = ['app', 'components', 'hooks', 'utils']
      .flatMap((dir) => sourceFiles(path.join(ROOT, dir)))
      .map((file) => fs.readFileSync(file, 'utf8'))
      .join('\n');
    const unused = Object.keys(en.instagramImport).filter(
      (key) => !source.includes(`instagramImport.${key}`)
    );

    expect(unused).toEqual([]);
  });
});
