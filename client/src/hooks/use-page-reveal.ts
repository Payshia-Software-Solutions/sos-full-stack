"use client";

import { useEffect, useLayoutEffect, type RefObject } from "react";
import { nextTurn, startTurns } from "@/lib/reveal";

// Before the paint, so the new page does not flash first. The server has no layout and would warn.
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** What loads later than this comes in at once. */
const ARRIVAL_MS = 12_000;
const MOST_ROWS = 40;
const DEEPEST = 6;
/** Lower than this it is one item, with all that is in it. */
const SMALL_PX = 90;
const WHOLE = "table, form, svg, canvas, img, video, iframe, p, h1, h2, h3, a, button, li, tr, [role=dialog], [role=tablist]";
/** Parts of controls and charts, and what brings itself in. */
const LEAVE = "a, button, svg, canvas, label, [contenteditable], [data-revealed], [data-no-reveal]";

const isClear = (color: string) => color === "transparent" || color === "rgba(0, 0, 0, 0)";

/** The items of a page: its cards, headings and rows. An element that only holds others is not an item itself. */
const itemsIn = (element: Element, pageWidth: number, depth = 0): HTMLElement[] => {
  if (!(element instanceof HTMLElement) || element.matches("canvas, [data-revealed], [data-no-reveal]")) return [];
  if (!element.offsetHeight) return [];
  const style = getComputedStyle(element);
  if (style.position === "fixed" || style.position === "absolute") return [];

  // As wide as the page it is the ground of the page, and not a card on it
  const isBox = element.offsetWidth < pageWidth && (parseFloat(style.borderTopWidth) > 0 || style.boxShadow !== "none" || !isClear(style.backgroundColor));
  const isRow = style.display.endsWith("flex") && !style.flexDirection.startsWith("column") && style.flexWrap === "nowrap";
  if (depth < DEEPEST && !isBox && !isRow && element.children.length && element.offsetHeight >= SMALL_PX && !element.matches(WHOLE)) {
    return [...element.children].flatMap((child) => itemsIn(child, pageWidth, depth + 1));
  }
  const rows = element.matches("tr") ? [] : [...element.querySelectorAll<HTMLElement>("tbody > tr")].slice(0, MOST_ROWS);
  return [element, ...rows];
};

/**
 * Brings in the items of every page one after the other: at once for what is on the screen, and when you scroll
 * to it for the rest. It also does this for data that loads a moment later. It stops with the first click or
 * key, so that searching, sorting and games answer at once. Nothing is ever hidden: without this the page is complete.
 * Put data-no-reveal on what must not move.
 */
export function usePageReveal(page: RefObject<HTMLElement | null>, pathname: string) {
  useBeforePaint(() => {
    const root = page.current;
    if (!root || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    startTurns();
    const seen = new WeakSet<Element>();
    const running = new Set<Animation>();

    const comeIn = (item: HTMLElement) => {
      // `translate` and not `transform`, which the item may use itself
      const animation = item.animate([{ opacity: 0, translate: "0 12px" }, {}], {
        duration: 300, delay: nextTurn(performance.now()), easing: "cubic-bezier(0.22, 1, 0.36, 1)", fill: "backwards",
      });
      running.add(animation);
      animation.onfinish = () => running.delete(animation);
    };

    const scrolledTo = new IntersectionObserver((entries) => {
      for (const { isIntersecting, target } of entries) {
        if (!isIntersecting) continue;
        scrolledTo.unobserve(target);
        comeIn(target as HTMLElement);
      }
    });
    const add = (elements: Iterable<Element>) => {
      const bottom = root.getBoundingClientRect().bottom;
      const items = [...elements].flatMap((element) => itemsIn(element, root.clientWidth)).filter((item) => !seen.has(item));
      // Read all places first: an animation in between would make the browser work out the layout again and again
      const places = items.map((item) => item.getBoundingClientRect());
      items.forEach((item, index) => {
        if (seen.has(item)) return;
        seen.add(item);
        if (places[index].top >= bottom) scrolledTo.observe(item);
        else if (places[index].bottom > 0) comeIn(item);
      });
    };

    add(root.children);
    const loaded = new MutationObserver((changes) => {
      const added = new Set<Element>();
      for (const change of changes) {
        if ((change.target as Element).closest(LEAVE)) continue;
        for (const node of change.addedNodes) if (node instanceof Element && node.isConnected) added.add(node);
      }
      add([...added].filter((element) => ![...added].some((other) => other !== element && other.contains(element))));
    });
    loaded.observe(root, { childList: true, subtree: true });

    const stop = () => loaded.disconnect();
    const timer = setTimeout(stop, ARRIVAL_MS);
    const listeners = new AbortController();
    for (const event of ["click", "keydown", "input"]) window.addEventListener(event, stop, { capture: true, signal: listeners.signal });
    return () => {
      stop();
      clearTimeout(timer);
      listeners.abort();
      scrolledTo.disconnect();
      running.forEach((animation) => animation.cancel());
    };
  }, [page, pathname]);
}
