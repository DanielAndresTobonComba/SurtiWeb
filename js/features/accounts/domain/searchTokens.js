// Firestore has no "contains" or case/accent-insensitive search, so each
// profile stores the prefixes of every word of its name and email. Searching
// is then a single `array-contains` query, e.g. "pin" finds "Tienda Los Pinos".

import { normalize } from '../../../core/search.js';

const MAX_TOKEN_LENGTH = 20;

function prefixes(word) {
  const out = [];
  for (let i = 1; i <= Math.min(word.length, MAX_TOKEN_LENGTH); i++) out.push(word.slice(0, i));
  return out;
}

export function buildSearchTokens({ displayName, email }) {
  const name = normalize(displayName);
  const mail = normalize(email);
  const words = [
    ...name.split(/[^a-z0-9ñ]+/),
    mail, // whole address, so "juan.perez@" keeps matching as you type
    ...mail.split(/[^a-z0-9ñ]+/), // "juan", "perez", "gmail", "com"
  ].filter(Boolean);
  return [...new Set(words.flatMap(prefixes))];
}

/** The single token sent to Firestore for a search term (its first word). */
export function queryToken(term) {
  const first = normalize(term).split(/\s+/)[0] || '';
  return first.slice(0, MAX_TOKEN_LENGTH);
}

/** Client-side check for the rest of a multi-word term ("tienda pinos"). */
export function matchesAllWords(account, term) {
  const haystack = normalize(`${account.displayName} ${account.email}`);
  return normalize(term)
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));
}
