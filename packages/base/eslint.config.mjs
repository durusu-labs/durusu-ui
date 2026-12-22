import { durusuNaming } from '@durusu/eslint-plugin';
import angular from 'angular-eslint';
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
    ...angular.configs.templateRecommended.map(config => ({ ...config, files: ['**/*.html'] })),
    ...angular.configs.templateAccessibility.map(config => ({ ...config, files: ['**/*.html'] })),
    ...templateAccessibilityOverrides,
    ...durusuNaming({ layer: 'base' }),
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
