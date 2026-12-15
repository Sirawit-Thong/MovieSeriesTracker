import { describe, it, expect } from 'vitest';
import en from './en.json';
import th from './th.json';

function flattenLeafKeys(value: unknown, prefix = ''): string[] {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    return Object.entries(value).flatMap(([key, child]) =>
      flattenLeafKeys(child, prefix ? `${prefix}.${key}` : key),
    );
  }
  return [prefix];
}

describe('message catalogs', () => {
  it('en.json and th.json have identical leaf-key sets', () => {
    const enKeys = flattenLeafKeys(en).sort();
    const thKeys = flattenLeafKeys(th).sort();
    const enSet = new Set(enKeys);
    const thSet = new Set(thKeys);
    const onlyInEn = enKeys.filter((k) => !thSet.has(k));
    const onlyInTh = thKeys.filter((k) => !enSet.has(k));

    expect({ onlyInEn, onlyInTh }).toEqual({ onlyInEn: [], onlyInTh: [] });
    expect(thKeys).toEqual(enKeys);
  });
});
