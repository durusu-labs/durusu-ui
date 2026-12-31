// Vitest for the workspace, run from the root.
// Each package's `test` target picks its projects with --project.
import angular from '@analogjs/vite-plugin-angular';
import { fileURLToPath } from 'node:url';
import { defineConfig, TestProjectInlineConfiguration } from 'vitest/config';

const root = (path: string) => fileURLToPath(new URL(`./${path}`, import.meta.url));
const excluded = ['**/node_modules/**', '**/dist/**', '**/*.browser.spec.ts'];

// Specs that compile Sass or fuzz a layout outlast Vitest's 5 seconds in a full run.
const timeouts = { testTimeout: 60_000, hookTimeout: 60_000 };

// Imports of the workspace's own packages resolve to their source.
const alias = [
    { find: /^@durusu\/theming$/, replacement: root('packages/theming/index.ts') },
    { find: /^@durusu\/theming\/tokens$/, replacement: root('packages/theming/tokens/index.ts') },
    { find: /^@durusu\/base\/(.*)$/, replacement: root('packages/base/$1') },
    { find: /^@durusu\/ui\/(.*)$/, replacement: root('packages/ui/$1') }
];

/** A Vitest project that runs in plain Node, with no Angular and no DOM. */
function nodeProject(name: string, folder: string): TestProjectInlineConfiguration {
    return {
        test: {
            name,
            ...timeouts,
            root: root(''),
            include: [`${folder}/**/*.spec.ts`],
            exclude: excluded,
            environment: 'node',
            // The theming stress spec collects garbage before it measures what the engine keeps.
            execArgv: ['--expose-gc']
        }
    };
}

/** A Vitest project for an Angular package: Angular plugin, zoneless TestBed, jsdom. */
function angularProject(
    name: string,
    folder: string,
    exclude: string[] = []
): TestProjectInlineConfiguration {
    return {
        plugins: [angular({ tsconfig: root('tsconfig.spec.json'), jit: true } as never)],
        resolve: { alias },
        test: {
            name,
            ...timeouts,
            root: root(''),
            include: [`${folder}/**/*.spec.ts`],
            exclude: [...excluded, ...exclude],
            globals: true,
            environment: 'jsdom',
            setupFiles: [root('tools/testing/test-setup.ts')],
            pool: 'threads'
        }
    };
}

/**
 * The server render specs of an Angular package, in plain Node with no DOM and no TestBed.
 */
function serverProject(name: string, folder: string): TestProjectInlineConfiguration {
    return {
        plugins: [angular({ tsconfig: root('tsconfig.spec.json'), jit: true } as never)],
        resolve: { alias },
        test: {
            name,
            ...timeouts,
            root: root(''),
            include: [`${folder}/**/*server-render.spec.ts`],
            exclude: excluded,
            globals: true,
            environment: 'node',
            setupFiles: [root('tools/testing/server-setup.ts')],
            pool: 'forks'
        }
    };
}

export default defineConfig({
    test: {
        passWithNoTests: true,
        projects: [
            nodeProject('tools', 'tools'),
            nodeProject('theming', 'packages/theming'),
            angularProject('base', 'packages/base'),
            serverProject('base-server', 'packages/base'),
            nodeProject('schematics', 'packages/ui/schematics'),
            angularProject('ui', 'packages/ui', ['packages/ui/schematics/**']),
            serverProject('ui-server', 'packages/ui')
        ]
    }
});
