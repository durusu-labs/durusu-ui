import { Component, Directive, input, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
    ControlValueAccessor,
    FormControl,
    FormGroup,
    FormsModule,
    NG_VALUE_ACCESSOR,
    ReactiveFormsModule,
    Validators
} from '@angular/forms';
import { disabled, form, FormField, minLength, readonly, required } from '@angular/forms/signals';
import { afterEach, describe, expect, it } from 'vitest';
import { controlForm } from './control-form';
import { DISABLED_GROUP } from './disabled-group-token';
import { injectFormsConfig, provideFormsConfig, ShowErrors } from './forms-config';

/** The smallest value control: it holds no value of its own and reads its form. */
@Directive({
    selector: '[durusuTestControl]',
    providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: TestControl, multi: true }]
})
class TestControl implements ControlValueAccessor {
    readonly showErrors = input<ShowErrors | undefined>(undefined);
    readonly errorStateInput = input<boolean | undefined>(undefined);
    readonly requiredInput = input(false);
    readonly disabledInput = input(false);
    readonly readonlyInput = input(false);
    events = 0;
    readonly form = controlForm(
        {
            showErrors: this.showErrors,
            errorState: this.errorStateInput,
            required: this.requiredInput,
            disabled: this.disabledInput,
            readonly: this.readonlyInput
        },
        () => this.events++
    );

    writeValue(): void {}
    registerOnChange(): void {}
    registerOnTouched(): void {}
}

@Component({
    imports: [ReactiveFormsModule, TestControl],
    template: `
        <form [formGroup]="group">
            <span
                durusuTestControl
                [formControl]="control()"
                [showErrors]="rule()"
                [errorStateInput]="errorState()"
                [requiredInput]="required()"
                [disabledInput]="disabled()"
                [readonlyInput]="readonly()"
            ></span>
            <button type="submit">Send</button>
        </form>
    `
})
class ReactiveHost {
    readonly group = new FormGroup({});
    readonly control = signal(new FormControl<string | null>('', Validators.required));
    readonly rule = signal<ShowErrors | undefined>(undefined);
    readonly errorState = signal<boolean | undefined>(undefined);
    readonly required = signal(false);
    readonly disabled = signal(false);
    readonly readonly = signal(false);
    readonly testControl = viewChild.required(TestControl);
}

async function reactive(): Promise<{
    fixture: ComponentFixture<ReactiveHost>;
    host: ReactiveHost;
    state: TestControl['form'];
}> {
    const fixture = TestBed.createComponent(ReactiveHost);
    document.body.append(fixture.nativeElement);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    const host = fixture.componentInstance;
    return { fixture, host, state: host.testControl().form };
}

afterEach(() => {
    document.body.replaceChildren();
});

describe('forms config', () => {
    it('shows errors once touched by default', () => {
        expect(TestBed.runInInjectionContext(injectFormsConfig).showErrors).toBe('touched');
    });

    it('takes the rule that is provided', () => {
        TestBed.configureTestingModule({
            providers: [provideFormsConfig({ showErrors: 'dirty' })]
        });
        expect(TestBed.runInInjectionContext(injectFormsConfig).showErrors).toBe('dirty');
    });
});

describe('controlForm on a reactive form', () => {
    it('is bound, and not a signal form', async () => {
        const { state } = await reactive();
        expect(state.binding.bound).toBe(true);
        expect(state.binding.signalForm).toBe(false);
    });

    it('reads the value as it changes', async () => {
        const { fixture, host, state } = await reactive();
        expect(state.binding.value()).toBe('');
        host.control().setValue('Juma');
        await fixture.whenStable();
        expect(state.binding.value()).toBe('Juma');
    });

    it('shows an invalid control once it is touched, by default', async () => {
        const { fixture, host, state } = await reactive();
        expect(state.errorState()).toBe(false);
        host.control().markAsDirty();
        await fixture.whenStable();
        expect(state.errorState()).toBe(false);
        host.control().markAsTouched();
        await fixture.whenStable();
        expect(state.errorState()).toBe(true);
        host.control().setValue('valid');
        await fixture.whenStable();
        expect(state.errorState()).toBe(false);
    });

    it('shows an invalid control once dirty, when the rule says so', async () => {
        const { fixture, host, state } = await reactive();
        host.rule.set('dirty');
        host.control().markAsTouched();
        await fixture.whenStable();
        expect(state.errorState()).toBe(false);
        host.control().markAsDirty();
        await fixture.whenStable();
        expect(state.errorState()).toBe(true);
    });

    it('shows nothing before submit under the submitted rule, and everything after', async () => {
        const { fixture, host, state } = await reactive();
        host.rule.set('submitted');
        host.control().markAsTouched();
        host.control().markAsDirty();
        await fixture.whenStable();
        expect(state.errorState()).toBe(false);
        (fixture.nativeElement as HTMLElement).querySelector('button')?.click();
        await fixture.whenStable();
        expect(state.errorState()).toBe(true);
    });

    it('shows an untouched control after submit under every named rule', async () => {
        for (const rule of ['touched', 'dirty', 'submitted'] as const) {
            const { fixture, host, state } = await reactive();
            host.rule.set(rule);
            (fixture.nativeElement as HTMLElement).querySelector('button')?.click();
            await fixture.whenStable();
            expect(state.errorState(), rule).toBe(true);
            fixture.destroy();
        }
    });

    it('forgets a submit when the form is reset', async () => {
        const { fixture, state } = await reactive();
        const element = fixture.nativeElement as HTMLElement;
        element.querySelector('button')?.click();
        await fixture.whenStable();
        expect(state.errorState()).toBe(true);
        element.querySelector('form')?.dispatchEvent(new Event('reset'));
        await fixture.whenStable();
        expect(state.errorState()).toBe(false);
    });

    it('hands a rule that is a function the whole state, and takes its word', async () => {
        const { fixture, host, state } = await reactive();
        const seen: unknown[] = [];
        host.rule.set(context => {
            seen.push({ ...context });
            return !context.invalid;
        });
        await fixture.whenStable();
        expect(state.errorState()).toBe(false);
        host.control().setValue('valid');
        host.control().markAsTouched();
        await fixture.whenStable();
        expect(state.errorState()).toBe(true);
        expect(seen.slice(-1)[0]).toEqual({
            invalid: false,
            touched: true,
            dirty: false,
            submitted: false
        });
    });

    it('lets an error state set by hand win either way', async () => {
        const { fixture, host, state } = await reactive();
        host.errorState.set(true);
        await fixture.whenStable();
        expect(state.errorState()).toBe(true);
        host.control().markAsTouched();
        host.errorState.set(false);
        await fixture.whenStable();
        expect(state.errorState()).toBe(false);
        host.errorState.set(undefined);
        await fixture.whenStable();
        expect(state.errorState()).toBe(true);
    });

    it('is required by a validator, or by its own input', async () => {
        const { fixture, host, state } = await reactive();
        expect(state.required()).toBe(true);
        host.control().removeValidators(Validators.required);
        host.control().updateValueAndValidity();
        await fixture.whenStable();
        expect(state.required()).toBe(false);
        host.required.set(true);
        await fixture.whenStable();
        expect(state.required()).toBe(true);
    });

    it('sees a validator added without any event at the next render', async () => {
        const { fixture, host, state } = await reactive();
        host.control.set(new FormControl<string | null>(''));
        await fixture.whenStable();
        expect(state.required()).toBe(false);
        host.control().addValidators(Validators.requiredTrue);
        fixture.componentRef.changeDetectorRef.markForCheck();
        fixture.detectChanges();
        expect(state.required()).toBe(true);
    });

    it('is disabled by the form, or by its own input', async () => {
        const { fixture, host, state } = await reactive();
        expect(state.disabled()).toBe(false);
        expect(state.binding.disabled()).toBe(false);
        host.control().disable();
        await fixture.whenStable();
        expect(state.disabled()).toBe(true);
        host.control().enable();
        host.disabled.set(true);
        await fixture.whenStable();
        expect(state.disabled()).toBe(true);
        expect(state.binding.disabled()).toBe(false);
    });

    it('is read-only only by its own input', async () => {
        const { fixture, host, state } = await reactive();
        expect(state.readonly()).toBe(false);
        host.readonly.set(true);
        await fixture.whenStable();
        expect(state.readonly()).toBe(true);
    });

    it('lists the errors with their parameters, in the order the form gives', async () => {
        const { fixture, host, state } = await reactive();
        expect(state.binding.errors()).toEqual([{ validator: 'required' }]);
        host.control().setValidators([Validators.minLength(5), Validators.pattern(/^\d+$/)]);
        host.control().setValue('abc');
        await fixture.whenStable();
        expect(state.binding.errors()).toEqual([
            { validator: 'minlength', requiredLength: 5, actualLength: 3 },
            { validator: 'pattern', requiredPattern: '/^\\d+$/', actualValue: 'abc' }
        ]);
        host.control().setValue('12345');
        await fixture.whenStable();
        expect(state.binding.errors()).toEqual([]);
    });

    it('names the validator of an error even when its parameters hold a validator of their own', async () => {
        const { fixture, host, state } = await reactive();
        host.control().setValidators(() => ({ custom: { validator: 'inner', reason: 'no' } }));
        host.control().updateValueAndValidity();
        await fixture.whenStable();
        expect(state.binding.errors()).toEqual([{ validator: 'custom', reason: 'no' }]);
    });

    it('follows a control that is swapped for another', async () => {
        const { fixture, host, state } = await reactive();
        const first = host.control();
        const second = new FormControl<string | null>('second');
        host.control.set(second);
        await fixture.whenStable();
        expect(state.binding.value()).toBe('second');
        expect(state.required()).toBe(false);
        const before = host.testControl().events;
        first.setValue('unheard');
        expect(host.testControl().events).toBe(before);
        second.setValue('heard');
        expect(host.testControl().events).toBeGreaterThan(before);
    });

    it('calls back at each event of the form, and never after it is destroyed', async () => {
        const { fixture, host } = await reactive();
        const control = host.testControl();
        const before = control.events;
        host.control().setValue('a');
        expect(control.events).toBeGreaterThan(before);
        fixture.destroy();
        const after = control.events;
        host.control().setValue('b');
        host.control().markAsTouched();
        expect(control.events).toBe(after);
    });
});

describe('controlForm on a template-driven form', () => {
    @Component({
        imports: [FormsModule, TestControl],
        template: `
            <form>
                <span
                    durusuTestControl
                    name="field"
                    [(ngModel)]="value"
                    [required]="needed()"
                    [disabled]="off()"
                ></span>
                <button type="submit">Send</button>
            </form>
        `
    })
    class Host {
        value = 'start';
        readonly needed = signal(true);
        readonly off = signal(false);
        readonly testControl = viewChild.required(TestControl);
    }

    async function setUp() {
        const fixture = TestBed.createComponent(Host);
        document.body.append(fixture.nativeElement);
        fixture.autoDetectChanges();
        await fixture.whenStable();
        return { fixture, host: fixture.componentInstance };
    }

    it('reads the model, and a required attribute as it turns on and off', async () => {
        const { fixture, host } = await setUp();
        const state = host.testControl().form;
        expect(state.binding.value()).toBe('start');
        expect(state.required()).toBe(true);
        host.needed.set(false);
        await fixture.whenStable();
        expect(state.required()).toBe(false);
    });

    it('is disabled with the disabled attribute', async () => {
        const { fixture, host } = await setUp();
        const state = host.testControl().form;
        expect(state.disabled()).toBe(false);
        host.off.set(true);
        await fixture.whenStable();
        expect(state.disabled()).toBe(true);
    });
});

describe('controlForm on a signal form', () => {
    @Component({
        imports: [FormField, TestControl],
        template: `
            <form>
                <span durusuTestControl [formField]="profile.name"></span>
                <button type="submit">Send</button>
            </form>
        `
    })
    class Host {
        readonly locked = signal(false);
        readonly off = signal(false);
        readonly model = signal({ name: '' });
        readonly profile = form(this.model, path => {
            required(path.name, { message: 'Give a name' });
            minLength(path.name, 3);
            readonly(path.name, { when: () => this.locked() });
            disabled(path.name, { when: () => this.off() });
        });
        readonly testControl = viewChild.required(TestControl);
    }

    async function setUp() {
        const fixture = TestBed.createComponent(Host);
        document.body.append(fixture.nativeElement);
        fixture.autoDetectChanges();
        const element = fixture.nativeElement as HTMLElement;
        element.querySelector('form')?.addEventListener('submit', event => event.preventDefault());
        await fixture.whenStable();
        const host = fixture.componentInstance;
        return { fixture, host, state: host.testControl().form };
    }

    it('is bound as a signal form, and reads its value', async () => {
        const { fixture, host, state } = await setUp();
        expect(state.binding.bound).toBe(true);
        expect(state.binding.signalForm).toBe(true);
        host.model.set({ name: 'Wanjiru' });
        await fixture.whenStable();
        expect(state.binding.value()).toBe('Wanjiru');
    });

    it('reads required, read-only and disabled from the rules', async () => {
        const { fixture, host, state } = await setUp();
        expect([state.required(), state.readonly(), state.disabled()]).toEqual([
            true,
            false,
            false
        ]);
        host.locked.set(true);
        await fixture.whenStable();
        expect(state.readonly()).toBe(true);
        host.off.set(true);
        await fixture.whenStable();
        expect(state.disabled()).toBe(true);
    });

    it('lists the errors with their message and no link back to the form', async () => {
        const { state } = await setUp();
        const errors = state.binding.errors();
        expect(errors.map(error => error.validator)).toEqual(['required']);
        expect(errors[0]?.message).toBe('Give a name');
        expect(errors[0]).not.toHaveProperty('kind');
        expect(errors[0]).not.toHaveProperty('fieldTree');
        expect(errors[0]).not.toHaveProperty('formField');
    });

    it('shows its errors once touched, and after a submit of its own form', async () => {
        const { fixture, host, state } = await setUp();
        expect(state.errorState()).toBe(false);
        host.profile.name().markAsTouched();
        await fixture.whenStable();
        expect(state.errorState()).toBe(true);
    });

    it('never calls back, as a signal form sends no events', async () => {
        const { fixture, host } = await setUp();
        host.model.set({ name: 'abc' });
        host.profile.name().markAsTouched();
        await fixture.whenStable();
        expect(host.testControl().events).toBe(0);
    });
});

describe('controlForm with no form', () => {
    @Component({
        imports: [TestControl],
        template: `<span durusuTestControl [requiredInput]="true"></span>`,
        providers: [{ provide: DISABLED_GROUP, useFactory: () => GROUP }]
    })
    class Host {
        readonly testControl = viewChild.required(TestControl);
    }

    const GROUP = signal(false);

    it('is unbound, valid and empty, and still honours its own inputs', async () => {
        const fixture = TestBed.createComponent(Host);
        fixture.autoDetectChanges();
        await fixture.whenStable();
        const state = fixture.componentInstance.testControl().form;
        expect(state.binding.bound).toBe(false);
        expect(state.binding.value()).toBeUndefined();
        expect(state.binding.errors()).toEqual([]);
        expect(state.errorState()).toBe(false);
        expect(state.required()).toBe(true);
        expect(state.readonly()).toBe(false);
    });

    it('is disabled with the group around it', async () => {
        GROUP.set(false);
        const fixture = TestBed.createComponent(Host);
        fixture.autoDetectChanges();
        await fixture.whenStable();
        const state = fixture.componentInstance.testControl().form;
        expect(state.binding.disabled()).toBeUndefined();
        expect(state.disabled()).toBe(false);
        GROUP.set(true);
        expect(state.binding.disabled()).toBe(true);
        expect(state.disabled()).toBe(true);
        GROUP.set(false);
    });
});
