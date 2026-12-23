import { APP_ID, Injector, runInInjectionContext } from '@angular/core';

import { IdGenerator } from './id-generator';

let uniqueSuffix = 0;

function freshPrefix(): string {
    return `spec${uniqueSuffix++}`;
}

function createGenerator(appId = 'ng'): IdGenerator {
    const injector = Injector.create({ providers: [{ provide: APP_ID, useValue: appId }] });

    return runInInjectionContext(injector, () => new IdGenerator());
}

describe('_IdGenerator', () => {
    describe('shape', () => {
        it('uses a default prefix', () => {
            expect(createGenerator().nextId()).toMatch(/^dub-\d+$/);
        });

        it('uses the supplied prefix', () => {
            const prefix = freshPrefix();

            expect(createGenerator().nextId(prefix)).toBe(`${prefix}-0`);
        });

        it('starts an unused prefix at zero', () => {
            expect(createGenerator().nextId(freshPrefix())).toMatch(/-0$/);
        });

        it('accepts a prefix that already contains hyphens', () => {
            const prefix = `${freshPrefix()}-panel`;

            expect(createGenerator().nextId(prefix)).toBe(`${prefix}-0`);
        });
    });

    describe('counting', () => {
        it('increments on each call', () => {
            const generator = createGenerator();
            const prefix = freshPrefix();

            expect(generator.nextId(prefix)).toBe(`${prefix}-0`);
            expect(generator.nextId(prefix)).toBe(`${prefix}-1`);
            expect(generator.nextId(prefix)).toBe(`${prefix}-2`);
        });

        it('counts each prefix independently', () => {
            const generator = createGenerator();
            const first = freshPrefix();
            const second = freshPrefix();

            generator.nextId(first);
            generator.nextId(first);

            expect(generator.nextId(second)).toBe(`${second}-0`);
            expect(generator.nextId(first)).toBe(`${first}-2`);
        });

        it('never repeats an ID across many calls', () => {
            const generator = createGenerator();
            const prefix = freshPrefix();
            const ids = new Set<string>();

            for (let i = 0; i < 500; i++) {
                ids.add(generator.nextId(prefix));
            }

            expect(ids.size).toBe(500);
        });
    });

    describe('app id', () => {
        it('omits the app segment for the default app id', () => {
            const prefix = freshPrefix();

            expect(createGenerator('ng').nextId(prefix)).toBe(`${prefix}-0`);
        });

        it('inserts a non-default app id before the counter', () => {
            const prefix = freshPrefix();

            expect(createGenerator('app1').nextId(prefix)).toBe(`${prefix}-app1-0`);
        });

        it('keeps counters separate across app ids', () => {
            const prefix = freshPrefix();
            const first = createGenerator('app1');
            const second = createGenerator('app2');

            first.nextId(prefix);
            first.nextId(prefix);

            expect(second.nextId(prefix)).toBe(`${prefix}-app2-0`);
        });

        it('distinguishes inputs that resolve to the same effective prefix', () => {
            const base = freshPrefix();

            // The counter is kept for the prefix with the app id added, not the prefix
            // given, so these two share a sequence rather than generating the same ID.
            const withAppId = createGenerator('panel').nextId(base);
            const withLongPrefix = createGenerator('ng').nextId(`${base}-panel`);

            expect(withAppId).toBe(`${base}-panel-0`);
            expect(withLongPrefix).toBe(`${base}-panel-1`);
            expect(withAppId).not.toBe(withLongPrefix);
        });
    });

    // The counters live at module level, not on the generator. That keeps IDs unique when
    // several generators are injected, and it is also why nothing can reset the sequence.
    describe('shared counter state', () => {
        it('continues the sequence across instances with the same app id', () => {
            const prefix = freshPrefix();

            expect(createGenerator('app1').nextId(prefix)).toBe(`${prefix}-app1-0`);
            expect(createGenerator('app1').nextId(prefix)).toBe(`${prefix}-app1-1`);
        });

        it('does not restart when a new generator is created', () => {
            const prefix = freshPrefix();
            const generator = createGenerator();

            generator.nextId(prefix);
            generator.nextId(prefix);

            expect(createGenerator().nextId(prefix)).toBe(`${prefix}-2`);
        });
    });

    describe('usability as a DOM id', () => {
        it('produces a value usable as an element id and attribute reference', () => {
            const element = document.createElement('input');
            const label = document.createElement('label');
            const id = createGenerator('app1').nextId(freshPrefix());

            try {
                element.id = id;
                label.htmlFor = id;
                document.body.append(element, label);

                expect(document.getElementById(id)).toBe(element);
                expect(label.control).toBe(element);
                // `CSS.escape` is not in every DOM environment, so an attribute selector
                // makes the same point without it.
                expect(element.matches(`[id="${id}"]`)).toBe(true);
            } finally {
                element.remove();
                label.remove();
            }
        });

        it('contains no whitespace', () => {
            expect(createGenerator('app1').nextId(freshPrefix())).not.toMatch(/\s/);
        });
    });
});
