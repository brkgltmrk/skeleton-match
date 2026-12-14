// Pure functions: no DOM access, safe in Node.js (SSR, build scripts, tests).

/** Template format version. */
export const VERSION = 1;

/** Kinds of bones a template can hold. */
export const KINDS = Object.freeze(['block', 'text', 'circle']);

/**
 * @typedef {{x: number, y: number, w: number, h: number, r: number, kind: 'block'|'text'|'circle'}} Box
 * @typedef {{version: number, width: number, height: number, radius: number, boxes: Box[]}} Template
 * @typedef {{left: number, top: number, width: number, height: number}} Rect
 * @typedef {{target: string, index: number|null, kind: string|null, prop: string, skeleton: number, real: number, delta: number}} Diff
 */

const isNum = (v) => typeof v === 'number' && Number.isFinite(v);

function round(value, digits) {
  const f = 10 ** digits;
  const r = Math.round(value * f) / f;
  return r === 0 ? 0 : r; // no -0
}

/**
 * Reads a computed border-radius ("8px", "50%", "8px 4px") as pixels.
 * @param {string|undefined|null} value
 * @param {number} width
 * @param {number} height
 * @returns {number}
 */
export function parseRadius(value, width = 0, height = 0) {
  if (typeof value !== 'string' || value.trim() === '') {
    return 0;
  }
  const first = value.trim().split(/\s+/)[0];
  const n = parseFloat(first);
  if (!Number.isFinite(n) || n <= 0) {
    return 0;
  }
  return first.endsWith('%') ? (n / 100) * Math.min(width, height) : n;
}

/**
 * Joins the rectangles of one text into one rectangle per visual line.
 * (Range#getClientRects() returns one rectangle per inline fragment.)
 * @param {Iterable<Rect>} rects
 * @returns {Rect[]}
 */
export function mergeLines(rects) {
  const sorted = [...rects]
    .filter((r) => r && isNum(r.left) && isNum(r.top) && r.width > 0 && r.height > 0)
    .sort((a, b) => a.top - b.top || a.left - b.left);

  /** @type {{left: number, top: number, right: number, bottom: number}[]} */
  const lines = [];
  for (const r of sorted) {
    const line = lines.find((l) => {
      const overlap = Math.min(l.bottom, r.top + r.height) - Math.max(l.top, r.top);
      return overlap > Math.min(l.bottom - l.top, r.height) / 2;
    });
    if (line) {
      line.left = Math.min(line.left, r.left);
      line.top = Math.min(line.top, r.top);
      line.right = Math.max(line.right, r.left + r.width);
      line.bottom = Math.max(line.bottom, r.top + r.height);
    } else {
      lines.push({ left: r.left, top: r.top, right: r.left + r.width, bottom: r.top + r.height });
    }
  }
  return lines.map((l) => ({ left: l.left, top: l.top, width: l.right - l.left, height: l.bottom - l.top }));
}

/** Cuts line rectangles to the element's box (overflowing or ellipsised text reports its full width). */
function clipLines(lines, rect) {
  const right = rect.left + rect.width;
  const bottom = rect.top + rect.height;
  const out = [];
  for (const l of lines) {
    const left = Math.max(l.left, rect.left);
    const top = Math.max(l.top, rect.top);
    const width = Math.min(l.left + l.width, right) - left;
    const height = Math.min(l.top + l.height, bottom) - top;
    if (width > 0 && height > 0) out.push({ left, top, width, height });
  }
  return out;
}

/**
 * Builds a template from viewport rectangles (e.g. getBoundingClientRect()).
 * Text items with `lines` produce one bone per line, clipped to the item's box.
 *
 * @param {Rect & {radius?: number}} root
 * @param {Array<Rect & {radius?: number, kind?: string, lines?: Rect[]}>} items
 * @param {{precision?: number}} [options]
 * @returns {Template}
 */
export function fromRects(root, items = [], { precision = 2 } = {}) {
  if (!root || !isNum(root.left) || !isNum(root.top) || !isNum(root.width) || !isNum(root.height)) {
    throw new TypeError('fromRects: root must have numeric left, top, width and height.');
  }
  if (root.width < 0 || root.height < 0) {
    throw new TypeError('fromRects: root size cannot be negative.');
  }
  if (!Array.isArray(items)) {
    throw new TypeError('fromRects: items must be an array.');
  }

  const box = (rect, r, kind) => ({
    x: round(rect.left - root.left, precision),
    y: round(rect.top - root.top, precision),
    w: round(rect.width, precision),
    h: round(rect.height, precision),
    r: round(Math.min(r, rect.width / 2, rect.height / 2), precision),
    kind,
  });

  const boxes = [];
  for (const item of items) {
    if (!item || !isNum(item.left) || !isNum(item.top) || !isNum(item.width) || !isNum(item.height)) {
      throw new TypeError('fromRects: every item needs numeric left, top, width and height.');
    }
    const kind = KINDS.includes(item.kind) ? item.kind : 'block';
    const r = isNum(item.radius) && item.radius > 0 ? item.radius : 0;
    const lines = kind === 'text' && Array.isArray(item.lines) ? clipLines(mergeLines(item.lines), item) : [];
    if (lines.length > 0) {
      for (const line of lines) boxes.push(box(line, r, 'text'));
    } else {
      boxes.push(box(item, r, kind));
    }
  }

  const radius = isNum(root.radius) && root.radius > 0 ? root.radius : 0;
  return {
    version: VERSION,
    width: round(root.width, precision),
    height: round(root.height, precision),
    radius: round(Math.min(radius, root.width / 2, root.height / 2), precision),
    boxes,
  };
}

/**
 * Throws a TypeError unless `template` is a valid template.
 * @param {unknown} template
 * @returns {asserts template is Template}
 */
export function assertTemplate(template) {
  const bad = (why) => {
    throw new TypeError(`Invalid skeleton template: ${why}.`);
  };
  if (!template || typeof template !== 'object') bad('not an object');
  if (template.version !== VERSION) bad(`unsupported version ${String(template.version)}`);
  for (const key of ['width', 'height', 'radius']) {
    if (!isNum(template[key]) || template[key] < 0) bad(`${key} must be a number >= 0`);
  }
  if (!Array.isArray(template.boxes)) bad('boxes must be an array');
  template.boxes.forEach((b, i) => {
    if (!b || typeof b !== 'object') bad(`box ${i} is not an object`);
    for (const key of ['x', 'y']) if (!isNum(b[key])) bad(`box ${i} ${key} must be a number`);
    for (const key of ['w', 'h', 'r']) if (!isNum(b[key]) || b[key] < 0) bad(`box ${i} ${key} must be a number >= 0`);
    if (!KINDS.includes(b.kind)) bad(`box ${i} kind must be one of ${KINDS.join(', ')}`);
  });
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escapeAttr = (s) => String(s).replace(/[&<>"']/g, (c) => ESCAPES[c]);

/**
 * Renders a template as an HTML string (for SSR, or innerHTML).
 *
 * unit "px":  fixed size, exactly the measured pixels.
 * unit "cqw": fluid; every value is a share of the skeleton's width, so one
 *             template fits a grid or carousel cell of any width. The root
 *             becomes an inline-size container with the measured aspect ratio.
 *
 * @param {Template} template
 * @param {{unit?: 'px'|'cqw', className?: string, boneClassName?: string, name?: string, animate?: boolean}} [options]
 * @returns {string}
 */
export function toHTML(template, { unit = 'px', className = 'sk', boneClassName = 'sk-bone', name = '', animate = true } = {}) {
  assertTemplate(template);
  if (unit !== 'px' && unit !== 'cqw') {
    throw new TypeError(`toHTML: unit must be "px" or "cqw", got "${String(unit)}".`);
  }
  const W = template.width;
  if (unit === 'cqw' && W === 0) {
    throw new TypeError('toHTML: a template with width 0 cannot use cqw units.');
  }

  const len = unit === 'px' ? (v) => `${round(v, 2)}px` : (v) => `${round((v / W) * 100, 3)}cqw`;

  let rootStyle =
    unit === 'px'
      ? `width:${len(W)};height:${len(template.height)};`
      : template.height > 0
        ? `width:100%;aspect-ratio:${W}/${template.height};`
        : 'width:100%;height:0;';
  if (template.radius > 0) {
    // A container cannot size itself in its own cq units, so the root radius stays in px.
    rootStyle += `border-radius:${round(template.radius, 2)}px;`;
  }

  const attrs = [
    `class="${escapeAttr(className)}"`,
    'data-sk-root=""',
    `data-sk-unit="${unit}"`,
    name !== '' ? `data-sk-name="${escapeAttr(name)}"` : '',
    animate ? '' : 'data-sk-animate="false"',
    'aria-hidden="true"',
    `style="${rootStyle}"`,
  ].filter(Boolean);

  let html = `<div ${attrs.join(' ')}>`;
  for (const b of template.boxes) {
    const radius = b.kind === 'circle' ? '50%' : b.r > 0 ? len(b.r) : '';
    html +=
      `<div class="${escapeAttr(boneClassName)}" data-sk="${b.kind}" style="` +
      `left:${len(b.x)};top:${len(b.y)};width:${len(b.w)};height:${len(b.h)};` +
      (radius ? `border-radius:${radius};` : '') +
      '"></div>';
  }
  return `${html}</div>`;
}

/**
 * Differences between a skeleton and the real content, both as templates.
 * Box-by-box comparison only happens when the real template has boxes.
 * The width of text lines depends on the words, not the layout, so it is
 * ignored unless `textWidth` is true.
 *
 * @param {Template} skeleton
 * @param {Template} real
 * @param {{tolerance?: number, textWidth?: boolean}} [options] differences up to `tolerance` px are ignored
 * @returns {Diff[]}
 */
export function compare(skeleton, real, { tolerance = 1, textWidth = false } = {}) {
  assertTemplate(skeleton);
  assertTemplate(real);
  if (!isNum(tolerance) || tolerance < 0) {
    throw new TypeError('compare: tolerance must be a number >= 0.');
  }

  /** @type {Diff[]} */
  const diffs = [];
  const check = (target, index, kind, prop, a, b) => {
    const delta = round(b - a, 2);
    if (Math.abs(delta) > tolerance) {
      diffs.push({ target, index, kind, prop, skeleton: a, real: b, delta });
    }
  };

  check('root', null, null, 'width', skeleton.width, real.width);
  check('root', null, null, 'height', skeleton.height, real.height);

  if (real.boxes.length > 0) {
    const n = skeleton.boxes.length;
    const m = real.boxes.length;
    if (n !== m) {
      diffs.push({ target: 'boxes', index: null, kind: null, prop: 'count', skeleton: n, real: m, delta: m - n });
    }
    for (let i = 0; i < Math.min(n, m); i++) {
      const a = skeleton.boxes[i];
      const b = real.boxes[i];
      for (const prop of ['x', 'y', 'w', 'h']) {
        if (prop === 'w' && !textWidth && a.kind === 'text' && b.kind === 'text') continue;
        check('box', i, a.kind, prop, a[prop], b[prop]);
      }
    }
  }
  return diffs;
}

const PROP_NAMES = { width: 'width', height: 'height', x: 'x', y: 'y', w: 'width', h: 'height', count: 'count' };

/**
 * Human-readable report, one line per difference.
 * @param {Diff[]} diffs
 * @param {{name?: string, tolerance?: number}} [options]
 * @returns {string}
 */
export function formatReport(diffs, { name = '', tolerance = 1 } = {}) {
  const label = `[skeleton-match]${name ? ` ${name}:` : ''}`;
  if (diffs.length === 0) {
    return `${label} skeleton matches the content (±${tolerance}px).`;
  }
  const lines = diffs.map((d) => {
    const sign = d.delta > 0 ? '+' : '';
    if (d.prop === 'count') {
      return `  bone count: skeleton ${d.skeleton}, real ${d.real} (${sign}${d.delta})`;
    }
    const where = d.target === 'root' ? 'root' : `box ${d.index} (${d.kind})`;
    return `  ${where} ${PROP_NAMES[d.prop]}: skeleton ${d.skeleton}px, real ${d.real}px (${sign}${d.delta}px)`;
  });
  return `${label} ${diffs.length} difference${diffs.length === 1 ? '' : 's'} over ±${tolerance}px\n${lines.join('\n')}`;
}
