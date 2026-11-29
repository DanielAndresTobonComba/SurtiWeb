// Shared by every search box (products, accounts): same minimum length and
// same accent/case-insensitive matching.

export const MIN_SEARCH_LENGTH = 2;

/** Lowercases and strips accents: "Tobón" → "tobon". */
export function normalize(text) {
  return String(text || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}
