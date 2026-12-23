// Drives a minimal date input built on `DateTimeInputBase` through thousands of seeded random
// steps (typing, blurring, form writes, limit and locale changes) and checks it against 
// a model of what the form and the text should hold. Also covers form values that are no
// date, an input inside a shadow root, re-entrant form writes, and teardown.

import { Component, Directive, input, signal, ViewEncapsulation } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, NG_VALIDATORS, NG_VALUE_ACCESSOR, ReactiveFormsModule } from '@angular/forms';
import { seededRandom } from '@durusu/base/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { DateLocale } from './date-locale';
import { parsePlainDate } from './date-text';
import { DateTimeConstraints, DateTimeErrorKeys, DateTimeInputBase } from './date-time-input-base';
import { addPlainDays, comparePlainDates, PlainDate, toPlainDate } from './plain';

// Thousands of steps each; a busy machine needs more than the default five seconds.
vi.setConfig({ testTimeout: 60_000 });

const NUMERIC: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'numeric', day: 'numeric' };

@Directive({
    selector: 'input[durusuTestDateInput]',
    host: { '(input)': '_onInputEvent()', '(blur)': '_onBlurEvent()' },
    providers: [
        { provide: NG_VALUE_ACCESSOR, useExisting: TestDateInput, multi: true },
        { provide: NG_VALIDATORS, useExisting: TestDateInput, multi: true }
    ]
})
class TestDateInput extends DateTimeInputBase<PlainDate, PlainDate> {
    readonly min = input<PlainDate | null>(null);
    readonly max = input<PlainDate | null>(null);
    readonly filter = input<((day: PlainDate) => boolean) | null>(null);

    protected readonly _errorKeys: DateTimeErrorKeys = {
        parse: 'dateParse',
        min: 'dateMin',
        max: 'dateMax',
        filter: 'dateFilter'
    };

    protected _constraints(): DateTimeConstraints<PlainDate> {
        return { min: this.min(), max: this.max(), filter: this.filter() };
    }
    protected _parseText(text: string): PlainDate | null {
        return parsePlainDate(text, this._locale, NUMERIC);
    }
    protected _formatValue(day: PlainDate): string {
        return this._locale.format(day, NUMERIC);
    }
    protected _deserialize(value: unknown): PlainDate | null {
        return toPlainDate(value);
    }
    protected _limited(day: PlainDate): readonly PlainDate[] {
        return [day];
    }
    protected _compare(first: PlainDate, second: PlainDate): number {
        return comparePlainDates(first, second);
    }
}

@Component({
    imports: [ReactiveFormsModule, TestDateInput],
    template: `<input
        durusuTestDateInput
        [formControl]="control"
        [min]="min()"
        [max]="max()"
        [filter]="filter()"
    />`
})
class Host {
    readonly control = new FormControl<unknown>(null);
    readonly min = signal<PlainDate | null>(null);
    readonly max = signal<PlainDate | null>(null);
    readonly filter = signal<((day: PlainDate) => boolean) | null>(null);
}

@Component({
    selector: 'durusu-shadow-host',
    imports: [ReactiveFormsModule, TestDateInput],
    encapsulation: ViewEncapsulation.ShadowDom,
    template: `<input durusuTestDateInput [formControl]="control" />`
})
class ShadowHost {
    readonly control = new FormControl<unknown>('2026-11-07');
}

afterEach(() => {
    document.body.replaceChildren();
});

function setUp() {
    const fixture = TestBed.createComponent(Host);
    fixture.autoDetectChanges();
    document.body.append(fixture.nativeElement);
    const element = (fixture.nativeElement as HTMLElement).querySelector('input');
    if (!element) throw Error('no input');
    const locale = TestBed.inject(DateLocale);
    return { fixture, host: fixture.componentInstance, element, locale };
}

function type(element: HTMLInputElement, text: string): void {
    element.value = text;
    element.dispatchEvent(new Event('input'));
}

describe('a date input against a model', () => {
    it('keeps the form, its errors and the text in step through 1,500 random steps', async () => {
        const { fixture, host, element, locale } = setUp();
        locale.setLocale('en-US');
        const random = seededRandom(20261202);
        const days = Array.from({ length: 12 }, (_, index) =>
            addPlainDays('2026-01-01', index * 31)
        );
        const isEven = (day: PlainDate) => Number(day.slice(-2)) % 2 === 0;

        // The model: what the form holds, the text the user typed that is no date, and the limits.
        let formValue: unknown = null;
        let unparsedText: string | null = null;
        let min: PlainDate | null = null;
        let max: PlainDate | null = null;
        let filter: ((day: PlainDate) => boolean) | null = null;

        const expectedErrors = (): string[] => {
            if (unparsedText !== null) return ['dateParse'];
            const day = toPlainDate(formValue);
            if (day === null) {
                const empty =
                    formValue == null || (typeof formValue === 'string' && !formValue.trim());
                return empty ? [] : ['dateParse'];
            }
            if (min && day < min) return ['dateMin'];
            if (max && day > max) return ['dateMax'];
            if (filter && !filter(day)) return ['dateFilter'];
            return [];
        };

        for (let step = 0; step < 1_500; step++) {
            const action = random.int(0, 7);
            const context = `seed ${random.seed} step ${step} action ${action}`;
            if (action === 0) {
                // Types a date in the locale's form, or text that is no date.
                const day = random.pick(days);
                const text = random.chance(0.7)
                    ? locale.format(day, NUMERIC)
                    : random.pick(['31/31/2026', 'soon', '2/30/2026', ' ', '']);
                element.focus();
                type(element, text);
                const read = parsePlainDate(text, locale, NUMERIC);
                formValue = read;
                unparsedText = text.trim() !== '' && read === null ? text : null;
            } else if (action === 1) {
                element.blur();
            } else if (action === 2) {
                // The form writes a value, which may be a Date, an instant or no date at all.
                const value = random.pick<unknown>([
                    random.pick(days),
                    new Date(2026, random.int(0, 11), random.int(1, 28)),
                    `${random.pick(days)}T10:00`,
                    null,
                    '',
                    'not a date',
                    new Date(Number.NaN),
                    42
                ]);
                host.control.setValue(value);
                formValue = value;
                unparsedText = null;
            } else if (action === 3) {
                min = random.chance(0.5) ? random.pick(days) : null;
                host.min.set(min);
            } else if (action === 4) {
                max = random.chance(0.5) ? random.pick(days) : null;
                host.max.set(max);
            } else if (action === 5) {
                filter = random.chance(0.5) ? isEven : null;
                host.filter.set(filter);
            } else if (action === 6) {
                const localeCode = random.pick(['en-US', 'en-GB', 'de-DE', 'ja-JP', 'ar-EG']);
                locale.setLocale(localeCode);
            } else {
                await fixture.whenStable();
            }
            await fixture.whenStable();

            const errors = Object.keys(host.control.errors ?? {});
            expect(errors, context).toEqual(expectedErrors());
            const shown = toPlainDate(formValue);
            if (unparsedText !== null) {
                expect(element.value, context).toBe(unparsedText);
            } else if (document.activeElement !== element) {
                expect(element.value, context).toBe(
                    shown === null ? '' : locale.format(shown, NUMERIC)
                );
            }
        }
    });
});

describe('form values that are no date', () => {
    it('is an error, which an empty value is not', async () => {
        const { fixture, host } = setUp();
        for (const value of ['07/11/2026', 'tomorrow', new Date(Number.NaN), 20261107, {}]) {
            host.control.setValue(value);
            await fixture.whenStable();
            expect(host.control.errors, String(value)).toEqual({
                dateParse: { text: String(value) }
            });
        }
        for (const value of [null, undefined, '', '   ']) {
            host.control.setValue(value);
            await fixture.whenStable();
            expect(host.control.errors, String(value)).toBeNull();
        }
    });
});

describe('re-entrant form writes', () => {
    it('settles when a value change writes the form again', async () => {
        const { fixture, host, element } = setUp();
        // A listener that moves every typed date to the next day, as an app might.
        const subscription = host.control.valueChanges.subscribe(value => {
            const day = toPlainDate(value);
            if (day && day.endsWith('-07')) host.control.setValue(addPlainDays(day, 1));
        });
        element.focus();
        type(element, '11/7/2026');
        element.blur();
        await fixture.whenStable();
        expect(host.control.value).toBe('2026-11-08');
        expect(element.value).toBe('11/8/2026');
        expect(host.control.errors).toBeNull();
        subscription.unsubscribe();
    });
});

describe('an input inside a shadow root', () => {
    it('keeps what the user is typing when the locale changes', async () => {
        const fixture = TestBed.createComponent(ShadowHost);
        document.body.append(fixture.nativeElement);
        fixture.autoDetectChanges();
        await fixture.whenStable();
        const root = (fixture.nativeElement as HTMLElement).shadowRoot;
        const element = root?.querySelector('input');
        if (!element) throw Error('no input in the shadow root');
        const locale = TestBed.inject(DateLocale);
        locale.setLocale('en-US');
        await fixture.whenStable();
        expect(element.value).toBe('11/7/2026');

        element.focus();
        expect(root?.activeElement).toBe(element);
        element.value = '11/8/20';
        locale.setLocale('de-DE');
        await fixture.whenStable();
        expect(element.value).toBe('11/8/20');

        element.blur();
        locale.setLocale('en-GB');
        await fixture.whenStable();
        expect(element.value).toBe('07/11/2026');
    });
});

describe('teardown', () => {
    it('stops writing text and asking the form to validate once destroyed', async () => {
        const { fixture, host, element, locale } = setUp();
        host.control.setValue('2026-11-07');
        await fixture.whenStable();
        let validations = 0;
        const subscription = host.control.statusChanges.subscribe(() => validations++);
        fixture.destroy();
        element.value = 'left alone';
        locale.setLocale('fr-FR');
        TestBed.tick();
        expect(element.value).toBe('left alone');
        expect(validations).toBe(0);
        subscription.unsubscribe();
    });

    it('builds and destroys 300 inputs, and no locale change reaches them afterwards', async () => {
        const locale = TestBed.inject(DateLocale);
        locale.setLocale('en-US');
        const elements: HTMLInputElement[] = [];
        for (let round = 0; round < 300; round++) {
            const fixture = TestBed.createComponent(Host);
            fixture.componentInstance.control.setValue('2026-11-07');
            fixture.detectChanges();
            const element = (fixture.nativeElement as HTMLElement).querySelector('input');
            if (element) elements.push(element);
            fixture.destroy();
        }
        expect(elements.length).toBe(300);
        for (const element of elements) element.value = 'left alone';
        locale.setLocale('de-DE');
        TestBed.tick();
        expect(elements.filter(element => element.value !== 'left alone')).toEqual([]);
    });
});
