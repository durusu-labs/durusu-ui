import { ApplicationRef, Component, inject, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormsModule, NgModel, ReactiveFormsModule } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { UniqueSelectionDispatcher } from '@durusu/base/collections';
import { RadioButton, RadioGroup } from './radio';
import { provideRadioConfig } from './radio-config';
import { RadioModule } from './radio-module';
import {
    duplicateRadioValueWarning,
    sharedRadioNameWarning,
    unnamedRadioButtonWarning,
    unnamedRadioGroupWarning,
    valuelessRadioButtonWarning
} from './radio-errors';
import { RadioChange, RadioLabelPosition } from './radio-types';

// Every value, keyed by its type, so a new value must be added here.
const RADIO_LABEL_POSITIONS = Object.keys({
    before: 0,
    after: 0
} satisfies Record<RadioLabelPosition, 0>) as RadioLabelPosition[];

afterEach(() => TestBed.resetTestingModule());

/** Returns `value`, or fails the test naming what was missing. */
function present<T>(value: T | null | undefined, what: string): T {
    if (value === null || value === undefined) throw new Error(`Expected ${what}, found none.`);
    return value;
}

@Component({
    selector: 'durusu-group-host',
    imports: [RadioGroup, RadioButton],
    template: `
        <durusu-radio-group
            aria-label="Size"
            [name]="name()"
            [(value)]="value"
            [disabled]="disabled()"
            [required]="required()"
            [disabledInteractive]="disabledInteractive()"
            [labelPosition]="labelPosition()"
            [errorState]="errorState()"
            (selectionChange)="groupChanges.push($event)"
        >
            @for (size of sizes(); track size) {
                <durusu-radio-button
                    [value]="size"
                    [disabled]="size === disabledSize()"
                    (change)="buttonChanges.push($event)"
                    (click)="hostClicks = hostClicks + 1"
                >
                    {{ size }}
                </durusu-radio-button>
            }
        </durusu-radio-group>
    `
})
class GroupHost {
    readonly name = signal('size');
    readonly value = signal<unknown>(null);
    readonly sizes = signal(['s', 'm', 'l']);
    readonly disabled = signal(false);
    readonly disabledSize = signal<string | null>(null);
    readonly required = signal(false);
    readonly disabledInteractive = signal(false);
    readonly labelPosition = signal<RadioLabelPosition>('after');
    readonly errorState = signal(false);
    readonly groupChanges: RadioChange[] = [];
    readonly buttonChanges: RadioChange[] = [];
    hostClicks = 0;
}

let fixture: ComponentFixture<GroupHost>;
let host: GroupHost;

function setup(providers: unknown[] = []): void {
    TestBed.configureTestingModule({ providers: providers as never[] });
    fixture = TestBed.createComponent(GroupHost);
    host = fixture.componentInstance;
    fixture.detectChanges();
}

const apply = () => fixture.detectChanges();
const root = () => fixture.nativeElement as HTMLElement;
const groupElement = () =>
    present(root().querySelector<HTMLElement>('durusu-radio-group'), 'the group');
const buttons = () => [...root().querySelectorAll<HTMLElement>('durusu-radio-button')];
const inputs = () => buttons().map(button => present(button.querySelector('input'), 'an input'));
const input = (index: number) => present(inputs()[index], `input ${String(index)}`);
const labels = () => buttons().map(button => present(button.querySelector('label'), 'a label'));
const group = () => fixture.debugElement.query(By.directive(RadioGroup)).injector.get(RadioGroup);
const instances = () =>
    fixture.debugElement
        .queryAll(By.directive(RadioButton))
        .map(debug => debug.componentInstance as RadioButton);
const modifiers = (index: number) =>
    [...present(buttons()[index], 'button').classList]
        .filter(name => name.startsWith('duc-radio--'))
        .sort();
const checkedStates = () => inputs().map(input => input.checked);
const click = (target: HTMLElement) => {
    target.click();
    apply();
};
const flush = () => new Promise<void>(resolve => queueMicrotask(resolve));

describe('the group', () => {
    it('is a radiogroup, named by its label, sharing one name across its inputs', () => {
        setup();
        expect(groupElement().getAttribute('role')).toBe('radiogroup');
        expect(groupElement().getAttribute('aria-label')).toBe('Size');
        expect(inputs().map(input => input.name)).toEqual(['size', 'size', 'size']);
        expect(inputs().map(input => input.type)).toEqual(['radio', 'radio', 'radio']);
    });

    it('generates a distinct name when none is bound', () => {
        @Component({
            imports: [RadioGroup, RadioButton],
            template: `
                <durusu-radio-group
                    ><durusu-radio-button value="a">A</durusu-radio-button></durusu-radio-group
                >
                <durusu-radio-group
                    ><durusu-radio-button value="b">B</durusu-radio-button></durusu-radio-group
                >
            `
        })
        class TwoGroups {}
        TestBed.configureTestingModule({});
        const componentFixture = TestBed.createComponent(TwoGroups);
        componentFixture.detectChanges();
        const names = [
            ...(componentFixture.nativeElement as HTMLElement).querySelectorAll('input')
        ].map(input => input.name);
        expect(names[0]).toMatch(/^duc-radio-group/);
        expect(names[0]).not.toBe(names[1]);
    });

    it('selects the button whose value is the group value, and none for a value no button has', () => {
        setup();
        expect(checkedStates()).toEqual([false, false, false]);
        host.value.set('m');
        apply();
        expect(checkedStates()).toEqual([false, true, false]);
        expect(group().selected()?.value()).toBe('m');
        host.value.set('xl');
        apply();
        expect(checkedStates()).toEqual([false, false, false]);
        expect(group().selected()).toBeNull();
    });

    it('selects a button added later whose value is already the group value', () => {
        setup();
        host.value.set('xl');
        apply();
        host.sizes.set(['s', 'm', 'l', 'xl']);
        apply();
        expect(checkedStates()).toEqual([false, false, false, true]);
    });

    it('marks the host disabled and invalid, and states required', () => {
        setup();
        expect(groupElement().className).toBe('duc-radio-group');
        expect(groupElement().hasAttribute('aria-disabled')).toBe(false);
        host.disabled.set(true);
        host.errorState.set(true);
        host.required.set(true);
        apply();
        expect(groupElement().classList).toContain('duc-radio-group--disabled');
        expect(groupElement().classList).toContain('duc-radio-group--invalid');
        expect(groupElement().getAttribute('aria-disabled')).toBe('true');
        expect(groupElement().getAttribute('aria-invalid')).toBe('true');
        expect(groupElement().getAttribute('aria-required')).toBe('true');
    });
});

describe('a click', () => {
    it('selects the button, updates the bound value, and emits once from the button and the group', () => {
        setup();
        click(input(1));
        expect(host.value()).toBe('m');
        expect(checkedStates()).toEqual([false, true, false]);
        expect(host.buttonChanges.map(change => change.value)).toEqual(['m']);
        expect(host.groupChanges.map(change => change.value)).toEqual(['m']);
        expect(host.groupChanges[0]?.source).toBe(instances()[1]);
        click(input(2));
        expect(host.value()).toBe('l');
        expect(checkedStates()).toEqual([false, false, true]);
    });

    it('a change event on the selected input, as from code, emits nothing', () => {
        setup();
        click(input(1));
        input(1).dispatchEvent(new Event('change', { bubbles: true }));
        apply();
        expect(host.groupChanges).toHaveLength(1);
        expect(checkedStates()).toEqual([false, true, false]);
    });

    it('on the selected button changes nothing and emits nothing', () => {
        setup();
        click(input(0));
        click(input(0));
        expect(host.groupChanges).toHaveLength(1);
        expect(host.buttonChanges).toHaveLength(1);
    });

    it('on the label selects, and the host hears it once', () => {
        setup();
        click(present(labels()[2], 'label'));
        expect(host.value()).toBe('l');
        expect(host.hostClicks).toBe(1);
        click(input(0));
        expect(host.hostClicks).toBe(2);
    });

    it('on a link in the label is heard as itself and selects nothing', async () => {
        setup();
        const link = document.createElement('a');
        link.href = '#size';
        link.addEventListener('click', event => event.preventDefault());
        present(labels()[0], 'label').append(link);
        click(link);
        expect(host.hostClicks).toBe(1);
        expect(host.value()).toBeNull();
        await new Promise(resolve => setTimeout(resolve));
        click(input(0));
        expect(host.hostClicks).toBe(2);
    });

    it('never lets the native change reach a (change) on the host twice', () => {
        @Component({
            imports: [RadioButton],
            template:
                '<durusu-radio-button value="a" (change)="events.push($event)">A</durusu-radio-button>'
        })
        class Native {
            readonly events: unknown[] = [];
        }
        TestBed.configureTestingModule({});
        const componentFixture = TestBed.createComponent(Native);
        componentFixture.detectChanges();
        present(
            (componentFixture.nativeElement as HTMLElement).querySelector('input'),
            'input'
        ).click();
        expect(componentFixture.componentInstance.events).toHaveLength(1);
        expect(componentFixture.componentInstance.events[0]).not.toBeInstanceOf(Event);
    });

    it('set back by a (change) listener leaves every input showing the group value', () => {
        @Component({
            imports: [RadioGroup, RadioButton],
            template: `
                <durusu-radio-group
                    #g="durusuRadioGroup"
                    [(value)]="value"
                    (selectionChange)="g.value.set('a')"
                >
                    <durusu-radio-button value="a">A</durusu-radio-button>
                    <durusu-radio-button value="b">B</durusu-radio-button>
                </durusu-radio-group>
            `
        })
        class Vetoing {
            readonly value = signal<unknown>('a');
        }
        TestBed.configureTestingModule({});
        const componentFixture = TestBed.createComponent(Vetoing);
        componentFixture.detectChanges();
        const [first, second] = [
            ...(componentFixture.nativeElement as HTMLElement).querySelectorAll('input')
        ];
        present(second, 'second').click();
        componentFixture.detectChanges();
        expect([present(first, 'first').checked, present(second, 'second').checked]).toEqual([
            true,
            false
        ]);
        expect(componentFixture.componentInstance.value()).toBe('a');
    });
});

describe('disabled', () => {
    it('a disabled group disables every input natively and drops them from the tab order', () => {
        setup();
        host.disabled.set(true);
        apply();
        expect(inputs().map(input => input.disabled)).toEqual([true, true, true]);
        expect(inputs().map(input => input.tabIndex)).toEqual([-1, -1, -1]);
        expect(modifiers(0)).toEqual(['duc-radio--disabled']);
    });

    it('a disabled button is skipped as the tab stop and cannot be selected', () => {
        setup();
        host.disabledSize.set('s');
        apply();
        expect(inputs().map(input => input.tabIndex)).toEqual([-1, 0, -1]);
        expect(input(0).disabled).toBe(true);
    });

    it('interactively: focusable and announced disabled, but a click changes nothing', () => {
        setup();
        host.value.set('m');
        host.disabled.set(true);
        host.disabledInteractive.set(true);
        apply();
        expect(inputs().map(input => input.disabled)).toEqual([false, false, false]);
        expect(input(0).getAttribute('aria-disabled')).toBe('true');
        expect(modifiers(0)).toEqual(['duc-radio--disabled', 'duc-radio--disabled-interactive']);
        expect(inputs().map(input => input.tabIndex)).toEqual([-1, 0, -1]);
        const inputEvents: Event[] = [];
        groupElement().addEventListener('input', event => inputEvents.push(event));
        click(input(0));
        expect(host.value()).toBe('m');
        expect(checkedStates()).toEqual([false, true, false]);
        expect(host.groupChanges).toEqual([]);
        expect(inputEvents).toEqual([]);
    });

    it('interactively: a change it cannot cancel, as from an arrow key, is undone on every input', () => {
        setup();
        host.value.set('m');
        host.disabled.set(true);
        host.disabledInteractive.set(true);
        apply();
        // As an arrow key does: the browser checks the next input and unchecks the selected one.
        input(2).checked = true;
        input(2).dispatchEvent(new Event('change', { bubbles: true }));
        apply();
        expect(checkedStates()).toEqual([false, true, false]);
        expect(host.value()).toBe('m');
        expect(host.groupChanges).toEqual([]);
    });

    it('marks disabled-interactive only while disabled', () => {
        setup();
        host.disabledInteractive.set(true);
        apply();
        expect(modifiers(0)).toEqual([]);
    });

    it("a button's own disabledInteractive wins over the group's and the config", () => {
        @Component({
            imports: [RadioGroup, RadioButton],
            template: `
                <durusu-radio-group disabled>
                    <durusu-radio-button value="a" [disabledInteractive]="false"
                        >A</durusu-radio-button
                    >
                    <durusu-radio-button value="b">B</durusu-radio-button>
                </durusu-radio-group>
            `
        })
        class Mixed {}
        TestBed.configureTestingModule({
            providers: [provideRadioConfig({ disabledInteractive: true })]
        });
        const componentFixture = TestBed.createComponent(Mixed);
        componentFixture.detectChanges();
        const [first, second] = [
            ...(componentFixture.nativeElement as HTMLElement).querySelectorAll('input')
        ];
        expect(present(first, 'first').disabled).toBe(true);
        expect(present(second, 'second').disabled).toBe(false);
        expect(present(second, 'second').getAttribute('aria-disabled')).toBe('true');
    });
});

describe('the tab stop', () => {
    it('is the selected button, else the first enabled one', () => {
        setup();
        expect(inputs().map(input => input.tabIndex)).toEqual([0, -1, -1]);
        host.value.set('l');
        apply();
        expect(inputs().map(input => input.tabIndex)).toEqual([-1, -1, 0]);
    });

    it('keeps a static tabindex on the button as its own', () => {
        @Component({
            imports: [RadioGroup, RadioButton],
            template:
                '<durusu-radio-group><durusu-radio-button value="a" tabindex="3">A</durusu-radio-button></durusu-radio-group>'
        })
        class Static {}
        TestBed.configureTestingModule({});
        const componentFixture = TestBed.createComponent(Static);
        componentFixture.detectChanges();
        const element = componentFixture.nativeElement as HTMLElement;
        expect(element.querySelector('input')?.tabIndex).toBe(3);
        expect(element.querySelector('durusu-radio-button')?.hasAttribute('tabindex')).toBe(false);
    });
});

describe('label position', () => {
    it('lists its values', () => {
        expect(RADIO_LABEL_POSITIONS).toEqual(['before', 'after']);
    });

    it("comes from the group, and a button's own wins", () => {
        @Component({
            imports: [RadioGroup, RadioButton],
            template: `
                <durusu-radio-group labelPosition="before">
                    <durusu-radio-button value="a">A</durusu-radio-button>
                    <durusu-radio-button value="b" labelPosition="after">B</durusu-radio-button>
                </durusu-radio-group>
            `
        })
        class Positions {}
        TestBed.configureTestingModule({});
        const componentFixture = TestBed.createComponent(Positions);
        componentFixture.detectChanges();
        const hosts = [
            ...(componentFixture.nativeElement as HTMLElement).querySelectorAll(
                'durusu-radio-button'
            )
        ];
        expect(
            hosts.map(buttonHost => buttonHost.classList.contains('duc-radio--label-before'))
        ).toEqual([true, false]);
    });
});

describe('invalid', () => {
    it('reaches every button and each input states it', () => {
        setup();
        expect(inputs().map(input => input.getAttribute('aria-invalid'))).toEqual([
            'false',
            'false',
            'false'
        ]);
        host.errorState.set(true);
        apply();
        expect(inputs().map(input => input.getAttribute('aria-invalid'))).toEqual([
            'true',
            'true',
            'true'
        ]);
        expect(modifiers(0)).toEqual(['duc-radio--invalid']);
    });

    it('marks each input required with the group', () => {
        setup();
        expect(input(0).required).toBe(false);
        host.required.set(true);
        apply();
        expect(inputs().map(input => input.required)).toEqual([true, true, true]);
    });
});

describe('ARIA on a button', () => {
    it('moves label, labelledby and describedby from the host to the input', () => {
        @Component({
            imports: [RadioGroup, RadioButton],
            template: `
                <durusu-radio-group>
                    <durusu-radio-button value="a" aria-label="Small" aria-describedby="hint" />
                    <durusu-radio-button value="b" [aria-labelledby]="'other'" />
                </durusu-radio-group>
            `
        })
        class Aria {}
        TestBed.configureTestingModule({});
        const componentFixture = TestBed.createComponent(Aria);
        componentFixture.detectChanges();
        const element = componentFixture.nativeElement as HTMLElement;
        const [first, second] = [...element.querySelectorAll('input')];
        expect(present(first, 'first').getAttribute('aria-label')).toBe('Small');
        expect(present(first, 'first').getAttribute('aria-describedby')).toBe('hint');
        expect(present(second, 'second').getAttribute('aria-labelledby')).toBe('other');
        for (const buttonHost of element.querySelectorAll('durusu-radio-button')) {
            expect(buttonHost.hasAttribute('aria-label')).toBe(false);
            expect(buttonHost.hasAttribute('aria-describedby')).toBe(false);
        }
        // No label: it takes no space.
        expect(element.querySelector('label')?.textContent?.trim()).toBe('');
    });

    it('derives the input id from the host id and links the label to it', () => {
        setup();
        const first = present(buttons()[0], 'button');
        expect(input(0).id).toBe(`${first.id}-input`);
        expect(present(labels()[0], 'label').htmlFor).toBe(input(0).id);
        expect(first.id).toMatch(/^duc-radio/);
    });

    it('writes the native value attribute for strings and numbers only', () => {
        @Component({
            imports: [RadioGroup, RadioButton],
            template: `
                <durusu-radio-group>
                    <durusu-radio-button value="a" />
                    <durusu-radio-button [value]="2" />
                    <durusu-radio-button [value]="{ id: 3 }" />
                </durusu-radio-group>
            `
        })
        class Values {}
        TestBed.configureTestingModule({});
        const componentFixture = TestBed.createComponent(Values);
        componentFixture.detectChanges();
        const values = [
            ...(componentFixture.nativeElement as HTMLElement).querySelectorAll('input')
        ].map(input => input.getAttribute('value'));
        expect(values).toEqual(['a', '2', null]);
    });
});

describe('the API', () => {
    it('focus() focuses the input', () => {
        setup();
        present(instances()[1], 'button').focus();
        expect(document.activeElement).toBe(input(1));
    });

    it('a programmatic value emits no change', () => {
        setup();
        group().value.set('s');
        apply();
        expect(checkedStates()).toEqual([true, false, false]);
        expect(host.groupChanges).toEqual([]);
        expect(host.buttonChanges).toEqual([]);
    });

    it('warns in dev mode when a button without a value is selected in a group', () => {
        @Component({
            imports: [RadioGroup, RadioButton],
            template:
                '<durusu-radio-group aria-label="Letters"><durusu-radio-button>A</durusu-radio-button><durusu-radio-button>B</durusu-radio-button></durusu-radio-group>'
        })
        class Valueless {}
        TestBed.configureTestingModule({});
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const componentFixture = TestBed.createComponent(Valueless);
        componentFixture.detectChanges();
        present(
            (componentFixture.nativeElement as HTMLElement).querySelector('input'),
            'input'
        ).click();
        expect(warn).toHaveBeenCalledOnce();
        expect(String(warn.mock.calls[0]?.[0])).toContain('no [value]');
        warn.mockRestore();
    });
});

describe('config', () => {
    it('sets interactive disabling app-wide, and the group input wins', () => {
        setup([provideRadioConfig({ disabledInteractive: true })]);
        // The host binds [disabledInteractive]="false" on the group.
        host.disabled.set(true);
        apply();
        expect(input(0).disabled).toBe(true);
        TestBed.resetTestingModule();
        @Component({
            imports: [RadioGroup, RadioButton],
            template:
                '<durusu-radio-group disabled><durusu-radio-button value="a">A</durusu-radio-button></durusu-radio-group>'
        })
        class Plain {}
        TestBed.configureTestingModule({
            providers: [provideRadioConfig({ disabledInteractive: true })]
        });
        const componentFixture = TestBed.createComponent(Plain);
        componentFixture.detectChanges();
        expect(
            (componentFixture.nativeElement as HTMLElement).querySelector('input')?.disabled
        ).toBe(false);
    });

    it('defaults to natively disabled', () => {
        @Component({
            imports: [RadioButton],
            template: '<durusu-radio-button disabled value="a">A</durusu-radio-button>'
        })
        class Defaults {}
        TestBed.configureTestingModule({});
        const componentFixture = TestBed.createComponent(Defaults);
        componentFixture.detectChanges();
        expect(
            (componentFixture.nativeElement as HTMLElement).querySelector('input')?.disabled
        ).toBe(true);
    });
});

describe('reactive forms', () => {
    @Component({
        imports: [RadioGroup, RadioButton, ReactiveFormsModule],
        template: `
            <durusu-radio-group [formControl]="control" [required]="required()">
                <durusu-radio-button value="card">Card</durusu-radio-button>
                <durusu-radio-button value="cash">Cash</durusu-radio-button>
            </durusu-radio-group>
        `
    })
    class Reactive {
        readonly control = new FormControl<string | null>(null);
        readonly required = signal(false);
    }

    let componentFixture: ComponentFixture<Reactive>;
    const inputElements = () => [
        ...(componentFixture.nativeElement as HTMLElement).querySelectorAll('input')
    ];
    const make = () => {
        TestBed.configureTestingModule({});
        componentFixture = TestBed.createComponent(Reactive);
        componentFixture.detectChanges();
    };

    it('shows a written value at once', () => {
        make();
        componentFixture.componentInstance.control.setValue('cash');
        componentFixture.detectChanges();
        expect(inputElements().map(input => input.checked)).toEqual([false, true]);
    });

    it('a click sets the control dirty with the value', () => {
        make();
        present(inputElements()[0], 'card').click();
        componentFixture.detectChanges();
        expect(componentFixture.componentInstance.control.value).toBe('card');
        expect(componentFixture.componentInstance.control.dirty).toBe(true);
    });

    it('is touched when an input loses focus', async () => {
        make();
        present(inputElements()[0], 'card').focus();
        present(inputElements()[0], 'card').blur();
        expect(componentFixture.componentInstance.control.touched).toBe(false);
        await flush();
        expect(componentFixture.componentInstance.control.touched).toBe(true);
    });

    it('a disabled control disables every input, and enabling restores them', () => {
        make();
        componentFixture.componentInstance.control.disable();
        componentFixture.detectChanges();
        expect(inputElements().map(input => input.disabled)).toEqual([true, true]);
        componentFixture.componentInstance.control.enable();
        componentFixture.detectChanges();
        expect(inputElements().map(input => input.disabled)).toEqual([false, false]);
    });

    it('required: invalid until a button is selected', () => {
        make();
        componentFixture.componentInstance.required.set(true);
        componentFixture.detectChanges();
        expect(componentFixture.componentInstance.control.hasError('required')).toBe(true);
        present(inputElements()[1], 'cash').click();
        componentFixture.detectChanges();
        expect(componentFixture.componentInstance.control.valid).toBe(true);
    });

    it('a programmatic setValue emits no extra valueChanges from the group', () => {
        make();
        const seen: unknown[] = [];
        componentFixture.componentInstance.control.valueChanges.subscribe(value =>
            seen.push(value)
        );
        componentFixture.componentInstance.control.setValue('cash');
        componentFixture.detectChanges();
        expect(seen).toEqual(['cash']);
    });
});

describe('template-driven forms', () => {
    @Component({
        imports: [RadioGroup, RadioButton, FormsModule],
        template: `
            <durusu-radio-group [(ngModel)]="pick" name="pick">
                <durusu-radio-button value="x">X</durusu-radio-button>
                <durusu-radio-button value="y">Y</durusu-radio-button>
            </durusu-radio-group>
        `
    })
    class Model {
        pick = 'y';
    }

    it('shows the model and writes it back', async () => {
        TestBed.configureTestingModule({});
        const componentFixture = TestBed.createComponent(Model);
        componentFixture.detectChanges();
        await componentFixture.whenStable();
        componentFixture.detectChanges();
        const inputElements = [
            ...(componentFixture.nativeElement as HTMLElement).querySelectorAll('input')
        ];
        expect(inputElements.map(input => input.checked)).toEqual([false, true]);
        present(inputElements[0], 'x').click();
        componentFixture.detectChanges();
        expect(componentFixture.componentInstance.pick).toBe('x');
    });
});

describe('standalone buttons', () => {
    @Component({
        imports: [RadioButton],
        template: `
            <durusu-radio-button
                name="ship"
                value="ground"
                [(checked)]="ground"
                (change)="changes.push($event)"
                >Ground</durusu-radio-button
            >
            <durusu-radio-button name="ship" value="air" [(checked)]="air">Air</durusu-radio-button>
            <durusu-radio-button name="other" value="x" [(checked)]="other"
                >Other</durusu-radio-button
            >
        `
    })
    class Standalone {
        readonly ground = signal(true);
        readonly air = signal(false);
        readonly other = signal(true);
        readonly changes: RadioChange[] = [];
    }

    let componentFixture: ComponentFixture<Standalone>;
    const inputElements = () => [
        ...(componentFixture.nativeElement as HTMLElement).querySelectorAll('input')
    ];
    const make = () => {
        TestBed.configureTestingModule({});
        componentFixture = TestBed.createComponent(Standalone);
        componentFixture.detectChanges();
    };

    it('reflects [checked], and a click unchecks the others of its name only', () => {
        make();
        expect(inputElements().map(input => input.checked)).toEqual([true, false, true]);
        present(inputElements()[1], 'air').click();
        componentFixture.detectChanges();
        expect(componentFixture.componentInstance.air()).toBe(true);
        expect(componentFixture.componentInstance.ground()).toBe(false);
        expect(componentFixture.componentInstance.other()).toBe(true);
        expect(inputElements().map(input => input.checked)).toEqual([false, true, true]);
    });

    it('unchecks the others of its name at once, before any rendering', () => {
        make();
        const [ground] = componentFixture.debugElement
            .queryAll(By.directive(RadioButton))
            .map(debug => debug.componentInstance as RadioButton);
        present(inputElements()[1], 'air').click();
        expect(present(ground, 'ground').checked()).toBe(false);
    });

    it('set back by a (change) listener shows the button unchecked', () => {
        @Component({
            imports: [RadioButton],
            template:
                '<durusu-radio-button #b="durusuRadioButton" name="solo" value="x" (change)="b.checked.set(false)">X</durusu-radio-button>'
        })
        class Veto {}
        TestBed.configureTestingModule({});
        const componentFixture = TestBed.createComponent(Veto);
        componentFixture.detectChanges();
        const box = present(
            (componentFixture.nativeElement as HTMLElement).querySelector('input'),
            'input'
        );
        box.click();
        componentFixture.detectChanges();
        expect(box.checked).toBe(false);
    });

    it('a binding that checks one unchecks the others of its name', () => {
        make();
        componentFixture.componentInstance.air.set(true);
        componentFixture.detectChanges();
        expect(componentFixture.componentInstance.ground()).toBe(false);
        expect(componentFixture.componentInstance.other()).toBe(true);
    });

    it('emits change only for the user', () => {
        make();
        componentFixture.componentInstance.ground.set(false);
        componentFixture.detectChanges();
        present(inputElements()[0], 'ground').click();
        componentFixture.detectChanges();
        expect(componentFixture.componentInstance.changes.map(change => change.value)).toEqual([
            'ground'
        ]);
    });

    it('stops listening once destroyed', () => {
        make();
        const ground = present(
            componentFixture.debugElement.queryAll(By.directive(RadioButton))[0]
                ?.componentInstance as RadioButton | undefined,
            'ground'
        );
        const dispatcher = TestBed.inject(UniqueSelectionDispatcher);
        componentFixture.destroy();
        dispatcher.notify('someone-else', 'ship');
        expect(ground.checked()).toBe(true);
    });
});

describe('a button checked from outside while another is selected', () => {
    @Component({
        imports: [RadioGroup, RadioButton],
        template: `
            <durusu-radio-group [(value)]="value">
                <durusu-radio-button value="a">A</durusu-radio-button>
                <durusu-radio-button value="b">B</durusu-radio-button>
            </durusu-radio-group>
        `
    })
    class Pair {
        readonly value = signal<unknown>('a');
    }

    // The group tells its own selection from one checked outside, even when that comes after.
    it('the later one wins, and the group takes its value', () => {
        TestBed.configureTestingModule({});
        const componentFixture = TestBed.createComponent(Pair);
        componentFixture.detectChanges();
        const radios = componentFixture.debugElement
            .queryAll(By.directive(RadioButton))
            .map(debug => debug.componentInstance as RadioButton);
        expect([radios[0]?.checked(), radios[1]?.checked()]).toEqual([true, false]);

        radios[1]?.checked.set(true);
        componentFixture.detectChanges();

        expect(componentFixture.componentInstance.value()).toBe('b');
        expect([radios[0]?.checked(), radios[1]?.checked()]).toEqual([false, true]);
        const inputElements = [
            ...(componentFixture.nativeElement as HTMLElement).querySelectorAll('input')
        ];
        expect(inputElements.map(input => input.checked)).toEqual([false, true]);
    });
});

describe('a name on a button inside a group', () => {
    it("loses to the group's, so the browser keeps one native group", () => {
        @Component({
            imports: [RadioGroup, RadioButton],
            template: `
                <durusu-radio-group name="theirs">
                    <durusu-radio-button name="mine" value="a">A</durusu-radio-button>
                    <durusu-radio-button value="b">B</durusu-radio-button>
                </durusu-radio-group>
            `
        })
        class Named {}
        TestBed.configureTestingModule({});
        const componentFixture = TestBed.createComponent(Named);
        componentFixture.detectChanges();
        const names = [
            ...(componentFixture.nativeElement as HTMLElement).querySelectorAll('input')
        ].map(input => input.name);
        expect(names).toEqual(['theirs', 'theirs']);
    });
});

describe('standalone buttons without a name', () => {
    @Component({
        imports: [RadioButton],
        template: `
            <durusu-radio-button value="a" [(checked)]="a">A</durusu-radio-button>
            <durusu-radio-button value="b" [(checked)]="b">B</durusu-radio-button>
        `
    })
    class Nameless {
        readonly a = signal(true);
        readonly b = signal(false);
    }

    // Unnamed buttons are no group.
    it('leave each other alone', () => {
        TestBed.configureTestingModule({});
        const componentFixture = TestBed.createComponent(Nameless);
        componentFixture.detectChanges();
        const inputElements = [
            ...(componentFixture.nativeElement as HTMLElement).querySelectorAll('input')
        ];

        present(inputElements[1], 'b').click();
        componentFixture.detectChanges();

        expect([
            componentFixture.componentInstance.a(),
            componentFixture.componentInstance.b()
        ]).toEqual([true, true]);
    });
});

describe("a standalone button sharing a group's name", () => {
    @Component({
        imports: [RadioGroup, RadioButton],
        template: `
            <durusu-radio-group name="shared" [(value)]="value">
                <durusu-radio-button value="a">A</durusu-radio-button>
                <durusu-radio-button value="b">B</durusu-radio-button>
            </durusu-radio-group>
            <durusu-radio-button name="shared" value="loose" [(checked)]="loose"
                >Loose</durusu-radio-button
            >
        `
    })
    class Shared {
        readonly value = signal<unknown>(null);
        readonly loose = signal(true);
    }

    // A group syncs only its own buttons, leaving a same-named button outside alone.
    it('is not unchecked by a selection inside the group', () => {
        TestBed.configureTestingModule({});
        const componentFixture = TestBed.createComponent(Shared);
        componentFixture.detectChanges();
        const inputElements = [
            ...(componentFixture.nativeElement as HTMLElement).querySelectorAll('input')
        ];

        present(inputElements[0], 'a').click();
        componentFixture.detectChanges();

        expect(componentFixture.componentInstance.value()).toBe('a');
        expect(componentFixture.componentInstance.loose()).toBe(true);
    });
});

describe('forms on one page', () => {
    @Component({
        imports: [RadioGroup, RadioButton],
        template: `
            <form>
                <durusu-radio-group name="plan" [(value)]="first">
                    <durusu-radio-button value="p">P</durusu-radio-button>
                    <durusu-radio-button value="q">Q</durusu-radio-button>
                </durusu-radio-group>
                <durusu-radio-button name="solo" value="s1" [(checked)]="s1"
                    >S1</durusu-radio-button
                >
            </form>
            <form>
                <durusu-radio-group name="plan" [(value)]="second">
                    <durusu-radio-button value="p">P</durusu-radio-button>
                    <durusu-radio-button value="q">Q</durusu-radio-button>
                </durusu-radio-group>
                <durusu-radio-button name="solo" value="s2" [(checked)]="s2"
                    >S2</durusu-radio-button
                >
            </form>
        `
    })
    class TwoForms {
        readonly first = signal<unknown>('p');
        readonly second = signal<unknown>('q');
        readonly s1 = signal(false);
        readonly s2 = signal(true);
    }

    it('keep same-named groups and buttons in different forms apart, as the browser does', () => {
        TestBed.configureTestingModule({});
        const componentFixture = TestBed.createComponent(TwoForms);
        componentFixture.detectChanges();
        const inputElements = [
            ...(componentFixture.nativeElement as HTMLElement).querySelectorAll('input')
        ];
        present(inputElements[1], 'q in form 1').click();
        present(inputElements[2], 's1').click();
        componentFixture.detectChanges();
        expect(componentFixture.componentInstance.first()).toBe('q');
        expect(componentFixture.componentInstance.second()).toBe('q');
        expect(componentFixture.componentInstance.s1()).toBe(true);
        expect(componentFixture.componentInstance.s2()).toBe(true);
        expect(inputElements.map(input => input.checked)).toEqual([
            false,
            true,
            true,
            false,
            true,
            true
        ]);
        const classes = [
            ...(componentFixture.nativeElement as HTMLElement).querySelectorAll(
                'durusu-radio-button'
            )
        ].map(buttonHost => buttonHost.classList.contains('duc-radio--checked'));
        expect(classes).toEqual([false, true, true, false, true, true]);
    });
});

describe('the order of events', () => {
    @Component({
        imports: [RadioGroup, RadioButton, ReactiveFormsModule],
        template: `
            <durusu-radio-group
                #g="durusuRadioGroup"
                [formControl]="control"
                (selectionChange)="seen.push('group ' + g.value())"
            >
                <durusu-radio-button
                    value="a"
                    (change)="seen.push('button ' + g.value() + ' ' + control.value)"
                    >A</durusu-radio-button
                >
            </durusu-radio-group>
        `
    })
    class Order {
        readonly control = new FormControl<string | null>(null);
        readonly seen: string[] = [];
    }

    it("a button's change and the group's both see the new value in the group and the form", () => {
        TestBed.configureTestingModule({});
        const componentFixture = TestBed.createComponent(Order);
        componentFixture.detectChanges();
        present(
            (componentFixture.nativeElement as HTMLElement).querySelector('input'),
            'a'
        ).click();
        expect(componentFixture.componentInstance.seen).toEqual(['button a a', 'group a']);
        expect(componentFixture.componentInstance.control.value).toBe('a');
    });
});

describe('duplicate values', () => {
    // Reconciling runs on every change, so each problem is reported once per group.
    it('warn once, however often the value moves, and again for a different clash', () => {
        @Component({
            imports: [RadioGroup, RadioButton],
            template: `
                <durusu-radio-group aria-label="Letters" [value]="value()">
                    <durusu-radio-button value="x">A</durusu-radio-button>
                    <durusu-radio-button value="x">B</durusu-radio-button>
                    <durusu-radio-button [value]="second()">C</durusu-radio-button>
                    <durusu-radio-button [value]="second()">D</durusu-radio-button>
                </durusu-radio-group>
            `
        })
        class Moving {
            readonly value = signal<unknown>('x');
            readonly second = signal<unknown>('y');
        }
        TestBed.configureTestingModule({});
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const componentFixture = TestBed.createComponent(Moving);
        componentFixture.detectChanges();
        expect(warn).toHaveBeenCalledOnce();

        for (const next of ['y', 'x', 'y']) {
            componentFixture.componentInstance.value.set(next);
            componentFixture.detectChanges();
        }

        // 'y' clashes on its own, so exactly one more.
        const messages = warn.mock.calls.map(call => String(call[0]));
        expect(messages).toHaveLength(2);
        expect(messages[0]).toContain('share the value "x"');
        expect(messages[1]).toContain('share the value "y"');
        warn.mockRestore();
    });

    it('warn in dev mode', () => {
        @Component({
            imports: [RadioGroup, RadioButton],
            template:
                '<durusu-radio-group aria-label="Letters" value="x"><durusu-radio-button value="x">A</durusu-radio-button><durusu-radio-button value="x">B</durusu-radio-button></durusu-radio-group>'
        })
        class Duplicates {}
        TestBed.configureTestingModule({});
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const componentFixture = TestBed.createComponent(Duplicates);
        componentFixture.detectChanges();
        expect(warn).toHaveBeenCalled();
        expect(String(warn.mock.calls[0]?.[0])).toContain('share the value "x"');
        warn.mockRestore();
    });
});

describe('nested groups', () => {
    @Component({
        imports: [RadioGroup, RadioButton],
        template: `
            <durusu-radio-group [(value)]="outer">
                <durusu-radio-button value="a">A</durusu-radio-button>
                <durusu-radio-group [(value)]="inner">
                    <durusu-radio-button value="a">Inner A</durusu-radio-button>
                </durusu-radio-group>
            </durusu-radio-group>
        `
    })
    class Nested {
        readonly outer = signal<unknown>('a');
        readonly inner = signal<unknown>(null);
    }

    it('leave each group its own buttons', () => {
        TestBed.configureTestingModule({});
        const componentFixture = TestBed.createComponent(Nested);
        componentFixture.detectChanges();
        const inputElements = [
            ...(componentFixture.nativeElement as HTMLElement).querySelectorAll('input')
        ];
        expect(inputElements.map(input => input.checked)).toEqual([true, false]);
        expect(present(inputElements[0], 'a').name).not.toBe(
            present(inputElements[1], 'inner').name
        );
        const groups = componentFixture.debugElement
            .queryAll(By.directive(RadioGroup))
            .map(debug => debug.injector.get(RadioGroup));
        expect(groups.map(group => group._buttons().length)).toEqual([1, 1]);
        componentFixture.componentInstance.inner.set('a');
        componentFixture.detectChanges();
        expect(inputElements.map(input => input.checked)).toEqual([true, true]);
    });
});

describe('change detection inside the click', () => {
    @Component({
        imports: [RadioGroup, RadioButton],
        template: `
            <durusu-radio-group [(value)]="value" (selectionChange)="render()">
                <durusu-radio-button value="a">A</durusu-radio-button>
                <durusu-radio-button value="b">B</durusu-radio-button>
            </durusu-radio-group>
        `
    })
    class ZoneLike {
        readonly value = signal<unknown>('a');
        private readonly _app = inject(ApplicationRef);
        /** Renders before the click's dispatch ends, as under zone.js. */
        render(): void {
            this._app.tick();
        }
    }

    it('leaves the inputs showing the selection', () => {
        TestBed.configureTestingModule({});
        const componentFixture = TestBed.createComponent(ZoneLike);
        componentFixture.autoDetectChanges();
        const inputElements = [
            ...(componentFixture.nativeElement as HTMLElement).querySelectorAll('input')
        ];
        present(inputElements[1], 'b').click();
        componentFixture.detectChanges();
        expect(inputElements.map(input => input.checked)).toEqual([false, true]);
        expect(componentFixture.componentInstance.value()).toBe('b');
    });
});

// The group, its forms and standalone buttons, scenario by scenario.

@Component({
    imports: [RadioGroup, RadioButton],
    template: `
        <durusu-radio-group
            name="test-name"
            [disabled]="groupDisabled()"
            [required]="groupRequired()"
            [value]="groupValue()"
            [disabledInteractive]="groupDI()"
        >
            @if (firstShown()) {
                <durusu-radio-button value="fire" [disabled]="firstDisabled()"
                    >Charmander</durusu-radio-button
                >
            }
            <durusu-radio-button value="water">Squirtle</durusu-radio-button>
            <durusu-radio-button value="leaf">Bulbasaur</durusu-radio-button>
        </durusu-radio-group>
    `
})
class InGroup {
    readonly groupDisabled = signal(false);
    readonly groupRequired = signal(false);
    readonly groupValue = signal<string | null>(null);
    readonly groupDI = signal(false);
    readonly firstDisabled = signal(false);
    readonly firstShown = signal(true);
}

function inGroup() {
    const componentFixture = TestBed.createComponent(InGroup);
    componentFixture.detectChanges();
    const group = componentFixture.debugElement
        .query(By.directive(RadioGroup))
        .injector.get(RadioGroup);
    const radios = () =>
        componentFixture.debugElement
            .queryAll(By.directive(RadioButton))
            .map(debug => debug.componentInstance as RadioButton);
    const labels = () => [
        ...(componentFixture.nativeElement as HTMLElement).querySelectorAll('label')
    ];
    const inputs = () => [
        ...(componentFixture.nativeElement as HTMLElement).querySelectorAll('input')
    ];
    return { componentFixture, group, radios, labels, inputs };
}

describe('scenarios: inside a group', () => {
    it('should set individual radio names based on the group name', () => {
        const { inputs } = inGroup();
        expect(inputs().every(input => input.name === 'test-name')).toBe(true);
    });

    it('should disable click interaction when the group is disabled', () => {
        const { componentFixture, labels, radios } = inGroup();
        componentFixture.componentInstance.groupDisabled.set(true);
        componentFixture.detectChanges();
        labels()[0]?.click();
        componentFixture.detectChanges();
        expect(radios()[0]?.checked()).toBe(false);
    });

    it('should prevent the click action when disabledInteractive and disabled', () => {
        const { componentFixture, inputs, radios } = inGroup();
        componentFixture.componentInstance.groupDisabled.set(true);
        componentFixture.componentInstance.groupDI.set(true);
        componentFixture.detectChanges();
        const fake = new MouseEvent('click', { bubbles: true, cancelable: true });
        inputs()[0]?.dispatchEvent(fake);
        componentFixture.detectChanges();
        expect(fake.defaultPrevented).toBe(true);
        expect(radios()[0]?.checked()).toBe(false);
    });

    it('should update the group value when one of the radios changes (checked = true in code)', () => {
        const { componentFixture, group, radios } = inGroup();
        radios()[0]?.checked.set(true);
        componentFixture.detectChanges();
        expect(group.value()).toBe('fire');
        expect(group.selected()).toBe(radios()[0]);
    });

    it('should update the group and radios when one of the radios is clicked', () => {
        const { componentFixture, group, radios, labels } = inGroup();
        labels()[0]?.click();
        componentFixture.detectChanges();
        expect([group.value(), radios()[0]?.checked(), radios()[1]?.checked()]).toEqual([
            'fire',
            true,
            false
        ]);
        labels()[1]?.click();
        componentFixture.detectChanges();
        expect([group.value(), radios()[0]?.checked(), radios()[1]?.checked()]).toEqual([
            'water',
            false,
            true
        ]);
    });

    it('should not emit a change event from the group when its value changes in code', () => {
        const { componentFixture, group, labels } = inGroup();
        const changes: RadioChange[] = [];
        group.selectionChange.subscribe(change => changes.push(change));
        labels()[0]?.click();
        componentFixture.detectChanges();
        group.value.set('water');
        componentFixture.detectChanges();
        expect(changes).toHaveLength(1);
    });

    it('should deselect all of the radios when the group value is cleared', () => {
        const { componentFixture, group, radios } = inGroup();
        group.value.set('fire');
        componentFixture.detectChanges();
        group.value.set(null);
        componentFixture.detectChanges();
        expect(radios().every(radio => !radio.checked())).toBe(true);
    });

    it("should update the group's selected radio to null when unchecking that radio in code", () => {
        const { componentFixture, group, radios } = inGroup();
        radios()[0]?.checked.set(true);
        componentFixture.detectChanges();
        radios()[0]?.checked.set(false);
        componentFixture.detectChanges();
        expect(group.value()).toBeFalsy();
        expect(group.selected()).toBeNull();
    });

    it('should set the input tabindex based on the selected radio button', () => {
        const { componentFixture, labels, inputs } = inGroup();
        // With no selection the first button is the tab stop, as in a native radio group.
        expect(inputs().map(input => input.tabIndex)).toEqual([0, -1, -1]);
        labels()[1]?.click();
        componentFixture.detectChanges();
        expect(inputs().map(input => input.tabIndex)).toEqual([-1, 0, -1]);
    });

    it('should clear the selected radio button but preserve the value on destroy', () => {
        const { componentFixture, group, labels } = inGroup();
        labels()[0]?.click();
        componentFixture.detectChanges();
        componentFixture.componentInstance.firstShown.set(false);
        componentFixture.detectChanges();
        expect(group.selected()).toBeNull();
        expect(group.value()).toBe('fire');
    });

    it('should set the input tabindex correctly with a pre-checked radio button', () => {
        @Component({
            imports: [RadioGroup, RadioButton],
            template: `
                <durusu-radio-group name="test-name">
                    <durusu-radio-button value="fire">Charmander</durusu-radio-button>
                    <durusu-radio-button value="water">Squirtle</durusu-radio-button>
                    <durusu-radio-button value="leaf" [checked]="true"
                        >Bulbasaur</durusu-radio-button
                    >
                </durusu-radio-group>
            `
        })
        class PreChecked {}
        const componentFixture = TestBed.createComponent(PreChecked);
        componentFixture.detectChanges();
        const inputs = [
            ...(componentFixture.nativeElement as HTMLElement).querySelectorAll('input')
        ];
        expect(inputs.map(input => input.getAttribute('tabindex'))).toEqual(['-1', '-1', '0']);
    });
});

describe('scenarios: group with ngModel', () => {
    @Component({
        imports: [RadioGroup, RadioButton, FormsModule],
        template: `
            <durusu-radio-group
                [name]="groupName()"
                [(ngModel)]="modelValue"
                (selectionChange)="lastEvent = $event"
            >
                @for (option of options; track option.value) {
                    <durusu-radio-button [value]="option.value">{{
                        option.label
                    }}</durusu-radio-button>
                }
            </durusu-radio-group>
        `
    })
    class WithNgModel {
        modelValue: string | undefined;
        readonly groupName = signal('radio-group');
        options = [
            { label: 'Vanilla', value: 'vanilla' },
            { label: 'Chocolate', value: 'chocolate' },
            { label: 'Strawberry', value: 'strawberry' }
        ];
        lastEvent: RadioChange | undefined;
    }

    const make = async () => {
        const componentFixture = TestBed.createComponent(WithNgModel);
        componentFixture.detectChanges();
        await componentFixture.whenStable();
        componentFixture.detectChanges();
        const model = componentFixture.debugElement
            .query(By.directive(RadioGroup))
            .injector.get(NgModel);
        const inputs = [
            ...(componentFixture.nativeElement as HTMLElement).querySelectorAll('input')
        ];
        const radios = componentFixture.debugElement
            .queryAll(By.directive(RadioButton))
            .map(debug => debug.componentInstance as RadioButton);
        return { componentFixture, model, inputs, radios };
    };

    it('should update the name of radio DOM elements if the name of the group changes', async () => {
        const { componentFixture, inputs } = await make();
        componentFixture.componentInstance.groupName.set('changed-name');
        componentFixture.detectChanges();
        expect(inputs.every(input => input.name === 'changed-name')).toBe(true);
    });

    it('should have the correct control state initially and after interaction', async () => {
        const { componentFixture, model, inputs, radios } = await make();
        expect([model.valid, model.pristine, model.touched]).toEqual([true, true, false]);
        radios[1]?.checked.set(true);
        componentFixture.detectChanges();
        expect([model.valid, model.pristine, model.touched]).toEqual([true, true, false]);
        inputs[2]?.click();
        componentFixture.detectChanges();
        expect([model.pristine, model.touched]).toEqual([false, false]);
        inputs[2]?.dispatchEvent(new Event('blur'));
        await Promise.resolve();
        expect(model.touched).toBe(true);
    });

    it('should update the model before firing change event', async () => {
        const { componentFixture, inputs } = await make();
        inputs[1]?.click();
        componentFixture.detectChanges();
        expect(componentFixture.componentInstance.lastEvent?.value).toBe('chocolate');
        expect(componentFixture.componentInstance.modelValue).toBe('chocolate');
        inputs[0]?.click();
        componentFixture.detectChanges();
        expect(componentFixture.componentInstance.lastEvent?.value).toBe('vanilla');
    });
});

describe('scenarios: forms and @if', () => {
    it('should have a selected button when one matches the initial value', () => {
        @Component({
            imports: [RadioGroup, RadioButton, ReactiveFormsModule],
            template:
                '<durusu-radio-group [formControl]="control"><durusu-radio-button value="1">One</durusu-radio-button><durusu-radio-button value="2">Two</durusu-radio-button></durusu-radio-group>'
        })
        class WithControl {
            readonly control = new FormControl('');
        }
        const componentFixture = TestBed.createComponent(WithControl);
        componentFixture.componentInstance.control.setValue('2');
        componentFixture.detectChanges();
        const group = componentFixture.debugElement
            .query(By.directive(RadioGroup))
            .injector.get(RadioGroup);
        expect(group.selected()?.value()).toBe('2');
    });

    it('should preselect a radio button with a static value and an @if', () => {
        @Component({
            imports: [RadioGroup, RadioButton, ReactiveFormsModule],
            template: `
                @if (true) {
                    <durusu-radio-group [formControl]="predecessor"
                        ><durusu-radio-button value="predecessor"
                    /></durusu-radio-group>
                }
                <durusu-radio-group [formControl]="target">
                    <durusu-radio-button value="a" />
                    @if (true) {
                        <durusu-radio-button value="b" />
                    }
                </durusu-radio-group>
            `
        })
        class Preselected {
            readonly predecessor = new FormControl('predecessor');
            readonly target = new FormControl('b');
        }
        const componentFixture = TestBed.createComponent(Preselected);
        componentFixture.detectChanges();
        const inputs = [
            ...(componentFixture.nativeElement as HTMLElement).querySelectorAll('input')
        ];
        expect(inputs.map(input => input.checked)).toEqual([true, false, true]);
    });
});

describe('scenarios: standalone', () => {
    @Component({
        imports: [RadioButton],
        template: `
            <durusu-radio-button name="season" value="spring">Spring</durusu-radio-button>
            <durusu-radio-button name="season" value="summer">Summer</durusu-radio-button>
            <durusu-radio-button name="weather" value="warm">Warm</durusu-radio-button>
            <durusu-radio-button name="weather" value="hot">Hot</durusu-radio-button>
            <durusu-radio-button id="nameless" value="no-name">No name</durusu-radio-button>
            <durusu-radio-button name="fruit" value="banana" disabled disabledInteractive
                >Banana</durusu-radio-button
            >
            <durusu-radio-button name="fruit" value="raspberry" [checked]="true"
                >Raspberry</durusu-radio-button
            >
        `
    })
    class Standalone {}

    const make = () => {
        const componentFixture = TestBed.createComponent(Standalone);
        componentFixture.detectChanges();
        const radios = componentFixture.debugElement
            .queryAll(By.directive(RadioButton))
            .map(debug => debug.componentInstance as RadioButton);
        const inputs = [
            ...(componentFixture.nativeElement as HTMLElement).querySelectorAll('input')
        ];
        return { componentFixture, radios, inputs };
    };

    it('should uniquely select radios by a name (after rendering)', () => {
        const { componentFixture, radios } = make();
        radios[0]?.checked.set(true);
        radios[3]?.checked.set(true);
        componentFixture.detectChanges();
        radios[1]?.checked.set(true);
        componentFixture.detectChanges();
        expect(radios.slice(0, 4).map(radio => radio.checked())).toEqual([
            false,
            true,
            false,
            true
        ]);
    });

    it('should not add the "name" attribute if it is not passed in', () => {
        const { componentFixture } = make();
        expect(
            (componentFixture.nativeElement as HTMLElement)
                .querySelector('#nameless input')
                ?.hasAttribute('name')
        ).toBe(false);
    });

    // The click is cancelled, so no `change` follows and neither state moves. In a group the
    // button restores its inputs, since jsdom doesn't restore the native group.
    it('a click on a disabled-interactive radio leaves the selected one of its name selected', () => {
        const { componentFixture, radios, inputs } = make();
        inputs[5]?.click();
        componentFixture.detectChanges();
        expect([radios[5]?.checked(), radios[6]?.checked()]).toEqual([false, true]);
        expect(inputs[5]?.checked).toBe(false);
    });
});

// Without strict templates, a bare `checked` on a model passes `''`, read here through `$any`.
describe('checked given as an empty string', () => {
    it('checks a standalone button, as a bare attribute does without strict templates', () => {
        @Component({
            imports: [RadioButton],
            template: `<durusu-radio-button name="s" value="a" [checked]="$any('')"
                >A</durusu-radio-button
            >`
        })
        class Static {}
        const componentFixture = TestBed.createComponent(Static);
        componentFixture.detectChanges();
        const host = present(
            (componentFixture.nativeElement as HTMLElement).querySelector('durusu-radio-button'),
            'host'
        );
        expect(host.querySelector('input')?.checked).toBe(true);
        expect(host.classList).toContain('duc-radio--checked');
    });
});

describe('a new group value and a button checked from outside, at once', () => {
    @Component({
        imports: [RadioGroup, RadioButton],
        template: `
            <durusu-radio-group aria-label="Letters" [value]="value()">
                <durusu-radio-button value="a">A</durusu-radio-button>
                <durusu-radio-button value="b" [checked]="bChecked()">B</durusu-radio-button>
            </durusu-radio-group>
        `
    })
    class Both {
        readonly value = signal<string | null>(null);
        readonly bChecked = signal(false);
    }

    it('the value wins', () => {
        const componentFixture = TestBed.createComponent(Both);
        componentFixture.detectChanges();
        componentFixture.componentInstance.value.set('a');
        componentFixture.componentInstance.bChecked.set(true);
        componentFixture.detectChanges();
        const inputs = [
            ...(componentFixture.nativeElement as HTMLElement).querySelectorAll('input')
        ];
        expect(inputs.map(input => input.checked)).toEqual([true, false]);
    });
});

describe('RadioModule', () => {
    it('brings the group and its buttons', () => {
        @Component({
            imports: [RadioModule],
            template: `
                <durusu-radio-group aria-label="Size" value="m">
                    <durusu-radio-button value="s">Small</durusu-radio-button>
                    <durusu-radio-button value="m">Medium</durusu-radio-button>
                </durusu-radio-group>
            `
        })
        class ModuleHost {}
        const componentFixture = TestBed.createComponent(ModuleHost);
        componentFixture.detectChanges();
        const inputElements = [
            ...(componentFixture.nativeElement as HTMLElement).querySelectorAll('input')
        ];
        expect(inputElements.map(input => input.checked)).toEqual([false, true]);
    });
});

describe('the name checks', () => {
    @Component({
        imports: [RadioGroup, RadioButton],
        template: `
            <span id="plan-label">Plan</span>
            <durusu-radio-group aria-labelledby="plan-label">
                <durusu-radio-button value="a">Named by its label</durusu-radio-button>
                <durusu-radio-button value="b" aria-label="Named by aria-label" />
                <durusu-radio-button value="c" [aria-labelledby]="'plan-label'" />
            </durusu-radio-group>
            <durusu-radio-group aria-label="Size">
                <durusu-radio-button value="s">Small</durusu-radio-button>
            </durusu-radio-group>
        `
    })
    class NamedHost {}

    @Component({
        imports: [RadioGroup, RadioButton],
        template: `
            <durusu-radio-group>
                <durusu-radio-button value="a">A</durusu-radio-button>
            </durusu-radio-group>
        `
    })
    class UnnamedGroupHost {}

    @Component({
        imports: [RadioGroup, RadioButton],
        template: `
            <durusu-radio-group aria-label="Size">
                <durusu-radio-button value="a" />
            </durusu-radio-group>
        `
    })
    class UnnamedButtonHost {}

    const render = (type: typeof NamedHost) => {
        TestBed.configureTestingModule({});
        const created = TestBed.createComponent(type);
        created.detectChanges();
        TestBed.tick();
    };

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('stay quiet for named groups and buttons', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        render(NamedHost);
        expect(warn).not.toHaveBeenCalled();
    });

    it('warn in dev mode about a group with no name', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        render(UnnamedGroupHost);
        expect(warn.mock.calls).toEqual([[unnamedRadioGroupWarning()]]);
    });

    it('warn in dev mode about a button with no name', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        render(UnnamedButtonHost);
        expect(warn.mock.calls).toEqual([[unnamedRadioButtonWarning()]]);
    });

    it('word the value warnings for the problem', () => {
        expect(valuelessRadioButtonWarning()).toContain('no [value]');
        expect(duplicateRadioValueWarning(2, 'x')).toContain('2 buttons share the value "x"');
    });
});

describe('compareWith', () => {
    interface Plan {
        readonly id: number;
        readonly name: string;
    }

    @Component({
        imports: [RadioGroup, RadioButton, ReactiveFormsModule],
        template: `
            <durusu-radio-group aria-label="Plan" [formControl]="control" [compareWith]="compare()">
                @for (plan of plans(); track plan.id) {
                    <durusu-radio-button [value]="plan">{{ plan.name }}</durusu-radio-button>
                }
            </durusu-radio-group>
        `
    })
    class Plans {
        readonly plans = signal<Plan[]>([
            { id: 1, name: 'Free' },
            { id: 2, name: 'Team' }
        ]);
        readonly control = new FormControl<Plan | null>({ id: 2, name: 'Team' });
        readonly byId = (first: Plan | null, second: Plan | null) => first?.id === second?.id;
        readonly compare = signal<(first: Plan | null, second: Plan | null) => boolean>(this.byId);
    }

    const render = () => {
        TestBed.configureTestingModule({});
        const created = TestBed.createComponent(Plans);
        created.detectChanges();
        const shown = () =>
            [...(created.nativeElement as HTMLElement).querySelectorAll('input')].map(
                each => each.checked
            );
        return { created, shown };
    };

    it('selects the button whose value is the same choice, though not the same object', () => {
        const { created, shown } = render();
        expect(shown()).toEqual([false, true]);

        // The list is fetched again, and the form is patched with a copy.
        created.componentInstance.plans.set([
            { id: 1, name: 'Free' },
            { id: 2, name: 'Team' }
        ]);
        created.detectChanges();
        expect(shown()).toEqual([false, true]);
        created.componentInstance.control.setValue({ id: 1, name: 'Free' });
        created.detectChanges();
        expect(shown()).toEqual([true, false]);
    });

    it('a click gives the form the button own value', () => {
        const { created, shown } = render();
        const first = present(created.componentInstance.plans()[0], 'the first plan');
        present((created.nativeElement as HTMLElement).querySelector('input'), 'an input').click();
        created.detectChanges();
        expect(created.componentInstance.control.value).toBe(first);
        expect(shown()).toEqual([true, false]);
    });

    it('applies a new function to the value it holds', () => {
        const { created, shown } = render();
        created.componentInstance.compare.set((first, second) => first === second);
        created.detectChanges();
        expect(shown()).toEqual([false, false]);
        created.componentInstance.compare.set(created.componentInstance.byId);
        created.detectChanges();
        expect(shown()).toEqual([false, true]);
    });
});

describe('a native form', () => {
    @Component({
        imports: [RadioGroup, RadioButton],
        template: `
            <form>
                <durusu-radio-group aria-label="Size" name="size" [(value)]="size">
                    <durusu-radio-button value="s">S</durusu-radio-button>
                    <durusu-radio-button value="m">M</durusu-radio-button>
                </durusu-radio-group>
                <durusu-radio-button name="solo" value="x" [checked]="true">X</durusu-radio-button>
            </form>
        `
    })
    class NativeForm {
        readonly size = signal<unknown>('m');
    }

    it('submits the selection, and a reset leaves every input showing its button', () => {
        TestBed.configureTestingModule({});
        const created = TestBed.createComponent(NativeForm);
        created.detectChanges();
        const form = present(
            (created.nativeElement as HTMLElement).querySelector('form'),
            'the form'
        );
        const entries = () => [...new FormData(form).entries()];
        expect(entries()).toEqual([
            ['size', 'm'],
            ['solo', 'x']
        ]);

        // A reset puts each input back to its `checked` attribute, which follows the button.
        form.reset();
        expect(entries()).toEqual([
            ['size', 'm'],
            ['solo', 'x']
        ]);

        created.componentInstance.size.set('s');
        created.detectChanges();
        form.reset();
        expect(entries()).toEqual([
            ['size', 's'],
            ['solo', 'x']
        ]);
    });
});

describe('a name shared with a radio outside the group', () => {
    @Component({
        imports: [RadioGroup, RadioButton],
        template: `
            <form>
                @for (row of rows; track row) {
                    <durusu-radio-group [attr.aria-label]="row" [name]="shared() ? 'answer' : row">
                        <durusu-radio-button value="yes">Yes</durusu-radio-button>
                        <durusu-radio-button value="no">No</durusu-radio-button>
                    </durusu-radio-group>
                }
            </form>
            <form>
                <durusu-radio-group aria-label="Elsewhere" name="answer">
                    <durusu-radio-button value="yes">Yes</durusu-radio-button>
                </durusu-radio-group>
            </form>
        `
    })
    class Rows {
        readonly rows = ['first', 'second'];
        readonly shared = signal(true);
    }

    afterEach(() => {
        vi.restoreAllMocks();
    });

    const render = (shared: boolean) => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        TestBed.configureTestingModule({});
        const created = TestBed.createComponent(Rows);
        created.componentInstance.shared.set(shared);
        created.detectChanges();
        TestBed.tick();
        return warn;
    };

    it('warns in dev mode for each group of the form, and not for another form', () => {
        expect(render(true).mock.calls).toEqual([
            [sharedRadioNameWarning('answer')],
            [sharedRadioNameWarning('answer')]
        ]);
    });

    it('stays quiet when each group has its own name', () => {
        expect(render(false)).not.toHaveBeenCalled();
    });
});

describe('ids and names left blank', () => {
    @Component({
        imports: [RadioGroup, RadioButton],
        template: `
            <durusu-radio-group aria-label="Size" [name]="name()">
                <durusu-radio-button value="a" [id]="id()">A</durusu-radio-button>
            </durusu-radio-group>
        `
    })
    class BlankHost {
        readonly name = signal<string | null>('');
        readonly id = signal<string | null>(null);
    }

    it('fall back to generated ones', () => {
        TestBed.configureTestingModule({});
        const created = TestBed.createComponent(BlankHost);
        created.detectChanges();
        const root = created.nativeElement as HTMLElement;
        const radio = present(root.querySelector('input'), 'the input');
        expect(radio.name).toMatch(/^duc-radio-group-/);
        expect(present(root.querySelector('durusu-radio-button'), 'the button').id).toMatch(
            /^duc-radio-/
        );
        expect(radio.id).toBe(
            `${present(root.querySelector('durusu-radio-button'), 'the button').id}-input`
        );
        created.componentInstance.name.set(null);
        created.detectChanges();
        expect(radio.name).toMatch(/^duc-radio-group-/);
    });
});

describe('the drawing', () => {
    it('is one SVG, hidden from assistive technology, with a disc, an edge, an overlay and a dot', () => {
        setup();
        const button = present(buttons()[0], 'button');
        const visual = present(button.querySelector('.duc-radio__visual'), 'the mark');
        expect(visual.getAttribute('aria-hidden')).toBe('true');
        const svg = present(visual.querySelector('svg'), 'the drawing');
        expect(svg.getAttribute('focusable')).toBe('false');
        expect(
            [...svg.children].map(
                circle => `${circle.tagName}.${circle.getAttribute('class') ?? ''}`
            )
        ).toEqual([
            'circle.duc-radio__disc',
            'circle.duc-radio__ring',
            'circle.duc-radio__overlay',
            'circle.duc-radio__dot'
        ]);
        // No position in the markup: the stylesheet centres every circle.
        for (const circle of [...svg.children]) {
            expect(circle.getAttributeNames().filter(name => name !== 'class')).toEqual([]);
        }
        expect(
            present(button.querySelector('.duc-radio__mark'), 'the mark box').contains(input(0))
        ).toBe(true);
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const sassOptions = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./radio.scss'), {
            ...sassOptions,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    /** Declarations of the first rule whose selector ends with `selector`. */
    const rule = (selector: string) => {
        // The rule whose whole selector is `selector`, not one in a list.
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

    it('keeps the mark beside the first line of a wrapped label, and breaks a long word', () => {
        expect(css).toMatch(/\.duc-radio__container \{[^}]*align-items: flex-start/);
        expect(css).toMatch(/\.duc-radio__label \{[^}]*overflow-wrap: break-word/);
        expect(css).toMatch(/\.duc-radio \{[^}]*max-width: 100%/);
        // Both are centred on one row: the target, a line or the mark, whichever is tallest.
        expect(css).toMatch(/\.duc-radio__label \{[^}]*padding-block: calc\(\(max\([^;]*1lh/);
    });

    // A slot that names no token has no fallback, so the property drops.
    it('reads only tokens it defines', () => {
        expect(css).not.toMatch(/var\(--duc-radio-[a-z0-9-]+\)/);
    });

    it('follows the spec: a 20px disc, an outline edge on surface, a primary fill, an on-primary dot', () => {
        for (const reference of [
            'var(--duc-radio-mark-size, 20px)',
            'var(--duc-radio-dot-size, 8px)',
            'var(--duc-radio-border-width, 2px)',
            'var(--duc-radio-border-radius, var(--durusu-sys-radius-full))',
            'var(--duc-radio-unchecked-border-color, var(--durusu-sys-outline))',
            'var(--duc-radio-unchecked-background-color, var(--durusu-sys-surface))',
            'var(--duc-radio-checked-background-color, var(--durusu-sys-primary))',
            'var(--duc-radio-dot-background-color, var(--durusu-sys-on-primary))',
            'var(--duc-radio-unchecked-overlay-color, var(--durusu-sys-primary))',
            'var(--duc-radio-checked-overlay-color, var(--durusu-sys-on-primary))',
            'var(--duc-radio-invalid-border-color, var(--durusu-sys-danger))',
            'var(--duc-radio-invalid-overlay-color, var(--durusu-sys-danger))',
            'var(--duc-radio-gap, 8px)',
            'var(--duc-radio-group-gap, 12px)',
            'var(--duc-radio-label-text-color, var(--durusu-sys-on-surface))',
            'var(--duc-radio-label-font, var(--durusu-sys-font-weight-normal) var(--durusu-sys-body-medium-font-size)/var(--durusu-sys-body-medium-line-height) var(--durusu-sys-font-family))',
            'var(--durusu-sys-opacity-hover)',
            'var(--durusu-sys-opacity-press)',
            'var(--duc-focus-ring-color, var(--durusu-sys-primary))',
            'var(--duc-radio-touch-target-size, 1.5rem)',
            'var(--duc-radio-coarse-touch-target-size, 2.75rem)',
            'var(--duc-radio-transition-duration, var(--durusu-sys-duration-150))',
            'var(--duc-radio-transition-easing, var(--durusu-sys-easing-move))',
            'var(--duc-radio-transition-duration, var(--durusu-sys-duration-150))',
            'var(--duc-radio-transition-easing, var(--durusu-sys-easing-move))',
            'var(--duc-radio-transition-duration, var(--durusu-sys-duration-150))',
            'var(--duc-radio-transition-easing, var(--durusu-sys-easing-move))'
        ]) {
            expect(css, reference).toContain(reference);
        }
    });

    it('takes its disabled colours from on-surface at the disabled opacities', () => {
        for (const [token, opacity] of [
            ['disabled-border-color', 'opacity-disabled-content'],
            ['disabled-background-color', 'opacity-disabled-container'],
            ['dot-disabled-background-color', 'opacity-disabled-content'],
            ['label-disabled-text-color', 'opacity-disabled-content']
        ] as const) {
            const start = css.indexOf(`var(--duc-radio-${token}, color-mix(`);
            expect(start, token).toBeGreaterThan(-1);
            const reference = css.slice(start, css.indexOf(';', start));
            expect(reference, token).toContain('var(--durusu-sys-on-surface)');
            expect(reference, token).toContain(`var(--durusu-sys-${opacity})`);
        }
    });

    it('uses only system tokens that exist', () => {
        // The build fails on an unknown system token; this guards names that were only drafts.
        expect(css).not.toMatch(
            /--durusu-sys-(text|fill-|border|overlay-|disabled-text-opacity|text-on)/
        );
    });

    it('draws keyboard focus as the ring alone, on the mark, with no overlay', () => {
        expect(
            rule('.duc-radio:has(.duc-radio__input:focus-visible) .duc-radio__visual')
        ).toContain('outline:');
        expect(css).not.toMatch(/focus-visible\)?\s*[^{]*\{\s*opacity/);
        expect(css).not.toContain('focus-overlay-opacity');
    });

    it('turns only an empty mark danger when invalid, and leaves the label alone', () => {
        expect(css).toContain('.duc-radio--invalid:not(.duc-radio--disabled, .duc-radio--checked)');
        expect(css).not.toMatch(/--invalid[^{]*__label/);
        expect(css).not.toMatch(/--invalid[^{]*__dot/);
    });

    it('widens the target on a touch screen, by the hit area only', () => {
        const coarse = css.indexOf('@media (pointer: coarse)');
        expect(coarse).toBeGreaterThan(-1);
        expect(css.slice(coarse, css.indexOf('}', coarse))).toContain(
            'width: max(var(--duc-radio-coarse-touch-target-size'
        );
    });

    // Laid-out boxes snap to the pixel grid one by one; circles centred in one drawing can't drift.
    it('centres every circle on the centre of one drawing, never by an offset', () => {
        const circles = rule(
            '.duc-radio__disc,\n.duc-radio__ring,\n.duc-radio__overlay,\n.duc-radio__dot'
        );
        expect(circles).toContain('cx: 50%;');
        expect(circles).toContain('cy: 50%;');
        // The fill ends under the edge's centre line, so the outer edge is the stroke's alone.
        expect(rule('.duc-radio__disc')).toContain(
            'r: calc(50% - var(--duc-radio-border-width, 2px) / 2);'
        );
        expect(rule('.duc-radio__overlay')).toContain('r: 50%;');
        expect(rule('.duc-radio__ring')).toContain(
            'r: calc(50% - var(--duc-radio-border-width, 2px) / 2);'
        );
        expect(rule('.duc-radio__dot')).toContain('r: calc(var(--duc-radio-dot-size, 8px) / 2);');
        expect(css).not.toMatch(/__dot \{[^}]*(inset|margin|top|left|translate)/);
    });

    // An inherited crispEdges or optimizeSpeed would draw the mark jagged.
    it('anti-aliases the drawing whatever the page sets', () => {
        expect(rule('.duc-radio__drawing')).toContain('shape-rendering: geometricPrecision;');
    });

    // Scaled about its own centre, the dot stays centred as it moves.
    it('scales the dot about its own centre, and only to move it', () => {
        const dot = rule('.duc-radio__dot');
        expect(dot).toContain('transform-box: fill-box;');
        expect(dot).toContain('transform-origin: center;');
        expect(dot).toContain('transform: scale(0)');
        expect(rule('.duc-radio--checked .duc-radio__dot')).toContain('transform: none');
    });

    it('lays the edge over a full-size fill, so that no seam shows between them', () => {
        expect(rule('.duc-radio__ring')).toContain('fill: none;');
        expect(rule('.duc-radio__ring')).toContain(
            'stroke-width: var(--duc-radio-border-width, 2px);'
        );
        expect(css.indexOf('.duc-radio__disc {')).toBeLessThan(css.indexOf('.duc-radio__ring {'));
    });

    // An overshoot on the way out would turn the dot inside out.
    it('grows the dot in with the overshoot, and shrinks it out without', () => {
        expect(rule('.duc-radio__dot')).toContain('var(--duc-radio-transition-easing');
        expect(rule('.duc-radio--checked .duc-radio__dot')).toContain(
            'var(--duc-radio-transition-easing'
        );
    });

    it('draws system colours in forced colours, over any override', () => {
        expect(css).toMatch(
            /forced-colors: active[\s\S]*\.duc-radio \.duc-radio__dot \{\s*fill: HighlightText !important/
        );
    });

    it('takes overrides as its hooks, on the rule it is in, and fails the build on an unknown token', () => {
        const themed = (body: string) =>
            compileString(`@use 'index' as durusu;\n${body}`, sassOptions).css;
        expect(
            themed(
                `.t { @include durusu.radio-overrides((checked-background-color: red, group-gap: 16px)); }`
            )
        ).toMatch(
            /^\.t \{\s*--duc-radio-checked-background-color: red;\s*--duc-radio-group-gap: 16px;\s*\}/
        );
        for (const token of [
            'container-color',
            'focus-overlay-opacity',
            'label-invalid-text-color'
        ]) {
            expect(
                () => themed(`.t { @include durusu.radio-overrides((${token}: red)); }`),
                token
            ).toThrow(/is not one of the component's tokens/);
        }
    });
});
