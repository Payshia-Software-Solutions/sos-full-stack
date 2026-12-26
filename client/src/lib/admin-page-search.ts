/** Search for the "Find a page" window. */
export type SearchablePage = { href: string; title: string; description: string; app: string };

const words = (text: string) => text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const squash = (text: string) => words(text).join("");
/** "payments" also finds "payment" */
const singular = (word: string) => (word.length > 3 ? word.replace(/s$/, "") : word);

export const searchWords = (query: string) => words(query).map(singular);

const startsAWord = (text: string, word: string) => words(text).some((w) => w.startsWith(word));

const scoreWord = (page: SearchablePage, word: string): number => {
  if (startsAWord(page.title, word)) return 10;
  if (squash(page.title).includes(word)) return 6;
  if (startsAWord(page.app, word)) return 4;
  if (startsAWord(page.description, word)) return 2;
  return 0;
};

/** True when the letters appear in this order, so "paymnt" still finds "Payment". */
const hasLettersInOrder = (text: string, letters: string) => {
  let i = 0;
  for (const letter of text) if (letter === letters[i]) i++;
  return i === letters.length;
};

/** Pages that match every word, best first. A title counts more than its app, and that more than the description. */
export function searchPages<T extends SearchablePage>(pages: T[], query: string): T[] {
  const wanted = searchWords(query);
  if (wanted.length === 0) return [];

  const whole = wanted.join("");
  const matches = pages
    .map((page) => {
      const scores = wanted.map((word) => scoreWord(page, word));
      const total = scores.reduce((sum, score) => sum + score, 0) + (squash(page.title).startsWith(whole) ? 5 : 0)
        + (searchWords(page.title).join("") === whole ? 1 : 0);
      return { page, score: scores.includes(0) ? 0 : total };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score);
  if (matches.length > 0) return matches.map(({ page }) => page);

  return whole.length < 3 ? [] : pages.filter((page) => hasLettersInOrder(squash(page.title), whole));
}

/** The title cut into parts, with the parts that match the query marked. */
export function markMatches(title: string, query: string): { text: string; match: boolean }[] {
  const wanted = searchWords(query);
  if (wanted.length === 0) return [{ text: title, match: false }];
  // The words hold only letters and digits, so they need no escaping. Longest first, so it wins.
  const pattern = new RegExp(`\\b(${[...wanted].sort((a, b) => b.length - a.length).join("|")})`, "gi");
  return title.split(pattern).map((text, i) => ({ text, match: i % 2 === 1 })).filter(({ text }) => text);
}
