import { describe, it, expect } from 'vitest';
import { getLocalizedField, parseTranslationData } from './translation-sync';

function tr(iso6391: string, data: Record<string, string> | string | null) {
  return {
    iso6391,
    data: typeof data === 'string' || data === null ? data : JSON.stringify(data),
  };
}

describe('getLocalizedField', () => {
  it('returns the field from an exact locale match', () => {
    const translations = [tr('en', { title: 'English Title' }), tr('th', { title: 'Thai Title' })];

    expect(getLocalizedField(translations, 'th', 'title')).toBe('Thai Title');
    expect(getLocalizedField(translations, 'en', 'title')).toBe('English Title');
  });

  it("matches a stored 'th-TH' locale for locale 'th' via the prefix clause", () => {
    const translations = [tr('th-TH', { title: 'Thai Title Prefix' })];

    expect(getLocalizedField(translations, 'th', 'title')).toBe('Thai Title Prefix');
  });

  it('cross-matches name to title and title to name within the matched locale', () => {
    const onlyTitle = [tr('th', { title: 'Only Title' })];
    expect(getLocalizedField(onlyTitle, 'th', 'name')).toBe('Only Title');

    const onlyName = [tr('th', { name: 'Only Name' })];
    expect(getLocalizedField(onlyName, 'th', 'title')).toBe('Only Name');
  });

  it('falls back to English (including en-branch cross-match) when the locale is missing', () => {
    const translations = [tr('en', { title: 'English Title' })];

    expect(getLocalizedField(translations, 'th', 'title')).toBe('English Title');
    // en-branch cross-field: request name, en only stores title.
    expect(getLocalizedField(translations, 'fr', 'name')).toBe('English Title');
  });

  it('returns fallback when nothing matches (custom fallback and default null), and empty-string values fall through', () => {
    const translations = [tr('th', { title: 'Thai' })];

    expect(getLocalizedField(translations, 'fr', 'overview', 'Fallback Overview')).toBe(
      'Fallback Overview',
    );
    expect(getLocalizedField(translations, 'fr', 'overview')).toBeNull();
    expect(getLocalizedField([], 'th', 'title', 'FB')).toBe('FB');
    expect(getLocalizedField([], 'en', 'title')).toBeNull();

    // Empty-string field value is falsy and falls through to en.
    const emptyTh = [tr('th', { title: '' }), tr('en', { title: 'English Title' })];
    expect(getLocalizedField(emptyTh, 'th', 'title')).toBe('English Title');
    // Empty-string with no en falls through to fallback.
    expect(getLocalizedField([tr('th', { title: '' })], 'th', 'title', 'FB2')).toBe('FB2');
  });

  it('falls back without throwing when the matched locale has bad JSON', () => {
    const translations = [tr('th', '{not valid json'), tr('en', { title: 'English Title' })];

    expect(() => getLocalizedField(translations, 'th', 'title')).not.toThrow();
    expect(getLocalizedField(translations, 'th', 'title')).toBe('English Title');
    // Bad JSON and no en: fallback, no throw.
    expect(getLocalizedField([tr('th', 'garbage')], 'th', 'title', 'FB')).toBe('FB');
    expect(getLocalizedField([tr('th', 'garbage')], 'th', 'title')).toBeNull();
  });
});

describe('parseTranslationData', () => {
  it('parses valid JSON to an object and returns null for null, empty, and garbage input', () => {
    expect(parseTranslationData(JSON.stringify({ title: 'T', name: 'N' }))).toEqual({
      title: 'T',
      name: 'N',
    });
    expect(parseTranslationData(null)).toBeNull();
    expect(parseTranslationData('')).toBeNull();
    expect(parseTranslationData('garbage')).toBeNull();
    expect(parseTranslationData('{broken')).toBeNull();
  });
});
