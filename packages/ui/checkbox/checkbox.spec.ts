import { ApplicationRef, Component, inject, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { Checkbox } from './checkbox';
import { provideCheckboxConfig } from './checkbox-config';
import { unnamedCheckboxWarning } from './checkbox-errors';
import { CheckboxModule } from './checkbox-module';
import { PseudoCheckbox } from './pseudo-checkbox';
import {
    CheckboxChange,
    CheckboxClickAction,
    CheckboxLabelPosition,
    PseudoCheckboxState
} from './checkbox-types';

// Every value, keyed by its type, so new values must be added here.
const CHECKBOX_LABEL_POSITIONS = Object.keys({
    before: 0,
    after: 0
} satisfies Record<CheckboxLabelPosition, 0>) as CheckboxLabelPosition[];
const CHECKBOX_CLICK_ACTIONS = Object.keys({
    toggle: 0,
    noop: 0
} satisfies Record<CheckboxClickAction, 0>) as CheckboxClickAction[];

/** Returns `value`, or fails naming what was missing. */
function present<T>(value: T | null | undefined, what: string): T {
    if (value === null || value === undefined) throw new Error(`Expected ${what}, found none.`);
    return value;
}

@Component({
    selector: 'durusu-checkbox-host',
    imports: [Checkbox],
    template: `
        <durusu-checkbox
            [id]="id()"
            [name]="name()"
            [value]="value()"
            [tabIndex]="tabIndex()"
            [(checked)]="checked"
            [(indeterminate)]="indeterminate"
            [disabled]="disabled()"
            [disabledInteractive]="disabledInteractive()"
            [required]="required()"
            [labelPosition]="labelPosition()"
            [errorState]="errorState()"
            [aria-label]="ariaLabel()"
            [aria-labelledby]="ariaLabelledby()"
            [aria-describedby]="ariaDescribedby()"
            [aria-controls]="ariaControls()"
            [aria-expanded]="ariaExpanded()"
            [aria-owns]="ariaOwns()"
            [clickAction]="clickAction()"
            (click)="hostClicks = hostClicks + 1"
            (change)="changes.push($event)"
            (toggleChange)="toggles.push(checked())"
            (checkedChange)="checkedChanges.push($event)"
            (indeterminateChange)="indeterminateChanges.push($event)"
        >
            Accept terms
        </durusu-checkbox>
    `
})
class CheckboxHost {
    readonly id = signal<string | null | undefined>('terms');
    readonly name = signal<string | undefined>(undefined);
    readonly value = signal<string | undefined>(undefined);
    readonly tabIndex = signal<number | null | undefined>(0);
    readonly checked = signal(false);
    readonly indeterminate = signal(false);
    readonly disabled = signal(false);
    readonly disabledInteractive = signal(false);
    readonly required = signal(false);
    readonly labelPosition = signal<CheckboxLabelPosition>('after');
    readonly errorState = signal(false);
    readonly ariaLabel = signal<string | undefined>(undefined);
    readonly ariaLabelledby = signal<string | undefined>(undefined);
    readonly ariaDescribedby = signal<string | undefined>(undefined);
    readonly ariaControls = signal<string | undefined>(undefined);
    readonly ariaExpanded = signal<boolean | undefined>(undefined);
    readonly ariaOwns = signal<string | undefined>(undefined);
    readonly clickAction = signal<CheckboxClickAction>('toggle');
    /** `checked` at each `toggleChange`, before the box changes. */
    readonly toggles: boolean[] = [];
    hostClicks = 0;
    readonly changes: unknown[] = [];
    readonly checkedChanges: boolean[] = [];
    readonly indeterminateChanges: boolean[] = [];
}

@Component({
    selector: 'durusu-reactive-host',
    imports: [Checkbox, ReactiveFormsModule],
    template: `
        <durusu-checkbox
            [formControl]="control"
            [trueValue]="trueValue()"
            [falseValue]="falseValue()"
            [required]="required()"
            [indeterminate]="some()"
        >
            Yes
        </durusu-checkbox>
    `
})
class ReactiveHost {
    readonly control = new FormControl<unknown>(false);
    readonly some = signal(false);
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
    imports: [Checkbox, FormsModule],
    template: `<durusu-checkbox [(ngModel)]="agreed" name="agreed">Agree</durusu-checkbox>`
})
class NgModelHost {
    agreed = true;
}

@Component({
    selector: 'durusu-bare-host',
    imports: [Checkbox],
    template: `
        <durusu-checkbox aria-label="One" aria-describedby="hint" tabindex="3" />
        <durusu-checkbox>Two</durusu-checkbox>
    `
})
class BareHost {}

let fixture: ComponentFixture<CheckboxHost>;
let host: CheckboxHost;

function setup(providers: unknown[] = []): void {
    TestBed.configureTestingModule({ providers: providers as never[] });
    fixture = TestBed.createComponent(CheckboxHost);
    host = fixture.componentInstance;
    fixture.detectChanges();
}

const apply = () => fixture.detectChanges();
const element = () =>
    present(
        (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('durusu-checkbox'),
        'the checkbox'
    );
const input = () => present(element().querySelector<HTMLInputElement>('input'), 'the input');
const label = () => present(element().querySelector<HTMLLabelElement>('label'), 'the label');
const modifiers = () =>
    [...element().classList].filter(name => name.startsWith('duc-checkbox--')).sort();
const component = () =>
    fixture.debugElement.query(By.directive(Checkbox)).componentInstance as Checkbox;
const click = (target: HTMLElement) => {
    target.click();
    apply();
};
const flush = () => new Promise<void>(resolve => queueMicrotask(resolve));

afterEach(() => {
    TestBed.resetTestingModule();
});

describe('the input', () => {
    it('is a native checkbox, labelled by the projected text', () => {
        setup();
        expect(input().type).toBe('checkbox');
        expect(element().id).toBe('terms');
        expect(input().id).toBe('terms-input');
        expect(label().htmlFor).toBe('terms-input');
        expect(label().textContent?.trim()).toBe('Accept terms');
    });

    it('generates distinct ids when none is given', () => {
        TestBed.configureTestingModule({});
        const bare = TestBed.createComponent(BareHost);
        bare.detectChanges();
        const [first, second] = [
            ...(bare.nativeElement as HTMLElement).querySelectorAll('durusu-checkbox')
        ];
        expect(first?.id).toMatch(/^duc-checkbox/);
        expect(first?.id).not.toBe(second?.id);
        expect(first?.querySelector('input')?.id).toBe(`${String(first?.id)}-input`);
    });

    it('writes name and value only when set', () => {
        setup();
        expect(input().hasAttribute('name')).toBe(false);
        expect(input().hasAttribute('value')).toBe(false);
        host.name.set('terms');
        host.value.set('yes');
        apply();
        expect(input().getAttribute('name')).toBe('terms');
        expect(input().getAttribute('value')).toBe('yes');
    });

    it('takes its name and description, and leaves none on the host', () => {
        setup();
        expect(input().hasAttribute('aria-label')).toBe(false);
        host.ariaLabel.set('Terms');
        host.ariaLabelledby.set('heading');
        host.ariaDescribedby.set('hint');
        apply();
        expect(input().getAttribute('aria-label')).toBe('Terms');
        expect(input().getAttribute('aria-labelledby')).toBe('heading');
        expect(input().getAttribute('aria-describedby')).toBe('hint');
        expect(element().hasAttribute('aria-label')).toBe(false);
    });

    it('moves static attributes from the host to the input', () => {
        TestBed.configureTestingModule({});
        const bare = TestBed.createComponent(BareHost);
        bare.detectChanges();
        const first = present(
            (bare.nativeElement as HTMLElement).querySelector('durusu-checkbox'),
            'first'
        );
        const firstInput = present(first.querySelector('input'), 'its input');
        for (const attribute of ['aria-label', 'aria-describedby', 'tabindex']) {
            expect(first.hasAttribute(attribute)).toBe(false);
        }
        expect(firstInput.getAttribute('aria-label')).toBe('One');
        expect(firstInput.getAttribute('aria-describedby')).toBe('hint');
        expect(firstInput.tabIndex).toBe(3);
    });

    it('reads as mixed through the native property, with no aria-checked', () => {
        setup();
        host.indeterminate.set(true);
        apply();
        expect(input().indeterminate).toBe(true);
        expect(input().hasAttribute('aria-checked')).toBe(false);
    });

    it('marks it invalid only in the error state', () => {
        setup();
        expect(input().getAttribute('aria-invalid')).toBe('false');
        host.errorState.set(true);
        apply();
        expect(input().getAttribute('aria-invalid')).toBe('true');
    });

    it('sets required on the input', () => {
        setup();
        expect(input().required).toBe(false);
        host.required.set(true);
        apply();
        expect(input().required).toBe(true);
    });

    it('takes its tab index, and leaves the tab order when natively disabled', () => {
        setup();
        expect(input().tabIndex).toBe(0);
        host.tabIndex.set(4);
        apply();
        expect(input().tabIndex).toBe(4);
        host.disabled.set(true);
        apply();
        expect(input().disabled).toBe(true);
        expect(input().tabIndex).toBe(-1);
        expect(input().hasAttribute('aria-disabled')).toBe(false);
    });

    it('is plainly enabled when only disabledInteractive is set', () => {
        setup();
        host.disabledInteractive.set(true);
        apply();
        expect(input().hasAttribute('aria-disabled')).toBe(false);
        click(input());
        expect(host.checked()).toBe(true);
    });

    it('stays enabled and in the tab order when disabled interactively, saying so', () => {
        setup();
        host.disabled.set(true);
        host.disabledInteractive.set(true);
        apply();
        expect(input().disabled).toBe(false);
        expect(input().tabIndex).toBe(0);
        expect(input().getAttribute('aria-disabled')).toBe('true');
    });

    it('lists its label positions', () => {
        expect(CHECKBOX_LABEL_POSITIONS).toEqual(['before', 'after']);
    });
});

describe('modifiers', () => {
    it('has none at rest', () => {
        setup();
        expect([...element().classList]).toEqual(['duc-checkbox']);
    });

    it('marks each state', () => {
        setup();
        host.checked.set(true);
        host.indeterminate.set(true);
        host.errorState.set(true);
        host.labelPosition.set('before');
        apply();
        expect(modifiers()).toEqual([
            'duc-checkbox--checked',
            'duc-checkbox--indeterminate',
            'duc-checkbox--invalid',
            'duc-checkbox--label-before'
        ]);
    });

    it('marks interactive only while disabled', () => {
        setup();
        host.disabledInteractive.set(true);
        apply();
        expect(modifiers()).toEqual([]);
        host.disabled.set(true);
        apply();
        expect(modifiers()).toEqual([
            'duc-checkbox--disabled',
            'duc-checkbox--disabled-interactive'
        ]);
        host.disabledInteractive.set(false);
        apply();
        expect(modifiers()).toEqual(['duc-checkbox--disabled']);
    });
});

describe('a click', () => {
    it('checks, then unchecks, telling the model and change', () => {
        setup();
        click(input());
        expect(host.checked()).toBe(true);
        expect(input().checked).toBe(true);
        click(input());
        expect(host.checked()).toBe(false);
        expect(host.checkedChanges).toEqual([true, false]);
        const [first, second] = host.changes as CheckboxChange[];
        expect(first).toEqual({ source: component(), checked: true, value: true });
        expect(second?.checked).toBe(false);
        expect(second?.value).toBe(false);
    });

    it('works through the label', () => {
        setup();
        click(label());
        expect(host.checked()).toBe(true);
    });

    // Otherwise `(change)` on the host would also hear the input's own event.
    it('reaches (change) only as the checkbox event', () => {
        setup();
        click(input());
        expect(host.changes).toHaveLength(1);
        expect(host.changes[0]).not.toBeInstanceOf(Event);
    });

    it('checks an indeterminate box and clears the dash', () => {
        setup();
        host.indeterminate.set(true);
        apply();
        click(input());
        expect(host.checked()).toBe(true);
        expect(host.indeterminate()).toBe(false);
        expect(input().indeterminate).toBe(false);
        expect(host.indeterminateChanges).toEqual([false]);
    });

    // The browser would toggle the stale `checked` to false.
    it('checks an indeterminate box even when it was checked underneath', () => {
        setup();
        host.checked.set(true);
        host.indeterminate.set(true);
        apply();
        click(input());
        expect(host.checked()).toBe(true);
        expect(input().checked).toBe(true);
        expect((host.changes[0] as CheckboxChange).checked).toBe(true);
    });

    it('does nothing while disabled', () => {
        setup();
        host.disabled.set(true);
        apply();
        click(input());
        expect(host.checked()).toBe(false);
        expect(host.changes).toEqual([]);
    });

    it('does nothing while disabled interactively, the input left unchanged', () => {
        setup();
        host.disabled.set(true);
        host.disabledInteractive.set(true);
        host.indeterminate.set(true);
        apply();
        const inputEvents: Event[] = [];
        element().addEventListener('input', event => inputEvents.push(event));
        click(input());
        expect(host.checked()).toBe(false);
        expect(input().checked).toBe(false);
        expect(input().indeterminate).toBe(true);
        expect(host.changes).toEqual([]);
        // Not acted on, so the native input event doesn't reach the host.
        expect(inputEvents).toEqual([]);
    });

    it('restores the input if a change slips through while disabled', () => {
        setup();
        host.disabled.set(true);
        apply();
        input().checked = true;
        input().dispatchEvent(new Event('change'));
        apply();
        expect(input().checked).toBe(false);
        expect(host.changes).toEqual([]);
    });
});

describe('the host hears one click', () => {
    it('from the label, as from the box', () => {
        setup();
        click(label());
        expect(host.hostClicks).toBe(1);
        expect(input().checked).toBe(true);
        click(input());
        expect(host.hostClicks).toBe(2);
    });

    it('from text inside the label', () => {
        setup();
        const text = document.createElement('b');
        text.textContent = 'terms';
        label().append(text);
        click(text);
        expect(host.hostClicks).toBe(1);
        expect(input().checked).toBe(true);
    });

    it('from a link inside the label, whose click is its own and checks nothing', () => {
        setup();
        const link = document.createElement('a');
        link.href = '#terms';
        link.addEventListener('click', event => event.preventDefault());
        label().append(link);
        click(link);
        expect(host.hostClicks).toBe(1);
        expect(input().checked).toBe(false);
    });
});

describe('the label mark', () => {
    it('clears after a label click the browser does not pass on, so the next input click is heard', async () => {
        setup();
        const link = document.createElement('a');
        link.href = '#terms';
        link.addEventListener('click', event => event.preventDefault());
        label().append(link);
        click(link);
        await new Promise(resolve => setTimeout(resolve));
        click(input());
        expect(host.hostClicks).toBe(2);
        expect(input().checked).toBe(true);
    });
});

describe('noop with change detection inside the click', () => {
    @Component({
        imports: [Checkbox],
        template: `<durusu-checkbox clickAction="noop" [checked]="approved()" (click)="approve()"
            >Approved</durusu-checkbox
        >`
    })
    class ZoneLike {
        readonly approved = signal(false);
        private readonly _app = inject(ApplicationRef);
        /** As under zone.js: the owner's change renders before the click's dispatch ends. */
        approve(): void {
            this.approved.set(true);
            this._app.tick();
        }
    }

    it('keeps the decision of the owner on the input', () => {
        TestBed.configureTestingModule({});
        const zoneLikeFixture = TestBed.createComponent(ZoneLike);
        zoneLikeFixture.autoDetectChanges();
        const root = zoneLikeFixture.nativeElement as HTMLElement;
        const box = present(root.querySelector('input'), 'input');
        box.click();
        zoneLikeFixture.detectChanges();
        expect(box.checked).toBe(true);
        expect(root.querySelector('durusu-checkbox')?.classList).toContain('duc-checkbox--checked');
    });
});

describe('a change listener that sets the box back', () => {
    @Component({
        imports: [Checkbox],
        template: `<durusu-checkbox #cb (change)="cb.checked.set(false)">Locked</durusu-checkbox>`
    })
    class Vetoing {}

    it('leaves the input showing what the checkbox holds', () => {
        TestBed.configureTestingModule({});
        const vetoing = TestBed.createComponent(Vetoing);
        vetoing.detectChanges();
        const root = vetoing.nativeElement as HTMLElement;
        const box = present(root.querySelector('input'), 'input');
        box.click();
        vetoing.detectChanges();
        expect(box.checked).toBe(false);
        expect(root.querySelector('durusu-checkbox')?.classList).not.toContain(
            'duc-checkbox--checked'
        );
    });
});

describe('ARIA forwarded to the input', () => {
    it('moves aria-controls, aria-expanded and aria-owns from the host', () => {
        setup();
        expect(input().hasAttribute('aria-controls')).toBe(false);
        expect(input().hasAttribute('aria-expanded')).toBe(false);
        host.ariaControls.set('advanced');
        host.ariaExpanded.set(false);
        host.ariaOwns.set('popup');
        apply();
        expect(input().getAttribute('aria-controls')).toBe('advanced');
        expect(input().getAttribute('aria-expanded')).toBe('false');
        expect(input().getAttribute('aria-owns')).toBe('popup');
        host.ariaExpanded.set(true);
        apply();
        expect(input().getAttribute('aria-expanded')).toBe('true');
        for (const name of ['aria-controls', 'aria-expanded', 'aria-owns'])
            expect(element().hasAttribute(name)).toBe(false);
    });

    it('reads a static aria-expanded as a boolean', () => {
        @Component({
            imports: [Checkbox],
            template:
                '<durusu-checkbox aria-expanded aria-controls="x">More</durusu-checkbox><durusu-checkbox aria-expanded="false">Less</durusu-checkbox>'
        })
        class Static {}
        TestBed.configureTestingModule({});
        const staticFixture = TestBed.createComponent(Static);
        staticFixture.detectChanges();
        const inputs = (staticFixture.nativeElement as HTMLElement).querySelectorAll('input');
        expect(inputs[0]?.getAttribute('aria-expanded')).toBe('true');
        expect(inputs[0]?.getAttribute('aria-controls')).toBe('x');
        expect(inputs[1]?.getAttribute('aria-expanded')).toBe('false');
    });
});

describe('clickAction', () => {
    it('lists its values', () => {
        expect(CHECKBOX_CLICK_ACTIONS).toEqual(['toggle', 'noop']);
    });

    it('noop: a click or the label changes nothing and emits no change, but the host hears it', () => {
        setup();
        host.clickAction.set('noop');
        host.indeterminate.set(true);
        apply();
        click(input());
        click(label());
        expect(input().checked).toBe(false);
        expect(input().indeterminate).toBe(true);
        expect(host.checked()).toBe(false);
        expect(host.indeterminate()).toBe(true);
        expect(host.changes).toEqual([]);
        expect(host.hostClicks).toBe(2);
    });

    it('noop: the owner sets the state, and toggle() still works', () => {
        setup();
        host.clickAction.set('noop');
        apply();
        click(input());
        host.checked.set(true);
        apply();
        expect(input().checked).toBe(true);
        component().toggle();
        apply();
        expect(host.checked()).toBe(false);
        expect(input().checked).toBe(false);
    });

    it('noop leaves a form control alone', () => {
        @Component({
            imports: [Checkbox, ReactiveFormsModule],
            template:
                '<durusu-checkbox clickAction="noop" [formControl]="control">X</durusu-checkbox>'
        })
        class Controlled {
            readonly control = new FormControl(false);
        }
        TestBed.configureTestingModule({});
        const controlledFixture = TestBed.createComponent(Controlled);
        controlledFixture.detectChanges();
        present(
            (controlledFixture.nativeElement as HTMLElement).querySelector('input'),
            'input'
        ).click();
        controlledFixture.detectChanges();
        expect(controlledFixture.componentInstance.control.value).toBe(false);
        expect(controlledFixture.componentInstance.control.dirty).toBe(false);
    });

    it('falls back to the config, and an input wins over it', () => {
        setup([provideCheckboxConfig({ clickAction: 'noop' })]);
        // The host binds [clickAction]="'toggle'".
        click(input());
        expect(host.checked()).toBe(true);
        TestBed.resetTestingModule();
        @Component({ imports: [Checkbox], template: '<durusu-checkbox>X</durusu-checkbox>' })
        class Plain {}
        TestBed.configureTestingModule({
            providers: [provideCheckboxConfig({ clickAction: 'noop' })]
        });
        const plainFixture = TestBed.createComponent(Plain);
        plainFixture.detectChanges();
        const box = present(
            (plainFixture.nativeElement as HTMLElement).querySelector('input'),
            'input'
        );
        box.click();
        plainFixture.detectChanges();
        expect(box.checked).toBe(false);
    });
});

describe('the programmatic API', () => {
    it('toggles: unchecked to checked, checked to unchecked, indeterminate to checked', () => {
        setup();
        component().toggle();
        apply();
        expect(host.checked()).toBe(true);
        component().toggle();
        apply();
        expect(host.checked()).toBe(false);
        host.checked.set(true);
        host.indeterminate.set(true);
        apply();
        component().toggle();
        apply();
        expect(host.checked()).toBe(true);
        expect(host.indeterminate()).toBe(false);
    });

    it('emits no change, and works while disabled', () => {
        setup();
        host.disabled.set(true);
        apply();
        component().toggle();
        apply();
        expect(host.checked()).toBe(true);
        expect(host.changes).toEqual([]);
    });

    it('focuses the input', () => {
        setup();
        component().focus();
        expect(document.activeElement).toBe(input());
    });

    it('leaves the indeterminate model alone when it is already clear', () => {
        setup();
        component().toggle();
        apply();
        expect(host.indeterminateChanges).toEqual([]);
    });
});

describe('no ripple', () => {
    it('renders no ripple surface: the spec forbids one on a 20px mark', () => {
        setup();
        expect(
            element().querySelector('.duc-checkbox__ripple, [durusuRipple], .duc-ripple')
        ).toBeNull();
    });
});

describe('config', () => {
    it('sets interactive disabling app-wide', () => {
        TestBed.configureTestingModule({
            providers: [provideCheckboxConfig({ disabledInteractive: true })]
        });
        @Component({
            imports: [Checkbox],
            template:
                '<durusu-checkbox disabled>X</durusu-checkbox><durusu-checkbox>Y</durusu-checkbox>'
        })
        class Configured {}
        const configured = TestBed.createComponent(Configured);
        configured.detectChanges();
        const checkbox = present(
            (configured.nativeElement as HTMLElement).querySelector('durusu-checkbox'),
            'checkbox'
        );
        expect(checkbox.classList).toContain('duc-checkbox--disabled-interactive');
        expect(checkbox.querySelector('input')?.disabled).toBe(false);
    });

    it('defaults to natively disabled', () => {
        TestBed.configureTestingModule({});
        @Component({
            imports: [Checkbox],
            template:
                '<durusu-checkbox disabled>X</durusu-checkbox><durusu-checkbox>Y</durusu-checkbox>'
        })
        class Defaults {}
        const defaults = TestBed.createComponent(Defaults);
        defaults.detectChanges();
        expect((defaults.nativeElement as HTMLElement).querySelector('input')?.disabled).toBe(true);
    });

    it('lets an input win over the config', () => {
        setup([provideCheckboxConfig({ disabledInteractive: true })]);
        // The host binds [disabledInteractive]="false" explicitly.
        host.disabled.set(true);
        apply();
        expect(input().disabled).toBe(true);
    });
});

describe('reactive forms', () => {
    let form: ComponentFixture<ReactiveHost>;
    const formInput = () =>
        present((form.nativeElement as HTMLElement).querySelector('input'), 'the input');
    const formHost = () =>
        present(
            (form.nativeElement as HTMLElement).querySelector('durusu-checkbox'),
            'the checkbox'
        );
    const instance = () =>
        form.debugElement.query(By.directive(Checkbox)).componentInstance as Checkbox;

    function setupForm(value: unknown = false): void {
        TestBed.configureTestingModule({});
        form = TestBed.createComponent(ReactiveHost);
        form.componentInstance.control.setValue(value);
        form.detectChanges();
    }

    it('shows the written value, and writes the clicked one', () => {
        setupForm(true);
        expect(formInput().checked).toBe(true);
        formInput().click();
        form.detectChanges();
        expect(form.componentInstance.control.value).toBe(false);
        form.componentInstance.control.setValue(true);
        form.detectChanges();
        expect(formInput().checked).toBe(true);
    });

    it('maps checked and unchecked to trueValue and falseValue', () => {
        setupForm('no');
        form.componentInstance.trueValue.set('yes');
        form.componentInstance.falseValue.set('no');
        form.detectChanges();
        expect(formInput().checked).toBe(false);
        formInput().click();
        form.detectChanges();
        expect(form.componentInstance.control.value).toBe('yes');
        formInput().click();
        form.detectChanges();
        expect(form.componentInstance.control.value).toBe('no');
    });

    it('follows a later change of trueValue', () => {
        setupForm('a');
        form.componentInstance.trueValue.set('a');
        form.detectChanges();
        expect(formInput().checked).toBe(true);
        form.componentInstance.trueValue.set('b');
        form.detectChanges();
        expect(formInput().checked).toBe(false);
    });

    it('follows trueValue from the clicked value too, not the last written one', () => {
        setupForm(false);
        form.componentInstance.trueValue.set('a');
        form.detectChanges();
        formInput().click();
        form.detectChanges();
        expect(form.componentInstance.control.value).toBe('a');
        form.componentInstance.trueValue.set('b');
        form.detectChanges();
        expect(formInput().checked).toBe(false);
    });

    // The written 'off' is stale once clicked; re-deriving from it would check the box.
    it('re-derives from the clicked value, not the stale written one', () => {
        setupForm('off');
        form.componentInstance.trueValue.set('a');
        form.componentInstance.falseValue.set('x');
        form.detectChanges();
        formInput().click();
        form.detectChanges();
        expect(form.componentInstance.control.value).toBe('a');
        form.componentInstance.trueValue.set('off');
        form.detectChanges();
        expect(formInput().checked).toBe(false);
    });

    it('updates the form on toggle()', () => {
        setupForm(false);
        instance().toggle();
        form.detectChanges();
        expect(form.componentInstance.control.value).toBe(true);
    });

    // The dash belongs to its binding; a form write must not clear it.
    it('keeps a bound dash through the first write and later ones', () => {
        TestBed.configureTestingModule({});
        form = TestBed.createComponent(ReactiveHost);
        form.componentInstance.some.set(true);
        form.detectChanges();
        expect(formInput().indeterminate).toBe(true);
        form.componentInstance.control.setValue(false);
        form.detectChanges();
        form.componentInstance.control.reset(true);
        form.detectChanges();
        expect(formInput().indeterminate).toBe(true);
        expect(formHost().classList).toContain('duc-checkbox--indeterminate');
    });

    it('emits nothing from the control as it loads', async () => {
        setupForm(true);
        await form.whenStable();
        form.componentInstance.required.set(false);
        form.detectChanges();
        // setupForm's own setValue is the one emission before the checkbox attaches.
        expect(form.componentInstance.emitted).toEqual(['value', 'status']);
    });

    it('re-validates on a trueValue change only while required', () => {
        setupForm(true);
        const emitted = form.componentInstance.emitted;
        emitted.length = 0;
        form.componentInstance.trueValue.set('x');
        form.detectChanges();
        expect(emitted).toEqual([]);
        form.componentInstance.required.set(true);
        form.detectChanges();
        emitted.length = 0;
        form.componentInstance.trueValue.set('y');
        form.detectChanges();
        expect(emitted).toEqual(['value', 'status']);
    });

    it('shows a written value at once, for a read straight after', () => {
        setupForm(false);
        form.componentInstance.control.setValue(true);
        instance().toggle();
        expect(form.componentInstance.control.value).toBe(false);
    });

    it('shows a written value even when it equals the last one', () => {
        setupForm(true);
        instance().checked.set(false);
        form.detectChanges();
        form.componentInstance.control.setValue(true);
        form.detectChanges();
        expect(formInput().checked).toBe(true);
    });

    it('disables with the control', () => {
        setupForm();
        form.componentInstance.control.disable();
        form.detectChanges();
        expect(formInput().disabled).toBe(true);
        expect(formHost().classList).toContain('duc-checkbox--disabled');
        form.componentInstance.control.enable();
        form.detectChanges();
        expect(formInput().disabled).toBe(false);
    });

    it('requires it checked: the value must be trueValue', () => {
        setupForm(false);
        const control = form.componentInstance.control;
        expect(control.valid).toBe(true);
        form.componentInstance.required.set(true);
        form.detectChanges();
        expect(control.errors).toEqual({ required: true });
        formInput().click();
        form.detectChanges();
        expect(control.valid).toBe(true);
        form.componentInstance.trueValue.set('yes');
        form.detectChanges();
        expect(control.errors).toEqual({ required: true });
        form.componentInstance.required.set(false);
        form.detectChanges();
        expect(control.valid).toBe(true);
    });

    // Angular's `RequiredValidator` also matches the host and treats false as a value.
    it('adds its required error alongside other validators', () => {
        setupForm(false);
        form.componentInstance.required.set(true);
        form.detectChanges();
        const control = form.componentInstance.control;
        control.addValidators(() => ({ other: true }));
        control.updateValueAndValidity();
        expect(control.errors).toEqual({ required: true, other: true });
    });

    it('marks the control touched after the input blurs', async () => {
        setupForm();
        const control = form.componentInstance.control;
        formInput().dispatchEvent(new Event('blur'));
        expect(control.touched).toBe(false);
        await flush();
        expect(control.touched).toBe(true);
    });
});

describe('template-driven forms', () => {
    it('binds both ways with ngModel', async () => {
        TestBed.configureTestingModule({});
        const model = TestBed.createComponent(NgModelHost);
        model.detectChanges();
        await model.whenStable();
        model.detectChanges();
        const modelInput = present(
            (model.nativeElement as HTMLElement).querySelector('input'),
            'the input'
        );
        expect(modelInput.checked).toBe(true);
        modelInput.click();
        model.detectChanges();
        expect(model.componentInstance.agreed).toBe(false);
    });
});

describe('without a form', () => {
    @Component({
        imports: [Checkbox],
        template: `<durusu-checkbox [trueValue]="trueValue()">Loose</durusu-checkbox>`
    })
    class Loose {
        readonly trueValue = signal<unknown>('a');
    }

    // Only a form's value is re-derived; a standalone box keeps its state.
    it('ignores a change of trueValue after a toggle', () => {
        TestBed.configureTestingModule({});
        const loose = TestBed.createComponent(Loose);
        loose.detectChanges();
        const checkbox = loose.debugElement.query(By.directive(Checkbox))
            .componentInstance as Checkbox;
        checkbox.toggle();
        loose.detectChanges();
        loose.componentInstance.trueValue.set('b');
        loose.detectChanges();
        expect(checkbox.checked()).toBe(true);
        expect((loose.nativeElement as HTMLElement).querySelector('input')?.checked).toBe(true);
    });
});

// Strict templates reject a bare `checked` on a model; without them `''` is passed, via `$any`.
describe('a native form', () => {
    @Component({
        imports: [Checkbox],
        template: `
            <form>
                <durusu-checkbox name="updates" value="yes" [(checked)]="updates"
                    >Updates</durusu-checkbox
                >
                <durusu-checkbox name="terms">Terms</durusu-checkbox>
            </form>
        `
    })
    class NativeForm {
        readonly updates = signal(true);
    }

    it('submits a checked box, and a reset leaves each input showing its box', () => {
        TestBed.configureTestingModule({});
        const created = TestBed.createComponent(NativeForm);
        created.detectChanges();
        const form = present(
            (created.nativeElement as HTMLElement).querySelector('form'),
            'the form'
        );
        const entries = () => [...new FormData(form).entries()];
        expect(entries()).toEqual([['updates', 'yes']]);

        // A reset puts each input back to its `checked` attribute, which follows the box.
        form.reset();
        expect(entries()).toEqual([['updates', 'yes']]);

        created.componentInstance.updates.set(false);
        created.detectChanges();
        form.reset();
        expect(entries()).toEqual([]);
    });
});

describe('checked and indeterminate given as an empty string', () => {
    it('are read as true, as a bare attribute is without strict templates', () => {
        @Component({
            imports: [Checkbox],
            template: `<durusu-checkbox [checked]="$any('')">A</durusu-checkbox
                ><durusu-checkbox [indeterminate]="$any('')">B</durusu-checkbox>`
        })
        class Static {}
        TestBed.configureTestingModule({});
        const staticFixture = TestBed.createComponent(Static);
        staticFixture.detectChanges();
        const [first, second] = [
            ...(staticFixture.nativeElement as HTMLElement).querySelectorAll('durusu-checkbox')
        ];
        expect(present(first, 'a').querySelector('input')?.checked).toBe(true);
        expect(present(first, 'a').classList).toContain('duc-checkbox--checked');
        expect(present(second, 'b').querySelector('input')?.indeterminate).toBe(true);
        expect(present(second, 'b').classList).toContain('duc-checkbox--indeterminate');
    });

    it('toggle() from it unchecks', () => {
        @Component({
            imports: [Checkbox],
            template: `<durusu-checkbox [checked]="$any('')">A</durusu-checkbox>`
        })
        class Static {}
        TestBed.configureTestingModule({});
        const staticFixture = TestBed.createComponent(Static);
        staticFixture.detectChanges();
        const instance = staticFixture.debugElement.query(By.directive(Checkbox))
            .componentInstance as Checkbox;
        instance.toggle();
        staticFixture.detectChanges();
        expect((staticFixture.nativeElement as HTMLElement).querySelector('input')?.checked).toBe(
            false
        );
    });
});

describe('a (change) listener setting checked back, inside a form', () => {
    @Component({
        imports: [Checkbox, ReactiveFormsModule],
        template: `<durusu-checkbox
            #s="durusuCheckbox"
            [formControl]="control"
            (change)="s.checked.set(false)"
            >Locked</durusu-checkbox
        >`
    })
    class VetoInForm {
        readonly control = new FormControl(false);
    }

    it('stays set back after the next render', () => {
        TestBed.configureTestingModule({});
        const vetoInFormFixture = TestBed.createComponent(VetoInForm);
        vetoInFormFixture.detectChanges();
        const inputElement = present(
            (vetoInFormFixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(
                'durusu-checkbox input'
            ),
            'control'
        );
        inputElement.click();
        vetoInFormFixture.detectChanges();
        vetoInFormFixture.detectChanges();
        expect(inputElement.checked).toBe(false);
        expect(
            present(
                (vetoInFormFixture.nativeElement as HTMLElement).querySelector('durusu-checkbox'),
                'host'
            ).classList
        ).not.toContain('duc-checkbox--checked');
    });
});

describe('toggleChange', () => {
    it('fires once per activation, before the box changes and before change', () => {
        setup();
        const order: string[] = [];
        component().toggleChange.subscribe(() =>
            order.push(`toggleChange:${String(host.checked())}`)
        );
        component().change.subscribe(event => order.push(`change:${String(event.checked)}`));
        click(input());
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
        click(input());
        click(label());
        expect(host.toggles).toEqual([false, false]);
        expect(host.changes).toEqual([]);
        expect(input().checked).toBe(false);
    });

    it('never fires for a click beside the box, where the host still hears (click)', () => {
        setup();
        host.clickAction.set('noop');
        apply();
        click(
            present(
                element().querySelector<HTMLElement>('.duc-checkbox__container'),
                'the container'
            )
        );
        expect(host.hostClicks).toBe(1);
        expect(host.toggles).toEqual([]);
    });

    // The browser doesn't pass on clicks from controls inside the label, so the owner isn't asked.
    it('never fires for a click on a link inside the label, which the host still hears', () => {
        setup();
        host.clickAction.set('noop');
        apply();
        const link = document.createElement('a');
        link.href = '#terms';
        link.addEventListener('click', event => event.preventDefault());
        label().append(link);

        click(link);

        expect(host.hostClicks).toBe(1);
        expect(host.toggles).toEqual([]);
        // The box itself still asks when clicked.
        click(input());
        expect(host.toggles).toEqual([false]);
    });

    it('never fires while disabled, natively or interactively, nor for toggle()', () => {
        setup();
        host.disabled.set(true);
        host.disabledInteractive.set(true);
        apply();
        click(input());
        click(label());
        component().toggle();
        apply();
        expect(host.toggles).toEqual([]);
    });

    it('noop: the owner decides on it, even rendering during it as under zone.js', () => {
        @Component({
            imports: [Checkbox],
            template: `<durusu-checkbox
                clickAction="noop"
                [checked]="on()"
                (toggleChange)="approve()"
                >Approved</durusu-checkbox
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
        const zoneLikeFixture = TestBed.createComponent(ZoneLike);
        zoneLikeFixture.autoDetectChanges();
        const box = present(
            (zoneLikeFixture.nativeElement as HTMLElement).querySelector('input'),
            'input'
        );
        box.click();
        zoneLikeFixture.detectChanges();
        expect(box.checked).toBe(true);
        box.click();
        zoneLikeFixture.detectChanges();
        expect(box.checked).toBe(false);
    });

    it('noop: an owner that declines leaves the box as it was', () => {
        @Component({
            imports: [Checkbox],
            template: `<durusu-checkbox
                clickAction="noop"
                [checked]="false"
                (toggleChange)="asked = asked + 1"
                >Locked</durusu-checkbox
            >`
        })
        class Declines {
            asked = 0;
        }
        TestBed.configureTestingModule({});
        const declinesFixture = TestBed.createComponent(Declines);
        declinesFixture.detectChanges();
        const box = present(
            (declinesFixture.nativeElement as HTMLElement).querySelector('input'),
            'input'
        );
        box.click();
        declinesFixture.detectChanges();
        expect([declinesFixture.componentInstance.asked, box.checked]).toEqual([1, false]);
    });
});

describe('ids, name and tab index', () => {
    // The generated ID's tail is the generator's business; what matters is that it's generated,
    // never "null", and that the input and label follow it.
    const generated = () => {
        const id = element().id;
        expect(id).toMatch(/^duc-checkbox-/);
        expect(id).not.toBe('null');
        expect(input().id).toBe(`${id}-input`);
        expect(label().htmlFor).toBe(input().id);
        return id;
    };

    it('falls back to a generated id when the bound id is null, empty or unset', () => {
        setup();
        expect(input().id).toBe('terms-input');

        host.id.set(null);
        apply();
        const fromNull = generated();

        host.id.set('');
        apply();
        expect(generated()).toBe(fromNull);

        host.id.set(undefined);
        apply();
        expect(generated()).toBe(fromNull);

        // And back again, so the fallback isn't sticky.
        host.id.set('terms');
        apply();
        expect(element().id).toBe('terms');
        expect(input().id).toBe('terms-input');
    });

    it('moves a static name to the input, leaving none on the host', () => {
        @Component({
            imports: [Checkbox],
            template: `<durusu-checkbox name="terms">Terms</durusu-checkbox>`
        })
        class StaticName {}
        TestBed.configureTestingModule({});
        const staticNameFixture = TestBed.createComponent(StaticName);
        staticNameFixture.detectChanges();
        const checkboxElement = present(
            (staticNameFixture.nativeElement as HTMLElement).querySelector('durusu-checkbox'),
            'checkbox'
        );
        expect(checkboxElement.hasAttribute('name')).toBe(false);
        expect(checkboxElement.querySelector('input')?.getAttribute('name')).toBe('terms');
    });

    it.each([
        ['null', null, 0],
        ['undefined', undefined, 0],
        ['a number', 4, 4],
        ['text', 'abc', 0],
        ['NaN', Number.NaN, 0]
    ])('reads a tab index of %s as %s', (_, given, expected) => {
        setup();
        host.tabIndex.set(given as number | null);
        apply();
        expect(component().tabIndex()).toBe(expected);
        expect(input().getAttribute('tabindex')).toBe(String(expected));
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const sassOptions = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./checkbox.scss'), {
            ...sassOptions,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('keeps the box beside the first line of a wrapped label, and breaks a long word', () => {
        expect(css).toMatch(/\.duc-checkbox__container \{[^}]*align-items: flex-start/);
        expect(css).toMatch(/\.duc-checkbox__label \{[^}]*overflow-wrap: break-word/);
        expect(css).toMatch(/\.duc-checkbox \{[^}]*max-width: 100%/);
        // Both are centred on one row: the target, a line or the box, whichever is tallest.
        expect(css).toMatch(/\.duc-checkbox__label \{[^}]*padding-block: calc\(\(max\([^;]*1lh/);
    });

    it('follows the spec: a 20px radius-sm box, an outline edge on surface, a primary fill', () => {
        for (const reference of [
            'var(--duc-checkbox-box-size, 20px)',
            'var(--duc-checkbox-border-width, 2px)',
            'var(--duc-checkbox-border-radius, var(--durusu-sys-radius-sm))',
            'var(--duc-checkbox-unchecked-border-color, var(--durusu-sys-outline))',
            'var(--duc-checkbox-unchecked-background-color, var(--durusu-sys-surface))',
            'var(--duc-checkbox-checked-background-color, var(--durusu-sys-primary))',
            'var(--duc-checkbox-mark-color, var(--durusu-sys-on-primary))',
            'var(--duc-checkbox-unchecked-overlay-color, var(--durusu-sys-primary))',
            'var(--duc-checkbox-checked-overlay-color, var(--durusu-sys-on-primary))',
            'var(--duc-checkbox-invalid-border-color, var(--durusu-sys-danger))',
            'var(--duc-checkbox-gap, 8px)',
            'var(--duc-checkbox-label-text-color, var(--durusu-sys-on-surface))',
            'var(--duc-checkbox-label-font, var(--durusu-sys-font-weight-normal) var(--durusu-sys-body-medium-font-size)/var(--durusu-sys-body-medium-line-height) var(--durusu-sys-font-family))',
            'var(--durusu-sys-opacity-hover)',
            'var(--durusu-sys-opacity-press)',
            'var(--duc-focus-ring-color, var(--durusu-sys-primary))',
            'var(--duc-checkbox-touch-target-size, 1.5rem)',
            'var(--duc-checkbox-coarse-touch-target-size, 2.75rem)',
            'var(--duc-checkbox-transition-duration, var(--durusu-sys-duration-150))',
            'var(--duc-checkbox-transition-easing, var(--durusu-sys-easing-move))',
            'var(--duc-checkbox-transition-duration, var(--durusu-sys-duration-150))',
            'var(--duc-checkbox-transition-easing, var(--durusu-sys-easing-move))'
        ]) {
            expect(css, reference).toContain(reference);
        }
    });

    it('takes its disabled colours from on-surface at the disabled opacities', () => {
        for (const [token, opacity] of [
            ['disabled-border-color', 'opacity-disabled-content'],
            ['disabled-background-color', 'opacity-disabled-container'],
            ['disabled-mark-color', 'opacity-disabled-content'],
            ['label-disabled-text-color', 'opacity-disabled-content']
        ] as const) {
            const start = css.indexOf(`var(--duc-checkbox-${token}, color-mix(`);
            expect(start, token).toBeGreaterThan(-1);
            const reference = css.slice(start, css.indexOf(';', start));
            expect(reference, token).toContain('var(--durusu-sys-on-surface)');
            expect(reference, token).toContain(`var(--durusu-sys-${opacity})`);
        }
    });

    it('uses only system tokens that exist', () => {
        // Compiling proves the system tokens exist; this guards against names that never existed.
        expect(css).not.toMatch(
            /--durusu-sys-(text|fill-|border|overlay-|disabled-text-opacity|text-on)/
        );
    });

    it('draws keyboard focus as the ring alone, with no overlay', () => {
        const focus = css.slice(
            css.indexOf('.duc-checkbox__input:focus-visible) .duc-checkbox__visual')
        );
        expect(focus.slice(0, focus.indexOf('}'))).toContain('outline:');
        expect(css).not.toMatch(/focus-visible\)[^{]*::before\s*\{\s*opacity/);
        expect(css).not.toContain('focus-overlay-opacity');
    });

    it('widens the target on a touch screen, by the hit area only', () => {
        const coarse = css.indexOf('@media (pointer: coarse)');
        expect(coarse).toBeGreaterThan(-1);
        expect(css.slice(coarse, css.indexOf('}', coarse))).toContain(
            'width: max(var(--duc-checkbox-coarse-touch-target-size'
        );
    });

    it('draws the glyphs as strokes on a 16-unit grid, as wide as the edge', () => {
        const marks = css.slice(css.indexOf('.duc-checkbox__marks {'));
        const rule = marks.slice(0, marks.indexOf('}'));
        expect(rule).toContain('stroke-width: 2;');
        expect(rule).toContain('stroke-linecap: round;');
    });

    it('takes overrides as its hooks, and fails the build on an unknown token', () => {
        const themed = (body: string) =>
            compileString(`@use 'index' as durusu;\n${body}`, sassOptions).css;
        expect(
            themed(`.x { @include durusu.checkbox-overrides((checked-background-color: red)); }`)
        ).toContain('--duc-checkbox-checked-background-color: red');
        for (const token of [
            'container-color',
            'focus-overlay-opacity',
            'label-invalid-text-color'
        ]) {
            expect(
                () => themed(`.x { @include durusu.checkbox-overrides((${token}: red)); }`),
                token
            ).toThrow(/is not one of the component's tokens/);
        }
    });
});

describe('PseudoCheckbox', () => {
    @Component({
        imports: [PseudoCheckbox],
        template: `<durusu-pseudo-checkbox [state]="state()" [disabled]="disabled()" />`
    })
    class PseudoHost {
        readonly state = signal<PseudoCheckboxState>('unchecked');
        readonly disabled = signal(false);
    }

    function pseudo(): { host: PseudoHost; box: HTMLElement; apply: () => void } {
        TestBed.configureTestingModule({});
        const created = TestBed.createComponent(PseudoHost);
        created.detectChanges();
        const box = present(
            (created.nativeElement as HTMLElement).querySelector<HTMLElement>(
                'durusu-pseudo-checkbox'
            ),
            'the pseudo checkbox'
        );
        return { host: created.componentInstance, box, apply: () => created.detectChanges() };
    }

    it('wears the checkbox’s classes and marks, with no control in it', () => {
        const { box } = pseudo();
        expect(box.classList).toContain('duc-checkbox');
        expect(box.classList).toContain('duc-pseudo-checkbox');
        expect(box.querySelector('.duc-checkbox__visual .duc-checkbox__check')).not.toBeNull();
        expect(box.querySelector('.duc-checkbox__visual .duc-checkbox__dash')).not.toBeNull();
        expect(box.querySelector('input, button, [tabindex]')).toBeNull();
        expect(box.getAttribute('aria-hidden')).toBe('true');
    });

    it('shows its state and its disabled look by the checkbox’s modifiers', () => {
        const { host, box, apply } = pseudo();
        const states = () =>
            ['checked', 'indeterminate', 'disabled'].filter(state =>
                box.classList.contains(`duc-checkbox--${state}`)
            );
        expect(states()).toEqual([]);
        host.state.set('checked');
        apply();
        expect(states()).toEqual(['checked']);
        host.state.set('indeterminate');
        host.disabled.set(true);
        apply();
        expect(states()).toEqual(['indeterminate', 'disabled']);
    });
});

describe('CheckboxModule', () => {
    it('brings the checkbox and the pseudo checkbox', () => {
        @Component({
            imports: [CheckboxModule],
            template: `<durusu-checkbox>Module</durusu-checkbox><durusu-pseudo-checkbox />`
        })
        class ModuleHost {}
        TestBed.configureTestingModule({});
        const created = TestBed.createComponent(ModuleHost);
        created.detectChanges();
        expect(
            (created.nativeElement as HTMLElement).querySelector('durusu-checkbox input')
        ).not.toBeNull();
        expect(
            (created.nativeElement as HTMLElement).querySelector('.duc-pseudo-checkbox')
        ).not.toBeNull();
    });
});

describe('the drawing', () => {
    it('is the same in the checkbox and the pseudo checkbox', () => {
        @Component({
            imports: [Checkbox, PseudoCheckbox],
            template: `<durusu-checkbox>Real</durusu-checkbox><durusu-pseudo-checkbox />`
        })
        class BothHost {}
        TestBed.configureTestingModule({});
        const created = TestBed.createComponent(BothHost);
        created.detectChanges();
        const root = created.nativeElement as HTMLElement;
        const drawing = (selector: string) =>
            present(root.querySelector(`${selector} svg`), selector).outerHTML.replace(
                /\s*_ng[a-z]+-[a-z0-9-]+=""/g,
                ''
            );
        expect(drawing('durusu-checkbox')).toBe(drawing('durusu-pseudo-checkbox'));
    });

    it('draws a check from its short arm, and a dash, on the 16-unit grid', () => {
        setup();
        const svg = present(element().querySelector('svg'), 'the drawing');
        expect(svg.getAttribute('viewBox')).toBe('0 0 16 16');
        const check = present(svg.querySelector('.duc-checkbox__check'), 'the check');
        expect(check.getAttribute('pathLength')).toBe('1');
        expect(check.getAttribute('d')).toBe('M12.5 5 6.5 11 3.5 8');
        expect(svg.querySelector('.duc-checkbox__dash')?.getAttribute('d')).toBe('M4 8h8');
    });
});

describe('the name check', () => {
    @Component({
        imports: [Checkbox],
        template: `
            <durusu-checkbox>Named by its label</durusu-checkbox>
            <durusu-checkbox aria-label="Named by aria-label" />
            <durusu-checkbox [aria-labelledby]="'heading'" />
        `
    })
    class NamedHost {}

    @Component({ imports: [Checkbox], template: `<durusu-checkbox />` })
    class UnnamedHost {}

    const render = (type: typeof NamedHost | typeof UnnamedHost) => {
        TestBed.configureTestingModule({});
        const created = TestBed.createComponent(type);
        created.detectChanges();
        TestBed.tick();
    };

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('stays quiet for a box with a label, an aria-label or aria-labelledby', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        render(NamedHost);
        expect(warn).not.toHaveBeenCalled();
    });

    it('warns in dev mode about a box with no name at all', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        render(UnnamedHost);
        expect(warn).toHaveBeenCalledWith(unnamedCheckboxWarning());
    });
});
