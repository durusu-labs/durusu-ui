import angular from 'angular-eslint';
import { durusuNaming } from '@durusu/eslint-plugin';
import baseConfig, { templateAccessibilityOverrides } from '../../eslint.config.mjs';

export default [
    ...baseConfig,
    ...angular.configs.tsRecommended.map(config => ({ ...config, files: ['**/*.ts'] })),
    {
        files: ['**/*.ts'],
        processor: angular.processInlineTemplates,
        rules: {
            '@angular-eslint/component-selector': [
                'error',
                { type: 'element', prefix: 'durusu', style: 'kebab-case' }
            ]
        }
    },
    // What an app binds. A spec's hosts bind what they test.
    {
        files: ['**/*.ts'],
        ignores: ['**/*.spec.ts'],
        rules: { 'durusu/unset-input-falls-back': 'error' }
    },
    ...angular.configs.templateRecommended.map(config => ({ ...config, files: ['**/*.html'] })),
    ...angular.configs.templateAccessibility.map(config => ({ ...config, files: ['**/*.html'] })),
    ...templateAccessibilityOverrides,
    ...durusuNaming({ layer: 'base' }),
    // Overlays move focus for the user, which `moveFocus()` does without scrolling the page and
    // without the key still held pressing what takes focus.
    {
        files: ['{modal,overlay}/**/*.ts'],
        ignores: ['**/*.spec.ts'],
        rules: {
            'no-restricted-syntax': [
                'error',
                {
                    selector: "CallExpression[callee.property.name='focus'][arguments.length=0]",
                    message:
                        'Move focus with `moveFocus()` from @durusu/base/a11y, which does not scroll.'
                }
            ]
        }
    },
    // The base sits under the components and never imports them.
    {
        files: ['**/*.ts'],
        rules: {
            'no-restricted-imports': [
                'error',
                {
                    patterns: [
                        {
                            regex: '^@durusu/(?!base/)',
                            message: 'The base imports only @durusu/base/* in TypeScript.'
                        }
                    ]
                }
            ]
        }
    }
];
