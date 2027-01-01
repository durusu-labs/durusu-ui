// The rules that no published plugin covers: selectors that follow class names, aria-* bindings
// a component would overwrite, and where `@docs-private` goes in a comment.

import { noOverwrittenAriaBinding } from './aria-bindings.mjs';
import { docsPrivateOwnLine } from './docs-private.mjs';
import { actOncePerPress } from './held-press.mjs';
import { noLegacyAlign } from './legacy-align.mjs';
import { unsetInputFallsBack } from './unset-input.mjs';

const lowerFirst = s => s.charAt(0).toLowerCase() + s.slice(1);
const kebab = s => s.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();

/** Element and attribute names in a selector such as `button[durusuX], durusu-y`. */
function selectorNames(selector) {
    const elements = [];
    const attributes = [];
    for (const part of selector.split(',')) {
        const simple = part.trim().replace(/:not\([^)]*\)/g, '');
        const tag = simple.match(/^[a-zA-Z][\w-]*/);
        if (tag?.[0].includes('-')) elements.push(tag[0]);
        for (const m of simple.matchAll(/\[([\w-]+)(?:[~|^$*]?=[^\]]*)?\]/g)) attributes.push(m[1]);
    }
    return { elements, attributes };
}

function decoratorConfig(node) {
    for (const d of node.decorators ?? []) {
        const call = d.expression;
        const kind = call?.type === 'CallExpression' && call.callee.name;
        if (kind !== 'Component' && kind !== 'Directive') continue;
        const arg = call.arguments[0];
        if (arg?.type !== 'ObjectExpression') return null;
        const props = {};
        for (const p of arg.properties) {
            if (p.type === 'Property' && p.key.type === 'Identifier') props[p.key.name] = p.value;
        }
        return { kind, props };
    }
    return null;
}

const literal = n =>
    n?.type === 'Literal' && typeof n.value === 'string'
        ? n.value
        : n?.type === 'TemplateLiteral' && n.expressions.length === 0
          ? n.quasis[0].value.cooked
          : null;

/** The entry point a file belongs to: the folder that holds it. */
const entryPoint = filename => filename.split(/[\\/]/).slice(-2, -1)[0] ?? '';

/**
 * A class, its selector and its exportAs name the same thing.
 *
 * - A parent, the class its entry point is named after, keeps durusu: `[durusuTooltip]`.
 * - A slot, every other class, takes the bare name: `[popoverTriggerFor]`.
 *
 * exportAs is the selector's name without `For`. An element selector keeps durusu-.
 */
const selectorMatchesClass = {
    meta: {
        type: 'problem',
        docs: {
            description: 'Selector and exportAs follow the class name (docs/NAMING.md, Selectors).'
        },
        schema: [
            {
                type: 'object',
                properties: {
                    // Class name prefix to selector prefix.
                    aliases: { type: 'object', additionalProperties: { type: 'string' } },
                    // true (ui): parents [durusuX], slots [xY]. false (base): either form.
                    bareParts: { type: 'boolean' }
                },
                additionalProperties: false
            }
        ],
        messages: {
            selector:
                "Selector '{{selector}}' does not name class {{name}}. Expected one of: {{expected}}.",
            exportAs:
                "exportAs '{{exportAs}}' does not follow class {{name}}. Expected '{{expected}}'."
        }
    },
    create(context) {
        const aliases = context.options[0]?.aliases ?? {};
        const bareParts = context.options[0]?.bareParts ?? false;
        const folder = entryPoint(context.filename ?? context.getFilename());
        return {
            ClassDeclaration(node) {
                const config = node.id && decoratorConfig(node);
                if (!config) return;
                const name = node.id.name.replace(/^_/, '');

                const bases = [name];
                for (const [from, to] of Object.entries(aliases)) {
                    if (name.startsWith(from))
                        bases.push(
                            to.charAt(0).toUpperCase() + to.slice(1) + name.slice(from.length)
                        );
                }
                const parent = bases.some(b => kebab(b) === folder);
                // The attribute names a class may take, without `For`.
                const attrNames = bases.flatMap(b =>
                    !bareParts
                        ? [`durusu${b}`, lowerFirst(b)]
                        : parent
                          ? [`durusu${b}`]
                          : [lowerFirst(b)]
                );

                const selector = literal(config.props.selector);
                const { elements, attributes } = selector
                    ? selectorNames(selector)
                    : { elements: [], attributes: [] };
                const expectedElements = bases.map(b => `durusu-${kebab(b)}`);
                const isElement = elements.some(e => expectedElements.includes(e));
                if (selector) {
                    const expectedAttrs = attrNames.flatMap(a => [a, `${a}For`]);
                    const ok = isElement || attributes.some(a => expectedAttrs.includes(a));
                    if (!ok) {
                        context.report({
                            node: config.props.selector,
                            messageId: 'selector',
                            data: {
                                selector,
                                name: node.id.name,
                                expected: [
                                    ...expectedElements,
                                    ...expectedAttrs.map(a => `[${a}]`)
                                ].join(', ')
                            }
                        });
                    }
                }

                const exportAs = literal(config.props.exportAs);
                const expectedExports =
                    !bareParts || isElement ? bases.map(b => `durusu${b}`) : attrNames;
                if (exportAs && !expectedExports.includes(exportAs)) {
                    context.report({
                        node: config.props.exportAs,
                        messageId: 'exportAs',
                        data: { exportAs, name: node.id.name, expected: expectedExports[0] }
                    });
                }
            }
        };
    }
};

// Global HTML attributes, plus ones a component host commonly carries.
const NATIVE = new Set(
    (
        'accesskey autocapitalize autofocus class contenteditable dir draggable enterkeyhint hidden id ' +
        'inert inputmode is lang nonce part popover popovertarget popovertargetaction slot spellcheck ' +
        'style tabindex title translate role disabled name value type label open for form placeholder'
    ).split(' ')
);

/** A slot's bare attribute selector must not be a native attribute. */
const noNativeAttributeSelector = {
    meta: {
        type: 'problem',
        docs: {
            description:
                'Attribute selectors must not match native HTML attributes (docs/NAMING.md, Selectors).'
        },
        schema: [],
        messages: {
            native: '[{{name}}] is a native HTML attribute. Name the slot after its component, e.g. [{{name}}Trigger].'
        }
    },
    create(context) {
        return {
            ClassDeclaration(node) {
                const config = node.id && decoratorConfig(node);
                const selector = config && literal(config.props.selector);
                if (!selector) return;
                for (const name of selectorNames(selector).attributes) {
                    if (NATIVE.has(name.toLowerCase()))
                        context.report({
                            node: config.props.selector,
                            messageId: 'native',
                            data: { name }
                        });
                }
            }
        };
    }
};

export default {
    meta: { name: 'durusu' },
    rules: {
        'selector-matches-class': selectorMatchesClass,
        'no-native-attribute-selector': noNativeAttributeSelector,
        'no-overwritten-aria-binding': noOverwrittenAriaBinding,
        'docs-private-own-line': docsPrivateOwnLine,
        'act-once-per-press': actOncePerPress,
        'no-legacy-align': noLegacyAlign,
        'unset-input-falls-back': unsetInputFallsBack
    }
};
