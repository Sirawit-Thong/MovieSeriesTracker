import { describe, it, expect, vi, beforeEach } from 'vitest';
import { resolveLocalizedTitles } from './resolve-localized-titles';

const mocks = vi.hoisted(() => ({
  movieFindMany: vi.fn(),
  tvFindMany: vi.fn(),
  translationFindMany: vi.fn(),
}));

vi.mock('@/lib/db', () => ({
  prisma: {
    movie: { findMany: mocks.movieFindMany },
    tvSeries: { findMany: mocks.tvFindMany },
    translation: { findMany: mocks.translationFindMany },
  },
}));

type TranslationRow = { entityType: string; entityId: number; iso6391: string; data: string };

function thTitle(entityType: string, entityId: number, title: string): TranslationRow {
  return { entityType, entityId, iso6391: 'th', data: JSON.stringify({ name: title }) };
}

// Fake translation table: returns rows matching the where clause the resolver built.
function installTranslations(rows: TranslationRow[]) {
  mocks.translationFindMany.mockImplementation(async (args: { where: Record<string, unknown> }) => {
    const where = args.where as {
      entityType: string;
      entityId: { in: number[] };
      iso6391?: { in: string[] };
    };
    return rows.filter(
      (r) =>
        r.entityType === where.entityType &&
        where.entityId.in.includes(r.entityId) &&
        (!where.iso6391 || where.iso6391.in.includes(r.iso6391)),
    );
  });
}

beforeEach(() => {
  mocks.movieFindMany.mockReset();
  mocks.tvFindMany.mockReset();
  mocks.translationFindMany.mockReset();
  mocks.movieFindMany.mockResolvedValue([]);
  mocks.tvFindMany.mockResolvedValue([]);
  mocks.translationFindMany.mockResolvedValue([]);
});

describe('resolveLocalizedTitles', () => {
  it('keeps movie and tv titles separate when tmdbId collides', async () => {
    installTranslations([thTitle('movie', 1, 'Movie A (th)'), thTitle('tv', 2, 'Show B (th)')]);

    const result = await resolveLocalizedTitles('th', [
      { id: 1, tmdbId: 100, type: 'movie', title: 'Movie A' },
      { id: 2, tmdbId: 100, type: 'tv', name: 'Show B' },
    ]);

    expect(result['movie:100']).toBe('Movie A (th)');
    expect(result['tv:100']).toBe('Show B (th)');
  });

  it('fast path: id+title items skip the movie/tv re-lookup', async () => {
    installTranslations([thTitle('movie', 1, 'Movie A (th)')]);

    const result = await resolveLocalizedTitles('th', [
      { id: 1, tmdbId: 100, type: 'movie', title: 'Movie A' },
      { id: 2, tmdbId: 200, type: 'tv', name: 'Show B' },
    ]);

    expect(mocks.movieFindMany).not.toHaveBeenCalled();
    expect(mocks.tvFindMany).not.toHaveBeenCalled();
    expect(result['movie:100']).toBe('Movie A (th)');
    expect(result['tv:200']).toBe('Show B');
  });

  it('dedupe: duplicate type:tmdbId entries resolve once, first wins', async () => {
    installTranslations([]);

    const result = await resolveLocalizedTitles('th', [
      { id: 1, tmdbId: 100, type: 'movie', title: 'First Title' },
      { id: 999, tmdbId: 100, type: 'movie', title: 'Duplicate Title' },
    ]);

    expect(result['movie:100']).toBe('First Title');
    const wheres = mocks.translationFindMany.mock.calls.map((c) => c[0].where);
    const movieWhere = wheres.find((w) => w.entityType === 'movie');
    expect(movieWhere?.entityId.in).toEqual([1]);
  });

  it('locale filter on: restricts translations to [locale, en], deduped for en', async () => {
    installTranslations([]);

    await resolveLocalizedTitles('th', [{ id: 1, tmdbId: 100, type: 'movie', title: 'Movie A' }], {
      filterTranslationsByLocale: true,
    });
    let where = mocks.translationFindMany.mock.calls[0][0].where;
    expect(where.iso6391).toEqual({ in: ['th', 'en'] });

    mocks.translationFindMany.mockClear();
    await resolveLocalizedTitles('en', [{ id: 1, tmdbId: 100, type: 'movie', title: 'Movie A' }], {
      filterTranslationsByLocale: true,
    });
    where = mocks.translationFindMany.mock.calls[0][0].where;
    expect(where.iso6391).toEqual({ in: ['en'] });
  });

  it('locale filter off: translations query has no iso6391 key', async () => {
    installTranslations([]);

    await resolveLocalizedTitles('th', [{ id: 1, tmdbId: 100, type: 'movie', title: 'Movie A' }]);

    const where = mocks.translationFindMany.mock.calls[0][0].where;
    expect('iso6391' in where).toBe(false);
  });
});
