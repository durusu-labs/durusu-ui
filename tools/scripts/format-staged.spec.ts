import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const script = fileURLToPath(new URL('./format-staged.mjs', import.meta.url)).replaceAll('\\', '/');
const tagged = '/** Opens it. @docs-private */\nexport const open = "x"\n';
const taggedFormatted = "/**\n * Opens it.\n * @docs-private\n */\nexport const open = 'x';\n";

describe('format-staged', () => {
    let repo: string;

    // A hook runs with git's own variables set, and the repository here must not be the one they name.
    const env = Object.fromEntries(
        Object.entries(process.env).filter(([name]) => !name.startsWith('GIT_'))
    );
    const git = (...args: string[]) =>
        execFileSync('git', args, { cwd: repo, env, encoding: 'utf8' });
    const commit = (...args: string[]) =>
        spawnSync('git', ['commit', '-m', 'change', ...args], { cwd: repo, env, encoding: 'utf8' });
    const write = (path: string, text: string) => writeFileSync(join(repo, path), text);
    const read = (path: string) => readFileSync(join(repo, path), 'utf8');
    const committed = (path: string) => git('show', `HEAD:${path}`);

    beforeEach(() => {
        repo = mkdtempSync(join(tmpdir(), 'format-staged-'));
        git('init', '--quiet');
        git('config', 'user.name', 'Spec');
        git('config', 'user.email', 'spec@example.com');
        git('config', 'core.autocrlf', 'false');
        git('config', 'core.hooksPath', 'hooks');
        write('.prettierrc', '{ "singleQuote": true }\n');
        write('.prettierignore', 'ignored.ts\n');
        write('a.ts', 'export const a = 1;\n');
        git('add', '.');
        commit();
        execFileSync(
            process.execPath,
            [
                '-e',
                `const fs = require('node:fs'); fs.mkdirSync('hooks');
             fs.writeFileSync('hooks/pre-commit', '#!/bin/sh\\nexec node "${script}"\\n', { mode: 0o755 });`
            ],
            { cwd: repo }
        );
        git('config', 'core.excludesFile', join(repo, '.git/excludes'));
        write('.git/excludes', 'hooks\n');
    });
    afterEach(() => rmSync(repo, { recursive: true, force: true }));

    it('formats staged files, in the commit and on disk', () => {
        write('a.ts', tagged);
        write('notes with spaces.md', '# Notes   \n* one\n');
        git('add', '.');
        expect(commit().status).toBe(0);
        expect(committed('a.ts')).toBe(taggedFormatted);
        expect(committed('notes with spaces.md')).toBe('# Notes\n\n- one\n');
        expect(read('a.ts')).toBe(taggedFormatted);
        expect(git('status', '--porcelain')).toBe('');
    });

    it('puts the imports of staged files in order', () => {
        write('a.ts', "import { a } from './a';\nimport { inject } from '@angular/core';\n");
        git('add', '.');
        expect(commit().status).toBe(0);
        expect(committed('a.ts')).toBe(
            "import { inject } from '@angular/core';\nimport { a } from './a';\n"
        );
    });

    it('leaves the unstaged part of a file as it is, and out of the commit', () => {
        write('a.ts', tagged);
        git('add', '.');
        const edited = `${tagged}\nexport const   later = 1\n`;
        write('a.ts', edited);
        expect(commit().status).toBe(0);
        expect(committed('a.ts')).toBe(taggedFormatted);
        expect(read('a.ts')).toBe(edited);
    });

    it('leaves alone what Prettier ignores or does not know', () => {
        write('ignored.ts', tagged);
        writeFileSync(join(repo, 'image.bin'), Buffer.from([0, 255, 254, 13, 10]));
        git('add', '.');
        expect(commit().status).toBe(0);
        expect(committed('ignored.ts')).toBe(tagged);
        expect(git('status', '--porcelain')).toBe('');
    });

    it('commits a deletion and a rename', () => {
        write('b.ts', 'export const b = 1;\n');
        git('add', '.');
        commit();
        git('mv', 'b.ts', 'c.ts');
        git('rm', '--quiet', 'a.ts');
        expect(commit().status).toBe(0);
        expect(git('ls-files')).not.toMatch(/a\.ts|b\.ts/);
        expect(committed('c.ts')).toBe('export const b = 1;\n');
    });

    it('formats what commit -a stages', () => {
        write('a.ts', tagged);
        expect(commit('-a').status).toBe(0);
        expect(committed('a.ts')).toBe(taggedFormatted);
        expect(git('status', '--porcelain')).toBe('');
    });

    it('formats the files of a commit by path, and asks for the same commit again', () => {
        write('a.ts', tagged);
        const first = commit('--', 'a.ts');
        expect(first.status).toBe(1);
        expect(first.stderr).toContain('run the same commit again');
        expect(commit('--', 'a.ts').status).toBe(0);
        expect(committed('a.ts')).toBe(taggedFormatted);
        expect(git('status', '--porcelain')).toBe('');
    });

    it('refuses a file it cannot parse, and changes nothing', () => {
        write('a.ts', 'export const = ;\n');
        write('b.ts', tagged);
        git('add', '.');
        const result = commit();
        expect(result.status).toBe(1);
        expect(result.stderr).toContain('a.ts: ');
        expect(read('b.ts')).toBe(tagged);
    });

    it('keeps the comments that turn off rules it does not load', () => {
        const text = `// eslint-disable-next-line @typescript-eslint/no-explicit-any\n${taggedFormatted}`;
        write('a.ts', text);
        git('add', '.');
        expect(commit().status).toBe(0);
        expect(committed('a.ts')).toBe(text);
    });
});
