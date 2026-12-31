// Puts the imports at the top of each file in the order of their layers. Imports of one group keep
// the order they are in.
//
//   TypeScript: Angular, other packages, theming, base, ui, `../`, `./`
//   SCSS:       `sass:`, other packages, theming, base, ui, `../`, `./`
//
//   node tools/scripts/organize-imports.mjs            every file in git
//   node tools/scripts/organize-imports.mjs <path>...  these files and folders
//   node tools/scripts/organize-imports.mjs --check    changes nothing, and fails on a wrong order
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const packages = [
    /^(?!@durusu\/)[^.]/,
    /^@durusu\/theming(\/|$)/,
    /^@durusu\/base(\/|$)/,
    /^@durusu\//,
    /^\.\.(\/|$)/,
    /^\./
];
/** Matches the modules of each group, in order. A module belongs to the first group it matches. */
const languages = {
    ts: { statement: /import(?=[\s{*'"])/y, groups: [/^@angular\//, ...packages] },
    scss: { statement: /@(use|forward)(?=\s)/y, groups: [/^sass:/, ...packages] }
};
const extensions = { ts: 'ts', mts: 'ts', mjs: 'ts', scss: 'scss' };

/** A comment that is about the line under it, so it moves with that line. */
const directive = /eslint-disable-next-line|@ts-(ignore|expect-error)|prettier-ignore/;
const space = /\s*/y;
const comment = /\/\/[^\n]*|\/\*[^]*?\*\//y;
const string = /'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/y;
/** The comments that end a statement's own line. */
const restOfLine = /(?:[ \t]*(?:\/\/[^\n]*|\/\*[^\n]*?\*\/))*[ \t]*(?=\r?\n|$)/y;

/** Returns what a sticky pattern matches at a position, or an empty string. */
function matchAt(pattern, text, position) {
    pattern.lastIndex = position;
    return pattern.exec(text)?.[0] ?? '';
}

/** Reads the import at a position: its module, whether it only runs the module, and its end. */
function readImport(text, position, { statement }) {
    const keyword = matchAt(statement, text, position);
    if (!keyword) return null;
    const start = position;
    position += keyword.length;
    let module = null;
    let runs = false;
    while (position < text.length && text[position] !== ';') {
        const quoted = matchAt(string, text, position);
        if (quoted && module === null) {
            module = quoted.slice(1, -1);
            runs = keyword === 'import' && !text.slice(start + keyword.length, position).trim();
        }
        position += (quoted || matchAt(comment, text, position)).length || 1;
    }
    if (module === null || position >= text.length) return null;
    position++;
    return { module, runs, end: position + matchAt(restOfLine, text, position).length };
}

/** Reads the imports a file opens with, each with the comments above it. */
function readImports(text, language) {
    const imports = [];
    let end = 0;
    for (;;) {
        const comments = [];
        let position = end;
        for (;;) {
            position += matchAt(space, text, position).length;
            const found = matchAt(comment, text, position);
            if (!found) break;
            comments.push({ start: position, text: found });
            position += found.length;
        }
        const found = readImport(text, position, language);
        if (!found) return imports;
        // The comments that open a file are about the file, but for one that is about a line.
        const own = imports.length
            ? comments
            : comments.filter(c => directive.test(c.text)).slice(-1);
        const start = own[0]?.start ?? position;
        // A comment set off by a blank line opens a section, and stays set off.
        const section = own.length > 0 && /\n\s*\n/.test(text.slice(end, start));
        imports.push({ ...found, start, section, text: text.slice(start, found.end) });
        end = found.end;
    }
}

/** Returns the text with its imports in order. `path` tells the language. */
export function organizeImports(path, text) {
    const language = languages[extensions[path.split('.').at(-1)]];
    if (!language) return text;
    const imports = readImports(text, language);
    if (!imports.length) return text;

    const newline = text.includes('\r\n') ? '\r\n' : '\n';
    const groupOf = ({ module }) => language.groups.findIndex(group => group.test(module));
    const inOrder = list => list.toSorted((a, b) => groupOf(a) - groupOf(b));
    // An import that only runs its module stays in its place, and nothing moves across it.
    const ordered = [];
    let block = [];
    for (const item of imports) {
        if (item.runs) {
            ordered.push(...inOrder(block), item);
            block = [];
        } else block.push(item);
    }
    ordered.push(...inOrder(block));
    return (
        text.slice(0, imports[0].start) +
        ordered
            .map(({ section, text }, index) => (section && index ? newline + text : text))
            .join(newline) +
        text.slice(imports.at(-1).end)
    );
}

async function main(args) {
    const { getFileInfo } = await import('prettier');
    const check = args.includes('--check');
    const paths = args.filter(arg => arg !== '--check');
    const files = execFileSync(
        'git',
        [
            'ls-files',
            '-z',
            '--cached',
            '--others',
            '--exclude-standard',
            '--deduplicate',
            '--',
            ...paths
        ],
        { encoding: 'utf8', maxBuffer: 1 << 28 }
    ).split('\0');
    const changed = [];
    for (const path of files) {
        if (!extensions[path.split('.').at(-1)]) continue;
        // Prettier's ignored files are the generated ones: their generators set the order.
        if ((await getFileInfo(path, { ignorePath: '.prettierignore' })).ignored) continue;
        let text;
        try {
            text = readFileSync(path, 'utf8');
        } catch (error) {
            if (error.code === 'ENOENT') continue;
            throw error;
        }
        const organized = organizeImports(path, text);
        if (organized === text) continue;
        changed.push(path);
        if (!check) writeFileSync(path, organized);
    }
    for (const path of changed) console.log(path);
    if (check && changed.length) {
        console.error(`Imports out of order in ${changed.length} files. Run: pnpm imports`);
        process.exitCode = 1;
    } else console.log(check ? 'Imports are in order.' : `Organized ${changed.length} files.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
    await main(process.argv.slice(2));
