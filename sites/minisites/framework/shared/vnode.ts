/**
 * A tiny element tree that renders to an HTML string at build time (escaped) and to
 * DOM nodes in the browser (textContent / setAttribute, never innerHTML). Used for the
 * recording row so the build and the client produce the same markup from one function.
 */
export type Child = VNode | string | number | null | undefined | false;
export interface VNode {
  tag: string;
  attrs: Record<string, string | number | boolean | null | undefined>;
  children: Child[];
}

export function h(tag: string, attrs: VNode['attrs'] = {}, ...children: (Child | Child[])[]): VNode {
  return { tag, attrs, children: children.flat() };
}

const VOID = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'source', 'col', 'wbr']);

export function esc(s: string | number): string {
  return String(s).replace(/[&<>"']/g, (c) => `&${({ '&': 'amp', '<': 'lt', '>': 'gt', '"': 'quot', "'": '#39' } as const)[c as '&']};`);
}

export function toHtml(n: Child): string {
  if (n === null || n === undefined || n === false) return '';
  if (typeof n === 'string' || typeof n === 'number') return esc(n);
  let a = '';
  for (const [k, v] of Object.entries(n.attrs)) {
    if (v === null || v === undefined || v === false) continue;
    a += v === true ? ` ${k}` : ` ${k}="${esc(v)}"`;
  }
  if (VOID.has(n.tag)) return `<${n.tag}${a}>`;
  return `<${n.tag}${a}>${n.children.map(toHtml).join('')}</${n.tag}>`;
}

export function toDom(n: Child, doc: Document): Node | null {
  if (n === null || n === undefined || n === false) return null;
  if (typeof n === 'string' || typeof n === 'number') return doc.createTextNode(String(n));
  const el = doc.createElement(n.tag);
  for (const [k, v] of Object.entries(n.attrs)) {
    if (v === null || v === undefined || v === false) continue;
    el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of n.children) {
    const d = toDom(c, doc);
    if (d) el.appendChild(d);
  }
  return el;
}
