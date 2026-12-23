import {
    Component,
    createEnvironmentInjector,
    Directive,
    EnvironmentInjector,
    Injector,
    inject,
    runInInjectionContext
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resetInvalidNumbers, defineConfig } from './config';

interface SampleConfig {
    color: string;
    size: number;
    max: number | null;
    dense: boolean;
}

const DEFAULTS: SampleConfig = { color: 'danger', size: 4, max: null, dense: false };

const sample = defineConfig<SampleConfig>('SampleConfig', DEFAULTS);

/** Creates a child environment injector with the given providers. */
const childOf = (
    parent: EnvironmentInjector,
    providers: Parameters<typeof createEnvironmentInjector>[0]
) => createEnvironmentInjector(providers, parent);

const root = () => TestBed.inject(EnvironmentInjector);
const readIn = (injector: Injector) => runInInjectionContext(injector, () => sample.inject());

afterEach(() => TestBed.resetTestingModule());

describe('defaults', () => {
    it('resolves to the defaults when nothing is provided', () => {
        expect(readIn(root())).toEqual(DEFAULTS);
        expect(readIn(root())).toBe(sample.defaults);
    });

    it('freezes the defaults', () => {
        expect(Object.isFrozen(sample.defaults)).toBe(true);
        expect(() => {
            (sample.defaults as SampleConfig).size = 9;
        }).toThrow(TypeError);
    });

    it('copies the defaults, so later changes to the source object do not leak in', () => {
        const source: SampleConfig = { ...DEFAULTS };
        const copied = defineConfig<SampleConfig>('Copied', source);
        source.size = 99;
        expect(copied.defaults.size).toBe(4);
    });

    it('keeps definitions independent, even under the same name', () => {
        const twin = defineConfig<SampleConfig>('SampleConfig', DEFAULTS);
        TestBed.configureTestingModule({ providers: [sample.provide({ size: 8 })] });
        expect(readIn(root()).size).toBe(8);
        expect(runInInjectionContext(root(), () => twin.inject()).size).toBe(4);
    });
});

describe('a single provider', () => {
    it('merges its overrides over the defaults', () => {
        TestBed.configureTestingModule({ providers: [sample.provide({ max: 999 })] });
        expect(readIn(root())).toEqual({ ...DEFAULTS, max: 999 });
    });

    it('freezes the resolved config', () => {
        TestBed.configureTestingModule({ providers: [sample.provide({ max: 999 })] });
        expect(Object.isFrozen(readIn(root()))).toBe(true);
    });

    it('ignores undefined overrides', () => {
        TestBed.configureTestingModule({
            providers: [sample.provide({ size: undefined, color: 'info' })]
        });
        expect(readIn(root())).toEqual({ ...DEFAULTS, color: 'info' });
    });

    it('accepts null as a real value', () => {
        TestBed.configureTestingModule({ providers: [sample.provide({ max: null })] });
        expect(readIn(root()).max).toBeNull();
    });

    it('returns the same object on every read in one injector', () => {
        TestBed.configureTestingModule({ providers: [sample.provide({ max: 999 })] });
        expect(readIn(root())).toBe(readIn(root()));
    });

    it("never mutates the caller's overrides object", () => {
        const overrides: Partial<SampleConfig> = { max: 999 };
        TestBed.configureTestingModule({ providers: [sample.provide(overrides)] });
        readIn(root());
        expect(overrides).toEqual({ max: 999 });
        expect(Object.isFrozen(overrides)).toBe(false);
    });

    it('copies the overrides when provided, so later edits to the object have no effect', () => {
        const overrides: Partial<SampleConfig> = { size: 8 };
        TestBed.configureTestingModule({ providers: [sample.provide(overrides)] });
        overrides.size = 50;
        expect(readIn(root()).size).toBe(8);
    });

    it('lets the last provider in one injector win', () => {
        TestBed.configureTestingModule({
            providers: [sample.provide({ size: 6 }), sample.provide({ max: 3 })]
        });
        expect(readIn(root())).toEqual({ ...DEFAULTS, max: 3 });
    });
});

describe('layering across environment injectors', () => {
    it('keeps an ancestor setting when a child overrides another field', () => {
        TestBed.configureTestingModule({ providers: [sample.provide({ max: 999 })] });
        const child = childOf(root(), [sample.provide({ color: 'success' })]);
        expect(readIn(child)).toEqual({ ...DEFAULTS, max: 999, color: 'success' });
    });

    it('lets a child override the same field, leaving the parent untouched', () => {
        TestBed.configureTestingModule({ providers: [sample.provide({ size: 6 })] });
        const child = childOf(root(), [sample.provide({ size: 2 })]);
        expect(readIn(child).size).toBe(2);
        expect(readIn(root()).size).toBe(6);
    });

    it('accumulates through three levels', () => {
        TestBed.configureTestingModule({ providers: [sample.provide({ max: 999 })] });
        const middle = childOf(root(), [sample.provide({ color: 'success' })]);
        const leaf = childOf(middle, [sample.provide({ dense: true })]);
        expect(readIn(leaf)).toEqual({ color: 'success', size: 4, max: 999, dense: true });
    });

    it("does not let a child's undefined erase an ancestor's value", () => {
        TestBed.configureTestingModule({ providers: [sample.provide({ max: 999 })] });
        const child = childOf(root(), [sample.provide({ max: undefined })]);
        expect(readIn(child).max).toBe(999);
    });

    it('lets a child set null over an ancestor value', () => {
        TestBed.configureTestingModule({ providers: [sample.provide({ max: 999 })] });
        const child = childOf(root(), [sample.provide({ max: null })]);
        expect(readIn(child).max).toBeNull();
    });

    it('gives a child without a provider exactly what its parent resolves', () => {
        TestBed.configureTestingModule({ providers: [sample.provide({ max: 999 })] });
        const child = childOf(root(), []);
        expect(readIn(child)).toBe(readIn(root()));
    });

    it('layers over the defaults when no ancestor provides anything', () => {
        const child = childOf(root(), [sample.provide({ dense: true })]);
        expect(readIn(child)).toEqual({ ...DEFAULTS, dense: true });
    });

    it('treats an empty override as inheriting everything', () => {
        TestBed.configureTestingModule({ providers: [sample.provide({ max: 999 })] });
        const child = childOf(root(), [sample.provide({})]);
        expect(readIn(child)).toEqual(readIn(root()));
    });

    it('keeps siblings isolated', () => {
        TestBed.configureTestingModule({ providers: [sample.provide({ max: 999 })] });
        const left = childOf(root(), [sample.provide({ color: 'success' })]);
        const right = childOf(root(), [sample.provide({ color: 'info' })]);
        expect(readIn(left).color).toBe('success');
        expect(readIn(right).color).toBe('info');
        expect(readIn(left).max).toBe(999);
        expect(readIn(right).max).toBe(999);
    });

    it('gives each injector its own frozen result', () => {
        TestBed.configureTestingModule({ providers: [sample.provide({ max: 999 })] });
        const child = childOf(root(), [sample.provide({ color: 'success' })]);
        expect(readIn(child)).not.toBe(readIn(root()));
        expect(Object.isFrozen(readIn(child))).toBe(true);
    });
});

/** A directive that reads the config where it is used, in a component's view. */
@Directive({ selector: '[durusuSampleReader]', exportAs: 'durusuSampleReader' })
class SampleReader {
    readonly config = sample.inject();
}

@Component({
    selector: 'durusu-inner-scope',
    template: '<span durusuSampleReader></span>',
    imports: [SampleReader],
    providers: [sample.provide({ dense: true })]
})
class InnerScope {}

@Component({
    selector: 'durusu-outer-scope',
    template: '<span durusuSampleReader></span><durusu-inner-scope />',
    imports: [SampleReader, InnerScope],
    providers: [sample.provide({ color: 'success' })]
})
class OuterScope {}

@Component({
    selector: 'durusu-view-scope',
    template: '<span durusuSampleReader></span>',
    imports: [SampleReader],
    viewProviders: [sample.provide({ size: 2 })]
})
class ViewScope {}

@Component({
    selector: 'durusu-app-shell',
    template: '<span durusuSampleReader></span><durusu-outer-scope /><durusu-view-scope />',
    imports: [SampleReader, OuterScope, ViewScope]
})
class AppShell {}

describe('layering across components', () => {
    const readers = () => {
        const fixture = TestBed.createComponent(AppShell);
        fixture.detectChanges();
        return fixture.debugElement
            .queryAll(node => node.providerTokens.includes(SampleReader))
            .map(node => node.injector.get(SampleReader).config);
    };

    it('layers component providers over the app, and nested components over their parent', () => {
        TestBed.configureTestingModule({ providers: [sample.provide({ max: 999 })] });
        const [app, outer, inner, view] = readers();
        expect(app).toEqual({ ...DEFAULTS, max: 999 });
        expect(outer).toEqual({ ...DEFAULTS, max: 999, color: 'success' });
        expect(inner).toEqual({ ...DEFAULTS, max: 999, color: 'success', dense: true });
        expect(view).toEqual({ ...DEFAULTS, max: 999, size: 2 });
    });

    it('works without any app-level provider', () => {
        const [app, outer, inner] = readers();
        expect(app).toBe(sample.defaults);
        expect(outer).toEqual({ ...DEFAULTS, color: 'success' });
        expect(inner).toEqual({ ...DEFAULTS, color: 'success', dense: true });
    });

    it('resolves the same config through resolve() with an element injector', () => {
        TestBed.configureTestingModule({ providers: [sample.provide({ max: 999 })] });
        const fixture = TestBed.createComponent(OuterScope);
        fixture.detectChanges();
        const host = fixture.debugElement.query(node => node.providerTokens.includes(SampleReader));
        expect(sample.resolve(host.injector)).toBe(host.injector.get(SampleReader).config);
    });
});

describe('resolve() outside an injection context', () => {
    it('matches inject() in the same injector', () => {
        TestBed.configureTestingModule({ providers: [sample.provide({ max: 999 })] });
        const child = childOf(root(), [sample.provide({ color: 'success' })]);
        expect(sample.resolve(child)).toBe(readIn(child));
    });

    it('returns the defaults from an injector with no provider', () => {
        expect(sample.resolve(Injector.create({ providers: [] }))).toBe(sample.defaults);
    });
});

describe('finalize', () => {
    interface Timing {
        enter: number;
        exit: number;
    }
    const TIMING: Timing = { enter: 225, exit: 150 };

    it('normalises the merged config, once per injector', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const finalize = vi.fn((config: Timing) =>
            resetInvalidNumbers(config, ['enter', 'exit'], TIMING, 'timing')
        );
        const timing = defineConfig<Timing>('Timing', TIMING, finalize);
        TestBed.configureTestingModule({ providers: [timing.provide({ enter: -5 })] });

        const read = () => runInInjectionContext(root(), () => timing.inject());
        expect(read()).toEqual({ enter: 225, exit: 150 });
        read();
        read();
        expect(finalize).toHaveBeenCalledTimes(1);
        expect(warn).toHaveBeenCalledTimes(1);
        warn.mockRestore();
    });

    it("finalizes each layer's merged result, not the raw override", () => {
        const finalize = vi.fn((config: Timing) => config);
        const timing = defineConfig<Timing>('Timing', TIMING, finalize);
        TestBed.configureTestingModule({ providers: [timing.provide({ enter: 100 })] });
        timing.resolve(childOf(root(), [timing.provide({ exit: 50 })]));
        expect(finalize).toHaveBeenLastCalledWith({ enter: 100, exit: 50 });
    });

    it('is not applied to the defaults themselves', () => {
        const finalize = vi.fn((config: Timing) => config);
        const timing = defineConfig<Timing>('Timing', TIMING, finalize);
        expect(runInInjectionContext(root(), () => timing.inject())).toBe(timing.defaults);
        expect(finalize).not.toHaveBeenCalled();
    });
});

describe('misuse', () => {
    it('reports inject() outside an injection context', () => {
        expect(() => sample.inject()).toThrow(/NG0203/);
    });

    it('is unaffected by inject() from a different definition', () => {
        TestBed.configureTestingModule({ providers: [sample.provide({ size: 8 })] });
        expect(runInInjectionContext(root(), () => inject(Injector))).toBeTruthy();
        expect(readIn(root()).size).toBe(8);
    });
});
