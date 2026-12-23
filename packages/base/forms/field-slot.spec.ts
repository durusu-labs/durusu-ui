import {
    Component,
    createEnvironmentInjector,
    Directive,
    EnvironmentInjector,
    inject,
    InjectionToken,
    runInInjectionContext,
    signal,
    Signal
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { defineFieldSlot } from './field-slot';

/** Stands for a field's context: any object that is one per field. */
const FIELD = new InjectionToken<object>('FIELD');

const pickerSlot = defineFieldSlot<TestPicker>(() => inject(FIELD, { optional: true }));

@Directive({
    selector: '[durusuTestField]',
    providers: [{ provide: FIELD, useFactory: () => ({}) }]
})
class TestField {}

@Directive({ selector: '[durusuTestPicker]' })
class TestPicker {
    constructor() {
        pickerSlot.register(this);
    }
}

@Directive({ selector: '[durusuTestInput]' })
class TestInput {
    readonly picker: Signal<TestPicker | null> = pickerSlot.inject();
}

@Component({
    imports: [TestField, TestPicker, TestInput],
    template: `
        <div durusuTestField>
            <span durusuTestInput class="first"></span>
            @if (firstPicker()) {
                <span durusuTestPicker class="first"></span>
            }
        </div>
        <div durusuTestField>
            <span durusuTestInput class="second"></span>
            <span durusuTestPicker class="second"></span>
        </div>
        <span durusuTestInput class="outside"></span>
        <span durusuTestPicker class="outside"></span>
    `
})
class Host {
    readonly firstPicker = signal(false);
}

function setUp() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const directive = <T>(type: new () => T, name: string): T | null => {
        const found = fixture.debugElement.query(
            element =>
                element.nativeElement.classList.contains(name) &&
                element.providerTokens.includes(type)
        );
        return found ? found.injector.get(type) : null;
    };
    return { fixture, directive };
}

describe('defineFieldSlot', () => {
    it("hands a field's occupant to the rest of the field", () => {
        const { directive } = setUp();
        expect(directive(TestInput, 'second')?.picker()).toBe(directive(TestPicker, 'second'));
    });

    it('keeps the occupants of one field from another', () => {
        const { fixture, directive } = setUp();
        expect(directive(TestInput, 'first')?.picker()).toBeNull();
        fixture.componentInstance.firstPicker.set(true);
        fixture.detectChanges();
        expect(directive(TestInput, 'first')?.picker()).toBe(directive(TestPicker, 'first'));
        expect(directive(TestInput, 'second')?.picker()).toBe(directive(TestPicker, 'second'));
        expect(directive(TestPicker, 'first')).not.toBe(directive(TestPicker, 'second'));
    });

    it('empties the slot when its occupant is destroyed', () => {
        const { fixture, directive } = setUp();
        fixture.componentInstance.firstPicker.set(true);
        fixture.detectChanges();
        const input = directive(TestInput, 'first');
        expect(input?.picker()).not.toBeNull();
        fixture.componentInstance.firstPicker.set(false);
        fixture.detectChanges();
        expect(input?.picker()).toBeNull();
    });

    it('finds nothing and registers nothing outside a field', () => {
        const { directive } = setUp();
        expect(directive(TestPicker, 'outside')).not.toBeNull();
        expect(directive(TestInput, 'outside')?.picker()).toBeNull();
    });

    it('keeps a newer occupant when an older one of the same field is destroyed', () => {
        const field = {};
        const slot = defineFieldSlot<string>(() => field);
        const parent = TestBed.inject(EnvironmentInjector);
        const older = createEnvironmentInjector([], parent);
        const newer = createEnvironmentInjector([], parent);
        runInInjectionContext(older, () => slot.register('older'));
        const found = runInInjectionContext(parent, () => slot.inject());
        expect(found()).toBe('older');
        runInInjectionContext(newer, () => slot.register('newer'));
        expect(found()).toBe('newer');
        older.destroy();
        expect(found()).toBe('newer');
        newer.destroy();
        expect(found()).toBeNull();
    });

    it('keeps two slots of one field apart', () => {
        const field = {};
        const first = defineFieldSlot<string>(() => field);
        const second = defineFieldSlot<string>(() => field);
        TestBed.runInInjectionContext(() => first.register('picker'));
        expect(TestBed.runInInjectionContext(() => second.inject())()).toBeNull();
        expect(TestBed.runInInjectionContext(() => first.inject())()).toBe('picker');
    });
});
