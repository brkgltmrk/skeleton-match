// A tiny stand-in for the browser DOM: just enough for measure(), audit() and watch().
// Layout is not computed; every element carries the rectangle a browser would report.

export class FakeElement {
  constructor(doc, tagName, { rect = [0, 0, 0, 0], attrs = {}, text = '', radius = '0px', lines = null } = {}) {
    this.ownerDocument = doc;
    this.tagName = tagName.toUpperCase();
    this.nodeType = 1;
    this.attrs = { ...attrs };
    this.text = text;
    this.radius = radius;
    this.lines = lines;
    this.children = [];
    this.parentElement = null;
    this.setRect(...rect);
    this.listeners = {};
    this.complete = true;
  }

  setRect(left, top, width, height) {
    this.rect = { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top };
  }

  getBoundingClientRect() {
    return { ...this.rect };
  }

  getAttribute(name) {
    return name in this.attrs ? this.attrs[name] : null;
  }

  get textContent() {
    return this.text + this.children.map((c) => c.textContent).join('');
  }

  get isConnected() {
    let node = this;
    while (node.parentElement) node = node.parentElement;
    return node === this.ownerDocument.body;
  }

  append(...nodes) {
    for (const node of nodes) {
      node.remove();
      node.parentElement = this;
      this.children.push(node);
    }
    this.ownerDocument.notify(this, nodes, []);
    return this;
  }

  remove() {
    const parent = this.parentElement;
    if (!parent) return;
    parent.children.splice(parent.children.indexOf(this), 1);
    this.parentElement = null;
    this.ownerDocument.notify(parent, [], [this]);
  }

  replaceWith(node) {
    const parent = this.parentElement;
    const i = parent.children.indexOf(this);
    node.remove();
    parent.children.splice(i, 1, node);
    node.parentElement = parent;
    this.parentElement = null;
    this.ownerDocument.notify(parent, [node], [this]);
  }

  contains(node) {
    for (let n = node; n; n = n.parentElement) if (n === this) return true;
    return false;
  }

  matches(selector) {
    const m = /^\[([\w-]+)\]$/.exec(selector);
    if (!m) throw new Error(`fake DOM only supports [attr] selectors, got ${selector}`);
    return m[1] in this.attrs;
  }

  querySelectorAll(selector) {
    if (selector === 'img') {
      return this.descendants().filter((el) => el.tagName === 'IMG');
    }
    return this.descendants().filter((el) => el.matches(selector));
  }

  descendants() {
    return this.children.flatMap((c) => [c, ...c.descendants()]);
  }

  addEventListener(type, fn) {
    (this.listeners[type] ??= []).push(fn);
  }

  dispatch(type) {
    for (const fn of this.listeners[type] ?? []) fn();
  }
}

export class FakeDocument {
  constructor() {
    this.observers = [];
    this.body = new FakeElement(this, 'body', { rect: [0, 0, 1000, 1000] });
    const doc = this;
    this.defaultView = {
      getComputedStyle: (el) => ({ borderTopLeftRadius: el.radius }),
      requestAnimationFrame: (cb) => setTimeout(cb, 0),
      MutationObserver: class {
        constructor(callback) {
          this.callback = callback;
        }
        observe(target) {
          this.target = target;
          doc.observers.push(this);
        }
        disconnect() {
          doc.observers = doc.observers.filter((o) => o !== this);
        }
      },
    };
  }

  el(tag, options, ...children) {
    const el = new FakeElement(this, tag, options);
    for (const child of children) {
      child.parentElement = el;
      el.children.push(child);
    }
    return el;
  }

  createRange() {
    let target = null;
    return {
      selectNodeContents(el) {
        target = el;
      },
      getClientRects() {
        return target.lines ?? (target.text ? [target.getBoundingClientRect()] : []);
      },
    };
  }

  notify(target, addedNodes, removedNodes) {
    for (const o of this.observers) {
      if (o.target.contains(target)) {
        queueMicrotask(() => o.callback([{ type: 'childList', target, addedNodes, removedNodes }]));
      }
    }
  }
}
