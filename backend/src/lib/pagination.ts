const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

function parsePositiveInt(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw === 'string' && raw.trim() !== '') {
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

/**
 * Extracts normalized pagination parameters from a query object.
 * Floors page at 1 and caps limit at 100 (defaults: page=1, limit=10).
 */
export function parsePagination(q: unknown): {
  page: number;
  limit: number;
  skip: number;
  take: number;
} {
  const query = q && typeof q === 'object' ? (q as Record<string, unknown>) : {};
  const rawPage = parsePositiveInt(query.page);
  const rawLimit = parsePositiveInt(query.limit);

  const page = rawPage !== null && rawPage >= 1 ? Math.floor(rawPage) : DEFAULT_PAGE;
  const limit =
    rawLimit !== null && rawLimit >= 1 ? Math.min(MAX_LIMIT, Math.floor(rawLimit)) : DEFAULT_LIMIT;

  return {
    page,
    limit,
    skip: (page - 1) * limit,
    take: limit,
  };
}

/**
 * Builds the standard pagination metadata object returned in list responses.
 */
export function pageMeta(
  total: number,
  page: number,
  limit: number,
): { total: number; page: number; limit: number; pages: number } {
  return {
    total,
    page,
    limit,
    pages: Math.ceil(total / limit),
  };
}
