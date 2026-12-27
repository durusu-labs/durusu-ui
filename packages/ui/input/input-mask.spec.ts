// @vitest-environment jsdom

import { ChangeDetectionStrategy, Component, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { form, FormField as SignalFormField } from '@angular/forms/signals';
import { required as present } from '@durusu/base/testing';
import { FieldModule } from '@durusu/ui/field';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TextInput } from './input';
import { InputClear } from './input-clear';
import { maskWithoutSlotsWarning } from './input-errors';
import { InputMask } from './input-mask';
import { isMaskComplete, maskText, unmaskText } from './input-mask-pattern';
import { InputGroupModule } from '@durusu/ui/input-group';

const PHONE = '(000) 000-0000';

afterEach(() => {
    for (const element of Array.from(document.body.children)) element.remove();
    vi.restoreAllMocks();
});

function render<T>(component: Type<T>) {
    const fixture: ComponentFixture<T> = TestBed.createComponent(component);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const input = present(root.querySelector('input'), 'input');
    const settle = async () => {
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    };
    /** Replaces the selection with text, as typing or pasting does. */
    const insert = async (text: string, inputType = 'insertText') => {
        input.focus();
        const start = input.selectionStart ?? input.value.length;
        const end = input.selectionEnd ?? start;
        input.value = input.value.slice(0, start) + text + input.value.slice(end);
        input.setSelectionRange(start + text.length, start + text.length);
        input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType }));
        await settle();
    };
    /** Types text one key at a time. */
    const type = async (text: string) => {
        for (const char of text) await insert(char);
    };
    /** Deletes the selection, or the character before or after the caret. */
    const erase = async (direction: 'Backward' | 'Forward' = 'Backward') => {
        input.focus();
        let start = input.selectionStart ?? input.value.length;
        let end = input.selectionEnd ?? start;
        if (start === end) {
            if (direction === 'Backward') start = Math.max(0, start - 1);
            else end = Math.min(input.value.length, end + 1);
        }
        input.value = input.value.slice(0, start) + input.value.slice(end);
        input.setSelectionRange(start, start);
        input.dispatchEvent(
            new InputEvent('input', { bubbles: true, inputType: `deleteContent${direction}` })
        );
        await settle();
    };
    const caretAt = (offset: number, end = offset) => {
        input.focus();
        input.setSelectionRange(offset, end);
    };
    return {
        fixture,
        host: fixture.componentInstance,
        root,
        input,
        settle,
        insert,
        type,
        erase,
        caretAt
    };
}

@Component({
    imports: [InputMask],
    template: `<input [inputMask]="mask()" />{{ renders() }}`,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Plain {
    readonly mask = signal<string | null>(PHONE);
    /** Changed to render again. */
    readonly renders = signal(0);
}

/** Renders an input with a mask, and nothing else. */
function plain(mask: string | null = PHONE) {
    const view = render(Plain);
    view.host.mask.set(mask);
    view.fixture.detectChanges();
    const directive = view.fixture.debugElement.children[0]?.injector.get(InputMask);
    return { ...view, directive: present(directive, 'directive') };
}

describe('mask text', () => {
    it('writes the mask’s characters up to the last typed one', () => {
        expect(maskText(PHONE, '')).toBe('');
        expect(maskText(PHONE, '1')).toBe('(1');
        expect(maskText(PHONE, '123')).toBe('(123');
        expect(maskText(PHONE, '1234')).toBe('(123) 4');
        expect(maskText(PHONE, '1234567890')).toBe('(123) 456-7890');
    });

    it('writes the mask’s closing characters once every slot is filled', () => {
        expect(maskText('(000)', '12')).toBe('(12');
        expect(maskText('(000)', '123')).toBe('(123)');
        expect(maskText('00%', '45')).toBe('45%');
    });

    it('reads text with the mask’s characters, without them, or with some', () => {
        expect(maskText(PHONE, '(123) 456-7890')).toBe('(123) 456-7890');
        expect(maskText(PHONE, '123-456-7890')).toBe('(123) 456-7890');
        expect(maskText(PHONE, '123 456 7890 and more')).toBe('(123) 456-7890');
    });

    it('drops what a slot refuses', () => {
        expect(maskText('000', 'a1b2c3')).toBe('123');
        expect(maskText('aa-00', '1ab2c34')).toBe('ab-23');
        expect(maskText('**', 'x-9')).toBe('x9');
    });

    it('writes letters of an A slot in upper case, and keeps a letter with no one capital', () => {
        expect(maskText('AAA 000', 'kbz421')).toBe('KBZ 421');
        expect(maskText('AA', 'ßé')).toBe('ßÉ');
    });

    it('takes letters of any script, and digits 0 to 9 only', () => {
        expect(maskText('aaa', 'ñøж')).toBe('ñøж');
        expect(maskText('000', '١٢٣')).toBe('');
    });

    it('takes a character after a backslash as the mask’s own', () => {
        expect(maskText('\\A-000', '123')).toBe('A-123');
        expect(maskText('\\\\00', '12')).toBe('\\12');
    });

    it('reads a digit of the mask’s own only where the text carries the mask’s characters before it', () => {
        expect(maskText('+1 000 000', '+1 234 567')).toBe('+1 234 567');
        expect(maskText('+1 000 000', '123456')).toBe('+1 123 456');
    });

    it('unmasks text', () => {
        expect(unmaskText(PHONE, '(123) 456-7890')).toBe('1234567890');
        expect(unmaskText(PHONE, '(123) 4')).toBe('1234');
        expect(unmaskText('+1 000', '+1 234')).toBe('234');
        expect(unmaskText('', 'as it is')).toBe('as it is');
    });

    it('tells whether text fills the mask', () => {
        expect(isMaskComplete(PHONE, '(123) 456-7890')).toBe(true);
        expect(isMaskComplete(PHONE, '1234567890')).toBe(true);
        expect(isMaskComplete(PHONE, '(123) 456-789')).toBe(false);
        expect(isMaskComplete(PHONE, '')).toBe(false);
    });
});

describe('input mask', () => {
    it('shapes the text as it is typed, with the caret at its end', async () => {
        const { input, type, directive } = plain();
        await type('1234567890');
        expect(input.value).toBe('(123) 456-7890');
        expect(input.selectionStart).toBe(14);
        expect(directive.unmaskedValue()).toBe('1234567890');
        expect(directive.complete()).toBe(true);
    });

    it('drops a character the slot refuses, and one typed into a full mask', async () => {
        const { input, type, caretAt } = plain();
        await type('12x');
        expect(input.value).toBe('(12');
        expect(input.selectionStart).toBe(3);
        await type('34567890');
        caretAt(2);
        await type('9');
        expect(input.value).toBe('(123) 456-7890');
        expect(input.selectionStart).toBe(2);
    });

    it('stays empty when only the mask’s own character is typed', async () => {
        const { input, type } = plain();
        await type('(');
        expect(input.value).toBe('');
    });

    it('types in the middle, moving the later characters along', async () => {
        const { input, type, caretAt } = plain();
        await type('12456');
        caretAt(3);
        await type('3');
        expect(input.value).toBe('(123) 456');
        expect(input.selectionStart).toBe(4);
        await type('9');
        expect(input.value).toBe('(123) 945-6');
        expect(input.selectionStart).toBe(7);
    });

    it('replaces a selection that spans the mask’s characters', async () => {
        const { input, type, caretAt, insert } = plain();
        await type('123456');
        caretAt(2, 7);
        await insert('9');
        expect(input.value).toBe('(195) 6');
        expect(input.selectionStart).toBe(3);
    });

    it('deletes backward through the mask’s characters to the typed one before them', async () => {
        const { input, type, erase, directive } = plain();
        await type('1234');
        await erase();
        expect(input.value).toBe('(123');
        await type('4');
        input.setSelectionRange(6, 6);
        await erase();
        expect(input.value).toBe('(124');
        expect(input.selectionStart).toBe(3);
        expect(directive.unmaskedValue()).toBe('124');
    });

    it('deletes forward through the mask’s characters to the typed one after them', async () => {
        const { input, type, erase, caretAt } = plain();
        await type('123456');
        caretAt(4);
        await erase('Forward');
        expect(input.value).toBe('(123) 56');
        expect(input.selectionStart).toBe(4);
    });

    it('empties when its last character is deleted, and when everything is', async () => {
        const { input, type, erase, caretAt, directive } = plain();
        await type('1');
        await erase();
        expect(input.value).toBe('');
        await type('123456');
        caretAt(0, input.value.length);
        await erase();
        expect(input.value).toBe('');
        expect(directive.complete()).toBe(false);
    });

    it('deletes from a mask that ends in its own character', async () => {
        const { input, type, erase } = plain('(000)');
        await type('123');
        expect(input.value).toBe('(123)');
        expect(input.selectionStart).toBe(5);
        await erase();
        expect(input.value).toBe('(12');
    });

    it('reads pasted text with or without the mask’s characters', async () => {
        const first = plain();
        await first.insert('123.456.7890', 'insertFromPaste');
        expect(first.input.value).toBe('(123) 456-7890');
        TestBed.resetTestingModule();

        const second = plain('+1 000 000');
        await second.insert('+1 234 567', 'insertFromPaste');
        expect(second.input.value).toBe('+1 234 567');
    });

    it('takes a typed digit that the mask also has as its own', async () => {
        const { input, type } = plain('+1 000 000');
        await type('1');
        expect(input.value).toBe('+1 1');
        await type('23');
        expect(input.value).toBe('+1 123');
    });

    it('reads the whole text when it changed away from the caret, as on autofill', async () => {
        const { input, type } = plain();
        await type('123');
        input.value = '5551234567';
        input.setSelectionRange(0, 0);
        input.dispatchEvent(new Event('input', { bubbles: true }));
        expect(input.value).toBe('(555) 123-4567');
    });

    it('leaves composed text alone until it is done', async () => {
        const { input, settle } = plain('AAA');
        input.focus();
        input.dispatchEvent(new CompositionEvent('compositionstart'));
        input.value = 'k1';
        input.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }));
        await settle();
        expect(input.value).toBe('k1');
        const heard = vi.fn();
        input.addEventListener('input', heard);
        input.dispatchEvent(new CompositionEvent('compositionend'));
        expect(input.value).toBe('K');
        expect(heard).toHaveBeenCalledTimes(1);
    });

    it('masks the text the element starts with', () => {
        TestBed.overrideComponent(Plain, {
            set: { template: `<input inputMask="${PHONE}" value="1234567" />` }
        });
        expect(render(Plain).input.value).toBe('(123) 456-7');
    });

    it('masks text a script writes, at the next render, without an event', async () => {
        const { input, host, settle } = plain();
        const heard = vi.fn();
        input.addEventListener('input', heard);
        input.value = '5551234567';
        host.renders.set(1);
        await settle();
        expect(input.value).toBe('(555) 123-4567');
        expect(heard).not.toHaveBeenCalled();
    });

    it('moves the typed characters to a changed mask, and tells the form', async () => {
        const { input, host, type, settle, directive } = plain('0000 0000 0000 0000');
        await type('37123456');
        expect(input.value).toBe('3712 3456');
        const heard = vi.fn();
        input.addEventListener('input', heard);
        host.mask.set('0000 000000 00000');
        await settle();
        expect(input.value).toBe('3712 3456');
        expect(heard).not.toHaveBeenCalled();
        await type('7');
        expect(input.value).toBe('3712 34567');
        host.mask.set('0000 0000 0000 0000');
        await settle();
        expect(input.value).toBe('3712 3456 7');
        expect(heard).toHaveBeenCalledTimes(2);
        expect(directive.unmaskedValue()).toBe('371234567');
    });

    it('doesn’t mask with no mask, and masks what is there when given one', async () => {
        const { input, host, type, settle, directive } = plain(null);
        await type('12x45');
        expect(input.value).toBe('12x45');
        expect(directive.unmaskedValue()).toBe('12x45');
        expect(directive.complete()).toBe(true);
        host.mask.set('00-00');
        await settle();
        expect(input.value).toBe('12-45');
        expect(directive.complete()).toBe(true);
        host.mask.set(null);
        await settle();
        await type('x');
        expect(input.value).toBe('12-45x');
    });

    it('asks for a number pad when every slot is a digit, unless the element says otherwise', async () => {
        const { input, host, settle } = plain();
        expect(input.getAttribute('inputmode')).toBe('numeric');
        host.mask.set('AA 000');
        await settle();
        expect(input.hasAttribute('inputmode')).toBe(false);

        TestBed.resetTestingModule();
        TestBed.overrideComponent(Plain, {
            set: { template: `<input inputMask="000" inputmode="tel" />` }
        });
        expect(render(Plain).input.getAttribute('inputmode')).toBe('tel');
    });

    it('doesn’t place the caret of an input without focus', async () => {
        const { input, settle } = plain();
        const place = vi.spyOn(input, 'setSelectionRange');
        input.value = '123';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await settle();
        expect(input.value).toBe('(123');
        expect(place).not.toHaveBeenCalled();
    });

    it('throws for a type whose caret can’t be placed', () => {
        TestBed.overrideComponent(Plain, {
            set: { template: `<input type="number" inputMask="000" />` }
        });
        expect(() => render(Plain)).toThrowError(/type="number" can't be masked/);
    });

    it('warns once about a mask with no slot', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const { settle } = plain('---');
        await settle();
        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn).toHaveBeenCalledWith(maskWithoutSlotsWarning('---'));
    });

    it('stops listening when destroyed', async () => {
        const { input, fixture } = plain();
        fixture.destroy();
        document.body.appendChild(input);
        input.value = '123';
        input.dispatchEvent(new Event('input', { bubbles: true }));
        expect(input.value).toBe('123');
    });
});

describe('input mask in a form', () => {
    it('gives a reactive form the masked text, and masks what the form writes', async () => {
        @Component({
            imports: [ReactiveFormsModule, InputMask],
            template: `<input inputMask="${PHONE}" [formControl]="phone" />`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Host {
            readonly phone = new FormControl('5551234567', { nonNullable: true });
        }
        const { input, host, type, erase, settle } = render(Host);
        expect(input.value).toBe('(555) 123-4567');
        expect(host.phone.value).toBe('5551234567');
        expect(host.phone.dirty).toBe(false);

        await erase();
        expect(host.phone.value).toBe('(555) 123-456');

        host.phone.setValue('');
        await settle();
        await type('12a34');
        expect(host.phone.value).toBe('(123) 4');

        host.phone.setValue('9998887777');
        await settle();
        expect(input.value).toBe('(999) 888-7777');
    });

    it('masks what a form wrote before an edit, when no render came between', async () => {
        @Component({
            imports: [ReactiveFormsModule, InputMask],
            template: `<input inputMask="00-00" [formControl]="code" />`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Host {
            readonly code = new FormControl('', { nonNullable: true });
        }
        const { input, host, type } = render(Host);
        host.code.setValue('123');
        input.dispatchEvent(new InputEvent('beforeinput', { bubbles: true }));
        expect(input.value).toBe('12-3');
        input.setSelectionRange(4, 4);
        await type('4');
        expect(host.code.value).toBe('12-34');
    });

    it('gives ngModel the masked text', async () => {
        @Component({
            imports: [FormsModule, InputMask],
            template: `<input inputMask="AAA 000" [(ngModel)]="plate" />`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Host {
            readonly plate = signal('');
        }
        const { host, type, settle } = render(Host);
        await settle();
        await type('kbz421');
        expect(host.plate()).toBe('KBZ 421');
    });

    it('gives a signal form the masked text, and masks what the form writes', async () => {
        @Component({
            imports: [SignalFormField, InputMask],
            template: `<input inputMask="00/00" [formField]="card.expiry" />`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Host {
            readonly model = signal({ expiry: '0128' });
            readonly card = form(this.model);
        }
        const { input, host, type, erase, settle } = render(Host);
        await settle();
        expect(input.value).toBe('01/28');
        expect(host.model().expiry).toBe('0128');
        expect(host.card.expiry().dirty()).toBe(false);

        await erase();
        expect(host.model().expiry).toBe('01/2');
        await type('9x');
        expect(host.model().expiry).toBe('01/29');

        host.model.set({ expiry: '1230' });
        await settle();
        expect(input.value).toBe('12/30');
    });

    it('works on a field’s input: the label floats, the counter counts and clear empties', async () => {
        @Component({
            imports: [InputGroupModule, FieldModule, TextInput, InputClear, InputMask],
            template: `
                <durusu-field>
                    <durusu-input-group labelPosition="inside">
                        <label fieldLabel>Phone</label>
                        <input durusuInput #phone="durusuInput" showCounter inputMask="${PHONE}" />
                        <button inputGroupAddon [inputClear]="phone">Clear</button>
                    </durusu-input-group>
                </durusu-field>
            `,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Host {}
        const { root, input, type, settle } = render(Host);
        const field = present(root.querySelector('durusu-field'), 'field');
        await type('1234');
        expect(input.value).toBe('(123) 4');
        expect(field.textContent).toContain('7');
        present(root.querySelector('button'), 'clear').click();
        await settle();
        expect(input.value).toBe('');
    });
});
