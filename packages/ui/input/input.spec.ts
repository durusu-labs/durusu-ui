// @vitest-environment jsdom

import { ChangeDetectionStrategy, Component, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { FormControl, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { LiveAnnouncer } from '@durusu/base/a11y';
import { required as present } from '@durusu/base/testing';
import { FieldModule } from '@durusu/ui/field';
import { compileString } from 'sass';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TextInput } from './input';
import { InputClear } from './input-clear';
import { provideInputConfig } from './input-config';
import { notAPasswordWarning } from './input-errors';
import { InputPasswordToggle } from './input-password-toggle';
import { InputGroupModule } from '@durusu/ui/input-group';

afterEach(() => {
    for (const element of Array.from(document.body.children)) element.remove();
    vi.restoreAllMocks();
});

function render<T>(component: Type<T>) {
    const fixture: ComponentFixture<T> = TestBed.createComponent(component);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const one = <E extends Element = HTMLElement>(selector: string) =>
        present(root.querySelector<E>(selector), selector);
    const input = (index = 0) =>
        present(
            root.querySelectorAll<HTMLInputElement>('input, textarea')[index],
            `input ${String(index)}`
        );
    const field = (index = 0) =>
        present(root.querySelectorAll('durusu-field')[index], `field ${String(index)}`);
    const settle = async () => {
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    };
    const fire = async (target: Element, type: string) => {
        target.dispatchEvent(new Event(type, { bubbles: type !== 'focus' && type !== 'blur' }));
        await settle();
    };
    const type = async (target: HTMLInputElement, value: string) => {
        target.value = value;
        await fire(target, 'input');
    };
    const click = async (target: HTMLElement) => {
        target.click();
        await settle();
    };
    /** The directive on an input, by the input's place in the page. */
    const directive = (index = 0) =>
        present(
            fixture.debugElement.queryAll(By.directive(TextInput))[index],
            `directive ${String(index)}`
        ).injector.get(TextInput);
    return {
        fixture,
        host: fixture.componentInstance,
        root,
        one,
        input,
        directive,
        field,
        settle,
        fire,
        type,
        click
    };
}

@Component({
    imports: [FieldModule, TextInput, ReactiveFormsModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field>
            <label fieldLabel>Name</label>
            <input
                durusuInput
                [formControl]="name"
                [disabledInteractive]="interactive()"
                [readonly]="readonly()"
            />
        </durusu-field>
        <durusu-field>
            <label fieldLabel>Notes</label>
            <textarea durusuInput [disabled]="disabled()"></textarea>
        </durusu-field>
    `
})
class Reactive {
    readonly name = new FormControl('', [Validators.required]);
    readonly interactive = signal(false);
    readonly readonly = signal(false);
    readonly disabled = signal(false);
}

@Component({
    imports: [FieldModule, TextInput],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field>
            <label fieldLabel>Name</label>
            <input durusuInput [id]="id()" />
        </durusu-field>
    `
})
class Identified {
    readonly id = signal('given');
}

@Component({
    imports: [FieldModule, TextInput],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field>
            <label fieldLabel>Name</label>
            <input durusuInput #name="durusuInput" value="Ada" required maxlength="9" showCounter />
        </durusu-field>
        {{ record(name) }}
    `
})
class Written {
    /** What the input reported the first time the template read it. */
    firstRender: object | undefined;

    record(name: TextInput): void {
        this.firstRender ??= {
            empty: name.empty(),
            required: name.required(),
            ...name.characterCount()
        };
    }
}

describe('the input', () => {
    it('carries its class and an ID, and draws its own box in a field', () => {
        const { input, field } = render(Reactive);
        expect(input().classList).toContain('duc-input');
        expect(input().id).toMatch(/^duc-input-/);
        expect(input().classList).toContain('duc-input--boxed');
        expect(input(1).classList).toContain('duc-input--boxed');
        expect(field().classList).toContain('duc-field--own-box');
    });

    it('announces a validator’s requirement, which adds no attribute', () => {
        const { input } = render(Reactive);
        expect(input().required).toBe(false);
        expect(input().getAttribute('aria-required')).toBe('true');
    });

    it('follows a value written by the form outside any render', async () => {
        const { host, field, settle } = render(Reactive);
        host.name.setValue('Ada');
        await settle();
        expect((field().querySelector('input') as HTMLInputElement).value).toBe('Ada');
    });

    it('is natively disabled by its form, or kept focusable and read-only', async () => {
        const { host, input, settle, field } = render(Reactive);
        host.name.disable();
        await settle();
        expect(input().disabled).toBe(true);
        expect(field().classList).toContain('duc-field--disabled');
        host.interactive.set(true);
        await settle();
        expect(input().disabled).toBe(false);
        expect(input().readOnly).toBe(true);
        expect(input().getAttribute('aria-disabled')).toBe('true');
        expect(field().classList).not.toContain('duc-field--readonly');
    });

    it('owns disabled on a textarea with no form', async () => {
        const { host, input, settle } = render(Reactive);
        host.disabled.set(true);
        await settle();
        expect(input(1).disabled).toBe(true);
    });

    it('drops focus when it is disabled, whether or not the browser says it blurred', async () => {
        const { host, input, settle, fire, directive } = render(Reactive);
        input(1).focus();
        await fire(input(1), 'focus');
        expect(directive(1).focused()).toBe(true);
        host.disabled.set(true);
        await settle();
        expect(directive(1).focused()).toBe(false);
    });

    it('falls back to its generated ID when given none', async () => {
        const { root, input, settle, host } = render(Identified);
        expect(input().id).toBe('given');
        host.id.set('');
        await settle();
        expect(input().id).toMatch(/^duc-input-/);
        expect(present(root.querySelector('label'), 'the label').htmlFor).toBe(input().id);
    });

    it('reads what the template wrote in its first render, as a server must', () => {
        const { host } = render(Written);
        expect(host.firstRender).toEqual({ empty: false, required: true, length: 3, max: 9 });
    });

    it('reports read-only, so its box drops its hover', async () => {
        const { host, input, settle, directive } = render(Reactive);
        host.readonly.set(true);
        await settle();
        expect(input().readOnly).toBe(true);
        expect(directive().readonly()).toBe(true);
    });

    it('refuses a type that is no text field', () => {
        @Component({
            imports: [TextInput],
            template: `<input durusuInput type="checkbox" />`
        })
        class Checkbox {}
        expect(() => render(Checkbox)).toThrow(/type="checkbox" is not a text field/);
    });
});

@Component({
    imports: [FieldModule, TextInput, FormsModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field>
            <label fieldLabel>Bio</label>
            <textarea durusuInput showCounter maxlength="20" [(ngModel)]="bio"></textarea>
        </durusu-field>
        <durusu-field>
            <label fieldLabel>Nickname</label>
            <input durusuInput showCounter value="Ada" />
        </durusu-field>
        <durusu-field>
            <label fieldLabel>Tickets</label>
            <input
                durusuInput
                #tickets="durusuInput"
                type="number"
                min="1"
                max="3"
                [(ngModel)]="count"
            />
        </durusu-field>
    `
})
class Counted {
    bio = 'Hello';
    count = 1;
}

describe('the character count and the steppers', () => {
    it('counts against maxlength, or alone with none', async () => {
        const { field, input, type } = render(Counted);
        const counter = (index: number) =>
            field(index).querySelector('.duc-field__counter')?.textContent?.trim();
        await type(input(), 'Hello');
        expect(counter(0)).toBe('5 / 20');
        await type(input(), 'Hello there');
        expect(counter(0)).toBe('11 / 20');
        expect(counter(1)).toBe('3');
        expect(counter(2)).toBeUndefined();
    });

    it('steps a number as the user would, within its bounds, and its form hears it', async () => {
        const { fixture, input, settle } = render(Counted);
        await settle();
        const numbers = fixture.debugElement.queryAll(node => node.name === 'input');
        const tickets = present(numbers[1], 'the number').injector.get(TextInput);
        tickets.stepUp();
        await settle();
        expect(fixture.componentInstance.count).toBe(2);
        tickets.stepUp(5);
        await settle();
        expect(input(2).value).toBe('3');
        tickets.stepDown(9);
        await settle();
        expect(input(2).value).toBe('1');
    });

    it('says whether a number can still step, by its bounds and its state', async () => {
        const { fixture, settle } = render(Counted);
        await settle();
        const numbers = fixture.debugElement.queryAll(node => node.name === 'input');
        const tickets = present(numbers[1], 'the number').injector.get(TextInput);
        const text = present(numbers[0], 'the text').injector.get(TextInput);
        // Not a number, so nothing steps.
        expect([text.canStepUp(), text.canStepDown()]).toEqual([false, false]);
        tickets.stepDown(99);
        await settle();
        expect([tickets.canStepUp(), tickets.canStepDown()]).toEqual([true, false]);
        tickets.stepUp();
        await settle();
        expect([tickets.canStepUp(), tickets.canStepDown()]).toEqual([true, true]);
        tickets.stepUp(99);
        await settle();
        expect([tickets.canStepUp(), tickets.canStepDown()]).toEqual([false, true]);
    });

    it('announces a stepped value only while focus is elsewhere', async () => {
        const announce = vi.spyOn(TestBed.inject(LiveAnnouncer), 'announce').mockResolvedValue();
        const { fixture, input, settle } = render(Counted);
        await settle();
        const numbers = fixture.debugElement.queryAll(node => node.name === 'input');
        const tickets = present(numbers[1], 'the number').injector.get(TextInput);
        tickets.stepUp();
        expect(announce).toHaveBeenCalledTimes(1);
        expect(announce).toHaveBeenCalledWith(input(2).value);
        // Focused, the input's own value is read as it changes.
        input(2).focus();
        tickets.stepUp();
        expect(announce).toHaveBeenCalledTimes(1);
    });
});

@Component({
    imports: [
        InputGroupModule,
        FieldModule,
        TextInput,
        InputClear,
        InputPasswordToggle,
        ReactiveFormsModule
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
    providers: [provideInputConfig({ clearLabel: 'Clear search' })],
    template: `
        <durusu-field>
            <label fieldLabel>Search</label>
            <durusu-input-group>
                <input durusuInput #search="durusuInput" type="search" [formControl]="query" />
                <button inputGroupAddon [inputClear]="search">×</button>
            </durusu-input-group>
        </durusu-field>
        <durusu-field>
            <label fieldLabel>Password</label>
            <durusu-input-group>
                <input durusuInput #password="durusuInput" type="password" value="secret" />
                <button
                    inputGroupAddon
                    [inputPasswordToggle]="password"
                    #toggle="inputPasswordToggle"
                >
                    {{ toggle.revealed() ? 'Hide' : 'Show' }}
                </button>
            </durusu-input-group>
        </durusu-field>
    `
})
class Buttons {
    readonly query = new FormControl('Ada', { nonNullable: true });
}

@Component({
    imports: [InputGroupModule, FieldModule, TextInput, InputPasswordToggle],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field>
            <label fieldLabel>Name</label>
            <durusu-input-group>
                <input durusuInput #name="durusuInput" type="text" />
                <button inputGroupAddon [inputPasswordToggle]="name">Show</button>
            </durusu-input-group>
        </durusu-field>
    `
})
class ToggleOnText {}

describe('the input’s buttons', () => {
    it('clears the input as the user would, focuses it, and hides with nothing to clear', async () => {
        const { host, root, input, click } = render(Buttons);
        const clear = present(
            root.querySelectorAll<HTMLButtonElement>('button')[0],
            'the clear button'
        );
        expect(clear.type).toBe('button');
        expect(clear.getAttribute('aria-label')).toBe('Clear search');
        expect(clear.getAttribute('aria-controls')).toBe(input().id);
        expect(clear.hidden).toBe(false);
        await click(clear);
        expect(host.query.value).toBe('');
        expect(document.activeElement).toBe(input());
        expect(clear.hidden).toBe(true);
        expect(clear.style.display).toBe('none');
    });

    it('keeps focus in the input while its buttons are pressed', () => {
        const { root } = render(Buttons);
        for (const button of Array.from(root.querySelectorAll('button'))) {
            const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
            button.dispatchEvent(press);
            expect(press.defaultPrevented).toBe(true);
        }
    });

    it('warns of a password toggle on an input that is not a password', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        render(ToggleOnText);
        expect(warn).toHaveBeenCalledWith(notAPasswordWarning('text'));
    });

    it('shows a password as text and hides it again, as a pressed toggle', async () => {
        const { root, input, click } = render(Buttons);
        const toggle = present(root.querySelectorAll<HTMLButtonElement>('button')[1], 'the toggle');
        expect(toggle.getAttribute('aria-label')).toBe('Show password');
        expect(toggle.getAttribute('aria-pressed')).toBe('false');
        await click(toggle);
        expect(input(1).type).toBe('text');
        expect(toggle.getAttribute('aria-pressed')).toBe('true');
        expect(toggle.textContent?.trim()).toBe('Hide');
        await click(toggle);
        expect(input(1).type).toBe('password');
    });

    it('keeps the caret of a focused password as it shows and hides', async () => {
        const { root, input, click, fire } = render(Buttons);
        const toggle = present(root.querySelectorAll<HTMLButtonElement>('button')[1], 'the toggle');
        input(1).focus();
        await fire(input(1), 'focus');
        input(1).setSelectionRange(2, 4);
        await click(toggle);
        expect([input(1).selectionStart, input(1).selectionEnd]).toEqual([2, 4]);
    });
});

describe('the input’s tokens', () => {
    const css = compileString(
        '@use "./input-theme"; .scope { @include input-theme.overrides((caret-color: red)); }',
        {
            url: new URL(`file://${__dirname}/spec.scss`),
            loadPaths: [`${__dirname}/../../../node_modules`]
        }
    ).css;

    it('are overridden on the selector itself, so every field under it inherits them', () => {
        expect(css).toContain('.scope {\n  --duc-input-caret-color: red;');
    });

    it('refuse a name the input does not have', () => {
        expect(() =>
            compileString(
                '@use "./input-theme"; .scope { @include input-theme.overrides((caret: red)); }',
                {
                    url: new URL(`file://${__dirname}/spec.scss`),
                    loadPaths: [`${__dirname}/../../../node_modules`]
                }
            )
        ).toThrow(/caret.* is not one of the component's tokens/);
    });
});
