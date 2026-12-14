import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { audit, createSkeleton, measure, toHTML, watch } from '../src/index.js';
import { FakeDocument } from './fake-dom.js';

/** A rendered "real" card: poster, two-line title, avatar. */
function realCard(doc, { left = 100, top = 50, titleHeight = 32 } = {}) {
  return doc.el(
    'article',
    { rect: [left, top, 200, 308 + titleHeight + 40], radius: '12px' },
    doc.el('img', { rect: [left, top, 200, 300], attrs: { 'data-sk': '' }, radius: '12px' }),
    doc.el('h3', {
      rect: [left + 8, top + 308, 184, titleHeight],
      attrs: { 'data-sk': '' },
      text: 'Yüzüklerin Efendisi 🎬',
      lines: [
        { left: left + 8, top: top + 308, width: 170, height: 16 },
        { left: left + 8, top: top + 324, width: 90, height: 16 },
      ].slice(0, titleHeight / 16),
    }),
    doc.el('span', { rect: [left + 8, top + 308 + titleHeight + 4, 32, 32], attrs: { 'data-sk': '' }, radius: '16px' }),
    doc.el('p', { rect: [left + 8, top + 308, 0, 0], attrs: { 'data-sk': '' }, text: 'hidden' }),
  );
}

/** A rendered skeleton for a template: what the browser would lay out from toHTML(). */
function renderSkeleton(doc, template, { left = 100, top = 50, name } = {}) {
  const attrs = { 'data-sk-root': '' };
  if (name) attrs['data-sk-name'] = name;
  return doc.el(
    'div',
    { rect: [left, top, template.width, template.height], attrs, radius: `${template.radius}px` },
    ...template.boxes.map((b) =>
      doc.el('div', { rect: [left + b.x, top + b.y, b.w, b.h], attrs: { 'data-sk': b.kind }, radius: `${b.r}px` }),
    ),
  );
}

const silent = () => {
  const calls = { warn: [], info: [] };
  return { calls, warn: (...a) => calls.warn.push(a.join(' ')), info: (...a) => calls.info.push(a.join(' ')) };
};

describe('measure', () => {
  test('reads boxes, kinds, radii and text lines; skips hidden elements', () => {
    const doc = new FakeDocument();
    assert.deepEqual(measure(realCard(doc)), {
      version: 1,
      width: 200,
      height: 380,
      radius: 12,
      boxes: [
        { x: 0, y: 0, w: 200, h: 300, r: 12, kind: 'block' },
        { x: 8, y: 308, w: 170, h: 16, r: 0, kind: 'text' },
        { x: 8, y: 324, w: 90, h: 16, r: 0, kind: 'text' },
        { x: 8, y: 344, w: 32, h: 32, r: 16, kind: 'circle' },
      ],
    });
  });

  test('lines: false keeps text elements as one box', () => {
    const doc = new FakeDocument();
    const t = measure(realCard(doc), { lines: false });
    assert.deepEqual(t.boxes[1], { x: 8, y: 308, w: 184, h: 32, r: 0, kind: 'text' });
  });

  test('explicit data-sk kind wins', () => {
    const doc = new FakeDocument();
    const root = doc.el('div', { rect: [0, 0, 50, 50] }, doc.el('p', { rect: [0, 0, 50, 10], attrs: { 'data-sk': 'block' }, text: 'Şimdi' }));
    assert.equal(measure(root).boxes[0].kind, 'block');
  });

  test('element without marked children gives a root-only template', () => {
    const doc = new FakeDocument();
    assert.deepEqual(measure(doc.el('div', { rect: [3, 4, 120, 80] })).boxes, []);
  });

  test('custom selector', () => {
    const doc = new FakeDocument();
    const root = doc.el('div', { rect: [0, 0, 50, 50] }, doc.el('i', { rect: [0, 0, 5, 5], attrs: { 'data-bone': '' } }));
    assert.equal(measure(root, { selector: '[data-bone]' }).boxes.length, 1);
  });

  test('rejects non-elements', () => {
    assert.throws(() => measure(null), TypeError);
    assert.throws(() => measure({}), TypeError);
  });
});

describe('createSkeleton', () => {
  test('parses toHTML output through a <template> element', () => {
    const template = { version: 1, width: 10, height: 10, radius: 0, boxes: [] };
    let html = null;
    const document = {
      createElement: (tag) => {
        assert.equal(tag, 'template');
        return {
          set innerHTML(value) {
            html = value;
          },
          content: { get firstElementChild() { return { html }; } },
        };
      },
    };
    assert.deepEqual(createSkeleton(template, { document, unit: 'cqw' }), { html: toHTML(template, { unit: 'cqw' }) });
  });

  test('throws without a document', () => {
    assert.throws(() => createSkeleton({ version: 1, width: 1, height: 1, radius: 0, boxes: [] }, { document: null }), TypeError);
  });
});

describe('audit', () => {
  test('a skeleton made from the real card matches it', () => {
    const doc = new FakeDocument();
    const real = realCard(doc);
    const logger = silent();
    const diffs = audit(renderSkeleton(doc, measure(real)), real, { logger, name: 'Kart' });
    assert.deepEqual(diffs, []);
    assert.deepEqual(logger.calls.info, ['[skeleton-match] Kart: skeleton matches the content (±1px).']);
  });

  test('reports differences when the real title wraps to one line', () => {
    const doc = new FakeDocument();
    const skeleton = renderSkeleton(doc, measure(realCard(doc)), { name: 'Film kartı' });
    const logger = silent();
    const diffs = audit(skeleton, realCard(doc, { titleHeight: 16 }), { logger });

    assert.deepEqual(
      diffs.map((d) => `${d.target}:${d.index ?? ''}:${d.prop}:${d.delta}`),
      ['root::height:-16', 'boxes::count:-1', 'box:2:y:4', 'box:2:w:-58', 'box:2:h:16'],
    );
    assert.match(logger.calls.warn[0], /^\[skeleton-match\] Film kartı: 5 differences over ±1px\n {2}root height: skeleton 380px, real 364px \(-16px\)/);
  });

  test('logger: null stays quiet', () => {
    const doc = new FakeDocument();
    const real = realCard(doc);
    assert.deepEqual(audit(renderSkeleton(doc, measure(real)), real, { logger: null }), []);
  });
});

describe('watch', () => {
  const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
  // Waits until `done()` is true instead of guessing how long the audit takes (CI runners can be slow).
  const until = async (done, timeout = 2000) => {
    const start = Date.now();
    while (!done()) {
      if (Date.now() - start > timeout) throw new Error('timed out waiting for the audit');
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
  };

  test('reports when a skeleton is replaced by real content', async () => {
    const doc = new FakeDocument();
    const template = measure(realCard(doc));
    const list = doc.el('ul', { rect: [0, 0, 1000, 1000] });
    doc.body.append(list);
    const first = renderSkeleton(doc, template, { name: 'kart-1' });
    const second = renderSkeleton(doc, template, { left: 320 });
    list.append(first, second);

    const reports = [];
    const logger = silent();
    const stop = watch(list, { logger, onReport: (diffs, ctx) => reports.push([ctx.name, diffs.length]) });

    first.replaceWith(realCard(doc));
    second.replaceWith(realCard(doc, { left: 320, titleHeight: 16 }));
    await until(() => reports.length === 2);

    assert.deepEqual(reports, [['kart-1', 0], ['#1', 5]]);
    assert.equal(logger.calls.info.length, 1);
    assert.equal(logger.calls.warn.length, 1);
    stop();
  });

  test('tracks skeletons added after watch() starts', async () => {
    const doc = new FakeDocument();
    const template = measure(realCard(doc));
    const list = doc.el('ul', { rect: [0, 0, 1000, 1000] });
    doc.body.append(list);
    const reports = [];
    const stop = watch(list, { logger: null, onReport: (diffs) => reports.push(diffs.length) });

    const late = renderSkeleton(doc, template);
    list.append(late);
    await settle();
    late.replaceWith(realCard(doc));
    await until(() => reports.length === 1);

    assert.deepEqual(reports, [0]);
    stop();
  });

  test('waits for images before measuring', async () => {
    const doc = new FakeDocument();
    const template = measure(realCard(doc));
    const list = doc.el('ul', { rect: [0, 0, 1000, 1000] });
    doc.body.append(list);
    const skeleton = renderSkeleton(doc, template);
    list.append(skeleton);
    const reports = [];
    const stop = watch(list, { logger: null, onReport: (diffs) => reports.push(diffs.length) });

    const real = realCard(doc);
    const img = real.children[0];
    img.complete = false;
    img.setRect(100, 50, 200, 0); // not loaded yet
    skeleton.replaceWith(real);
    await settle();
    assert.deepEqual(reports, [], 'still waiting for the image');

    img.setRect(100, 50, 200, 300);
    img.complete = true;
    img.dispatch('load');
    await until(() => reports.length === 1);
    assert.deepEqual(reports, [0]);
    stop();
  });

  test('ignores removals without replacement and stops cleanly', async () => {
    const doc = new FakeDocument();
    const list = doc.el('ul', { rect: [0, 0, 1000, 1000] });
    doc.body.append(list);
    const skeleton = renderSkeleton(doc, measure(realCard(doc)));
    list.append(skeleton);
    const reports = [];
    const stop = watch(list, { logger: null, onReport: () => reports.push(1) });

    skeleton.remove();
    await settle();
    stop();
    list.append(renderSkeleton(doc, measure(realCard(doc))));
    await settle();

    assert.deepEqual(reports, []);
    assert.equal(doc.observers.length, 0);
  });

  test('throws without MutationObserver', () => {
    const doc = new FakeDocument();
    doc.defaultView.MutationObserver = undefined;
    const saved = globalThis.MutationObserver;
    globalThis.MutationObserver = undefined;
    try {
      assert.throws(() => watch(doc.body), TypeError);
    } finally {
      globalThis.MutationObserver = saved;
    }
  });
});
