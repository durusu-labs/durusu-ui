// durusu/no-overwritten-aria-binding: reports an `[attr.aria-*]` binding on a component that
// writes that attribute itself, where the binding is lost. Bind the component's input instead.
import { HOST_ARIA } from './host-aria.mjs';

/** One compound selector, `button[durusuChip]`: its tag, if any, and the attributes it needs. */
function parseSelector(selector) {
    return selector.split(',').map(part => {
        const simple = part.trim();
        const tag = simple.match(/^[a-zA-Z][\w-]*/)?.[0] ?? null;
        const attributes = [...simple.matchAll(/\[([\w-]+)(?:[~|^$*]?=[^\]]*)?\]/g)].map(m => m[1]);
        return { tag, attributes };
    });
}

const TARGETS = HOST_ARIA.map(([selector, aria]) => ({
    selector,
    parts: parseSelector(selector),
    aria: new Set(aria)
}));

/** Whether a bound attribute is written `[attr.x]`, `attr.x="{{ }}"` or `bind-attr.x`. */
const isAttributeBinding = input =>
    /^(\[|bind-)?attr\./.test(String(input.keySpan ?? input.sourceSpan));

export const noOverwrittenAriaBinding = {
    meta: {
        type: 'problem',
        docs: {
            description:
                'No [attr.aria-*] binding on a Durusu host that writes that attribute itself.'
        },
        schema: [],
        messages: {
            overwritten:
                '{{selector}} writes {{attribute}} itself, so [attr.{{attribute}}] here is overwritten and never reaches the page. Use the [{{attribute}}] input or a static attribute where the component takes one, or drop the binding.'
        }
    },
    create(context) {
        const check = element => {
            const names = new Set([
                ...(element.attributes ?? []).map(a => a.name),
                ...(element.inputs ?? []).filter(i => !isAttributeBinding(i)).map(i => i.name),
                ...(element.outputs ?? []).map(o => o.name)
            ]);
            const matched = TARGETS.filter(t =>
                t.parts.some(
                    p =>
                        (p.tag === null || p.tag === element.name) &&
                        (p.tag !== null || p.attributes.length > 0) &&
                        p.attributes.every(a => names.has(a))
                )
            );
            if (!matched.length) return;
            for (const input of element.inputs ?? []) {
                if (!isAttributeBinding(input) || !input.name.startsWith('aria-')) continue;
                const owner = matched.find(t => t.aria.has(input.name));
                if (!owner) continue;
                const span = input.sourceSpan;
                context.report({
                    loc: {
                        start: { line: span.start.line + 1, column: span.start.col },
                        end: { line: span.end.line + 1, column: span.end.col }
                    },
                    messageId: 'overwritten',
                    data: { attribute: input.name, selector: owner.selector }
                });
            }
        };
        return { Element: check, Element$1: check };
    }
};
