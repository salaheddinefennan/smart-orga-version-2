/**
 * Converts a trip title into a clean URL slug:
 * - Lowercase Latin characters, numbers, and hyphens only
 * - Strips accents/diacritics and special characters
 */
export function slugifyTripTitle(title: string): string {
  if (!title || typeof title !== 'string') return '';
  return title
    .replace(/[œŒ]/g, 'oe')
    .replace(/[æÆ]/g, 'ae')
    .replace(/ß/g, 'ss')
    .replace(/[łŁ]/g, 'l')
    .replace(/[øØ]/g, 'o')
    .replace(/[đĐ]/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-')
    .slice(0, 100)
    .replace(/-+$/g, '');
}

/**
 * Generates a unique URL slug from the trip title against existing trip slugs.
 * If the base slug is already taken, appends -2, -3, etc.
 */
export function generateUniqueTripSlug(
  title: string,
  existingSlugs: Iterable<string>,
  fallbackSeed?: string,
): string {
  const taken = new Set(
    Array.from(existingSlugs, (s) => (typeof s === 'string' ? s.trim().toLowerCase() : '')).filter(
      Boolean,
    ),
  );

  let base = slugifyTripTitle(title);
  if (base.length < 2) {
    const fallbackBase = fallbackSeed ? slugifyTripTitle(fallbackSeed) : '';
    base =
      fallbackBase.length >= 2
        ? fallbackBase
        : `sejour-${Math.random().toString(36).slice(2, 6)}`;
  }

  if (!taken.has(base)) {
    return base;
  }

  let counter = 2;
  let candidate = `${base.slice(0, 110)}-${counter}`;
  while (taken.has(candidate)) {
    counter += 1;
    candidate = `${base.slice(0, 110)}-${counter}`;
  }
  return candidate;
}
