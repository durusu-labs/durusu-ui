// The naming rules of the Angular packages, as docs/NAMING.md states them.
import globals from 'globals';
import durusu from './plugin.mjs';

// Browser globals a class must not shadow, such as Option, Image and Range.
const browserGlobals = Object.keys(globals.browser)
    .filter(n => /^[A-Z]/.test(n))
    .sort();
const globalNames = new RegExp(`^(${browserGlobals.join('|')})$`).source;

const decorated = prop =>
    `ClassDeclaration > Decorator > CallExpression[callee.name=/^(Component|Directive)$/] > ObjectExpression > Property[key.name='${prop}']`;

function restrictedSyntax(layer, { slots }) {
    const entries = [
        {
            selector: `ClassDeclaration[id.name=/${globalNames}/]`,
            message:
                'Class name shadows a browser global. Qualify it, e.g. ListOption (docs/NAMING.md, Classes).'
        },
        ...[
            // Inputs and models, `input.required()` included, and their aliases.
            'PropertyDefinition[key.name=/(^k|K)ind$/] > CallExpression:matches([callee.name=/^(input|model)$/], [callee.object.name=/^(input|model)$/])',
            "CallExpression:matches([callee.name=/^(input|model)$/], [callee.object.name=/^(input|model)$/]) Property[key.name='alias'] > Literal[value=/(^k|K)ind$/]",
            'ExportNamedDeclaration > TSTypeAliasDeclaration[id.name=/Kind$/]',
            // Fields of any type, private ones too, such as the tag that tells a union's members apart.
            'TSPropertySignature[key.name=/(^k|K)ind$/]'
        ].map(selector => ({
            selector,
            message: 'Names say type, not kind, e.g. menuItemType (docs/NAMING.md, Types).'
        })),
        layer === 'ui'
            ? {
                  selector:
                      "VariableDeclarator[init.type='NewExpression'][init.callee.name='InjectionToken'][id.name!=/^DURUSU_/]",
                  message:
                      'Component injection tokens are named DURUSU_<THING> (docs/NAMING.md, Injection tokens).'
              }
            : {
                  selector:
                      "VariableDeclarator[init.type='NewExpression'][init.callee.name='InjectionToken'][id.name=/^DURUSU_/]",
                  message:
                      'Injection tokens of the base are named for what they configure, without DURUSU_ (docs/NAMING.md, Injection tokens).'
              }
    ];
    if (slots) {
        entries.push(
            {
                selector: `${decorated('selector')} > Literal[value=/\\[durusu/]`,
                message:
                    'A slot takes its component name, not durusu, e.g. [accordionTitle] (docs/NAMING.md, Selectors).'
            },
            {
                // Template slots, such as ng-template[accordionContent], follow the same rule.
                selector: `${decorated('selector')} > Literal[value=/^(?!ng-template\\[)[a-z][\\w-]*-/]`,
                message:
                    'A *-slots.ts file holds slot directives only; elements live elsewhere (docs/NAMING.md, Files).'
            }
        );
    }
    return ['error', ...entries];
}

/**
 * The naming rules of one layer, as flat config entries to spread into a package's config.
 *
 * @param {object} options
 * @param {'base' | 'ui'} options.layer The layer the package belongs to.
 * @param {Record<string, string>} [options.aliases] Class name prefix to selector prefix, for a
 *   class not named after its selector.
 * @param {string[]} [options.unprefixedDirectives] Files whose directive selectors are
 *   platform attributes, such as `[dir]`.
 * @param {string} [options.root] Folder the rules are limited to, with a trailing slash.
 * @param {string[]} [options.ignores] Globs the rules leave out.
 */
export function durusuNaming({
    layer,
    aliases = {},
    unprefixedDirectives = [],
    root = '',
    ignores = []
}) {
    const ts = [`${root}**/*.ts`];
    return [
        {
            files: ts,
            ignores,
            plugins: { durusu },
            rules: {
                '@angular-eslint/component-selector': [
                    'error',
                    { type: 'element', prefix: 'durusu', style: 'kebab-case' }
                ],
                // In ui, durusu/selector-matches-class decides the prefix.
                '@angular-eslint/directive-selector': [
                    'error',
                    {
                        type: 'attribute',
                        prefix: layer === 'ui' ? '' : 'durusu',
                        style: 'camelCase'
                    }
                ],
                'durusu/selector-matches-class': ['error', { aliases, bareParts: layer === 'ui' }],
                ...(layer === 'ui' ? { 'durusu/no-native-attribute-selector': 'error' } : {}),
                '@typescript-eslint/naming-convention': [
                    'error',
                    {
                        selector: 'typeLike',
                        format: ['PascalCase'],
                        leadingUnderscore: 'allow',
                        custom: { regex: '^_?Durusu[A-Z]', match: false }
                    }
                ],
                'no-restricted-syntax': restrictedSyntax(layer, { slots: false })
            }
        },
        {
            files: [`${root}**/*-slots.ts`],
            ignores,
            rules: {
                'no-restricted-syntax': restrictedSyntax(layer, { slots: true })
            }
        },
        ...(unprefixedDirectives.length
            ? [
                  {
                      files: unprefixedDirectives,
                      rules: {
                          '@angular-eslint/directive-selector': [
                              'error',
                              { type: 'attribute', prefix: '', style: 'camelCase' }
                          ]
                      }
                  }
              ]
            : [])
    ];
}
