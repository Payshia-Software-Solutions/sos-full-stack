type Span = { left: number; right: number };

/** The last free part between `left` and `right` that is at least `need` wide, or null. */
export const lastGap = (taken: Span[], left: number, right: number, need: number): Span | null => {
  let found: Span | null = null;
  let from = left;
  for (const span of [...taken].sort((a, b) => a.left - b.left).concat({ left: right, right })) {
    const to = Math.min(span.left, right);
    if (to - from >= need) found = { left: from, right: to };
    from = Math.max(from, span.right);
  }
  return found;
};

/** The bar at the top of the page ends here. */
const TOP = 68;
const GAP = 16;
const THINGS = "button, input, select, textarea, img, svg, canvas:not(.snow-canvas), video, .animate-pulse";

/**
 * A free place for Santa beside the title of the page, or null when there is none: a button or text is in the way, the
 * title is scrolled away, or it is a phone.
 */
export function findSantaStop(width: number, height: number): { x: number; y: number } | null {
  if (window.innerWidth < 768) return null;
  const page = document.querySelector("main");
  const title = [...(page?.querySelectorAll("h1, h2") ?? [])].find((heading) => heading.getBoundingClientRect().width > 1)?.getBoundingClientRect();
  if (!page || !title || title.top < 48 || title.bottom > window.innerHeight - height) return null;

  // A little lower than the middle of the title: under it there is mostly a line of text
  const y = Math.max(TOP, title.top + title.height / 2 + 12 - height / 2);
  const top = y + 8;
  const bottom = y + height - 8;
  const taken: Span[] = [];
  const take = ({ left, right, top: from, bottom: to, width: wide }: DOMRect) => {
    if (wide > 1 && from < bottom && to > top) taken.push({ left: left - GAP, right: right + GAP });
  };
  page.querySelectorAll(THINGS).forEach((thing) => take(thing.getBoundingClientRect()));
  const texts = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (texts.nextNode()) {
    const text = texts.currentNode;
    if (!text.nodeValue?.trim()) continue;
    range.selectNodeContents(text);
    for (const line of range.getClientRects()) take(line);
  }

  const { left, right } = page.getBoundingClientRect();
  const gap = lastGap(taken, left + GAP, right - 2 * GAP, width);
  return gap && { x: gap.right - width, y };
}
