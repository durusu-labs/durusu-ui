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
    ...durusuNaming({
        layer: 'ui',
        ignores: ['schematics/**'],
        aliases: {
            ListOption: 'option',
            OptionGroup: 'optgroup',
            TextInput: 'input',
            // The field's hint and error are elements of their own, not attributes.
            FieldHint: 'hint',
            FieldError: 'error',
            // BadgeComponent is <durusu-badge> and BadgeDirective is [durusuBadge].
            BadgeComponent: 'badge',
            BadgeDirective: 'badge',
            // The button entry point holds three parents.
            IconButton: 'button',
            Fab: 'button'
        }
    }),
    // Overlays move focus for the user, which `moveFocus()` does without scrolling the page and
    // without the key still held pressing what takes focus.
    {
        files: [
            '{alert,alert-dialog,calendar,command-menu,datepicker,dialog,drawer}/**/*.ts',
            '{floating-panel,mini-calendar,popover,timepicker,toast}/**/*.ts'
        ],
        ignores: ['**/*.spec.ts'],
        rules: {
            'no-restricted-syntax': [
                'error',
                {
                    // A call on `this` is the class's own method.
                    selector:
                        "CallExpression[callee.property.name='focus'][callee.object.type!='ThisExpression'][arguments.length=0]",
                    message:
                        'Move focus with `moveFocus()` from @durusu/base/a11y, which does not scroll.'
                }
            ]
        }
    },
    // Common sits under the components and never imports one.
    {
        files: ['common/**/*.ts'],
        rules: {
            'no-restricted-imports': [
                'error',
                {
                    patterns: [
                        {
                            regex: '^@durusu/ui/(?!common(/|$))',
                            message:
                                'Common sits under the components: import only @durusu/base/* and @durusu/theming here.'
                        }
                    ]
                }
            ]
        }
    },
    // The schematics bundle the theming engine, so they import its source by relative path.
    {
        files: ['schematics/**/*.ts'],
        ignores: ['schematics/**/*.spec.ts'],
        rules: {
            '@nx/enforce-module-boundaries': 'off',
            'no-restricted-imports': [
                'error',
                {
                    patterns: [
                        {
                            regex: '^(@angular/|rxjs$|zone\\.js|@durusu/)',
                            message:
                                'Schematics import only the devkit, @schematics/angular, Node built-ins and the theming engine by relative path.'
                        }
                    ]
                }
            ]
        }
    }
];
