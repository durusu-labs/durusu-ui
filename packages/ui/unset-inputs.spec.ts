// Binds null, undefined and numbers that are not finite to every input of every component that
// stands on its own. A template binds them while its data is on the way, as `users$ | async` does,
// so none may throw, or reach the page as the words "null", "undefined" or "NaN".

import {
    ApplicationRef,
    createComponent,
    ErrorHandler,
    isStandalone,
    provideZonelessChangeDetection,
    reflectComponentType,
    Type
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

declare global {
    interface ImportMeta {
        /** Vite's import of many files at once. */
        glob<T>(patterns: string[], options: { eager: true }): Record<string, T>;
    }
}

const modules = import.meta.glob<Record<string, unknown>>(['./*/index.ts'], { eager: true });

/** Every component the entry points export, by name. */
const components = new Map<string, Type<unknown>>();
for (const module of Object.values(modules)) {
    for (const [name, value] of Object.entries(module)) {
        if (typeof value !== 'function') continue;
        const type = value as Type<unknown>;
        if (reflectComponentType(type) && isStandalone(type)) components.set(name, type);
    }
}

const UNSET: readonly unknown[] = [null, undefined];
const NOT_FINITE: readonly unknown[] = [Number.NaN, Infinity, -Infinity];

/** Words that only reach the page when an unset value was written as text. */
const LEAKED = /(?:^|[\s"'>=:-])(?:null|undefined|NaN|-?Infinity)(?:px|[\s"'<;]|$)/;

let errors: unknown[] = [];

beforeEach(() => {
    errors = [];
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    TestBed.configureTestingModule({
        providers: [
            provideZonelessChangeDetection(),
            { provide: ErrorHandler, useValue: { handleError: (e: unknown) => errors.push(e) } }
        ],
        rethrowApplicationErrors: false
    });
});

afterEach(() => {
    vi.restoreAllMocks();
});

/** Draws a component alone, or returns null for one that is a part of another or needs an input. */
function draw(type: Type<unknown>) {
    const environmentInjector = TestBed.inject(ApplicationRef).injector;
    try {
        const component = createComponent(type, { environmentInjector });
        document.body.append(component.location.nativeElement as Node);
        component.changeDetectorRef.detectChanges();
        return component;
    } catch {
        document.body.replaceChildren();
        return null;
    }
}

/** Whether an input reads numbers: it keeps one, and drops text that is none. */
function takesNumbers(type: Type<unknown>, propName: string, templateName: string): boolean {
    return [7, 'text'].every(value => {
        const component = draw(type);
        try {
            component?.setInput(templateName, value);
            const held = (component?.instance as Record<string, () => unknown>)[propName]?.();
            return value === 7 ? held === 7 : held !== 'text';
        } catch {
            return false;
        } finally {
            component?.destroy();
        }
    });
}

describe('inputs left unset', () => {
    const alone: string[] = [];

    it.each([...components.keys()].sort())('%s', name => {
        const type = components.get(name);
        if (!type) return;
        const component = draw(type);
        if (!component) return;
        alone.push(name);
        const host = component.location.nativeElement as HTMLElement;
        const failures: string[] = [];
        for (const { propName, templateName } of reflectComponentType(type)?.inputs ?? []) {
            const numeric = takesNumbers(type, propName, templateName);
            for (const value of numeric ? [...UNSET, ...NOT_FINITE] : UNSET) {
                const fresh = draw(type);
                if (!fresh) continue;
                const element = fresh.location.nativeElement as HTMLElement;
                try {
                    fresh.setInput(templateName, value);
                    fresh.changeDetectorRef.detectChanges();
                    TestBed.tick();
                    const leaked = LEAKED.exec(element.outerHTML);
                    if (leaked)
                        failures.push(`${templateName}=${String(value)} writes ${leaked[0]}`);
                } catch (error) {
                    failures.push(`${templateName}=${String(value)} throws ${String(error)}`);
                }
                fresh.destroy();
            }
        }
        host.remove();
        component.destroy();
        expect([...failures, ...errors.map(String)]).toEqual([]);
    });

    it('reaches the components that stand on their own', () => {
        // Falls if the components stop being found, which would leave the tests above empty.
        expect(alone.length).toBeGreaterThan(50);
    });
});
