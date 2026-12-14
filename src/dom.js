// Browser helpers: measuring elements, creating skeletons, auditing in development.
import { compare, formatReport, fromRects, parseRadius, toHTML } from './core.js';

const MEDIA = new Set(['IMG', 'PICTURE', 'VIDEO', 'CANVAS', 'SVG', 'IFRAME', 'OBJECT']);

const viewOf = (el) => el?.ownerDocument?.defaultView ?? globalThis;

function computedStyle(el) {
  const view = viewOf(el);
  return typeof view.getComputedStyle === 'function' ? view.getComputedStyle(el) : null;
}

function assertElement(el, fn) {
  if (!el || typeof el.getBoundingClientRect !== 'function') {
    throw new TypeError(`${fn}: expected an Element.`);
  }
}

function kindOf(el, rect, radius) {
  const attr = el.getAttribute('data-sk');
  if (attr === 'block' || attr === 'text' || attr === 'circle') {
    return attr;
  }
  if (rect.width > 0 && Math.abs(rect.width - rect.height) < 1 && radius >= rect.width / 2 - 0.5) {
    return 'circle';
  }
  if (MEDIA.has(String(el.tagName).toUpperCase())) {
    return 'block';
  }
  return (el.textContent ?? '').trim() !== '' ? 'text' : 'block';
}

function lineRects(el) {
  const doc = el.ownerDocument;
  if (!doc || typeof doc.createRange !== 'function') {
    return [];
  }
  const range = doc.createRange();
  range.selectNodeContents(el);
  const rects = Array.from(range.getClientRects(), (r) => ({ left: r.left, top: r.top, width: r.width, height: r.height }));
  range.detach?.();
  return rects;
}

/**
 * Measures an element and the descendants that match `selector` (in DOM
 * order) and returns a template. Text elements become one bone per line.
 * Elements with no size (display: none) are skipped.
 *
 * @param {Element} root
 * @param {{selector?: string, lines?: boolean, precision?: number}} [options]
 * @returns {import('./core.js').Template}
 */
export function measure(root, { selector = '[data-sk]', lines = true, precision = 2 } = {}) {
  assertElement(root, 'measure');
  const rootRect = root.getBoundingClientRect();
  const rootStyle = computedStyle(root);

  const items = [];
  for (const el of root.querySelectorAll(selector)) {
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      continue;
    }
    const radius = parseRadius(computedStyle(el)?.borderTopLeftRadius, rect.width, rect.height);
    const kind = kindOf(el, rect, radius);
    items.push({
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      radius,
      kind,
      lines: kind === 'text' && lines ? lineRects(el) : undefined,
    });
  }

  return fromRects(
    {
      left: rootRect.left,
      top: rootRect.top,
      width: rootRect.width,
      height: rootRect.height,
      radius: parseRadius(rootStyle?.borderTopLeftRadius, rootRect.width, rootRect.height),
    },
    items,
    { precision },
  );
}

/**
 * Creates a skeleton element from a template.
 * @param {import('./core.js').Template} template
 * @param {Parameters<typeof toHTML>[1] & {document?: Document}} [options]
 * @returns {HTMLElement}
 */
export function createSkeleton(template, options = {}) {
  const { document: doc = globalThis.document, ...rest } = options;
  if (!doc || typeof doc.createElement !== 'function') {
    throw new TypeError('createSkeleton: no document available; use toHTML() on the server.');
  }
  const holder = doc.createElement('template');
  holder.innerHTML = toHTML(template, rest);
  return holder.content.firstElementChild;
}

function report(diffs, { logger, name, tolerance }) {
  if (!logger) return;
  const text = formatReport(diffs, { name, tolerance });
  if (diffs.length > 0) {
    logger.warn?.(text);
  } else {
    logger.info?.(text);
  }
}

/**
 * Measures a rendered skeleton and the real content and reports the
 * differences. The skeleton's bones are compared, in order, with the real
 * element's `selector` matches.
 *
 * @param {Element} skeletonEl
 * @param {Element} realEl
 * @param {{tolerance?: number, textWidth?: boolean, selector?: string, name?: string, logger?: Pick<Console, 'warn'|'info'>|null}} [options]
 * @returns {import('./core.js').Diff[]}
 */
export function audit(skeletonEl, realEl, { tolerance = 1, textWidth = false, selector = '[data-sk]', name = '', logger = console } = {}) {
  assertElement(skeletonEl, 'audit');
  assertElement(realEl, 'audit');
  const diffs = compare(measure(skeletonEl, { selector: '[data-sk]' }), measure(realEl, { selector }), { tolerance, textWidth });
  report(diffs, { logger, name: name || skeletonEl.getAttribute('data-sk-name') || '', tolerance });
  return diffs;
}

function nextFrame(view) {
  return new Promise((resolve) => {
    if (typeof view.requestAnimationFrame === 'function') {
      view.requestAnimationFrame(() => view.requestAnimationFrame(() => resolve()));
    } else {
      setTimeout(resolve, 32);
    }
  });
}

function imagesSettled(el, timeout) {
  const pending = Array.from(el.querySelectorAll('img')).filter((img) => !img.complete);
  if (pending.length === 0) {
    return Promise.resolve();
  }
  const loads = pending.map(
    (img) =>
      new Promise((resolve) => {
        img.addEventListener('load', resolve, { once: true });
        img.addEventListener('error', resolve, { once: true });
      }),
  );
  return Promise.race([Promise.all(loads), new Promise((resolve) => setTimeout(resolve, timeout))]);
}

/**
 * Development helper. Remembers every skeleton (`[data-sk-root]`) inside
 * `container`; when a skeleton is replaced by real content at the same
 * position in the same parent, waits for its images and two frames, then
 * reports the size differences to the console.
 *
 * @param {Element} container
 * @param {{
 *   skeleton?: string, selector?: string, tolerance?: number, textWidth?: boolean, name?: string,
 *   settle?: number, logger?: Pick<Console, 'warn'|'info'>|null,
 *   onReport?: (diffs: import('./core.js').Diff[], context: {skeleton: import('./core.js').Template, real: import('./core.js').Template, element: Element, name: string}) => void
 * }} [options]
 * @returns {() => void} stops watching
 */
export function watch(
  container,
  {
    skeleton = '[data-sk-root]',
    selector = '[data-sk]',
    tolerance = 1,
    textWidth = false,
    name = '',
    settle = 3000,
    logger = console,
    onReport,
  } = {},
) {
  assertElement(container, 'watch');
  const view = viewOf(container);
  const Observer = view.MutationObserver ?? globalThis.MutationObserver;
  if (typeof Observer !== 'function') {
    throw new TypeError('watch: MutationObserver is not available.');
  }

  /** @type {Map<Element, {template: import('./core.js').Template, parent: Element, index: number, name: string}>} */
  const tracked = new Map();
  let stopped = false;

  const track = (el) => {
    const parent = el.parentElement;
    if (!parent || tracked.has(el)) return;
    tracked.set(el, {
      template: measure(el, { selector: '[data-sk]' }),
      parent,
      index: Array.prototype.indexOf.call(parent.children, el),
      name: el.getAttribute('data-sk-name') || name,
    });
  };

  const trackWithin = (node) => {
    if (node?.nodeType !== 1) return;
    if (node.matches(skeleton)) track(node);
    for (const el of node.querySelectorAll(skeleton)) track(el);
  };

  const check = async (info, real) => {
    await imagesSettled(real, settle);
    await nextFrame(view);
    if (stopped || !real.isConnected) return;
    const realTemplate = measure(real, { selector });
    const diffs = compare(info.template, realTemplate, { tolerance, textWidth });
    const label = info.name || `#${info.index}`;
    report(diffs, { logger, name: label, tolerance });
    onReport?.(diffs, { skeleton: info.template, real: realTemplate, element: real, name: label });
  };

  trackWithin(container);

  const observer = new Observer((records) => {
    const replaced = [];
    for (const record of records) {
      for (const node of record.removedNodes) {
        for (const [el, info] of tracked) {
          if (node === el || (typeof node.contains === 'function' && node.contains(el))) {
            tracked.delete(el);
            replaced.push(info);
          }
        }
      }
    }
    for (const record of records) {
      for (const node of record.addedNodes) trackWithin(node);
    }
    // Siblings may have moved; keep positions current for the next batch.
    for (const [el, info] of tracked) {
      const index = Array.prototype.indexOf.call(info.parent.children, el);
      if (index !== -1) info.index = index; // a detached skeleton keeps its last position
    }
    for (const info of replaced) {
      const real = info.parent.isConnected ? info.parent.children[info.index] : undefined;
      if (real && !real.matches(skeleton)) {
        check(info, real).catch((error) => logger?.warn?.('[skeleton-match] audit failed:', error));
      }
    }
  });
  observer.observe(container, { childList: true, subtree: true });

  return () => {
    stopped = true;
    observer.disconnect();
    tracked.clear();
  };
}
