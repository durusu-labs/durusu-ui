// Root flat config. Every project's eslint.config.mjs spreads this first.
import js from '@eslint/js';
import nx from '@nx/eslint-plugin';
import prettier from 'eslint-config-prettier';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import durusu from '@durusu/eslint-plugin';

/**
 * The template accessibility rules as the design system needs them, for each Angular package to
 * spread after angular-eslint's `templateAccessibility`.
 */
export const templateAccessibilityOverrides = [
    {
        files: ['**/*.html'],
        plugins: { durusu },
        rules: {
            'durusu/no-overwritten-aria-binding': 'error',
            '@angular-eslint/template/label-has-associated-control': [
                'error',
                {
                    labelComponents: [
                        { selector: 'label', inputs: ['for', 'htmlFor', 'fieldLabel'] }
                    ]
                }
            ]
        }
    }
];

export default [
    {
        ignores: [
            '**/dist',
            '**/node_modules',
            '**/coverage',
            '**/.nx',
            '**/vite.config.*.timestamp*'
        ]
    },
    js.configs.recommended,
    ...tseslint.configs.recommended,
    ...nx.configs['flat/base'],
    {
        files: ['**/*.ts'],
        plugins: { durusu },
        rules: {
            'durusu/docs-private-own-line': 'error',
            'durusu/act-once-per-press': 'error',
            'durusu/no-legacy-align': 'error',
            '@typescript-eslint/no-non-null-assertion': 'error',
            // A leading underscore marks a parameter the body ignores.
            '@typescript-eslint/no-unused-vars': [
                'error',
                { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }
            ]
        }
    },
    {
        // Source files only: specs reach the workspace's other packages by their source.
        files: ['**/*.ts'],
        ignores: ['**/*.spec.ts'],
        rules: {
            // A package imports only its own layer and the layers below it.
            '@nx/enforce-module-boundaries': [
                'error',
                {
                    enforceBuildableLibDependency: true,
                    allow: [],
                    depConstraints: [
                        { sourceTag: 'layer:theming', onlyDependOnLibsWithTags: ['layer:theming'] },
                        {
                            sourceTag: 'layer:base',
                            onlyDependOnLibsWithTags: ['layer:theming', 'layer:base']
                        },
                        {
                            sourceTag: 'layer:ui',
                            onlyDependOnLibsWithTags: ['layer:theming', 'layer:base', 'layer:ui']
                        },
                        { sourceTag: 'layer:tool', onlyDependOnLibsWithTags: ['layer:tool'] }
                    ]
                }
            ]
        }
    },
    {
        // The workspace's scripts and config files run in Node.
        files: ['**/*.mjs', '**/*.cjs'],
        languageOptions: { globals: globals.node },
        rules: { '@typescript-eslint/no-require-imports': 'off' }
    },
    prettier
];
