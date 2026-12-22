// Makes a built package in dist publishable: resolves pnpm's `catalog:` and `workspace:`
// ranges, drops the workspace-only manifest fields and adds the licence.
//
//   node tools/scripts/prepare-publish.mjs dist/ui
import { copyFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const target = resolve(process.argv[2] ?? '');
const manifestPath = join(target, 'package.json');
if (!existsSync(manifestPath)) throw new Error(`No package.json in ${target}`);

/** Reads `catalog:` and `catalogs:` from pnpm-workspace.yaml (plain `name: range` entries). */
function readCatalogs() {
    const catalogs = { default: {} };
    let section = null;
    let current = null;
    for (const raw of readFileSync(join(root, 'pnpm-workspace.yaml'), 'utf8').split(/\r?\n/)) {
        const line = raw.replace(/\s+#.*$/, '');
        if (!line.trim() || line.trim().startsWith('#')) continue;
        const indent = line.length - line.trimStart().length;
        const [key, ...rest] = line.trim().split(':');
        const name = key.replace(/^['"]|['"]$/g, '');
        const value = rest
            .join(':')
            .trim()
            .replace(/^['"]|['"]$/g, '');
        if (indent === 0) {
            section = name;
            current = section === 'catalog' ? catalogs.default : null;
        } else if (section === 'catalogs' && indent === 2 && !value) {
            current = catalogs[name] = {};
        } else if (current && value) {
            current[name] = value;
        }
    }
    return catalogs;
}

/** Versions of the workspace's own packages, by name. */
function readWorkspaceVersions() {
    const versions = {};
    const visit = dir => {
        for (const entry of readdirSync(dir, { withFileTypes: true })) {
            if (!entry.isDirectory() || entry.name === 'node_modules' || entry.name.startsWith('.'))
                continue;
            const manifest = join(dir, entry.name, 'package.json');
            if (existsSync(manifest)) {
                const { name, version } = JSON.parse(readFileSync(manifest, 'utf8'));
                if (name) versions[name] = version;
            }
        }
    };
    for (const dir of ['packages', 'tools'])
        if (existsSync(join(root, dir))) visit(join(root, dir));
    return versions;
}

const catalogs = readCatalogs();
const versions = readWorkspaceVersions();
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

for (const field of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
    for (const [name, range] of Object.entries(manifest[field] ?? {})) {
        if (range.startsWith('catalog:')) {
            const catalog = range.slice('catalog:'.length) || 'default';
            const resolved = catalogs[catalog]?.[name];
            if (!resolved) throw new Error(`${name}: no entry in catalog "${catalog}"`);
            manifest[field][name] = resolved;
        } else if (range.startsWith('workspace:')) {
            const version = versions[name];
            if (!version) throw new Error(`${name}: not a workspace package`);
            const spec = range.slice('workspace:'.length);
            manifest[field][name] =
                spec === '*' ? version : spec === '^' || spec === '~' ? spec + version : spec;
        }
    }
}

delete manifest.nx;
// The condition leads to TypeScript source, for the workspace's own tools.
for (const entry of Object.values(manifest.exports ?? {})) {
    if (entry && typeof entry === 'object') delete entry['durusu-source'];
}

writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
copyFileSync(join(root, 'LICENSE'), join(target, 'LICENSE'));
