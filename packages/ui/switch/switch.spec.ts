import { ApplicationRef, Component, inject, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormsModule, NgModel, ReactiveFormsModule } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { Switch } from './switch';
import { provideSwitchConfig } from './switch-config';
import { invalidSwitchIconStateWarning, unnamedSwitchWarning } from './switch-errors';
import { SwitchThumbIcon, SwitchTrackIcon } from './switch-icons';
import { SwitchModule } from './switch-module';
import {
    SwitchIconState,
    SwitchChange,
    SwitchClickAction,
    SwitchLabelPosition
} from './switch-types';
import { fileURLToPath } from 'node:url';

// Keyed by the type, so a new value must be added here.
const SWITCH_LABEL_POSITIONS = Object.keys({
    before: 0,
    after: 0
} satisfies Record<SwitchLabelPosition, 0>) as SwitchLabelPosition[];
const SWITCH_CLICK_ACTIONS = Object.keys({
    toggle: 0,
    noop: 0
} satisfies Record<SwitchClickAction, 0>) as SwitchClickAction[];
const SWITCH_ICON_STATES = Object.keys({
    checked: 0,
    unchecked: 0
} satisfies Record<SwitchIconState, 0>) as SwitchIconState[];

/** Returns `value`, or fails naming what was missing. */
function present<T>(value: T | null | undefined, what: string): T {
    if (value === null || value === undefined) throw new Error(`Expected ${what}, found none.`);
    return value;
}

@Component({
    selector: 'durusu-switch-host',
    imports: [Switch],
    template: `
        <durusu-switch
            [id]="id()"
            [name]="name()"
            [tabIndex]="tabIndex()"
            [(checked)]="checked"
            [disabled]="disabled()"
            [disabledInteractive]="disabledInteractive()"
            [required]="required()"
            [labelPosition]="labelPosition()"
            [errorState]="errorState()"
            [aria-label]="ariaLabel()"
            [aria-labelledby]="ariaLabelledby()"
            [aria-describedby]="ariaDescribedby()"
            [clickAction]="clickAction()"
            [fullWidth]="fullWidth()"
            (toggleChange)="toggles.push(checked())"
            (click)="hostClicks = hostClicks + 1"
            (change)="changes.push($event)"
            (checkedChange)="checkedChanges.push($event)"
        >
            Wi-Fi
        </durusu-switch>
    `
})
class SwitchHost {
    readonly id = signal<string | null | undefined>('wifi');
    readonly name = signal<string | null>(null);
    readonly tabIndex = signal<number | null | undefined>(0);
    readonly checked = signal(false);
    readonly disabled = signal(false);
    readonly disabledInteractive = signal(false);
    readonly required = signal(false);
    readonly labelPosition = signal<SwitchLabelPosition>('after');
    readonly errorState = signal(false);
    readonly ariaLabel = signal<string | null>(null);
    readonly ariaLabelledby = signal<string | null>(null);
    readonly ariaDescribedby = signal<string | null>(null);
    readonly clickAction = signal<SwitchClickAction>('toggle');
    readonly fullWidth = signal(false);
    /** `checked` at each `toggleChange`, before the switch changes. */
    readonly toggles: boolean[] = [];
    hostClicks = 0;
    readonly changes: SwitchChange[] = [];
    readonly checkedChanges: boolean[] = [];
}

@Component({
    selector: 'durusu-reactive-host',
    imports: [Switch, ReactiveFormsModule],
    template: `
        <durusu-switch
            [formControl]="control"
            [trueValue]="trueValue()"
            [falseValue]="falseValue()"
            [required]="required()"
        >
            Yes
        </durusu-switch>
    `
})
class ReactiveHost {
    readonly control = new FormControl<unknown>(false);
    readonly emitted: string[] = [];
    constructor() {
        this.control.valueChanges.subscribe(() => this.emitted.push('value'));
        this.control.statusChanges.subscribe(() => this.emitted.push('status'));
    }
    readonly trueValue = signal<unknown>(true);
    readonly falseValue = signal<unknown>(false);
    readonly required = signal(false);
}

@Component({
    selector: 'durusu-ng-model-host',
    imports: [Switch, FormsModule],
    template: `<durusu-switch [(ngModel)]="on" name="on">On</durusu-switch>`
})
class NgModelHost {
    on = true;
}

@Component({
    selector: 'durusu-bare-host',
    imports: [Switch],
    template: `
        <durusu-switch aria-label="One" tabindex="3" name="one" />
        <durusu-switch>Two</durusu-switch>
    `
})
class BareHost {}

let fixture: ComponentFixture<SwitchHost>;
let host: SwitchHost;

function setup(providers: unknown[] = []): void {
    TestBed.configureTestingModule({ providers: providers as never[] });
    fixture = TestBed.createComponent(SwitchHost);
    host = fixture.componentInstance;
    fixture.detectChanges();
}

const apply = () => fixture.detectChanges();
const element = () =>
    present(
        (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('durusu-switch'),
        'the switch'
    );
const button = () => present(element().querySelector<HTMLButtonElement>('button'), 'the button');
const label = () => present(element().querySelector<HTMLLabelElement>('label'), 'the label');
const modifiers = () =>
    [...element().classList].filter(name => name.startsWith('duc-switch--')).sort();
const component = () =>
    fixture.debugElement.query(By.directive(Switch)).componentInstance as Switch;
const click = (target: HTMLElement) => {
    target.click();
    apply();
};
const flush = () => new Promise<void>(resolve => queueMicrotask(resolve));

afterEach(() => {
    TestBed.resetTestingModule();
});

describe('the button', () => {
    it('is a switch, labelled by the projected text', () => {
        setup();
        expect(button().getAttribute('role')).toBe('switch');
        expect(button().type).toBe('button');
        expect(element().id).toBe('wifi');
        expect(button().id).toBe('wifi-button');
        expect(label().htmlFor).toBe('wifi-button');
        expect(label().textContent?.trim()).toBe('Wi-Fi');
    });

    it('generates distinct ids when none is given', () => {
        TestBed.configureTestingModule({});
        const bare = TestBed.createComponent(BareHost);
        bare.detectChanges();
        const [first, second] = [
            ...(bare.nativeElement as HTMLElement).querySelectorAll('durusu-switch')
        ];
        expect(first?.id).toMatch(/^duc-switch-/);
        expect(first?.id).not.toContain('--');
        expect(first?.id).not.toBe(second?.id);
        expect(first?.querySelector('button')?.id).toBe(`${String(first?.id)}-button`);
    });

    it('falls back to a generated id when given null or empty', () => {
        setup();
        host.id.set(null);
        apply();
        const generated = element().id;
        expect(generated).toMatch(/^duc-switch-/);
        expect(generated).not.toBe('null');
        expect(button().id).toBe(`${generated}-button`);
        expect(label().htmlFor).toBe(button().id);
        host.id.set('');
        apply();
        expect(element().id).toBe(generated);
    });

    it('writes name on the button only, and only when set', () => {
        setup();
        expect(button().hasAttribute('name')).toBe(false);
        host.name.set('wifi');
        apply();
        expect(button().getAttribute('name')).toBe('wifi');
        expect(element().hasAttribute('name')).toBe(false);
        host.name.set('');
        apply();
        expect(button().hasAttribute('name')).toBe(false);
    });

    it('moves a static name off the host and onto the button', () => {
        TestBed.configureTestingModule({});
        const bare = TestBed.createComponent(BareHost);
        bare.detectChanges();
        const first = present(
            (bare.nativeElement as HTMLElement).querySelector('durusu-switch'),
            'the first switch'
        );
        expect(first.querySelector('button')?.getAttribute('name')).toBe('one');
        expect(first.hasAttribute('name')).toBe(false);
    });

    it('takes its name and description, and leaves none on the host', () => {
        setup();
        expect(button().hasAttribute('aria-label')).toBe(false);
        host.ariaLabel.set('Wi-Fi');
        host.ariaLabelledby.set('heading');
        host.ariaDescribedby.set('hint');
        apply();
        expect(button().getAttribute('aria-label')).toBe('Wi-Fi');
        expect(button().getAttribute('aria-labelledby')).toBe('heading');
        expect(button().getAttribute('aria-describedby')).toBe('hint');
        for (const attribute of ['aria-label', 'aria-labelledby', 'aria-describedby', 'tabindex']) {
            expect(element().hasAttribute(attribute)).toBe(false);
        }
    });

    it('reports the checked state to assistive technology', () => {
        setup();
        expect(button().getAttribute('aria-checked')).toBe('false');
        host.checked.set(true);
        apply();
        expect(button().getAttribute('aria-checked')).toBe('true');
    });

    it.each([
        ['an empty string, as a bare attribute delivers it', ''],
        ['the string "true"', 'true'],
        ['the string "false"', 'false']
    ])('coerces %s to a checked state', (_what, given) => {
        setup();
        // A model takes no transform, so the value arrives raw.
        host.checked.set(given as unknown as boolean);
        apply();
        const expected = given !== 'false';
        expect(button().getAttribute('aria-checked')).toBe(String(expected));
        expect(element().classList.contains('duc-switch--checked')).toBe(expected);
    });

    it('reads a static tabindex on the host as its default', () => {
        TestBed.configureTestingModule({});
        const bare = TestBed.createComponent(BareHost);
        bare.detectChanges();
        const first = present(
            (bare.nativeElement as HTMLElement).querySelector('durusu-switch'),
            'the first switch'
        );
        expect(first.querySelector('button')?.tabIndex).toBe(3);
        expect(first.hasAttribute('tabindex')).toBe(false);
    });

    it.each([
        ['a number', 5, 5],
        ['a numeric string', '7', 7],
        ['nothing', null, 0],
        ['an empty string', '', 0],
        ['junk', 'none', 0]
    ])('takes %s as its tab index', (_what, given, expected) => {
        setup();
        host.tabIndex.set(given as number);
        apply();
        expect(component().tabIndex()).toBe(expected);
        expect(button().tabIndex).toBe(expected);
    });

    it('marks required and invalid for assistive technology', () => {
        setup();
        expect(button().hasAttribute('aria-required')).toBe(false);
        expect(button().getAttribute('aria-invalid')).toBe('false');
        host.required.set(true);
        host.errorState.set(true);
        apply();
        expect(button().getAttribute('aria-required')).toBe('true');
        expect(button().getAttribute('aria-invalid')).toBe('true');
    });
});

describe('interaction', () => {
    it('toggles on click and reports the change once', () => {
        setup();
        click(button());
        expect(host.checked()).toBe(true);
        expect(host.changes.map(change => change.checked)).toEqual([true]);
        expect(host.changes[0]?.value).toBe(true);
        expect(host.changes[0]?.source).toBe(component());
        expect(host.checkedChanges).toEqual([true]);
        expect(button().getAttribute('aria-checked')).toBe('true');
        click(button());
        expect(host.checked()).toBe(false);
        expect(host.changes.map(change => change.checked)).toEqual([true, false]);
    });

    it('reaches a host click listener once per click on the button', () => {
        setup();
        click(button());
        expect(host.hostClicks).toBe(1);
    });

    it('toggles once from a click on the label', async () => {
        setup();
        click(label());
        await flush();
        apply();
        expect(host.changes.map(change => change.checked)).toEqual([true]);
        expect(host.checked()).toBe(true);
    });

    it('reaches a host click listener once for a click on the label', async () => {
        setup();
        click(label());
        await flush();
        expect(host.hostClicks).toBe(1);
        expect(host.changes.length).toBe(1);
    });

    it('lets a click inside the label reach the host without toggling', async () => {
        @Component({
            selector: 'durusu-link-host',
            imports: [Switch],
            template: `
                <durusu-switch (click)="clicks = clicks + 1" (change)="changes = changes + 1">
                    Read the <a href="#terms">terms</a>
                </durusu-switch>
            `
        })
        class LinkHost {
            clicks = 0;
            changes = 0;
        }
        TestBed.configureTestingModule({});
        const fixture = TestBed.createComponent(LinkHost);
        fixture.detectChanges();
        const link = present(
            (fixture.nativeElement as HTMLElement).querySelector<HTMLAnchorElement>('a'),
            'the link'
        );
        link.click();
        fixture.detectChanges();
        await flush();
        expect(fixture.componentInstance.changes).toBe(0);
        expect(fixture.componentInstance.clicks).toBe(1);
    });

    it('silences only the click a label passed on', async () => {
        setup();
        click(label());
        await flush();
        click(button());
        expect(host.hostClicks).toBe(2);
        expect(host.changes.map(change => change.checked)).toEqual([true, false]);
    });

    it('does not toggle while disabled', () => {
        setup();
        host.disabled.set(true);
        apply();
        expect(button().disabled).toBe(true);
        click(button());
        expect(host.checked()).toBe(false);
        expect(host.changes).toEqual([]);
    });

    it('stays focusable but inert while disabled and interactive', () => {
        setup();
        host.disabled.set(true);
        host.disabledInteractive.set(true);
        apply();
        expect(button().disabled).toBe(false);
        expect(button().getAttribute('aria-disabled')).toBe('true');
        click(button());
        expect(host.checked()).toBe(false);
        expect(host.changes).toEqual([]);
    });

    it('never reports a change for a programmatic toggle', () => {
        setup();
        component().toggle();
        apply();
        expect(host.checked()).toBe(true);
        expect(host.changes).toEqual([]);
        component().toggle();
        apply();
        expect(host.checked()).toBe(false);
    });

    it('toggles programmatically even while disabled', () => {
        setup();
        host.disabled.set(true);
        apply();
        component().toggle();
        apply();
        expect(host.checked()).toBe(true);
    });

    it('takes the button out of the tab order while natively disabled', () => {
        setup();
        host.tabIndex.set(4);
        apply();
        expect(button().tabIndex).toBe(4);
        host.disabled.set(true);
        apply();
        expect(button().tabIndex).toBe(-1);
        host.disabledInteractive.set(true);
        apply();
        expect(button().tabIndex).toBe(4);
    });

    it('leaves a standalone switch alone when trueValue changes', () => {
        @Component({
            selector: 'durusu-standalone-host',
            imports: [Switch],
            template: `<durusu-switch [trueValue]="v()" [checked]="true">X</durusu-switch>`
        })
        class StandaloneHost {
            readonly v = signal<unknown>(true);
        }
        TestBed.configureTestingModule({});
        const fixture = TestBed.createComponent(StandaloneHost);
        fixture.detectChanges();
        const switchButton = present(
            (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button'),
            'the button'
        );
        expect(switchButton.getAttribute('aria-checked')).toBe('true');
        switchButton.click();
        fixture.detectChanges();
        expect(switchButton.getAttribute('aria-checked')).toBe('false');
        switchButton.click();
        fixture.detectChanges();
        fixture.componentInstance.v.set('on');
        fixture.detectChanges();
        expect(switchButton.getAttribute('aria-checked')).toBe('true');
    });

    it('focuses the button', () => {
        setup();
        component().focus();
        expect(document.activeElement).toBe(button());
        button().blur();
        component().focus(undefined, 'keyboard');
        expect(document.activeElement).toBe(button());
    });
});

describe('host classes', () => {
    it('lists its label positions, click actions and icon states', () => {
        expect(SWITCH_LABEL_POSITIONS).toEqual(['before', 'after']);
        expect(SWITCH_CLICK_ACTIONS).toEqual(['toggle', 'noop']);
        expect(SWITCH_ICON_STATES).toEqual(['checked', 'unchecked']);
    });

    it.each(SWITCH_LABEL_POSITIONS)('lays the label %s the switch', position => {
        setup();
        host.labelPosition.set(position);
        apply();
        expect(element().classList.contains('duc-switch--label-before')).toBe(
            position === 'before'
        );
    });

    it('carries the block class and nothing else at rest', () => {
        setup();
        expect(element().classList.contains('duc-switch')).toBe(true);
        expect(modifiers()).toEqual([]);
    });

    it.each([
        ['checked', () => host.checked.set(true), ['duc-switch--checked']],
        ['disabled', () => host.disabled.set(true), ['duc-switch--disabled']],
        ['invalid', () => host.errorState.set(true), ['duc-switch--invalid']],
        ['label-before', () => host.labelPosition.set('before'), ['duc-switch--label-before']],
        ['full-width', () => host.fullWidth.set(true), ['duc-switch--full-width']]
    ])('adds the %s modifier', (_what, change, expected) => {
        setup();
        change();
        apply();
        expect(modifiers()).toEqual(expected);
    });

    it('marks disabled-interactive only while actually disabled', () => {
        setup();
        host.disabledInteractive.set(true);
        apply();
        expect(modifiers()).toEqual([]);
        expect(button().hasAttribute('aria-disabled')).toBe(false);
        expect(button().disabled).toBe(false);
        host.disabled.set(true);
        apply();
        expect(modifiers()).toEqual(['duc-switch--disabled', 'duc-switch--disabled-interactive']);
    });
});

describe('reactive forms', () => {
    function reactive(): ComponentFixture<ReactiveHost> {
        TestBed.configureTestingModule({});
        const fixture = TestBed.createComponent(ReactiveHost);
        fixture.detectChanges();
        return fixture;
    }

    const switchOf = (fixture: ComponentFixture<ReactiveHost>) =>
        present(
            (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('durusu-switch'),
            'the switch'
        );
    const buttonOf = (fixture: ComponentFixture<ReactiveHost>) =>
        present(switchOf(fixture).querySelector<HTMLButtonElement>('button'), 'the button');

    it('shows the control value and writes back on click', () => {
        const fixture = reactive();
        const control = fixture.componentInstance.control;
        expect(buttonOf(fixture).getAttribute('aria-checked')).toBe('false');
        control.setValue(true);
        fixture.detectChanges();
        expect(buttonOf(fixture).getAttribute('aria-checked')).toBe('true');
        buttonOf(fixture).click();
        fixture.detectChanges();
        expect(control.value).toBe(false);
        expect(control.dirty).toBe(true);
    });

    it('writes trueValue and falseValue', () => {
        const fixture = reactive();
        fixture.componentInstance.trueValue.set('on');
        fixture.componentInstance.falseValue.set('off');
        fixture.detectChanges();
        buttonOf(fixture).click();
        fixture.detectChanges();
        expect(fixture.componentInstance.control.value).toBe('on');
        buttonOf(fixture).click();
        fixture.detectChanges();
        expect(fixture.componentInstance.control.value).toBe('off');
    });

    it('re-derives the state when trueValue changes under it', () => {
        const fixture = reactive();
        fixture.componentInstance.control.setValue('on');
        fixture.detectChanges();
        expect(buttonOf(fixture).getAttribute('aria-checked')).toBe('false');
        fixture.componentInstance.trueValue.set('on');
        fixture.detectChanges();
        expect(buttonOf(fixture).getAttribute('aria-checked')).toBe('true');
    });

    it('lets a change listener put the state back', () => {
        @Component({
            selector: 'durusu-veto-host',
            imports: [Switch, ReactiveFormsModule],
            template: `
                <durusu-switch [formControl]="control" (change)="control.setValue(false)">
                    No
                </durusu-switch>
            `
        })
        class VetoHost {
            readonly control = new FormControl<unknown>(false);
        }
        TestBed.configureTestingModule({});
        const fixture = TestBed.createComponent(VetoHost);
        fixture.detectChanges();
        const switchButton = present(
            (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button'),
            'the button'
        );
        switchButton.click();
        fixture.detectChanges();
        expect(fixture.componentInstance.control.value).toBe(false);
        expect(switchButton.getAttribute('aria-checked')).toBe('false');
    });

    it('lets a change listener hold the state against the form', () => {
        @Component({
            selector: 'durusu-controlled-host',
            imports: [Switch, ReactiveFormsModule],
            template: `
                <durusu-switch
                    #toggle="durusuSwitch"
                    [formControl]="control"
                    (change)="toggle.checked.set(false)"
                >
                    No
                </durusu-switch>
            `
        })
        class ControlledHost {
            readonly control = new FormControl<unknown>(false);
        }
        TestBed.configureTestingModule({});
        const fixture = TestBed.createComponent(ControlledHost);
        fixture.detectChanges();
        const switchButton = present(
            (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button'),
            'the button'
        );
        switchButton.click();
        fixture.detectChanges();
        expect(fixture.componentInstance.control.value).toBe(true);
        expect(switchButton.getAttribute('aria-checked')).toBe('false');
    });

    it('emits nothing on the control as it attaches', () => {
        const fixture = reactive();
        expect(fixture.componentInstance.emitted).toEqual([]);
        fixture.componentInstance.required.set(true);
        fixture.detectChanges();
        expect(fixture.componentInstance.emitted).toContain('status');
    });

    it('is invalid while required and off', () => {
        const fixture = reactive();
        fixture.componentInstance.required.set(true);
        fixture.detectChanges();
        expect(fixture.componentInstance.control.hasError('required')).toBe(true);
        buttonOf(fixture).click();
        fixture.detectChanges();
        expect(fixture.componentInstance.control.valid).toBe(true);
    });

    it('re-validates when trueValue changes', () => {
        const fixture = reactive();
        fixture.componentInstance.required.set(true);
        fixture.detectChanges();
        fixture.componentInstance.control.setValue('on');
        fixture.detectChanges();
        expect(fixture.componentInstance.control.hasError('required')).toBe(true);
        fixture.componentInstance.trueValue.set('on');
        fixture.detectChanges();
        expect(fixture.componentInstance.control.hasError('required')).toBe(false);
    });

    it('follows trueValue against the value the user last set, not the last written', () => {
        const fixture = reactive();
        fixture.componentInstance.trueValue.set('b');
        fixture.componentInstance.control.setValue('a');
        fixture.detectChanges();
        buttonOf(fixture).click();
        fixture.detectChanges();
        expect(fixture.componentInstance.control.value).toBe('b');
        fixture.componentInstance.trueValue.set('a');
        fixture.detectChanges();
        expect(buttonOf(fixture).getAttribute('aria-checked')).toBe('false');
    });

    it('re-validates at once when required turns off, with no change of value', () => {
        const fixture = reactive();
        fixture.componentInstance.required.set(true);
        fixture.detectChanges();
        expect(fixture.componentInstance.control.valid).toBe(false);
        fixture.componentInstance.required.set(false);
        fixture.detectChanges();
        expect(fixture.componentInstance.control.valid).toBe(true);
    });

    it('takes the disabled state from the form', () => {
        const fixture = reactive();
        fixture.componentInstance.control.disable();
        fixture.detectChanges();
        expect(buttonOf(fixture).disabled).toBe(true);
        expect(switchOf(fixture).classList.contains('duc-switch--disabled')).toBe(true);
    });

    it('writes the value through at once', () => {
        const fixture = reactive();
        const instance = fixture.debugElement.query(By.directive(Switch))
            .componentInstance as Switch;
        fixture.componentInstance.control.setValue(true);
        expect(instance.checked()).toBe(true);
    });

    it('keeps the form value in step with a programmatic toggle', () => {
        const fixture = reactive();
        const instance = fixture.debugElement.query(By.directive(Switch))
            .componentInstance as Switch;
        instance.toggle();
        fixture.detectChanges();
        expect(fixture.componentInstance.control.value).toBe(true);
        expect(fixture.componentInstance.control.dirty).toBe(true);
        instance.toggle();
        fixture.detectChanges();
        expect(fixture.componentInstance.control.value).toBe(false);
    });

    it('marks the control touched once focus leaves', async () => {
        const fixture = reactive();
        const control = fixture.componentInstance.control;
        buttonOf(fixture).dispatchEvent(new Event('blur'));
        expect(control.touched).toBe(false);
        await flush();
        expect(control.touched).toBe(true);
    });
});

describe("Angular's own required validator", () => {
    @Component({
        selector: 'durusu-required-host',
        imports: [Switch, ReactiveFormsModule],
        template: `<durusu-switch
            [formControl]="control"
            [required]="required()"
            [trueValue]="trueValue()"
        >
            X
        </durusu-switch>`
    })
    class RequiredHost {
        readonly control = new FormControl<unknown>(false);
        readonly required = signal(true);
        readonly trueValue = signal<unknown>(true);
    }

    function required(): ComponentFixture<RequiredHost> {
        TestBed.configureTestingModule({});
        const fixture = TestBed.createComponent(RequiredHost);
        fixture.detectChanges();
        return fixture;
    }

    /** Angular's `RequiredValidator` also writes `required` onto the host. */
    it('leaves a required attribute on the host, which the component cannot suppress', () => {
        const fixture = required();
        const switchElement = present(
            (fixture.nativeElement as HTMLElement).querySelector('durusu-switch'),
            'the switch'
        );
        expect(switchElement.hasAttribute('required')).toBe(true);
        expect(
            present(switchElement.querySelector('button'), 'the button').getAttribute(
                'aria-required'
            )
        ).toBe('true');
    });

    /** That validator treats `''` and `null` as empty, whatever `validate()` says. */
    it.each([
        ['an empty string', '', true],
        ['null', null, true],
        ['zero', 0, false],
        ['a word', 'yes', false]
    ])('with a trueValue of %s, on, reports required: %s', (_what, trueValue, invalid) => {
        const fixture = required();
        fixture.componentInstance.trueValue.set(trueValue);
        fixture.detectChanges();
        const switchButton = present(
            (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button'),
            'the button'
        );
        switchButton.click();
        fixture.detectChanges();
        expect(switchButton.getAttribute('aria-checked')).toBe('true');
        expect(fixture.componentInstance.control.value).toEqual(trueValue);
        expect(fixture.componentInstance.control.hasError('required')).toBe(invalid);
    });
});

describe('template-driven forms', () => {
    it('shows the model and writes back', async () => {
        TestBed.configureTestingModule({});
        const fixture = TestBed.createComponent(NgModelHost);
        fixture.detectChanges();
        await TestBed.inject(ApplicationRef).whenStable();
        fixture.detectChanges();
        const switchButton = present(
            (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button'),
            'the button'
        );
        expect(switchButton.getAttribute('aria-checked')).toBe('true');
        switchButton.click();
        fixture.detectChanges();
        await TestBed.inject(ApplicationRef).whenStable();
        expect(fixture.componentInstance.on).toBe(false);
    });

    it('starts pristine and untouched, a click makes it dirty, and leaving it touches it', async () => {
        TestBed.configureTestingModule({});
        const fixture = TestBed.createComponent(NgModelHost);
        fixture.detectChanges();
        await fixture.whenStable();
        const model = fixture.debugElement.query(By.directive(Switch)).injector.get(NgModel);
        expect([model.pristine, model.touched]).toEqual([true, false]);
        const switchButton = present(
            (fixture.nativeElement as HTMLElement).querySelector('button'),
            'button'
        );
        switchButton.focus();
        switchButton.click();
        fixture.detectChanges();
        expect([model.pristine, model.touched]).toEqual([false, false]);
        switchButton.blur();
        await flush();
        expect(model.touched).toBe(true);
    });

    it('holds the new model value when (change) fires', () => {
        @Component({
            imports: [Switch, FormsModule],
            template: '<durusu-switch [(ngModel)]="on" (change)="seen = on">On</durusu-switch>'
        })
        class Ordered {
            on = false;
            seen: boolean | undefined;
        }
        TestBed.configureTestingModule({});
        const fixture = TestBed.createComponent(Ordered);
        fixture.detectChanges();
        present((fixture.nativeElement as HTMLElement).querySelector('button'), 'button').click();
        expect(fixture.componentInstance.seen).toBe(true);
    });
});

describe('the config', () => {
    @Component({
        selector: 'durusu-plain-host',
        imports: [Switch],
        template: `<durusu-switch disabled>X</durusu-switch>`
    })
    class PlainHost {}

    it('defaults disabledInteractive from the injector', () => {
        TestBed.configureTestingModule({
            providers: [provideSwitchConfig({ disabledInteractive: true })]
        });
        const fixture = TestBed.createComponent(PlainHost);
        fixture.detectChanges();
        const switchButton = present(
            (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button'),
            'the button'
        );
        expect(switchButton.disabled).toBe(false);
        expect(switchButton.getAttribute('aria-disabled')).toBe('true');
    });

    it('lets a binding win over the config', () => {
        setup([provideSwitchConfig({ disabledInteractive: true })]);
        host.disabled.set(true);
        apply();
        expect(button().disabled).toBe(true);
        expect(button().hasAttribute('aria-disabled')).toBe(false);
    });
});

describe('the drawing', () => {
    it('is two SVGs over one box, hidden from assistive technology: the track, then the thumb', () => {
        setup();
        const visual = present(
            button().querySelector<HTMLElement>('.duc-switch__visual'),
            'the drawing'
        );
        expect(visual.getAttribute('aria-hidden')).toBe('true');
        const drawings = [...visual.querySelectorAll('svg.duc-switch__drawing')];
        expect(drawings).toHaveLength(2);
        expect(
            drawings.map(svg =>
                [...svg.children].map(
                    shape => `${shape.tagName}.${shape.getAttribute('class') ?? ''}`
                )
            )
        ).toEqual([
            ['rect.duc-switch__track', 'rect.duc-switch__edge', 'rect.duc-switch__overlay'],
            ['rect.duc-switch__thumb']
        ]);
        for (const svg of drawings) {
            expect(svg.getAttribute('focusable')).toBe('false');
            // The stylesheet places every shape from the centre line.
            for (const shape of [...svg.children]) {
                expect(shape.getAttributeNames().filter(name => name !== 'class')).toEqual([]);
            }
        }
    });
});

describe('the dev warnings', () => {
    it('warns once for a switch with no name, and not for a named one', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        TestBed.configureTestingModule({});
        @Component({
            imports: [Switch],
            template: `
                <durusu-switch />
                <durusu-switch aria-label="Wi-Fi" />
                <durusu-switch aria-labelledby="heading" />
                <durusu-switch>Bluetooth</durusu-switch>
            `
        })
        class UnnamedHost {}
        const created = TestBed.createComponent(UnnamedHost);
        created.detectChanges();
        TestBed.inject(ApplicationRef).tick();
        expect(warn.mock.calls).toEqual([[unnamedSwitchWarning()]]);
        warn.mockRestore();
    });

    it('names the setting in its message, and how to bind the name', () => {
        expect(unnamedSwitchWarning()).toContain('[durusu-switch]');
        expect(unnamedSwitchWarning()).toContain('[aria-label], not [attr.aria-label]');
    });
});

@Component({
    selector: 'durusu-icon-host',
    imports: [Switch, SwitchThumbIcon, SwitchTrackIcon],
    template: `
        <durusu-switch [checked]="checked()">
            <svg switchThumbIcon="checked" class="mine"></svg>
            <svg switchThumbIcon="unchecked"></svg>
            <svg switchThumbIcon></svg>
            <!-- One root per block, as several roots project into the label. -->
            @if (trackIcons()) {
                <svg switchTrackIcon="checked"></svg>
            }
            @if (trackIcons()) {
                <svg [switchTrackIcon]="unchecked"></svg>
            }
            Location
        </durusu-switch>
    `
})
class IconHost {
    readonly checked = signal(false);
    readonly trackIcons = signal(true);
    readonly unchecked = 'unchecked' as const;
}

describe('the icons', () => {
    function icons(): {
        root: HTMLElement;
        host: IconHost;
        apply: () => void;
        thumb: () => Element[];
        track: () => Element[];
    } {
        TestBed.configureTestingModule({});
        const created = TestBed.createComponent(IconHost);
        created.detectChanges();
        const root = created.nativeElement as HTMLElement;
        return {
            root,
            host: created.componentInstance,
            apply: () => created.detectChanges(),
            thumb: () => [...root.querySelectorAll('.duc-switch__thumb-icon')],
            track: () => [...root.querySelectorAll('.duc-switch__track-icon')]
        };
    }

    const classes = (icon: Element | undefined) =>
        [...(icon?.classList ?? [])].filter(name => name.startsWith('duc-')).sort();

    it('projects the thumb icons into the drawing, by state, hidden from assistive technology', () => {
        const { root, thumb } = icons();
        const visual = present(root.querySelector('.duc-switch__visual'), 'the drawing');
        expect(thumb()).toHaveLength(3);
        expect(thumb().every(icon => visual.contains(icon))).toBe(true);
        expect(thumb().every(icon => icon.getAttribute('aria-hidden') === 'true')).toBe(true);
        expect(thumb().map(classes)).toEqual([
            ['duc-switch__thumb-icon', 'duc-switch__thumb-icon--checked'],
            ['duc-switch__thumb-icon', 'duc-switch__thumb-icon--unchecked'],
            ['duc-switch__thumb-icon']
        ]);
        expect(thumb()[0]?.classList.contains('mine')).toBe(true);
    });

    it('projects the track icons between the two drawings, so that the thumb covers them', () => {
        const { root, track } = icons();
        const [trackDrawing, thumbDrawing] = [...root.querySelectorAll('svg.duc-switch__drawing')];
        expect(track().map(classes)).toEqual([
            ['duc-switch__track-icon', 'duc-switch__track-icon--checked'],
            ['duc-switch__track-icon', 'duc-switch__track-icon--unchecked']
        ]);
        for (const icon of track()) {
            expect(icon.getAttribute('aria-hidden')).toBe('true');
            expect(
                present(trackDrawing, 'the track').compareDocumentPosition(icon) &
                    Node.DOCUMENT_POSITION_FOLLOWING
            ).toBeTruthy();
            expect(
                present(thumbDrawing, 'the thumb').compareDocumentPosition(icon) &
                    Node.DOCUMENT_POSITION_PRECEDING
            ).toBeTruthy();
        }
    });

    it('leaves the icons out of the label, so that they never join the name', () => {
        const { root } = icons();
        const labelElement = present(root.querySelector('label'), 'the label');
        expect(labelElement.textContent.trim()).toBe('Location');
        expect(labelElement.querySelector('svg')).toBeNull();
    });

    it('projects track icons again after they leave and come back', () => {
        const { host, apply, track } = icons();
        host.trackIcons.set(false);
        apply();
        expect(track()).toEqual([]);
        host.trackIcons.set(true);
        apply();
        expect(track()).toHaveLength(2);
    });

    it('warns in dev mode for an icon whose state is not one it shows in', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        @Component({
            imports: [Switch, SwitchThumbIcon, SwitchTrackIcon],
            template: `
                <durusu-switch aria-label="Odd">
                    <svg [switchThumbIcon]="odd"></svg>
                    <svg [switchTrackIcon]="odd"></svg>
                </durusu-switch>
            `
        })
        class OddHost {
            readonly odd = 'on' as unknown as 'checked';
        }
        TestBed.configureTestingModule({});
        const created = TestBed.createComponent(OddHost);
        created.detectChanges();
        TestBed.inject(ApplicationRef).tick();
        expect(warn.mock.calls).toEqual([
            [invalidSwitchIconStateWarning('switchThumbIcon', 'on')],
            [invalidSwitchIconStateWarning('switchTrackIcon', 'on')]
        ]);
        expect(invalidSwitchIconStateWarning('switchThumbIcon', 'on')).toContain(
            'or empty for both'
        );
        expect(invalidSwitchIconStateWarning('switchTrackIcon', 'on')).not.toContain('empty');
        warn.mockRestore();
    });

    it('does not warn for the states it takes', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        icons();
        TestBed.inject(ApplicationRef).tick();
        expect(warn).not.toHaveBeenCalled();
        warn.mockRestore();
    });
});

describe('injection', () => {
    it('is reachable through its exportAs', () => {
        @Component({
            selector: 'durusu-ref-host',
            imports: [Switch],
            template: `<durusu-switch #toggle="durusuSwitch">{{ toggle.checked() }}</durusu-switch>`
        })
        class RefHost {}
        TestBed.configureTestingModule({});
        const fixture = TestBed.createComponent(RefHost);
        fixture.detectChanges();
        expect(
            present(
                (fixture.nativeElement as HTMLElement).querySelector('label'),
                'the label'
            ).textContent?.trim()
        ).toBe('false');
    });
});

describe('clickAction', () => {
    it('noop: a click or the label changes nothing and emits no change, but the host hears it', () => {
        setup();
        host.clickAction.set('noop');
        apply();
        click(button());
        click(label());
        expect(host.checked()).toBe(false);
        expect(host.changes).toEqual([]);
        expect(host.hostClicks).toBe(2);
    });

    it('noop: the owner decides, even rendering during the click as under zone.js', () => {
        @Component({
            imports: [Switch],
            template: `<durusu-switch clickAction="noop" [checked]="on()" (click)="approve()"
                >Approved</durusu-switch
            >`
        })
        class ZoneLike {
            readonly on = signal(false);
            private readonly _app = inject(ApplicationRef);
            approve(): void {
                this.on.set(true);
                this._app.tick();
            }
        }
        TestBed.configureTestingModule({});
        const fixture = TestBed.createComponent(ZoneLike);
        fixture.autoDetectChanges();
        const switchButton = present(
            (fixture.nativeElement as HTMLElement).querySelector('button'),
            'button'
        );
        switchButton.click();
        fixture.detectChanges();
        expect(switchButton.getAttribute('aria-checked')).toBe('true');
    });

    it('falls back to the config, and an input wins over it', () => {
        setup([provideSwitchConfig({ clickAction: 'noop' })]);
        // The host binds [clickAction]="'toggle'".
        click(button());
        expect(host.checked()).toBe(true);
        TestBed.resetTestingModule();
        @Component({
            imports: [Switch],
            template: '<durusu-switch>X</durusu-switch>'
        })
        class Plain {}
        TestBed.configureTestingModule({
            providers: [provideSwitchConfig({ clickAction: 'noop' })]
        });
        const fixture = TestBed.createComponent(Plain);
        fixture.detectChanges();
        const switchButton = present(
            (fixture.nativeElement as HTMLElement).querySelector('button'),
            'button'
        );
        switchButton.click();
        fixture.detectChanges();
        expect(switchButton.getAttribute('aria-checked')).toBe('false');
    });
});

describe('toggleChange', () => {
    it('fires once per activation, before the switch changes and before change', () => {
        setup();
        const order: string[] = [];
        component().toggleChange.subscribe(() =>
            order.push(`toggleChange:${String(host.checked())}`)
        );
        component().change.subscribe(event => order.push(`change:${String(event.checked)}`));
        click(button());
        click(label());
        expect(host.toggles).toEqual([false, true]);
        expect(order).toEqual([
            'toggleChange:false',
            'change:true',
            'toggleChange:true',
            'change:false'
        ]);
    });

    it("fires with noop, where it is the owner's cue, and nothing changes on its own", () => {
        setup();
        host.clickAction.set('noop');
        apply();
        click(button());
        click(label());
        expect(host.toggles).toEqual([false, false]);
        expect(host.changes).toEqual([]);
    });

    it('never fires for a click beside the switch, where the host still hears (click)', () => {
        setup();
        host.clickAction.set('noop');
        apply();
        click(
            present(element().querySelector<HTMLElement>('.duc-switch__container'), 'the container')
        );
        expect(host.hostClicks).toBe(1);
        expect(host.toggles).toEqual([]);
    });

    it('never fires while disabled, natively or interactively', () => {
        setup();
        host.disabled.set(true);
        apply();
        click(label());
        host.disabledInteractive.set(true);
        apply();
        click(button());
        click(label());
        expect(host.toggles).toEqual([]);
        expect(host.hostClicks).toBeGreaterThan(0);
    });

    it('never fires for toggle()', () => {
        setup();
        component().toggle();
        apply();
        expect(host.toggles).toEqual([]);
    });

    it('cannot invert the click it announces', () => {
        @Component({
            imports: [Switch],
            template: `<durusu-switch
                #toggle="durusuSwitch"
                (toggleChange)="toggle.checked.set(true)"
                (change)="seen.push($event.checked)"
                >X</durusu-switch
            >`
        })
        class Fights {
            readonly seen: boolean[] = [];
        }
        TestBed.configureTestingModule({});
        const fixture = TestBed.createComponent(Fights);
        fixture.detectChanges();
        const switchButton = present(
            (fixture.nativeElement as HTMLElement).querySelector('button'),
            'button'
        );
        switchButton.click();
        fixture.detectChanges();
        // The click resolved before the cue went out.
        expect(switchButton.getAttribute('aria-checked')).toBe('true');
        expect(fixture.componentInstance.seen).toEqual([true]);
    });

    it('noop: the owner decides on it, even rendering during it as under zone.js', () => {
        @Component({
            imports: [Switch],
            template: `<durusu-switch clickAction="noop" [checked]="on()" (toggleChange)="approve()"
                >Approved</durusu-switch
            >`
        })
        class ZoneLike {
            readonly on = signal(false);
            private readonly _app = inject(ApplicationRef);
            approve(): void {
                this.on.update(on => !on);
                this._app.tick();
            }
        }
        TestBed.configureTestingModule({});
        const fixture = TestBed.createComponent(ZoneLike);
        fixture.autoDetectChanges();
        const switchButton = present(
            (fixture.nativeElement as HTMLElement).querySelector('button'),
            'button'
        );
        switchButton.click();
        fixture.detectChanges();
        expect(switchButton.getAttribute('aria-checked')).toBe('true');
        present(
            (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('label'),
            'label'
        ).click();
        fixture.detectChanges();
        expect(switchButton.getAttribute('aria-checked')).toBe('false');
    });
});

describe('fullWidth', () => {
    it('marks the host, and only while set', () => {
        setup();
        expect(modifiers()).not.toContain('duc-switch--full-width');
        host.fullWidth.set(true);
        apply();
        expect(modifiers()).toContain('duc-switch--full-width');
    });

    it('takes a bare attribute', () => {
        @Component({
            imports: [Switch],
            template: `<durusu-switch fullWidth>Row</durusu-switch>`
        })
        class Bare {}
        TestBed.configureTestingModule({});
        const fixture = TestBed.createComponent(Bare);
        fixture.detectChanges();
        const switchElement = present(
            (fixture.nativeElement as HTMLElement).querySelector('durusu-switch'),
            'switch'
        );
        expect(switchElement.classList).toContain('duc-switch--full-width');
    });
});

describe('a held Enter', () => {
    it('is cancelled on each repeat, so the switch changes once', () => {
        TestBed.configureTestingModule({});
        const created = TestBed.createComponent(SwitchHost);
        created.detectChanges();
        const button = present(
            (created.nativeElement as HTMLElement).querySelector('button'),
            'button'
        );
        const press = (repeat: boolean) => {
            const event = new KeyboardEvent('keydown', { key: 'Enter', repeat, cancelable: true });
            button.dispatchEvent(event);
            return event.defaultPrevented;
        };
        // The browser clicks the button for each keydown it is left to handle.
        expect(press(false)).toBe(false);
        expect(press(true)).toBe(true);
        expect(press(true)).toBe(true);
    });
});

describe('native forms', () => {
    it('does not submit an enclosing form', () => {
        @Component({
            imports: [Switch],
            template: `<form (submit)="submitted = true; $event.preventDefault()">
                <durusu-switch>In a form</durusu-switch>
            </form>`
        })
        class InForm {
            submitted = false;
        }
        TestBed.configureTestingModule({});
        const fixture = TestBed.createComponent(InForm);
        fixture.detectChanges();
        present((fixture.nativeElement as HTMLElement).querySelector('button'), 'button').click();
        expect(fixture.componentInstance.submitted).toBe(false);
    });
});

describe('SwitchModule', () => {
    it('brings the switch and its thumb and track icons', () => {
        @Component({
            imports: [SwitchModule],
            template: `
                <durusu-switch>
                    <svg switchThumbIcon="checked"></svg>
                    <svg switchThumbIcon="unchecked"></svg>
                    <svg switchTrackIcon="checked"></svg>
                    <svg switchTrackIcon="unchecked"></svg>
                    Module
                </durusu-switch>
            `
        })
        class ModuleHost {}
        TestBed.configureTestingModule({});
        const fixture = TestBed.createComponent(ModuleHost);
        fixture.detectChanges();
        const root = fixture.nativeElement as HTMLElement;
        expect(root.querySelector('button')?.getAttribute('role')).toBe('switch');
        expect(root.querySelectorAll('.duc-switch__thumb-icon')).toHaveLength(2);
        expect(root.querySelectorAll('.duc-switch__track-icon')).toHaveLength(2);
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const sassOptions = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./switch.scss'), {
            ...sassOptions,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    /** Declarations of the first rule whose whole selector is `selector`. */
    const rule = (selector: string) => {
        const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\n/g, '\\s*');
        const match = new RegExp(`[{}]\\s*${escaped} \\{`).exec(css);
        expect(match, selector).not.toBeNull();
        const start = match?.index ?? 0;
        return css.slice(start, css.indexOf('}', start + 1 + selector.length));
    };

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('keeps the track beside the first line of a wrapped label, and breaks a long word', () => {
        expect(css).toMatch(/\.duc-switch__container \{[^}]*align-items: flex-start/);
        expect(css).toMatch(/\.duc-switch__label \{[^}]*overflow-wrap: break-word/);
        expect(css).toMatch(/\.duc-switch \{[^}]*max-width: 100%/);
        // Both are centred on one row: the target, a line or the track, whichever is tallest.
        expect(css).toMatch(/\.duc-switch__label \{[^}]*padding-block: calc\(\(max\([^;]*1lh/);
    });

    // An unknown token has no fallback, so the property silently drops.
    it('reads only tokens it defines', () => {
        expect(css).not.toMatch(/var\(--duc-switch-[a-z0-9-]+\)/);
    });

    it('follows the spec: a 36 by 20 pill, a 16px thumb 2px in, outline off, primary on', () => {
        for (const reference of [
            'var(--duc-switch-track-width, 36px)',
            'var(--duc-switch-track-height, 20px)',
            'var(--duc-switch-track-border-radius, var(--durusu-sys-radius-full))',
            'var(--duc-switch-track-border-width, 0px)',
            'var(--duc-switch-thumb-size, 16px)',
            'var(--duc-switch-thumb-inset, 2px)',
            'var(--duc-switch-track-unchecked-background-color, color-mix(in oklch, var(--durusu-sys-on-surface) 14%, transparent))',
            'var(--duc-switch-track-unchecked-border-color, transparent)',
            'var(--duc-switch-track-checked-background-color, var(--durusu-sys-primary))',
            'var(--duc-switch-track-checked-border-color, var(--durusu-sys-primary))',
            'var(--duc-switch-thumb-unchecked-background-color, light-dark(#fff, var(--durusu-sys-on-surface)))',
            'var(--duc-switch-thumb-checked-background-color, var(--durusu-sys-on-primary))',
            'var(--duc-switch-unchecked-overlay-color, var(--durusu-sys-on-surface))',
            'var(--duc-switch-checked-overlay-color, var(--durusu-sys-on-primary))',
            'var(--duc-switch-track-invalid-background-color, var(--durusu-sys-danger))',
            'var(--duc-switch-track-invalid-border-color, var(--durusu-sys-danger))',
            'var(--duc-switch-thumb-icon-unchecked-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-switch-thumb-icon-checked-color, var(--durusu-sys-primary))',
            'var(--duc-switch-track-icon-unchecked-color, var(--durusu-sys-surface))',
            'var(--duc-switch-track-icon-checked-color, var(--durusu-sys-on-primary))',
            'var(--duc-switch-gap, 8px)',
            'var(--duc-switch-label-text-color, var(--durusu-sys-on-surface))',
            'var(--duc-switch-label-font, var(--durusu-sys-font-weight-normal) var(--durusu-sys-body-medium-font-size)/var(--durusu-sys-body-medium-line-height) var(--durusu-sys-font-family))',
            'var(--duc-switch-label-font, var(--durusu-sys-font-weight-normal) var(--durusu-sys-body-medium-font-size)/var(--durusu-sys-body-medium-line-height) var(--durusu-sys-font-family))',
            'var(--durusu-sys-opacity-hover)',
            'var(--durusu-sys-opacity-press)',
            'var(--duc-focus-ring-color, var(--durusu-sys-primary))',
            'var(--duc-switch-touch-target-size, 1.5rem)',
            'var(--duc-switch-coarse-touch-target-size, 2.75rem)',
            'var(--duc-switch-transition-duration, var(--durusu-sys-duration-150))',
            'var(--duc-switch-transition-easing, var(--durusu-sys-easing-move))',
            'var(--duc-switch-transition-duration, var(--durusu-sys-duration-150))',
            'var(--duc-switch-transition-easing, var(--durusu-sys-easing-move))',
            'var(--duc-switch-transition-duration, var(--durusu-sys-duration-150))',
            'var(--duc-switch-transition-easing, var(--durusu-sys-easing-move))'
        ]) {
            expect(css, reference).toContain(reference);
        }
    });

    it('takes its disabled colours from on-surface at the disabled opacities', () => {
        for (const [token, opacity] of [
            ['track-disabled-background-color', 'opacity-disabled-container'],
            ['track-disabled-border-color', 'opacity-disabled-content'],
            ['thumb-disabled-background-color', 'opacity-disabled-content'],
            ['track-icon-disabled-color', 'opacity-disabled-content'],
            ['label-disabled-text-color', 'opacity-disabled-content']
        ] as const) {
            const start = css.indexOf(`var(--duc-switch-${token}, color-mix(`);
            expect(start, token).toBeGreaterThan(-1);
            const reference = css.slice(start, css.indexOf(';', start));
            expect(reference, token).toContain('var(--durusu-sys-on-surface)');
            expect(reference, token).toContain(`var(--durusu-sys-${opacity})`);
        }
    });

    it('uses only system tokens that exist', () => {
        // Guards against draft token names that never existed.
        expect(css).not.toMatch(
            /--durusu-sys-(text|fill-|border|overlay-|disabled-text-opacity|label-small-font-weight-strong)/
        );
    });

    it('derives the fill height, the thumb radius and the icons while their tokens are unset', () => {
        expect(css).toContain(
            'var(--duc-switch-track-fill-height, var(--duc-switch-track-height, 20px))'
        );
        expect(css).toContain('var(--duc-switch-thumb-border-radius, max(0px,');
        expect(css).toContain('var(--duc-switch-thumb-icon-size, calc(');
        expect(css).toContain('var(--duc-switch-track-icon-size, calc(');
    });

    it('draws keyboard focus as the ring alone, around the track, with no overlay', () => {
        expect(rule('.duc-switch__button:focus-visible')).toContain('outline:');
        expect(css).not.toMatch(/focus-visible\)?\s*[^{]*\{\s*opacity/);
        expect(css).not.toContain('focus-overlay-opacity');
    });

    it('turns only an off track danger when invalid, and leaves the label alone', () => {
        expect(css).toContain(
            '.duc-switch--invalid:not(.duc-switch--disabled, .duc-switch--checked)'
        );
        expect(css).not.toMatch(/--invalid[^{]*__label/);
        expect(css).not.toMatch(/--invalid[^{]*__thumb/);
    });

    it('widens the hit area on a touch screen, and the row is at least the target tall', () => {
        const coarse = css.indexOf('@media (pointer: coarse)');
        expect(coarse).toBeGreaterThan(-1);
        expect(css.slice(coarse, css.indexOf('}', coarse))).toContain(
            'width: max(100%, var(--duc-switch-coarse-touch-target-size'
        );
        // The track's margins make the row: the target less the track, halved on each side.
        expect(rule('.duc-switch__button')).toMatch(
            /margin-block: calc\(\(max\(var\(--duc-switch-touch-target-size/
        );
    });

    it('spaces the label by its own padding, so that the whole row takes a click', () => {
        expect(rule('.duc-switch__container')).not.toContain('gap:');
        expect(rule('.duc-switch__label')).toContain('padding-inline-start: var(--duc-switch-gap');
        expect(rule('.duc-switch__label')).toContain('align-self: stretch');
    });

    // Shapes placed from one centre line can't land half a pixel off.
    it('places the track and the thumb from the centre line, never by a laid-out offset', () => {
        expect(rule('.duc-switch__track,\n.duc-switch__overlay')).toContain(
            'y: calc(50% - var(--duc-switch-track-fill-height'
        );
        const thumb = rule('.duc-switch__thumb');
        expect(thumb).toContain('y: calc(50% - var(--duc-switch-thumb-size');
        expect(thumb).toContain('transform-box: view-box;');
        expect(thumb).not.toMatch(/\b(top|left|inset|margin)[a-z-]*:/);
        expect(rule('.duc-switch__thumb-icon,\n.duc-switch__track-icon')).toContain('top: 50%;');
        expect(rule('.duc-switch__thumb-icon')).toContain(', -50%) scaleX(1)');
    });

    it('tints the track alone on hover and press, and leaves the thumb its colour', () => {
        expect(css).toMatch(
            /:hover \.duc-switch__overlay \{\s*opacity: var\(--durusu-sys-opacity-hover\)/
        );
        expect(css).not.toMatch(/:(hover|active)[^{]*\.duc-switch__thumb\b/);
    });

    it('casts the thumb’s shadow from a shape that slides with it, and none when disabled', () => {
        const shadow = rule('.duc-switch__thumb-shadow');
        expect(shadow).toContain('box-shadow: var(--duc-switch-thumb-elevation-shadow');
        expect(shadow).toContain('top: calc(50% - var(--duc-switch-thumb-size');
        expect(css).toMatch(
            /--checked \.duc-switch__thumb-shadow \{\s*transform: translateX\(calc\(100cqw - 2 \* var\(--duc-switch-thumb-inset/
        );
        expect(css).toMatch(
            /--disabled \.duc-switch__thumb-shadow \{\s*box-shadow: var\(--duc-switch-thumb-disabled-elevation-shadow, none\)/
        );
    });

    it('slides the thumb by a transform the length of the track less the insets and itself', () => {
        expect(css).toContain(
            '.duc-switch--checked .duc-switch__thumb {\n    transform: translateX(calc(100% - 2 * var(--duc-switch-thumb-inset'
        );
        expect(css).toMatch(
            /--checked \.duc-switch__thumb-icon \{\s*transform: translate\([^;]*100cqw - 2 \* var\(--duc-switch-thumb-inset/
        );
        expect(rule('.duc-switch__thumb')).toContain(
            'transform var(--duc-switch-transition-duration'
        );
    });

    it('mirrors the drawing right to left, and turns the icons back', () => {
        expect(css).not.toContain('--_');
        expect(rule('.duc-switch__visual:dir(rtl)')).toContain('scale: -1 1');
        expect(rule('.duc-switch__thumb-icon:dir(rtl)')).toContain(', -50%) scaleX(-1)');
    });

    it('draws system colours in forced colours, over any override', () => {
        expect(css).toMatch(
            /forced-colors: active[\s\S]*__visual \{[^}]*forced-color-adjust: none;[\s\S]*\.duc-switch \.duc-switch__track \{\s*fill: Canvas !important/
        );
        expect(css).toMatch(/--checked \.duc-switch__track \{\s*fill: Highlight !important/);
        expect(css).toMatch(/--disabled \.duc-switch__thumb \{\s*fill: GrayText !important/);
    });

    it('takes overrides as its hooks, and fails the build on an unknown token', () => {
        const themed = (body: string) =>
            compileString(`@use 'index' as durusu;\n${body}`, sassOptions).css;
        expect(
            themed(
                `.t { @include durusu.switch-overrides((track-checked-background-color: red)); }`
            )
        ).toContain('--duc-switch-track-checked-background-color: red');
        for (const token of [
            'handle-inset',
            'handle-elevation-shadow',
            'track-with-text-min-width',
            'track-label-font-size',
            'focus-overlay-opacity',
            'invalid-ring-color',
            'label-invalid-text-color'
        ]) {
            expect(
                () => themed(`.t { @include durusu.switch-overrides((${token}: red)); }`),
                token
            ).toThrow(/is not one of the component's tokens/);
        }
    }, 30_000);
});
