import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { organizeImports } from './organize-imports.mjs';

const lines = (...text: string[]) => `${text.join('\n')}\n`;

describe('organizeImports', () => {
    it('orders TypeScript: Angular, other packages, theming, base, ui, then folders', () => {
        const ordered = [
            "import { inject } from '@angular/core';",
            "import { map } from 'rxjs';",
            "import { compileTheme } from '@durusu/theming';",
            "import { clamp } from '@durusu/base/utils';",
            "import { Size } from '@durusu/ui/common';",
            "import { Row } from '../row/row';",
            "import { MenuItem } from './menu-item';"
        ];
        expect(organizeImports('a.ts', lines(...ordered.toReversed()))).toBe(lines(...ordered));
        expect(organizeImports('a.ts', lines(...ordered))).toBe(lines(...ordered));
    });

    it('orders SCSS: Sass, theming, base, then folders', () => {
        const ordered = [
            "@use 'sass:map';",
            "@use '@durusu/theming/component';",
            "@use '@durusu/base' as base;",
            "@use '../common/styles/sizes';",
            "@use './menu-tokens';"
        ];
        expect(organizeImports('a.scss', lines(...ordered.toReversed()))).toBe(lines(...ordered));
    });

    it('keeps the order inside a group, and drops the blank lines between imports', () => {
        expect(
            organizeImports(
                'a.ts',
                lines("import { b } from './b';", '', "import { a } from './a';", '', 'a(b);')
            )
        ).toBe(lines("import { b } from './b';", "import { a } from './a';", '', 'a(b);'));
    });

    it('keeps the blank line above a comment that opens a section', () => {
        const text = lines(
            "@forward './shape';",
            '',
            '// Themes.',
            "@forward './menu/menu-theme';"
        );
        expect(organizeImports('_index.scss', text)).toBe(text);
    });

    it('leaves the comment of a file on top, and moves the others with their import', () => {
        expect(
            organizeImports(
                'a.ts',
                lines(
                    '// About the file.',
                    "import { a } from './a'; // Beside a.",
                    '// About inject; it has a semicolon.',
                    "import { inject } from '@angular/core';"
                )
            )
        ).toBe(
            lines(
                '// About the file.',
                '// About inject; it has a semicolon.',
                "import { inject } from '@angular/core';",
                "import { a } from './a'; // Beside a."
            )
        );
    });

    it('moves a comment that is about the next line with it, from the top of the file too', () => {
        const disabled = '// eslint-disable-next-line no-restricted-imports';
        expect(
            organizeImports(
                'a.ts',
                lines(
                    '// About the file.',
                    disabled,
                    "import { a } from './a';",
                    "import { inject } from '@angular/core';"
                )
            )
        ).toBe(
            lines(
                '// About the file.',
                "import { inject } from '@angular/core';",
                disabled,
                "import { a } from './a';"
            )
        );
    });

    it('moves nothing across an import that only runs its module', () => {
        const text = lines(
            "import { a } from './a';",
            "import './setup';",
            "import { inject } from '@angular/core';"
        );
        expect(organizeImports('a.ts', text)).toBe(text);
    });

    it('reads configured modules, and stops at the first line of code', () => {
        expect(
            organizeImports(
                'a.scss',
                lines(
                    "@use './b' with (",
                    "    $quote: 'a;b'",
                    ');',
                    "@use 'sass:map';",
                    '',
                    '$_a: 1;'
                )
            )
        ).toBe(
            lines("@use 'sass:map';", "@use './b' with (", "    $quote: 'a;b'", ');', '', '$_a: 1;')
        );
        const lazy = lines("import { a } from './a';", "import('@angular/core').then(a);");
        expect(organizeImports('a.ts', lazy)).toBe(lazy);
    });

    it('keeps Windows line endings', () => {
        expect(
            organizeImports(
                'a.ts',
                "import { a } from './a';\r\nimport { inject } from '@angular/core';\r\n"
            )
        ).toBe("import { inject } from '@angular/core';\r\nimport { a } from './a';\r\n");
    });
});

describe('the script', () => {
    it('fails a check on a wrong order, puts it right, and leaves generated files alone', () => {
        const repo = mkdtempSync(join(tmpdir(), 'organize-imports-'));
        const script = fileURLToPath(new URL('./organize-imports.mjs', import.meta.url));
        const env = Object.fromEntries(
            Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'))
        );
        const run = (...args: string[]) =>
            spawnSync(process.execPath, [script, ...args], { cwd: repo, env, encoding: 'utf8' });
        const wrong = lines("import { a } from './a';", "import { inject } from '@angular/core';");
        try {
            execFileSync('git', ['init', '--quiet'], { cwd: repo, env });
            writeFileSync(join(repo, '.prettierignore'), 'generated.ts\n');
            writeFileSync(join(repo, 'a.ts'), wrong);
            writeFileSync(join(repo, 'generated.ts'), wrong);

            const check = run('--check');
            expect(check.status).toBe(1);
            expect(check.stdout).toBe('a.ts\n');
            expect(readFileSync(join(repo, 'a.ts'), 'utf8')).toBe(wrong);

            expect(run().status).toBe(0);
            expect(readFileSync(join(repo, 'a.ts'), 'utf8')).not.toBe(wrong);
            expect(readFileSync(join(repo, 'generated.ts'), 'utf8')).toBe(wrong);
            expect(run('--check').status).toBe(0);
        } finally {
            rmSync(repo, { recursive: true, force: true });
        }
    });
});
