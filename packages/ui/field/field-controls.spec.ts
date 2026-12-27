// @vitest-environment jsdom
// A field round the controls that have no native label target, and round a switch.
import { ChangeDetectionStrategy, Component, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { required as present } from '@durusu/base/testing';
import { RadialSlider } from '@durusu/ui/radial-slider';
import { RadioButton, RadioGroup } from '@durusu/ui/radio';
import { Slider } from '@durusu/ui/slider';
import { ToggleButton, ToggleGroup } from '@durusu/ui/toggle-button';
import { Switch } from '@durusu/ui/switch';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Field } from './field';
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
    const fire = async (target: Element, type: string) => {
        target.dispatchEvent(new Event(type, { bubbles: type !== 'focus' && type !== 'blur' }));
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    };
    return { root, field, label, has, fire };
}

/** The IDs an element's `aria-describedby` or `aria-labelledby` lists. */
const ids = (element: Element, attribute: string) =>
    (element.getAttribute(attribute) ?? '').split(' ').filter(Boolean);

@Component({
    imports: [
        Field,
        FieldLabel,
        FieldHint,
        RadioGroup,
        RadioButton,
        Slider,
        RadialSlider,
        ToggleGroup,
        ToggleButton,
        ReactiveFormsModule
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field>
            <label fieldLabel>Size</label>
            <durusu-radio-group [formControl]="size">
                <durusu-radio-button value="s">Small</durusu-radio-button>
                <durusu-radio-button value="m">Medium</durusu-radio-button>
            </durusu-radio-group>
            <durusu-hint>Pick one.</durusu-hint>
        </durusu-field>
        <durusu-field>
            <label fieldLabel>Volume</label>
            <durusu-slider [value]="40" />
        </durusu-field>
        <durusu-field>
            <label fieldLabel>Price</label>
            <durusu-slider range [value]="[10, 50]" startLabel="Minimum" endLabel="Maximum" />
        </durusu-field>
        <durusu-field>
            <label fieldLabel>Gain</label>
            <durusu-radial-slider [value]="20" />
        </durusu-field>
        <durusu-field>
            <label fieldLabel>Align</label>
            <durusu-toggle-group aria-labelledby="own">
                <button durusuToggleButton value="start">Start</button>
                <button durusuToggleButton value="end">End</button>
            </durusu-toggle-group>
        </durusu-field>
    `
})
class Groups {
    readonly size = new FormControl<string | null>(null, Validators.required);
}

describe('a field round a control that is not labelable', () => {
    it('names a radio group by its label, which points at nothing and focuses the group', async () => {
        const { root, label, field, has, fire } = render(Groups);
        const group = present(root.querySelector('durusu-radio-group'), 'group');
        expect(label().hasAttribute('for')).toBe(false);
        expect(ids(group, 'aria-labelledby')).toEqual([label().id]);
        const hint = present(field().querySelector('durusu-hint'), 'hint');
        expect(ids(group, 'aria-describedby')).toEqual([hint.id]);
        expect(has('required')).toBe(true);
        label().click();
        await fire(label(), 'noop');
        expect(document.activeElement).toBe(root.querySelector('durusu-radio-button input'));
    });

    it('names a single slider thumb by its label, and a range’s thumbs as a group', () => {
        const { root, label } = render(Groups);
        const sliders = root.querySelectorAll('durusu-slider');
        const single = present(sliders[0]?.querySelector('input'), 'thumb');
        expect(ids(single, 'aria-labelledby')).toEqual([label(1).id]);
        const range = present(sliders[1], 'range');
        expect(range.getAttribute('role')).toBe('group');
        expect(ids(range, 'aria-labelledby')).toEqual([label(2).id]);
        const thumbs = Array.from(range.querySelectorAll('input'));
        expect(thumbs.map(thumb => thumb.getAttribute('aria-label'))).toEqual([
            'Minimum',
            'Maximum'
        ]);
    });

    it('names a radial slider by its label', () => {
        const { root, label } = render(Groups);
        const dial = present(root.querySelector('durusu-radial-slider [role="slider"]'), 'dial');
        expect(ids(dial, 'aria-labelledby')).toEqual([label(3).id]);
    });

    it('adds its label after a group’s own names', () => {
        const { root, label } = render(Groups);
        const group = present(root.querySelector('durusu-toggle-group'), 'group');
        expect(ids(group, 'aria-labelledby')).toEqual(['own', label(4).id]);
    });
});

@Component({
    imports: [Field, FieldHint, Switch, ReactiveFormsModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field>
            <durusu-switch [formControl]="alerts">Alerts</durusu-switch>
            <durusu-hint>Sent by email.</durusu-hint>
        </durusu-field>
    `
})
class SelfLabelled {
    readonly alerts = new FormControl(false);
}

describe('a field round a switch', () => {
    it('needs no label of its own, and describes the switch with its hint', () => {
        const { root, field, has } = render(SelfLabelled);
        const button = present(root.querySelector('durusu-switch button'), 'switch');
        expect(field().querySelector('label[fieldlabel]')).toBeNull();
        expect(has('required')).toBe(false);
        const hint = present(field().querySelector('durusu-hint'), 'hint');
        expect(ids(button, 'aria-describedby')).toEqual([hint.id]);
    });
});
