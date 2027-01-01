import { compileString } from 'sass';
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const root = here('./');
const packages = here('../');

/** The stylesheets a guide shows, importing the package where the guide leaves that out. */
function stylesheets(guide: string): string[] {
    const blocks = readFileSync(`${root}${guide}`, 'utf8').matchAll(
        /^ *```scss\n([\s\S]*?)^ *```/gm
    );
    return Array.from(blocks, ([, body]) =>
        /@use\s+['"]@durusu\//.test(body) ? body : `@use '@durusu/ui' as durusu;\n${body}`
    );
}

const guides = readdirSync(root, { withFileTypes: true })
    .filter(
        entry => entry.isDirectory() && !['common', 'node_modules', 'dist'].includes(entry.name)
    )
    .flatMap(({ name }) =>
        readdirSync(`${root}${name}`)
            .filter(file => file.endsWith('.md'))
            .map(file => `${name}/${file}`)
    )
    .filter(guide => stylesheets(guide).length);

describe('the stylesheets in the guides', () => {
    it.each(guides)('%s compiles as it is written', guide => {
        for (const stylesheet of stylesheets(guide)) {
            expect(
                () =>
                    compileString(stylesheet, {
                        importers: [
                            {
                                findFileUrl: url =>
                                    url.startsWith('@durusu/')
                                        ? pathToFileURL(packages + url.slice('@durusu/'.length))
                                        : null
                            }
                        ]
                    }),
                stylesheet
            ).not.toThrow();
        }
    });
});
