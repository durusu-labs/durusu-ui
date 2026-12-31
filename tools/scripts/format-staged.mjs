// The pre-commit hook: formats what is staged, puts its imports in order and moves `@docs-private`
// to a line of its own.
// It works on the staged text itself, so the unstaged part of a file is never touched or committed.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import * as prettier from 'prettier';
import { organizeImports } from './organize-imports.mjs';

const git = (args, input) => execFileSync('git', args, { input, maxBuffer: 1 << 28 });
const list = (...args) => git(args).toString().split('\0').filter(Boolean);

/** The staged files that are new or changed: mode, blob and path. */
function stagedFiles() {
    const fields = list('diff', '--cached', '--raw', '--no-abbrev', '--no-renames', '-z');
    const files = [];
    for (let i = 0; i < fields.length; i += 2) {
        const [, mode, , blob, status] = fields[i].split(' ');
        // Regular files only: no deletions, symlinks or submodules.
        if (status !== 'D' && mode.startsWith('100'))
            files.push({ mode, blob, path: fields[i + 1] });
    }
    return files;
}

/** Loaded for the files that need it, because ESLint takes longer to start than all the rest. */
async function createLinter() {
    const [{ ESLint }, { default: tseslint }, { default: durusu }] = await Promise.all([
        import('eslint'),
        import('typescript-eslint'),
        import('../eslint-plugin/plugin.mjs')
    ]);
    return new ESLint({
        fix: true,
        overrideConfigFile: true,
        // This one rule only: the others stay with CI, so that unfinished work can be committed.
        overrideConfig: {
            files: ['**/*.ts'],
            languageOptions: { parser: tseslint.parser },
            // The disable comments name rules that are not loaded here.
            linterOptions: { noInlineConfig: true, reportUnusedDisableDirectives: 'off' },
            plugins: { durusu },
            rules: { 'durusu/docs-private-own-line': 'error' }
        }
    });
}
let linter;

async function format(path, text) {
    const { ignored, inferredParser } = await prettier.getFileInfo(path, {
        ignorePath: '.prettierignore'
    });
    if (ignored || !inferredParser) return text;
    if (path.endsWith('.ts') && text.includes('@docs-private')) {
        linter ??= await createLinter();
        const [result] = await linter.lintText(text, { filePath: resolve(path) });
        text = result?.output ?? text;
    }
    text = organizeImports(path, text);
    const options = await prettier.resolveConfig(path, { editorconfig: true });
    return prettier.format(text, { ...options, filepath: path });
}

process.chdir(git(['rev-parse', '--show-toplevel']).toString().trim());

const partlyStaged = new Set(list('diff', '--name-only', '-z'));
const formatted = [];
let failed = false;
for (const file of stagedFiles()) {
    const text = git(['cat-file', 'blob', file.blob]).toString();
    try {
        const output = await format(file.path, text);
        if (output !== text) formatted.push({ ...file, output });
    } catch (error) {
        console.error(`${file.path}: ${error.message}`);
        failed = true;
    }
}
if (failed) {
    console.error('Nothing was committed: fix the files above, or commit with --no-verify.');
    process.exit(1);
}

if (formatted.length) {
    const entries = formatted.map(({ mode, path, output }) => {
        const blob = git(['hash-object', '-w', '--stdin'], output).toString().trim();
        return `${mode} ${blob}\t${path}\0`;
    });
    git(['update-index', '-z', '--index-info'], entries.join(''));
    for (const { path, output } of formatted) {
        if (!partlyStaged.has(path)) writeFileSync(path, output);
    }
    console.log(`Formatted ${formatted.map(({ path }) => path).join(', ')}`);

    // `git commit <path>` commits from an index of its own, and git would leave the unformatted text
    // staged in the real one.
    if (basename(process.env.GIT_INDEX_FILE ?? '').startsWith('next-index')) {
        console.error(
            'Nothing was committed: run the same commit again, with the formatted files.'
        );
        process.exit(1);
    }
}
