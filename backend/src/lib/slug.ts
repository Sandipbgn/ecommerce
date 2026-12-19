/**
 * Normalizes a string into a URL-safe lowercase kebab-case slug.
 */
export function slugify(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Resolves a unique slug from a base string, appending a numeric suffix (-2, -3, ...)
 * whenever the base slug already exists.
 */
export async function resolveUniqueSlug(
  raw: string,
  fallback: string,
  findMatchingSlugs: (base: string) => Promise<string[]>,
): Promise<string> {
  const base = slugify(raw) || fallback;
  const taken = new Set(await findMatchingSlugs(base));

  if (!taken.has(base)) {
    return base;
  }

  let suffix = 2;
  while (taken.has(`${base}-${suffix}`)) {
    suffix += 1;
  }
  return `${base}-${suffix}`;
}
