import baseConfig from '../../eslint.config.mjs';

export default [
    ...baseConfig,
    // Files the `codegen` target writes.
    { ignores: ['css/**', 'tailwind/**', 'tokens/tokens.ts'] },
    // Theming is the bottom layer and imports no framework.
    {
        files: ['**/*.ts'],
        rules: {
            'no-restricted-imports': [
                'error',
                {
                    patterns: [
                        {
                            regex: '^(@angular/|rxjs|zone\\.js|@durusu/)',
                            message:
                                'Theming imports only Node built-ins and its own files: nothing from Angular, RxJS or another Durusu package.'
                        }
                    ]
                }
            ]
        }
    }
];
