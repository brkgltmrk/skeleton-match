import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { VERSION, assertTemplate, compare, formatReport, fromRects, mergeLines, parseRadius, toHTML } from '../src/core.js';

const card = () =>
  fromRects({ left: 100, top: 50, width: 200, height: 340, radius: 12 }, [
    { left: 100, top: 50, width: 200, height: 300, radius: 12, kind: 'block' },
    {
      left: 108, top: 358, width: 184, height: 32, kind: 'text',
      lines: [
        { left: 108, top: 358, width: 120, height: 16 },
        { left: 228, top: 358, width: 50, height: 16 },
        { left: 108, top: 374, width: 90, height: 16 },
      ],
    },
  ]);

describe('parseRadius', () => {
  test('pixels, percent and shorthand', () => {
    assert.equal(parseRadius('8px', 100, 50), 8);
    assert.equal(parseRadius('50%', 100, 40), 20);
    assert.equal(parseRadius('8px 4px', 100, 50), 8);
    assert.equal(parseRadius('0px', 10, 10), 0);
  });

  test('empty and invalid values', () => {
    assert.equal(parseRadius(''), 0);
    assert.equal(parseRadius(undefined), 0);
    assert.equal(parseRadius('auto'), 0);
    assert.equal(parseRadius('-4px'), 0);
  });
});

describe('mergeLines', () => {
  test('joins fragments on the same line', () => {
    assert.deepEqual(
      mergeLines([
        { left: 10, top: 0, width: 50, height: 20 },
        { left: 60, top: 1, width: 30, height: 18 },
        { left: 10, top: 20, width: 40, height: 20 },
      ]),
      [
        { left: 10, top: 0, width: 80, height: 20 },
        { left: 10, top: 20, width: 40, height: 20 },
      ],
    );
  });

  test('drops empty rectangles and sorts by position', () => {
    assert.deepEqual(
      mergeLines([
        { left: 0, top: 30, width: 10, height: 10 },
        { left: 0, top: 0, width: 0, height: 10 },
        { left: 0, top: 0, width: 10, height: 10 },
        null,
      ]),
      [
        { left: 0, top: 0, width: 10, height: 10 },
        { left: 0, top: 30, width: 10, height: 10 },
      ],
    );
  });

  test('empty input', () => {
    assert.deepEqual(mergeLines([]), []);
  });
});

describe('fromRects', () => {
  test('boxes are relative to the root, text is split into lines', () => {
    assert.deepEqual(card(), {
      version: VERSION,
      width: 200,
      height: 340,
      radius: 12,
      boxes: [
        { x: 0, y: 0, w: 200, h: 300, r: 12, kind: 'block' },
        { x: 8, y: 308, w: 170, h: 16, r: 0, kind: 'text' },
        { x: 8, y: 324, w: 90, h: 16, r: 0, kind: 'text' },
      ],
    });
  });

  test('line rectangles are clipped to the element (ellipsis, overflow)', () => {
    const t = fromRects({ left: 0, top: 0, width: 100, height: 40 }, [
      { left: 10, top: 10, width: 50, height: 20, kind: 'text', lines: [{ left: 10, top: 10, width: 400, height: 20 }, { left: 10, top: 30, width: 40, height: 20 }] },
    ]);
    assert.deepEqual(t.boxes, [{ x: 10, y: 10, w: 50, h: 20, r: 0, kind: 'text' }]);
  });

  test('text without line rectangles keeps the element box', () => {
    const t = fromRects({ left: 0, top: 0, width: 10, height: 10 }, [{ left: 1, top: 2, width: 3, height: 4, kind: 'text', lines: [] }]);
    assert.deepEqual(t.boxes, [{ x: 1, y: 2, w: 3, h: 4, r: 0, kind: 'text' }]);
  });

  test('sub-pixel values are rounded, radius is capped at half the size', () => {
    const t = fromRects({ left: 0.123, top: 0, width: 33.3333, height: 20 }, [
      { left: 10.4567, top: 0.005, width: 10, height: 10, radius: 999, kind: 'circle' },
    ]);
    assert.equal(t.width, 33.33);
    assert.deepEqual(t.boxes[0], { x: 10.33, y: 0.01, w: 10, h: 10, r: 5, kind: 'circle' });
  });

  test('unknown kinds become block; no -0', () => {
    const t = fromRects({ left: 5, top: 5, width: 10, height: 10 }, [{ left: 5, top: 5, width: 1, height: 1, kind: 'emoji 🎉' }]);
    assert.equal(t.boxes[0].kind, 'block');
    assert.ok(Object.is(t.boxes[0].x, 0));
  });

  test('empty input gives a root-only template', () => {
    assert.deepEqual(fromRects({ left: 0, top: 0, width: 0, height: 0 }), { version: VERSION, width: 0, height: 0, radius: 0, boxes: [] });
  });

  test('rejects invalid input', () => {
    assert.throws(() => fromRects(null), TypeError);
    assert.throws(() => fromRects({ left: 0, top: 0, width: -1, height: 1 }), TypeError);
    assert.throws(() => fromRects({ left: 0, top: 0, width: NaN, height: 1 }), TypeError);
    assert.throws(() => fromRects({ left: 0, top: 0, width: 1, height: 1 }, 'x'), TypeError);
    assert.throws(() => fromRects({ left: 0, top: 0, width: 1, height: 1 }, [{ left: 0 }]), TypeError);
  });
});

describe('assertTemplate', () => {
  test('accepts a valid template', () => {
    assert.doesNotThrow(() => assertTemplate(card()));
  });

  const invalid = {
    null: null,
    'wrong version': { ...card(), version: 2 },
    'negative width': { ...card(), width: -1 },
    'boxes missing': { ...card(), boxes: undefined },
    'bad kind': { ...card(), boxes: [{ x: 0, y: 0, w: 1, h: 1, r: 0, kind: 'image' }] },
    'NaN in box': { ...card(), boxes: [{ x: NaN, y: 0, w: 1, h: 1, r: 0, kind: 'block' }] },
    'Infinity in box': { ...card(), boxes: [{ x: 0, y: 0, w: Infinity, h: 1, r: 0, kind: 'block' }] },
  };
  for (const [name, value] of Object.entries(invalid)) {
    test(`rejects ${name}`, () => assert.throws(() => assertTemplate(value), TypeError));
  }
});

describe('toHTML', () => {
  test('px output reproduces the measured pixels', () => {
    assert.equal(
      toHTML(card()),
      '<div class="sk" data-sk-root="" data-sk-unit="px" aria-hidden="true" style="width:200px;height:340px;border-radius:12px;">' +
        '<div class="sk-bone" data-sk="block" style="left:0px;top:0px;width:200px;height:300px;border-radius:12px;"></div>' +
        '<div class="sk-bone" data-sk="text" style="left:8px;top:308px;width:170px;height:16px;"></div>' +
        '<div class="sk-bone" data-sk="text" style="left:8px;top:324px;width:90px;height:16px;"></div>' +
        '</div>',
    );
  });

  test('cqw output scales with the container width', () => {
    const html = toHTML(card(), { unit: 'cqw' });
    assert.match(html, /^<div class="sk" data-sk-root="" data-sk-unit="cqw" aria-hidden="true" style="width:100%;aspect-ratio:200\/340;border-radius:12px;">/);
    assert.match(html, /left:0cqw;top:0cqw;width:100cqw;height:150cqw;border-radius:6cqw;/);
    assert.match(html, /left:4cqw;top:154cqw;width:85cqw;height:8cqw;/);
  });

  test('circles use 50% radius', () => {
    const t = fromRects({ left: 0, top: 0, width: 40, height: 40 }, [{ left: 0, top: 0, width: 40, height: 40, kind: 'circle' }]);
    assert.match(toHTML(t), /data-sk="circle" style="[^"]*border-radius:50%;"/);
  });

  test('escapes class names and names, including Turkish text and emoji', () => {
    const html = toHTML(card(), { className: 'sk "x" <y>', name: 'Kartlar İçin 🎬 & ŞĞÜ' });
    assert.match(html, /class="sk &quot;x&quot; &lt;y&gt;"/);
    assert.match(html, /data-sk-name="Kartlar İçin 🎬 &amp; ŞĞÜ"/);
  });

  test('animate: false', () => {
    assert.match(toHTML(card(), { animate: false }), /data-sk-animate="false"/);
  });

  test('empty template', () => {
    const t = fromRects({ left: 0, top: 0, width: 100, height: 0 });
    assert.equal(toHTML(t), '<div class="sk" data-sk-root="" data-sk-unit="px" aria-hidden="true" style="width:100px;height:0px;"></div>');
    assert.match(toHTML(t, { unit: 'cqw' }), /style="width:100%;height:0;"/);
  });

  test('rejects bad units and zero-width cqw', () => {
    assert.throws(() => toHTML(card(), { unit: 'em' }), TypeError);
    assert.throws(() => toHTML(fromRects({ left: 0, top: 0, width: 0, height: 10 }), { unit: 'cqw' }), TypeError);
    assert.throws(() => toHTML({}), TypeError);
  });

  test('very large templates render quickly', () => {
    const items = Array.from({ length: 20_000 }, (_, i) => ({ left: 0, top: i * 10, width: 100, height: 8, kind: 'text' }));
    const t = fromRects({ left: 0, top: 0, width: 100, height: 200_000 }, items);
    const start = performance.now();
    const html = toHTML(t, { unit: 'cqw' });
    assert.equal(html.match(/sk-bone/g).length, 20_000);
    assert.ok(performance.now() - start < 1000);
  });
});

describe('compare', () => {
  test('identical templates have no differences', () => {
    assert.deepEqual(compare(card(), card()), []);
  });

  test('reports root and box differences above the tolerance', () => {
    const real = structuredClone(card());
    real.height = 352;
    real.boxes[1].y = 311.5;
    real.boxes[0].w = 200.8; // within ±1px

    assert.deepEqual(compare(card(), real), [
      { target: 'root', index: null, kind: null, prop: 'height', skeleton: 340, real: 352, delta: 12 },
      { target: 'box', index: 1, kind: 'text', prop: 'y', skeleton: 308, real: 311.5, delta: 3.5 },
    ]);
  });

  test('tolerance 0 reports every change', () => {
    const real = structuredClone(card());
    real.boxes[0].w = 200.5;
    assert.equal(compare(card(), real, { tolerance: 0 }).length, 1);
  });

  test('text line width is ignored unless textWidth is set', () => {
    const real = structuredClone(card());
    real.boxes[1].w = 60; // a shorter title
    assert.deepEqual(compare(card(), real), []);
    assert.deepEqual(compare(card(), real, { textWidth: true }).map((d) => d.prop), ['w']);
  });

  test('bone count mismatch', () => {
    const real = structuredClone(card());
    real.boxes.pop();
    const diffs = compare(card(), real);
    assert.deepEqual(diffs[0], { target: 'boxes', index: null, kind: null, prop: 'count', skeleton: 3, real: 2, delta: -1 });
  });

  test('real content without marked boxes is compared by size only', () => {
    const real = { ...card(), boxes: [] };
    assert.deepEqual(compare(card(), real), []);
  });

  test('rejects invalid tolerance and templates', () => {
    assert.throws(() => compare(card(), card(), { tolerance: -1 }), TypeError);
    assert.throws(() => compare(card(), null), TypeError);
  });
});

describe('formatReport', () => {
  test('no differences', () => {
    assert.equal(formatReport([], { name: 'Kart' }), '[skeleton-match] Kart: skeleton matches the content (±1px).');
  });

  test('lists every difference', () => {
    const real = structuredClone(card());
    real.height = 330;
    real.boxes[0].h = 290;
    real.boxes.push({ x: 0, y: 0, w: 1, h: 1, r: 0, kind: 'block' });
    assert.equal(
      formatReport(compare(card(), real), { name: 'Film kartı 🎬', tolerance: 1 }),
      [
        '[skeleton-match] Film kartı 🎬: 3 differences over ±1px',
        '  root height: skeleton 340px, real 330px (-10px)',
        '  bone count: skeleton 3, real 4 (+1)',
        '  box 0 (block) height: skeleton 300px, real 290px (-10px)',
      ].join('\n'),
    );
  });
});
