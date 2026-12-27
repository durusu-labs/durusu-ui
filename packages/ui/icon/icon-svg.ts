import { iconBadSvgError } from './icon-errors';
import { IconOptions } from './icon-types';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Elements that run code or embed HTML, and `<title>`, which would show as a tooltip. */
const REMOVED_ELEMENTS = new Set(['script', 'foreignobject', 'iframe', 'embed', 'object', 'title']);

/** Link attributes, and the schemes they may not carry. */
const LINK_ATTRIBUTES = new Set(['href', 'xlink:href']);
const UNSAFE_LINK = /^(javascript|vbscript|data:(?!image\/(png|gif|jpe?g|webp);))/i;

/** Whether a link's scheme is unsafe, read as a browser does: without spaces, tabs or breaks. */
function isUnsafeLink(value: string): boolean {
    return UNSAFE_LINK.test(
        Array.from(value)
            .filter(character => character > ' ')
            .join('')
    );
}

/** Whether an attribute is a link or an event handler, which no animation may write. */
const isGuardedAttribute = (name: string) => LINK_ATTRIBUTES.has(name) || name.startsWith('on');

/** Parses SVG markup without running anything in it: as XML, or detached on the server. */
export function parseSvg(markup: string, document: Document, source: string): SVGElement {
    const view = document.defaultView as (Window & typeof globalThis) | null;
    let root: Element | null = null;

    if (view && typeof view.DOMParser === 'function') {
        const parsed = new view.DOMParser().parseFromString(
            withNamespaces(markup),
            'image/svg+xml'
        );
        const element = parsed.documentElement;
        if (
            element &&
            element.localName === 'svg' &&
            element.getElementsByTagName('parsererror').length === 0
        ) {
            root = document.importNode(element, true);
        }
    } else {
        const holder = document.createElement('div');
        holder.innerHTML = markup;
        root = holder.querySelector('svg');
    }

    if (!root || root.namespaceURI !== SVG_NS) throw iconBadSvgError(source);
    return root as SVGElement;
}

/** Puts the root `<svg>` in the SVG namespace and binds `xlink:`, where markup omits them. */
function withNamespaces(markup: string): string {
    const trimmed = markup.trim();
    const open = /<svg\b[^>]*>/i.exec(trimmed);
    if (!open) return trimmed;
    let tag = open[0];
    const add: string[] = [];
    if (!/\sxmlns\s*=/.test(tag)) add.push(`xmlns="${SVG_NS}"`);
    if (/\bxlink:/.test(trimmed) && !/\sxmlns:xlink\s*=/.test(tag)) {
        add.push('xmlns:xlink="http://www.w3.org/1999/xlink"');
    }
    if (add.length === 0) return trimmed;
    tag = tag.replace(/^<svg/i, `<svg ${add.join(' ')}`);
    return trimmed.slice(0, open.index) + tag + trimmed.slice(open.index + open[0].length);
}

/** Removes scripts, embedded HTML, titles, event handlers, unsafe links and the animations that write either. */
function sanitizeSvg(element: Element): void {
    for (const child of Array.from(element.children)) {
        const tag = child.localName.toLowerCase();
        const animatesGuarded =
            (tag === 'set' || tag === 'animate') &&
            isGuardedAttribute((child.getAttribute('attributeName') ?? '').trim().toLowerCase());
        if (REMOVED_ELEMENTS.has(tag) || animatesGuarded) {
            child.remove();
            continue;
        }
        sanitizeSvg(child);
    }
    for (const attribute of Array.from(element.attributes)) {
        const name = attribute.name.toLowerCase();
        if (name.startsWith('on') || (LINK_ATTRIBUTES.has(name) && isUnsafeLink(attribute.value))) {
            element.removeAttribute(attribute.name);
        }
    }
}

/** Readies an icon's `<svg>` to draw: safe, hidden from assistive technology, CSS-sized. */
export function normalizeSvg(svg: SVGElement, options: IconOptions | undefined): SVGElement {
    if (!svg.getAttribute('viewBox')) {
        const viewBox = options?.viewBox ?? viewBoxFromSize(svg);
        if (viewBox) svg.setAttribute('viewBox', viewBox);
    }
    for (const [name, value] of Object.entries(options?.attributes ?? {})) {
        if (!svg.hasAttribute(name)) svg.setAttribute(name, value);
    }
    sanitizeSvg(svg);
    // An icon that sets neither paints in the text colour, as a glyph would.
    if (!svg.hasAttribute('fill') && !svg.hasAttribute('stroke')) {
        svg.setAttribute('fill', 'currentColor');
    }
    svg.removeAttribute('width');
    svg.removeAttribute('height');
    svg.setAttribute('aria-hidden', 'true');
    return svg;
}

/** Makes a `viewBox` from a width and height in user units or px; other units have no fixed size. */
function viewBoxFromSize(svg: SVGElement): string | null {
    const length = (name: string) =>
        Number((svg.getAttribute(name) ?? '').trim().replace(/px$/i, '') || Number.NaN);
    const width = length('width');
    const height = length('height');
    return width > 0 && height > 0 ? `0 0 ${width} ${height}` : null;
}

/** Matches a reference to an element by its id, `url(#id)`, in an attribute or a stylesheet. */
const URL_REFERENCE = /url\(\s*(['"]?)#([^'")\s]+)\1\s*\)/g;

/**
 * Copies an icon's `<svg>`. Ids are unique to each copy, under a prefix from `nextPrefix`,
 * so that a gradient, clip path or mask still paints when another copy of the icon is hidden or removed.
 */
export function copySvg(svg: SVGElement, nextPrefix: () => string): SVGElement {
    const clone = svg.cloneNode(true) as SVGElement;
    const owners = Array.from(clone.querySelectorAll('[id]'));
    if (owners.length === 0) return clone;

    const prefix = nextPrefix();
    const ids = new Map<string, string>();
    for (const owner of owners) {
        const id = `${prefix}-${owner.id}`;
        ids.set(owner.id, id);
        owner.id = id;
    }
    const renamed = (id: string) => ids.get(id) ?? id;
    const withReferences = (text: string) =>
        text.replace(URL_REFERENCE, (_match, _quote, id: string) => `url(#${renamed(id)})`);

    for (const element of [clone, ...Array.from(clone.querySelectorAll('*'))]) {
        if (element.localName === 'style') {
            element.textContent = withReferences(element.textContent ?? '');
            continue;
        }
        for (const attribute of Array.from(element.attributes)) {
            const value = attribute.value;
            if (LINK_ATTRIBUTES.has(attribute.name.toLowerCase()) && value.startsWith('#')) {
                attribute.value = `#${renamed(value.slice(1))}`;
            } else if (value.includes('url(')) {
                attribute.value = withReferences(value);
            }
        }
    }
    return clone;
}

/** What an icon inherits from its sprite: drawing attributes, never its `display: none`. */
const INHERITED_ATTRIBUTES = [
    'viewBox',
    'fill',
    'stroke',
    'stroke-width',
    'stroke-linecap',
    'stroke-linejoin',
    'fill-rule',
    'clip-rule'
];

/** Extracts one icon of a sprite as an `<svg>` of its own, with the sprite's drawing attributes. */
export function extractFromSprite(
    sprite: SVGElement,
    id: string,
    document: Document
): SVGElement | null {
    const node = Array.from(sprite.querySelectorAll('[id]')).find(each => each.id === id);
    if (!node) return null;
    const svg = document.createElementNS(SVG_NS, 'svg') as SVGElement;
    for (const name of INHERITED_ATTRIBUTES) {
        const value = sprite.getAttribute(name);
        if (value !== null) svg.setAttribute(name, value);
    }
    if (node.localName === 'g') {
        const group = node.cloneNode(true) as Element;
        group.removeAttribute('id');
        svg.appendChild(group);
        return svg;
    }
    for (const attribute of Array.from(node.attributes)) {
        if (attribute.name !== 'id') svg.setAttribute(attribute.name, attribute.value);
    }
    for (const child of Array.from(node.childNodes)) svg.appendChild(child.cloneNode(true));
    return svg;
}
