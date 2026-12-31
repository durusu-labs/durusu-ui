// @vitest-environment jsdom

// Non-Gregorian locale calendars: typed text and presets follow the calendar; the value stays a
// Gregorian plain date.

import { ChangeDetectionStrategy, Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { provideMotionConfig } from '@durusu/base/motion';
import { DateLocale, PlainDate } from '@durusu/base/datetime';
import { FieldModule } from '@durusu/ui/field';
import { InputModule } from '@durusu/ui/input';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { datePresets } from './date-presets';
import { DatepickerInput } from './datepicker-input';
import { Datepicker } from './datepicker';

vi.setConfig({ testTimeout: 60_000 });

@Component({
    imports: [FieldModule, InputModule, ReactiveFormsModule, Datepicker, DatepickerInput],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field>
            <label fieldLabel>Due</label>
            <input id="input" durusuInput datepickerInput [formControl]="control" />
            <durusu-datepicker />
        </durusu-field>
    `
})
class InputHost {
    readonly control = new FormControl<PlainDate | null>(null);
}

let fixture: ComponentFixture<unknown>;

function setup<Host>(
    component: new () => Host,
    localeCode: string
): { host: Host; locale: DateLocale } {
    TestBed.resetTestingModule();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 10, 7, 9, 30));
    TestBed.configureTestingModule({
        imports: [component],
        providers: [provideMotionConfig({ animationsDisabled: true })]
    });
    const locale = TestBed.inject(DateLocale);
    locale.setLocale(localeCode);
    fixture = TestBed.createComponent(component);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    render();
    return { host: fixture.componentInstance as Host, locale };
}

afterEach(() => {
    vi.useRealTimers();
    fixture?.destroy();
    for (const element of Array.from(document.body.children)) element.remove();
});

function render(): void {
    fixture.detectChanges();
    TestBed.tick();
}

function one<Target extends HTMLElement = HTMLElement>(selector: string): Target {
    const element = document.querySelector<Target>(selector);
    if (!element) throw Error(`No ${selector}`);
    return element;
}

describe('typing in the locale’s calendar', () => {
    function input(): HTMLInputElement {
        return one<HTMLInputElement>('#input');
    }

    function type(text: string): void {
        input().focus();
        input().value = text;
        input().dispatchEvent(new Event('input', { bubbles: true }));
        render();
    }

    it('reads a Persian date, in any digits, and writes the Gregorian value back in Persian', () => {
        const { host, locale } = setup(InputHost, 'fa-IR');
        type('1405/8/16');
        expect(host.control.value).toBe('2026-11-07');
        type('۱۴۰۵/۱۲/۱');
        expect(host.control.value).toBe('2027-02-20');
        input().blur();
        render();
        expect(input().value).toBe(
            locale.format('2027-02-20', { year: 'numeric', month: 'numeric', day: 'numeric' })
        );
        expect(input().value).toContain('۱۴۰۵');

        host.control.setValue('2026-03-21');
        render();
        expect(input().value).toBe(
            locale.format('2026-03-21', { year: 'numeric', month: 'numeric', day: 'numeric' })
        );
        type('1405/12/31');
        expect(host.control.value).toBeNull();
        expect(host.control.errors).not.toBeNull();
    });

    it('reads a Hijri date and a Hebrew date by its month name', () => {
        const { host, locale } = setup(InputHost, 'ar-SA-u-ca-islamic-umalqura');
        type(locale.format('2026-11-07', { year: 'numeric', month: 'numeric', day: 'numeric' }));
        expect(host.control.value).toBe('2026-11-07');
        type(locale.format('2026-11-07', { year: 'numeric', month: 'long', day: 'numeric' }));
        expect(host.control.value).toBe('2026-11-07');

        locale.setLocale('he-IL-u-ca-hebrew');
        render();
        type(locale.format('2024-03-01', { year: 'numeric', month: 'long', day: 'numeric' }));
        expect(host.control.value).toBe('2024-03-01');
    });
});

describe('presets', () => {
    it('take this month and this year from the locale’s calendar', () => {
        TestBed.resetTestingModule();
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date(2026, 10, 7, 9, 30));
        const locale = TestBed.inject(DateLocale);
        locale.setLocale('fa-IR');
        const value = (preset: ReturnType<typeof datePresets.thisMonth>) =>
            typeof preset.value === 'function' ? preset.value(locale) : preset.value;
        // Aban 1405, and the year 1405 from Nowruz.
        expect(value(datePresets.thisMonth())).toEqual({ start: '2026-10-23', end: '2026-11-21' });
        expect(value(datePresets.lastMonth())).toEqual({ start: '2026-09-23', end: '2026-10-22' });
        expect(value(datePresets.thisYear())).toEqual({ start: '2026-03-21', end: '2027-03-20' });
        locale.setLocale('en-US');
        expect(value(datePresets.thisMonth())).toEqual({ start: '2026-11-01', end: '2026-11-30' });
        expect(value(datePresets.thisYear())).toEqual({ start: '2026-01-01', end: '2026-12-31' });
    });
});
