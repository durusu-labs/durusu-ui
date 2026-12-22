// Writes one explicit `paths` entry per entry point into tsconfig.base.json, so that editors
// resolve every `@durusu/...` import to the workspace source. An entry point is a folder with
// an ng-package.json.
//
// A package whose root is a Sass module gets no path for its root, because the Angular builder
// resolves Sass imports through these paths too.
//
//   node tools/scripts/entry-paths.mjs           rewrite the paths in tsconfig.base.json
//   node tools/scripts/entry-paths.mjs --check   fail when the paths and the entry points differ
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as prettier from 'prettier';

const workspace = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const tsconfigFile = join(workspace, 'tsconfig.base.json');
const check = process.argv.includes('--check');

/** Every folder under `dir` that holds an ng-package.json, skipping node_modules and dist. */
function entryFolders(dir) {
    const entries = readdirSync(dir, { withFileTypes: true });
    const own = entries.some(entry => entry.isFile() && entry.name === 'ng-package.json')
        ? [dir]
        : [];
    return own.concat(
        entries
            .filter(entry => entry.isDirectory() && !['node_modules', 'dist'].includes(entry.name))
            .flatMap(entry => entryFolders(join(dir, entry.name)))
    );
}

const readJson = file => JSON.parse(readFileSync(file, 'utf8'));
const posix = path => path.split(sep).join('/');

const paths = {};
const packagesDir = join(workspace, 'packages');
for (const packageName of readdirSync(packagesDir).sort()) {
    const packageDir = join(packagesDir, packageName);
    let manifest;
    try {
        manifest = readJson(join(packageDir, 'package.json'));
    } catch {
        continue;
    }
    const name = manifest.name;
    const folders = entryFolders(packageDir);
    const source = manifest.exports?.['.'];
    if (!folders.length && typeof source === 'string' && source.endsWith('.ts')) {
        paths[name] = [`./${posix(relative(workspace, join(packageDir, source)))}`];
        continue;
    }
    for (const folder of folders) {
        const entryFile =
            readJson(join(folder, 'ng-package.json')).lib?.entryFile ?? 'src/public-api.ts';
        const subpath = posix(relative(packageDir, folder));
        if (!subpath && manifest.exports?.['.']?.sass) continue;
        paths[subpath ? `${name}/${subpath}` : name] = [
            `./${posix(relative(workspace, join(folder, entryFile)))}`
        ];
    }
}
const sorted = Object.fromEntries(
    Object.keys(paths)
        .sort()
        .map(key => [key, paths[key]])
);

const tsconfig = readJson(tsconfigFile);
const current = tsconfig.compilerOptions.paths ?? {};
if (check) {
    const want = JSON.stringify(sorted);
    if (JSON.stringify(current) !== want) {
        const missing = Object.keys(sorted).filter(
            key => JSON.stringify(current[key]) !== JSON.stringify(sorted[key])
        );
        const extra = Object.keys(current).filter(key => !(key in sorted));
        console.error('tsconfig.base.json paths are out of step with the entry points.');
        for (const key of missing) console.error(`  missing or wrong: ${key} -> ${sorted[key][0]}`);
        for (const key of extra) console.error(`  not an entry point: ${key}`);
        console.error('Run: node tools/scripts/entry-paths.mjs');
        process.exit(1);
    }
    console.log(`tsconfig.base.json maps all ${Object.keys(sorted).length} entry points.`);
} else {
    tsconfig.compilerOptions.paths = sorted;
    // Formatted with the workspace's Prettier settings, so format:check stays clean.
    const options = (await prettier.resolveConfig(tsconfigFile)) ?? {};
    const json = await prettier.format(JSON.stringify(tsconfig), {
        ...options,
        filepath: tsconfigFile
    });
    writeFileSync(tsconfigFile, json);
    console.log(`Wrote ${Object.keys(sorted).length} paths to tsconfig.base.json.`);
}
