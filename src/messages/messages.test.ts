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

function flattenLeafValues(value: unknown, prefix = ''): Record<string, string> {
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    return Object.fromEntries(
      Object.entries(value).flatMap(([key, child]) =>
        Object.entries(flattenLeafValues(child, prefix ? `${prefix}.${key}` : key)),
      ),
    );
  }
  return { [prefix]: typeof value === 'string' ? value : '' };
}

function placeholderNames(value: string): string[] {
  const names = new Set<string>();
  for (const match of value.matchAll(/\{([A-Za-z_][A-Za-z0-9_]*)\s*[,}]/g)) {
    names.add(match[1]);
  }
  for (const match of value.matchAll(/<([a-zA-Z]+)>/g)) {
    names.add(match[1]);
  }
  return [...names].sort();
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

  it('en.json and th.json use identical placeholders per key', () => {
    const enValues = flattenLeafValues(en);
    const thValues = flattenLeafValues(th);
    const mismatches = Object.keys(enValues)
      .sort()
      .flatMap((key) => {
        const enNames = placeholderNames(enValues[key]);
        const thNames = placeholderNames(thValues[key] ?? '');
        const equal =
          enNames.length === thNames.length &&
          enNames.every((name, index) => name === thNames[index]);
        return equal ? [] : [`${key}: en=[${enNames.join(', ')}] th=[${thNames.join(', ')}]`];
      });

    expect(mismatches).toEqual([]);
  });
});
