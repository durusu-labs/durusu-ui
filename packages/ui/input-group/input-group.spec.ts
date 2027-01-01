// @vitest-environment jsdom

import { ChangeDetectionStrategy, Component, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    installResizeObserverMock,
    observersWatching,
    required as present,
    resize,
    uninstallResizeObserverMock
} from '@durusu/base/testing';
import { Size } from '@durusu/ui/common';
import { FieldModule } from '@durusu/ui/field';
import { TextInput } from '@durusu/ui/input';
import { InputGroup } from './input-group';
import { provideInputGroupConfig } from './input-group-config';
import {
    labelOverBlockRowWarning,
    misplacedLabelWarning,
    unnamedControlWarning
} from './input-group-errors';
import { InputGroupModule } from './input-group-module';
import { InputGroupDividers } from './input-group-types';

afterEach(() => {
    for (const element of Array.from(document.body.children)) element.remove();
    vi.restoreAllMocks();
});

/**
 * Gives the box, its label and its control a layout, which the test DOM has none of:
 * the left and width of each, and the width of the label's text.
 */
function layOut(layout: {
    box: [left: number, width: number];
    label: [left: number, width: number];
    text: number;
    control: number;
    /** Left of the control, which starts where its label does unless the box is divided. */
    controlLeft?: number;
}): void {
    const rect = (left: number, width: number, height: number) =>
        ({ left, right: left + width, width, height, top: 0, bottom: height }) as DOMRect;
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(24);
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: HTMLElement
    ) {
        if (this.matches('durusu-input-group')) return rect(...layout.box, 36);
        if (this.matches('label')) return rect(...layout.label, 24);
        return rect(layout.controlLeft ?? layout.label[0], layout.control, 24);
    });
    // The test DOM's ranges measure nothing, so the label's text is given one to measure with.
    Range.prototype.getBoundingClientRect = () => rect(0, layout.text, 24);
}

function render<T>(component: Type<T>) {
    const fixture: ComponentFixture<T> = TestBed.createComponent(component);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const one = <E extends Element = HTMLElement>(selector: string, index = 0) =>
        present(root.querySelectorAll<E>(selector)[index], `${selector} ${String(index)}`);
    const group = (index = 0) => one('durusu-input-group', index);
    const input = (index = 0) => one<HTMLInputElement>('input, textarea', index);
    const has = (modifier: string, index = 0) =>
        group(index).classList.contains(`duc-input-group--${modifier}`);
    const detect = () => {
        fixture.detectChanges();
    };
    const fire = async (target: Element, type: string) => {
        target.dispatchEvent(new Event(type, { bubbles: type !== 'focus' && type !== 'blur' }));
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    };
    return { fixture, host: fixture.componentInstance, root, one, group, input, has, detect, fire };
}

const imports = [InputGroupModule, FieldModule, TextInput, ReactiveFormsModule];

@Component({
    imports,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-input-group [size]="size()" [dividers]="dividers()" [disabled]="disabled()">
            <span inputGroupAddon>$</span>
            <input durusuInput aria-label="Amount" />
            <button inputGroupAddon type="button">Clear</button>
        </durusu-input-group>
    `
})
class Basic {
    readonly size = signal<Size | undefined>(undefined);
    readonly dividers = signal<InputGroupDividers>('none');
    readonly disabled = signal(false);
}

@Component({
    imports,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field [size]="'large'">
            <label fieldLabel>Price range</label>
            <durusu-input-group>
                <input durusuInput [formControl]="least" />
                <input durusuInput aria-label="Highest price" />
            </durusu-input-group>
            <durusu-hint>In US dollars.</durusu-hint>
        </durusu-field>
    `
})
class InField {
    readonly least = new FormControl('', { validators: [Validators.required] });
}

@Component({
    imports,
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field>
            <durusu-input-group [labelPosition]="position()" [floatLabel]="float()">
                <label fieldLabel>Email</label>
                <input durusuInput [required]="required()" />
            </durusu-input-group>
        </durusu-field>
    `
})
class Floating {
    readonly position = signal<'edge' | 'inside' | undefined>(undefined);
    readonly float = signal<'auto' | 'always' | undefined>(undefined);
    readonly required = signal(false);
}

@Component({
    imports: [InputGroupModule, FieldModule, TextInput],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-field>
            <label fieldLabel>Price</label>
            <durusu-input-group>
                <span inputGroupAddon>$</span>
                <input durusuInput />
            </durusu-input-group>
        </durusu-field>
        <durusu-field>
            <label fieldLabel>Tickets</label>
            <durusu-input-group>
                <input durusuInput type="number" />
                <button inputGroupAddon type="button" aria-label="One more"></button>
            </durusu-input-group>
        </durusu-field>
        <durusu-input-group>
            <input durusuInput aria-label="Search" />
            <button inputGroupAddon type="button" aria-label="Clear"></button>
        </durusu-input-group>
    `
})
class Stepped {}

describe('InputGroup', () => {
    describe('the box', () => {
        it('draws the box, and leaves its input bare', () => {
            const { group, input } = render(Basic);
            expect(group().classList).toContain('duc-input-group');
            expect(group().classList).toContain('duc-input-group--medium');
            expect(input().classList).toContain('duc-input--bare');
            expect(input().classList).not.toContain('duc-input--boxed');
        });

        it('keeps what it holds in the order written', () => {
            const { group } = render(Basic);
            expect(Array.from(group().children).map(child => child.nodeName)).toEqual([
                'SPAN',
                'INPUT',
                'BUTTON'
            ]);
        });

        it('takes its size from its input, then the field round it', () => {
            const basic = render(Basic);
            basic.host.size.set('small');
            basic.detect();
            expect(basic.has('small')).toBe(true);
            basic.fixture.destroy();

            const inField = render(InField);
            expect(inField.has('large')).toBe(true);
        });

        it('takes its size from the config when nothing else sets it', () => {
            TestBed.configureTestingModule({
                providers: [provideInputGroupConfig({ size: 'large' })]
            });
            expect(render(Basic).has('large')).toBe(true);
        });

        it('marks a divided group', () => {
            const { host, has, detect } = render(Basic);
            expect(has('dividers-full')).toBe(false);
            host.dividers.set('full');
            detect();
            expect(has('dividers-full')).toBe(true);
        });

        it('has no group role round one control', () => {
            expect(render(Basic).group().hasAttribute('role')).toBe(false);
        });

        it('is a group named by the field’s label round a control and a button', async () => {
            const { fixture, group, one } = render(Stepped);
            await fixture.whenStable();
            fixture.detectChanges();
            // An icon or text beside the control gives the user nothing more to operate.
            expect(group(0).hasAttribute('role')).toBe(false);
            expect(group(1).getAttribute('role')).toBe('group');
            expect(group(1).getAttribute('aria-labelledby')).toBe(one('label', 1).id);
            // With no label to name it, it is no group.
            expect(group(2).hasAttribute('role')).toBe(false);
        });
    });

    describe('states', () => {
        it('shows the focus of its control', async () => {
            const { input, has, fire } = render(Basic);
            await fire(input(), 'focus');
            expect(has('focused')).toBe(true);
            await fire(input(), 'blur');
            expect(has('focused')).toBe(false);
        });

        it('disables every control in it', () => {
            const { host, input, has, detect } = render(Basic);
            host.disabled.set(true);
            detect();
            expect(input().disabled).toBe(true);
            expect(has('disabled')).toBe(true);
        });

        it('shows the error state of any control in it', async () => {
            const { host, input, has, fire, one } = render(InField);
            expect(has('invalid')).toBe(false);
            host.least.markAsTouched();
            await fire(input(), 'blur');
            expect(has('invalid')).toBe(true);
            expect(one('durusu-field').classList).toContain('duc-field--invalid');
        });

        it('focuses its first control on a click beside it, and not on a button in it', () => {
            const { group, input, one } = render(Basic);
            one('button').click();
            expect(document.activeElement).not.toBe(input());
            one('span').click();
            expect(document.activeElement).toBe(input());
            expect(group().contains(document.activeElement)).toBe(true);
        });

        it('keeps focus in the control while the box beside it is pressed', () => {
            const { input, one } = render(Basic);
            input().focus();
            input().dispatchEvent(new Event('focus'));
            const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
            one('span').dispatchEvent(press);
            expect(press.defaultPrevented).toBe(true);
        });
    });

    describe('in a field', () => {
        it('is the field’s own child, which lays out as round a box', () => {
            const { one } = render(InField);
            expect(one('durusu-field').classList).toContain('duc-field--own-box');
            expect(one('durusu-input-group').parentElement).toBe(one('durusu-field'));
        });

        it('points the label at its first control', () => {
            const { one, input } = render(InField);
            expect(one('label').getAttribute('for')).toBe(input().id);
        });

        it('is a group named by the label when it holds several controls', () => {
            const { group, one } = render(InField);
            expect(group().getAttribute('role')).toBe('group');
            expect(group().getAttribute('aria-labelledby')).toBe(one('label').id);
        });

        it('describes every control with the hint', () => {
            const { input, one } = render(InField);
            const hint = one('durusu-hint').id;
            expect(input(0).getAttribute('aria-describedby')).toBe(hint);
            expect(input(1).getAttribute('aria-describedby')).toBe(hint);
        });
    });

    describe('a label in the box', () => {
        it('stays in the group, where it rests over an empty control', () => {
            const { group, one, has } = render(Floating);
            expect(one('label').parentElement).toBe(group());
            expect(has('has-label')).toBe(true);
            expect(has('notched')).toBe(true);
            expect(has('resting')).toBe(true);
            expect(one('durusu-field').classList).not.toContain('duc-field--label-start');
        });

        it('is not measured where nothing is laid out, and keeps its painted gap', () => {
            const { group, has } = render(Floating);
            expect(has('label-sized')).toBe(false);
            expect(has('cut')).toBe(false);
            expect(group().style.getPropertyValue('--_duc-input-group-label-text')).toBe('');
        });

        it('measures again when its box is resized or shown, with no render', () => {
            installResizeObserverMock();
            try {
                const { group, has, detect } = render(Floating);
                // Rendered where nothing is laid out, as in a closed tab.
                expect(has('cut')).toBe(false);
                expect(observersWatching(group())).toBe(1);
                layOut({ box: [100, 260], label: [112, 0], text: 40, control: 236 });
                resize(group());
                detect();
                expect(has('cut')).toBe(true);
                expect(group().style.getPropertyValue('--_duc-input-group-label-room')).toBe(
                    '248px'
                );
                layOut({ box: [100, 120], label: [112, 0], text: 40, control: 96 });
                resize(group());
                detect();
                expect(group().style.getPropertyValue('--_duc-input-group-label-room')).toBe(
                    '108px'
                );
            } finally {
                uninstallResizeObserverMock();
            }
        });

        it('watches its box only while it holds a label', () => {
            installResizeObserverMock();
            try {
                expect(observersWatching(render(Basic).group())).toBe(0);
            } finally {
                uninstallResizeObserverMock();
            }
        });

        it('measures its label: the edge is cut to its place and the label capped to its room', () => {
            layOut({ box: [100, 260], label: [112, 0], text: 40.04, control: 236 });
            const { group, has } = render(Floating);
            const value = (name: string) =>
                group().style.getPropertyValue(`--_duc-input-group-label-${name}`);
            expect(has('label-sized')).toBe(true);
            expect(has('cut')).toBe(true);
            expect(value('start')).toBe('12px');
            // Rounded up, so a label that fits is never too narrow for its own text.
            expect(value('text')).toBe('40.1px');
            expect(value('room')).toBe('248px');
            expect(value('rest-room')).toBe('236px');
        });

        it('keeps a resting label inside the padding a divided box gives its control', () => {
            layOut({
                box: [100, 262],
                label: [113, 0],
                text: 400,
                control: 260,
                controlLeft: 101
            });
            const { group } = render(Floating);
            expect(group().style.getPropertyValue('--_duc-input-group-label-rest-room')).toBe(
                '236px'
            );
        });

        it('measures from the box’s other side right to left', () => {
            layOut({
                box: [100, 260],
                label: [348, 0],
                text: 40,
                control: 236,
                controlLeft: 112
            });
            document.documentElement.dir = 'rtl';
            try {
                const { group } = render(Floating);
                expect(group().style.getPropertyValue('--_duc-input-group-label-start')).toBe(
                    '12px'
                );
                expect(group().style.getPropertyValue('--_duc-input-group-label-rest-room')).toBe(
                    '236px'
                );
            } finally {
                document.documentElement.removeAttribute('dir');
            }
        });

        it('is capped inside the box too, where the edge has no gap to cut', () => {
            layOut({ box: [100, 260], label: [112, 0], text: 40, control: 236 });
            const fixture = TestBed.createComponent(Floating);
            fixture.componentInstance.position.set('inside');
            document.body.appendChild(fixture.nativeElement as HTMLElement);
            fixture.detectChanges();
            const group = present(
                (fixture.nativeElement as HTMLElement).querySelector('durusu-input-group'),
                'group'
            );
            expect(group.classList).toContain('duc-input-group--label-sized');
            expect(group.classList).not.toContain('duc-input-group--cut');
        });

        it('carries its text for the gap it cuts in the edge', () => {
            const { one } = render(Floating);
            expect(one('label').getAttribute('data-text')).toBe('Email');
        });

        it('points at the control, and floats once it has focus or a value', async () => {
            const { input, one, has, fire } = render(Floating);
            expect(one('label').getAttribute('for')).toBe(input().id);
            await fire(input(), 'focus');
            expect(has('resting')).toBe(false);
            await fire(input(), 'blur');
            expect(has('resting')).toBe(true);
            input().value = 'ada@example.com';
            await fire(input(), 'input');
            expect(has('resting')).toBe(false);
        });

        it('floats inside the box, or always, when asked', () => {
            const { host, has, detect } = render(Floating);
            host.position.set('inside');
            host.float.set('always');
            detect();
            expect(has('label-inside')).toBe(true);
            expect(has('notched')).toBe(false);
            expect(has('resting')).toBe(false);
        });

        it('marks a required control', () => {
            const { host, has, detect } = render(Floating);
            host.required.set(true);
            detect();
            detect();
            expect(has('required')).toBe(true);
        });
    });

    describe('rows', () => {
        @Component({
            imports,
            changeDetection: ChangeDetectionStrategy.OnPush,
            template: `
                <durusu-input-group>
                    <textarea durusuInput aria-label="Message"></textarea>
                    <div inputGroupAddon align="block-end">Send</div>
                </durusu-input-group>
            `
        })
        class Rows {}

        it('marks a group with a row, and the row', () => {
            const { has, one } = render(Rows);
            expect(has('rows')).toBe(true);
            expect(has('textarea')).toBe(true);
            expect(one('div').classList).toContain('duc-input-group__addon--block-end');
        });
    });

    describe('in development', () => {
        it('warns of a label that is not just before its control', () => {
            @Component({
                imports,
                template: `
                    <durusu-input-group>
                        <label fieldLabel>Amount</label>
                        <span inputGroupAddon>$</span>
                        <input durusuInput />
                    </durusu-input-group>
                `
            })
            class Misplaced {}
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
            render(Misplaced);
            expect(warn).toHaveBeenCalledWith(misplacedLabelWarning());
        });

        it('warns of a second control with no name', () => {
            @Component({
                imports,
                template: `
                    <durusu-input-group>
                        <input durusuInput aria-label="Least" />
                        <input durusuInput />
                    </durusu-input-group>
                `
            })
            class Unnamed {}
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
            render(Unnamed);
            expect(warn).toHaveBeenCalledWith(unnamedControlWarning());
        });

        it('warns of a label over a row above the control', () => {
            @Component({
                imports,
                template: `
                    <durusu-input-group>
                        <div inputGroupAddon align="block-start">Files</div>
                        <label fieldLabel>Message</label>
                        <textarea durusuInput></textarea>
                    </durusu-input-group>
                `
            })
            class OverRow {}
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
            render(OverRow);
            expect(warn).toHaveBeenCalledWith(labelOverBlockRowWarning());
        });
    });

    it('exports the group for templates', () => {
        @Component({
            imports,
            template: `
                <durusu-input-group #group="durusuInputGroup">
                    <input durusuInput aria-label="Name" />
                </durusu-input-group>
            `
        })
        class Exported {}
        const { fixture } = render(Exported);
        expect(fixture.debugElement.children[0].injector.get(InputGroup).focused()).toBe(false);
    });
});

describe('TextInput on its own', () => {
    @Component({ imports, template: `<input durusuInput aria-label="Filter" />` })
    class Alone {}

    it('draws its own box, at the config size', () => {
        const { input } = render(Alone);
        expect(input().classList).toContain('duc-input--boxed');
        expect(input().classList).toContain('duc-input--medium');
        expect(input().classList).not.toContain('duc-input--bare');
    });
});
