// Bundles the schematics of @durusu/ui into the built package as CommonJS,
// which the Angular CLI requires, with the theming engine inside.
//
//   node tools/scripts/build-schematics.mjs packages/ui dist/ui
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { builtinModules } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { build } from 'rolldown';

const source = resolve(process.argv[2] ?? '', 'schematics');
const target = resolve(process.argv[3] ?? '', 'schematics');
if (!existsSync(join(source, 'collection.json')))
    throw new Error(`No collection.json in ${source}`);
const collection = JSON.parse(readFileSync(join(source, 'collection.json'), 'utf8'));

const external = [
    /^@angular-devkit\//,
    /^@schematics\/angular(\/|$)/,
    ...builtinModules.flatMap(name => [name, `node:${name}`])
];
const input = Object.fromEntries(
    Object.values(collection.schematics).map(({ factory }) => {
        const entry = factory.split('#')[0].replace(/^\.\//, '');
        return [entry, join(source, `${entry}.ts`)];
    })
);

await build({
    input,
    external,
    platform: 'node',
    logLevel: 'warn',
    output: {
        dir: target,
        format: 'cjs',
        entryFileNames: '[name].js',
        chunkFileNames: 'shared/[name].js',
        exports: 'named'
    }
});

// The package is "type": "module", so the folder says its .js files are CommonJS.
writeFileSync(join(target, 'package.json'), `${JSON.stringify({ type: 'commonjs' }, null, 2)}\n`);
const published = { ...collection };
delete published.$schema;
writeFileSync(join(target, 'collection.json'), `${JSON.stringify(published, null, 2)}\n`);
for (const { schema } of Object.values(collection.schematics)) {
    if (!schema) continue;
    mkdirSync(dirname(join(target, schema)), { recursive: true });
    copyFileSync(join(source, schema), join(target, schema));
}
console.log(`Bundled ${Object.keys(input).length} schematics into ${target}.`);
