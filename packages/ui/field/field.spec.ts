// @vitest-environment jsdom

import { ChangeDetectionStrategy, Component, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { LiveAnnouncer } from '@durusu/base/a11y';
import { required as present } from '@durusu/base/testing';
import { Checkbox } from '@durusu/ui/checkbox';
import { TextInput } from '@durusu/ui/input';
import { compileString } from 'sass';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FieldError } from './error';
import { Field } from './field';
import { provideFieldConfig } from './field-config';
import { duplicateLabelError, extraControlWarning, unmatchedLabelWarning } from './field-errors';
import { FieldGroup } from './field-group';
import { FieldModule } from './field-module';
import { FieldLegend, FieldSet } from './field-slots';
import { FieldLabelPosition } from './field-types';
import { FieldHint } from './hint';
import { FieldLabel } from './label';

afterEach(() => {
    for (const element of Array.from(document.body.children)) element.remove();
    vi.restoreAllMocks();
});

function render<T>(component: Type<T>) {
    const fixture: ComponentFixture<T> = TestBed.createComponent(component);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const one = <E extends Element = HTMLElement>(selector: string, index = 0) =>
        present(root.querySelectorAll<E>(selector)[index], `${selector} ${String(index)}`);
    const field = (index = 0) => one('durusu-field', index);
    const label = (index = 0) => one<HTMLLabelElement>('label[fieldlabel]', index);
    const has = (modifier: string, index = 0) =>
        field(index).classList.contains(`duc-field--${modifier}`);
    const detect = () => {
        fixture.detectChanges();
    };
    const fire = async (target: Element, type: string) => {
        target.dispatchEvent(new Event(type, { bubbles: type !== 'focus' && type !== 'blur' }));
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    };
    return { fixture, host: fixture.componentInstance, root, one, field, label, has, detect, fire };
}

/** The IDs an element's `aria-describedby` or `aria-labelledby` lists. */
const ids = (element: Element, attribute: string) =>
    (element.getAttribute(attribute) ?? '').split(' ').filter(Boolean);

@Component({
    imports: [Field, FieldLabel, FieldHint, FieldError, Checkbox, ReactiveFormsModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field>
            <label fieldLabel>Terms</label>
            <durusu-checkbox [formControl]="terms" aria-describedby="own">I accept</durusu-checkbox>
            <durusu-hint>Read them first.</durusu-hint>
            <durusu-error>Accept the terms to go on.</durusu-error>
        </durusu-field>
        <durusu-field>
            <durusu-checkbox [formControl]="alerts">Alerts</durusu-checkbox>
            <durusu-hint>Sent by email.</durusu-hint>
        </durusu-field>
    `
})
class Labelable {
    readonly terms = new FormControl(false, Validators.requiredTrue);
    readonly alerts = new FormControl(false);
}

describe('a field round a labelable control', () => {
    it('points its native label at the control, which keeps its own label too', () => {
        const { root, label } = render(Labelable);
        const input = present(
            root.querySelector<HTMLInputElement>('durusu-checkbox input'),
            'input'
        );
        expect(label().tagName).toBe('LABEL');
        expect(label().htmlFor).toBe(input.id);
        // Both labels name the input, so the field adds no aria-labelledby.
        expect(Array.from(input.labels ?? []).map(each => each.textContent?.trim())).toEqual([
            'Terms',
            'I accept'
        ]);
        expect(input.hasAttribute('aria-labelledby')).toBe(false);
    });

    it('describes the control with its hints, after the control’s own descriptions', () => {
        const { root, field } = render(Labelable);
        const input = present(root.querySelector('durusu-checkbox input'), 'input');
        const hint = present(field().querySelector('durusu-hint'), 'hint');
        expect(ids(input, 'aria-describedby')).toEqual(['own', hint.id]);
    });

    it('marks a required control, and shows its errors in place of its hints once touched', async () => {
        const { root, field, has, fire } = render(Labelable);
        expect(has('required')).toBe(true);
        expect(has('invalid')).toBe(false);
        const input = present(root.querySelector('durusu-checkbox input'), 'input');
        await fire(input, 'blur');
        expect(has('invalid')).toBe(true);
        const error = present(field().querySelector('durusu-error'), 'error');
        expect(ids(input, 'aria-describedby')).toEqual(['own', error.id]);
        // The errors take the hints' place in the DOM, with nothing left standing empty.
        expect(field().querySelector('durusu-hint')).toBeNull();
        expect(error.parentElement?.className).toBe('duc-field__errors');
    });

    it('needs no label of its own when the control labels itself', () => {
        const { field, has } = render(Labelable);
        const input = present(field(1).querySelector('durusu-checkbox input'), 'input');
        expect(field(1).querySelector('label[fieldlabel]')).toBeNull();
        expect(has('required', 1)).toBe(false);
        const hint = present(field(1).querySelector('durusu-hint'), 'hint');
        expect(ids(input, 'aria-describedby')).toEqual([hint.id]);
    });
});

@Component({
    imports: [Field, FieldLabel, Checkbox, ReactiveFormsModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field>
            <label fieldLabel>Newsletter</label>
            <durusu-checkbox [formControl]="news">Weekly</durusu-checkbox>
        </durusu-field>
    `,
    providers: [provideFieldConfig({ errorMessages: { required: 'Choose this to go on.' } })]
})
class Worded {
    readonly news = new FormControl(false, Validators.requiredTrue);
}

describe('errors', () => {
    it('words the control’s first error from the config when no error is given', async () => {
        const { root, field, fire } = render(Worded);
        const input = present(root.querySelector('durusu-checkbox input'), 'input');
        await fire(input, 'blur');
        const message = present(
            field().querySelector('.duc-field__errors > .duc-field__error'),
            'message'
        );
        expect(message.textContent?.trim()).toBe('Choose this to go on.');
        expect(ids(input, 'aria-describedby')).toEqual([message.id]);
    });
});

@Component({
    imports: [Field, FieldLabel, FieldGroup, FieldSet, FieldLegend, TextInput, Checkbox],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field-group [labelPosition]="position()">
            <durusu-field>
                <label fieldLabel>Name</label>
                <input durusuInput />
            </durusu-field>
            <fieldset fieldSet [disabled]="disabled()">
                <legend fieldLegend>Updates</legend>
                <durusu-field labelPosition="above">
                    <label fieldLabel>Email</label>
                    <durusu-checkbox>Weekly</durusu-checkbox>
                </durusu-field>
            </fieldset>
        </durusu-field-group>
    `
})
class Grouped {
    readonly position = signal<FieldLabelPosition | undefined>(undefined);
    readonly disabled = signal(false);
}

describe('a field group', () => {
    it('puts its fields’ labels where it says, unless a field says otherwise', () => {
        const { root, host, detect } = render(Grouped);
        const [boxedField, checkboxField] = Array.from(root.querySelectorAll('durusu-field'));
        if (!boxedField || !checkboxField) throw Error('Expected two fields.');
        const group = present(root.querySelector('durusu-field-group'), 'group');
        expect(group.classList).toContain('duc-field-group');
        expect(boxedField.classList).not.toContain('duc-field--label-start');
        host.position.set('start');
        detect();
        expect(group.classList).toContain('duc-field-group--label-start');
        expect(boxedField.classList).toContain('duc-field--label-start');
        expect(boxedField.classList).not.toContain('duc-field--notched');
        // The field's own position wins.
        expect(checkboxField.classList).not.toContain('duc-field--label-start');
    });

    it('moves a label beside the box out of it, still pointing at the input', () => {
        const { root, host, detect } = render(Grouped);
        host.position.set('start');
        detect();
        const boxedField = present(root.querySelector('durusu-field'), 'boxed field');
        const label = present(
            boxedField.querySelector<HTMLLabelElement>(':scope > label'),
            'label beside the box'
        );
        expect(label.htmlFor).toBe(present(root.querySelector('input[durusuinput]'), 'input').id);
    });

    it('keeps a native fieldset, so that disabling it disables every control in it', () => {
        const { root, host, detect } = render(Grouped);
        const set = present(root.querySelector('fieldset'), 'fieldset');
        expect(set.classList).toContain('duc-field-set');
        expect(present(set.querySelector('legend'), 'legend').classList).toContain(
            'duc-field-legend'
        );
        host.disabled.set(true);
        detect();
        // The library's controls in it look disabled too, and so do their fields.
        expect(present(set.querySelector('durusu-checkbox'), 'checkbox').classList).toContain(
            'duc-checkbox--disabled'
        );
        expect(present(set.querySelector('durusu-field'), 'field').classList).toContain(
            'duc-field--disabled'
        );
        expect(
            present(set.querySelector('durusu-checkbox input'), 'input').matches(':disabled')
        ).toBe(true);
    });
});

@Component({
    imports: [Field, Checkbox],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field>
            <durusu-checkbox>One</durusu-checkbox>
            <durusu-checkbox>Two</durusu-checkbox>
        </durusu-field>
    `
})
class TwoControls {}

@Component({
    imports: [Field, Checkbox],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field>
            <label fieldLabel>Forgotten</label>
            <durusu-checkbox>One</durusu-checkbox>
        </durusu-field>
    `
})
class Unmatched {}

@Component({
    imports: [Field, FieldLabel, Checkbox],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field>
            <label fieldLabel>First</label>
            <label fieldLabel>Second</label>
            <durusu-checkbox>One</durusu-checkbox>
        </durusu-field>
    `
})
class TwoLabels {}

@Component({
    imports: [Field, FieldLabel, FieldError, Checkbox, TextInput, ReactiveFormsModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field>
            <label fieldLabel>Name</label>
            <input durusuInput [formControl]="name" />
            <durusu-error>Enter a name.</durusu-error>
        </durusu-field>
        <durusu-field>
            <label fieldLabel>Terms</label>
            <durusu-checkbox>I accept</durusu-checkbox>
        </durusu-field>
    `
})
class Lean {
    readonly name = new FormControl('', Validators.required);
}

describe('what a field renders', () => {
    it('puts the label and a control that draws a box straight in the field', () => {
        const { field } = render(Lean);
        expect(Array.from(field().children, child => child.localName)).toEqual(['label', 'input']);
    });

    it('wraps only a control that draws no box, and renders no empty line under it', () => {
        const { field } = render(Lean);
        expect(Array.from(field(1).children, child => child.className)).toEqual([
            'duc-field-label',
            'duc-field__control'
        ]);
    });

    it('renders the errors only while they show, and announces them as they appear', async () => {
        const announce = vi.spyOn(TestBed.inject(LiveAnnouncer), 'announce').mockResolvedValue();
        const { field, one, fire } = render(Lean);
        expect(field().querySelector('.duc-field__messages')).toBeNull();
        expect(announce).not.toHaveBeenCalled();
        await fire(one('input'), 'blur');
        const messages = present(field().lastElementChild, 'messages');
        expect(messages.className).toBe('duc-field__messages');
        expect(messages.querySelector('.duc-field__errors')?.textContent?.trim()).toBe(
            'Enter a name.'
        );
        expect(announce).toHaveBeenCalledTimes(1);
        expect(announce).toHaveBeenCalledWith('Enter a name.');
        // The same errors are not announced again.
        await fire(one('input'), 'blur');
        expect(announce).toHaveBeenCalledTimes(1);
    });
});

describe('in development', () => {
    it('warns of a second control, which it neither labels nor describes', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        render(TwoControls);
        expect(warn).toHaveBeenCalledWith(extraControlWarning());
    });

    it('warns of a label whose directive the template does not import', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        render(Unmatched);
        expect(warn).toHaveBeenCalledWith(unmatchedLabelWarning());
    });

    it('throws on a second label', () => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        expect(() => render(TwoLabels)).toThrow(duplicateLabelError().message);
    });

    it('exports every part in its module', () => {
        expect(FieldModule).toBeDefined();
    });
});

describe('the stylesheet', () => {
    const css = compileString('@use "./field";', {
        url: new URL(`file://${__dirname}/spec.scss`),
        loadPaths: [`${__dirname}/../../../node_modules`]
    }).css;

    it('compiles into the durusu layer, on the system tokens', () => {
        expect(css.startsWith('@layer durusu')).toBe(true);
        expect(css).toContain(
            'font-size: var(--duc-field-label-font-size, var(--durusu-sys-label-medium-font-size))'
        );
        expect(css).toContain('var(--duc-field-required-marker-color, var(--durusu-sys-danger))');
    });

    it('lines labels up in a group by sharing its columns, until the group is narrow', () => {
        expect(css).toContain('container: duc-field-group/inline-size');
        expect(css).toMatch(/@container duc-field-group \(inline-size >= 28rem\)/);
        expect(css).toMatch(/grid-template-columns: subgrid/);
    });

    it('reads tokens where it uses them, through no private property', () => {
        expect(css).not.toMatch(/--_[a-z-]+:/);
    });

    it('gives each error an icon', () => {
        expect(css).toMatch(/\.duc-field__errors > \.duc-field__error::before \{[^}]*mask:/);
    });
});
