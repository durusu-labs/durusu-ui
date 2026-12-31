// @vitest-environment jsdom

import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { form, FormField as SignalFormField, required } from '@angular/forms/signals';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compile } from 'sass';
import { afterEach, describe, expect, it } from 'vitest';
import { Size } from '@durusu/ui/common';
import { FieldModule } from '@durusu/ui/field';
import { InputGroupModule } from '@durusu/ui/input-group';
import { provideSelectConfig } from './select-config';
import { SelectModule } from './select-module';

const here = (path: string) => resolve(dirname(fileURLToPath(import.meta.url)), path);

@Component({
    imports: [FieldModule, SelectModule, ReactiveFormsModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field [size]="size()">
            <label fieldLabel>Fruit</label>
            <select nativeSelect aria-describedby="own" [formControl]="control">
                <option value="" disabled>Choose a fruit</option>
                @for (fruit of fruits(); track fruit.id) {
                    <option [ngValue]="fruit">{{ fruit.name }}</option>
                }
            </select>
            <durusu-hint id="hint">Pick one</durusu-hint>
            <durusu-error id="error">Choose a fruit.</durusu-error>
        </durusu-field>
    `
})
class Reactive {
    readonly size = signal<Size | undefined>(undefined);
    readonly fruits = signal([
        { id: 1, name: 'Apple' },
        { id: 2, name: 'Banana' }
    ]);
    readonly control = new FormControl<unknown>('', Validators.required);
}

@Component({
    imports: [SelectModule],
    template: `
        <select nativeSelect aria-label="Fruit" [id]="id()" [disabled]="disabled()">
            <option value="apple">Apple</option>
        </select>
    `
})
class Plain {
    readonly id = signal<string | undefined>(undefined);
    readonly disabled = signal(false);
}

@Component({
    imports: [SelectModule, FormsModule],
    template: `
        <select nativeSelect aria-label="Fruit" [(ngModel)]="value">
            <option value="apple">Apple</option>
            <option value="banana">Banana</option>
        </select>
    `
})
class Template {
    value = 'banana';
}

@Component({
    imports: [SelectModule, SignalFormField],
    template: `
        <select nativeSelect aria-label="Fruit" [formField]="fields.fruit">
            <option value="">Any</option>
            <option value="banana">Banana</option>
        </select>
    `
})
class SignalForm {
    readonly model = signal({ fruit: 'banana' });
    readonly fields = form(this.model, path => {
        required(path.fruit);
    });
}

@Component({
    imports: [FieldModule, InputGroupModule, SelectModule],
    template: `
        <durusu-field>
            <durusu-input-group>
                <label fieldLabel>Country</label>
                <select nativeSelect [multiple]="multiple()">
                    <option value=""></option>
                    <option value="ke">Kenya</option>
                </select>
            </durusu-input-group>
        </durusu-field>
    `
})
class Grouped {
    readonly multiple = signal(false);
}

let fixture: ComponentFixture<unknown> | undefined;

function setup<T>(
    component: new () => T,
    providers: ReturnType<typeof provideSelectConfig>[] = []
) {
    TestBed.configureTestingModule({ providers });
    const created = TestBed.createComponent(component);
    fixture = created;
    document.body.append(created.nativeElement as HTMLElement);
    render();
    return created.componentInstance;
}

function render(): void {
    fixture?.detectChanges();
    TestBed.tick();
    fixture?.detectChanges();
}

function one<T extends HTMLElement = HTMLElement>(selector: string): T {
    const element = document.querySelector<T>(selector);
    if (!element) throw Error(`No ${selector}`);
    return element;
}

const select = () => one<HTMLSelectElement>('select');

/** Chooses an option as the user does in the browser's list. */
function choose(index: number): void {
    select().selectedIndex = index;
    select().dispatchEvent(new Event('input', { bubbles: true }));
    select().dispatchEvent(new Event('change', { bubbles: true }));
    render();
}

afterEach(() => {
    fixture?.destroy();
    fixture = undefined;
    for (const element of Array.from(document.body.children)) element.remove();
});

describe('a native select in a field', () => {
    it('is named by the label, described by the hint, and required by its validator', () => {
        setup(Reactive);
        expect(one<HTMLLabelElement>('label').htmlFor).toBe(select().id);
        expect(select().getAttribute('aria-describedby')).toBe('own hint');
        expect(select().getAttribute('aria-required')).toBe('true');
        expect(select().className).toContain('duc-native-select--boxed');
    });

    it('writes objects to a reactive form, and shows the form’s value', () => {
        const host = setup(Reactive);
        expect(select().selectedIndex).toBe(0);
        choose(2);
        expect(host.control.value).toBe(host.fruits()[1]);
        host.control.setValue(host.fruits()[0]);
        render();
        expect(select().selectedIndex).toBe(1);
    });

    it('shows its error once left, and drops it once chosen', () => {
        setup(Reactive);
        expect(select().hasAttribute('aria-invalid')).toBe(false);
        select().focus();
        select().blur();
        render();
        expect(select().getAttribute('aria-invalid')).toBe('true');
        expect(select().getAttribute('aria-describedby')).toBe('own error');
        choose(1);
        expect(select().hasAttribute('aria-invalid')).toBe(false);
    });

    it('is disabled by its form', () => {
        const host = setup(Reactive);
        host.control.disable();
        render();
        expect(select().disabled).toBe(true);
        host.control.enable();
        render();
        expect(select().disabled).toBe(false);
    });

    it('takes the field’s size, and the config’s outside one', () => {
        const host = setup(Reactive);
        host.size.set('large');
        render();
        expect(select().className).toContain('duc-native-select--large');
        fixture?.destroy();
        TestBed.resetTestingModule();
        setup(Plain, [provideSelectConfig({ size: 'small' })]);
        expect(select().className).toContain('duc-native-select--small');
    });
});

describe('a native select on its own', () => {
    it('has an ID of its own until given one, and can be disabled', () => {
        const host = setup(Plain);
        expect(select().id).toMatch(/^duc-native-select/);
        host.id.set('fruit');
        host.disabled.set(true);
        render();
        expect(select().id).toBe('fruit');
        expect(select().disabled).toBe(true);
    });

    it('works with ngModel', async () => {
        const host = setup(Template);
        await fixture?.whenStable();
        expect(select().value).toBe('banana');
        choose(0);
        expect(host.value).toBe('apple');
    });

    it('works with a signal form', () => {
        const host = setup(SignalForm);
        expect(select().value).toBe('banana');
        choose(0);
        expect(host.model().fruit).toBe('');
        select().dispatchEvent(new Event('blur'));
        render();
        expect(select().getAttribute('aria-invalid')).toBe('true');
    });
});

describe('a native select in an input group', () => {
    const group = () => one('durusu-input-group');

    it('gives up its box, and a label rests over it while it shows no text', () => {
        setup(Grouped);
        expect(select().className).toContain('duc-native-select--bare');
        expect(select().classList).toContain('duc-input-group__control');
        expect(select().className).not.toContain('--boxed');
        expect(group().className).toContain('--resting');
        choose(1);
        expect(group().className).not.toContain('--resting');
        choose(0);
        expect(group().className).toContain('--resting');
        select().focus();
        render();
        expect(group().className).not.toContain('--resting');
    });

    it('never rests a label over a list of rows', () => {
        const host = setup(Grouped);
        host.multiple.set(true);
        render();
        expect(group().className).not.toContain('--resting');
    });
});

describe('the native select stylesheet', () => {
    const { css } = compile(here('./native-select.scss'), {
        loadPaths: [here('../../../node_modules'), here('..')]
    });

    it('reads the select’s tokens, in the components layer', () => {
        expect(css).toContain('@layer durusu.components');
        expect(css).toContain('--duc-select-chevron-color');
        expect(css).toContain('--duc-select-icon-size');
        expect(css).not.toContain('--duc-native-select-');
    });

    it('leaves the arrow to the browser in forced colours', () => {
        expect(css.slice(css.indexOf('forced-colors'))).toContain('appearance: auto');
    });
});
