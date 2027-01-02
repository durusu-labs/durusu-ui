import { ChangeDetectionStrategy, Component, Provider, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import {
    installResizeObserverMock,
    required,
    resize,
    uninstallResizeObserverMock
} from '@durusu/base/testing';
import { Orientation } from '@durusu/ui/common';
import { Stepper } from './stepper';
import { provideStepperConfig, provideStepperLabels } from './stepper-config';
import { StepperModule } from './stepper-module';
import { StepperRenderMode, StepperSelectionChange } from './stepper-types';

afterEach(() => document.body.replaceChildren());

@Component({
    imports: [StepperModule, ReactiveFormsModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-stepper
            aria-label="Checkout"
            [linear]="linear()"
            [orientation]="orientation()"
            [renderMode]="renderMode()"
            [(selectedIndex)]="index"
            (selectionChange)="changes.push($event)"
        >
            <durusu-step label="Email" [stepControl]="email">
                <input class="email" [formControl]="email" />
                <button class="next" stepperNext>Next</button>
            </durusu-step>
            <durusu-step label="Gift note" description="A line on the card" optional>
                <ng-template stepContent><p class="lazy">Gift</p></ng-template>
            </durusu-step>
            <durusu-step label="Shipping" [completed]="shipped()" [editable]="shippingEditable()">
                <p class="shipping">Shipping</p>
                <button class="back" stepperPrevious>Back</button>
            </durusu-step>
            <durusu-step label="Pay" [disabled]="payDisabled()"><p>Pay</p></durusu-step>
        </durusu-stepper>
    `
})
class Checkout {
    readonly email = new FormControl('', Validators.required);
    // Not linear unless a test says: most tests open steps in any order.
    readonly linear = signal<boolean | undefined>(false);
    readonly orientation = signal<Orientation | undefined>(undefined);
    readonly renderMode = signal<StepperRenderMode | undefined>(undefined);
    readonly index = signal(0);
    readonly shipped = signal(false);
    readonly shippingEditable = signal(true);
    readonly payDisabled = signal(false);
    readonly changes: StepperSelectionChange[] = [];
}

@Component({
    imports: [StepperModule],
    template: `
        <durusu-stepper>
            <ng-template stepperIcon="number" let-index="index"
                ><b class="custom">#{{ index }}</b></ng-template
            >
            <durusu-step label="Outer one">
                <ng-template stepLabel><i class="rich">Rich</i></ng-template>
                <durusu-stepper class="inner">
                    <durusu-step label="Inner a">a</durusu-step>
                    <durusu-step label="Inner b">b</durusu-step>
                    <durusu-step label="Inner c">c</durusu-step>
                </durusu-stepper>
            </durusu-step>
            <durusu-step label="Outer two">two</durusu-step>
            <durusu-step label="Outer three">three</durusu-step>
        </durusu-stepper>
    `
})
class Nested {}

@Component({
    imports: [StepperModule],
    template: `
        <durusu-stepper [selectedIndex]="2">
            <durusu-step label="One">1</durusu-step>
            <durusu-step label="Two">2</durusu-step>
            <durusu-step label="Three">3</durusu-step>
        </durusu-stepper>
    `
})
class StartingLater {}

@Component({
    imports: [StepperModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-stepper linear [(selectedIndex)]="index">
            @for (step of steps(); track step) {
                <durusu-step
                    [label]="step"
                    [completed]="step !== 'Locked'"
                    [disabled]="step === 'Skipped'"
                    [errorState]="step === 'Faulty'"
                >
                    <span class="content">{{ step }}</span>
                    <button class="next" stepperNext>Next</button>
                </durusu-step>
            }
        </durusu-stepper>
    `
})
class Edges {
    readonly steps = signal<readonly string[]>(['First', 'Skipped', 'Third']);
    readonly index = signal(0);
}

@Component({
    imports: [StepperModule, ReactiveFormsModule],
    template: `
        <durusu-stepper linear>
            <durusu-step label="Off" [stepControl]="off">off</durusu-step>
            <durusu-step label="Next">next</durusu-step>
            <durusu-step label="Last">last</durusu-step>
        </durusu-stepper>
    `
})
class DisabledForm {
    readonly off = new FormControl({ value: '', disabled: true }, Validators.required);
}

@Component({
    imports: [StepperModule],
    template: `
        <durusu-stepper [linear]="false">
            <ng-template stepperIcon="number" let-i
                ><b class="implicit">{{ i }}</b></ng-template
            >
            <durusu-step label="One">
                <durusu-step-actions
                    ><button class="go" stepperNext>Next</button></durusu-step-actions
                >
            </durusu-step>
            <durusu-step label="Two">2</durusu-step>
            <durusu-step label="Three">3</durusu-step>
        </durusu-stepper>
    `
})
class WithActions {}

function render<T>(component: Type<T>, providers: Provider[] = []) {
    TestBed.configureTestingModule({ providers });
    const fixture: ComponentFixture<T> = TestBed.createComponent(component);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const update = () => {
        fixture.detectChanges();
        fixture.detectChanges();
    };
    const outer = () => root.querySelector<HTMLElement>('durusu-stepper:not(.inner)') ?? root;
    const headers = () => [
        ...outer().querySelectorAll<HTMLButtonElement>(
            ':scope > .duc-stepper__list > li > .duc-stepper__header'
        )
    ];
    const header = (index: number) => {
        const found = headers()[index];
        if (!found) throw new Error(`No header ${index}.`);
        return found;
    };
    const panels = () => [
        ...outer().querySelectorAll<HTMLElement>(
            ':scope > .duc-stepper__panels > .duc-stepper__panel, :scope > .duc-stepper__list .duc-stepper__region .duc-stepper__panel'
        )
    ];
    const shown = () => panels().filter(panel => !panel.hidden);
    const status = (index: number) =>
        document
            .getElementById(header(index).getAttribute('aria-describedby') ?? '')
            ?.textContent?.trim() ?? '';
    const mark = (index: number) =>
        header(index).querySelector('.duc-stepper__mark')?.className ?? '';
    const press = (key: string) => {
        const target = document.activeElement as HTMLElement;
        target.dispatchEvent(
            new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
        );
        update();
    };
    const click = (element: Element | null) => {
        (element as HTMLElement | null)?.click();
        update();
    };
    const stepper = () =>
        fixture.debugElement.query(node => node.name === 'durusu-stepper')
            .componentInstance as Stepper;
    return {
        fixture,
        host: fixture.componentInstance,
        root,
        update,
        headers,
        header,
        panels,
        shown,
        status,
        mark,
        press,
        click,
        stepper
    };
}

describe('the headers', () => {
    it('are a named ordered list of buttons when linear, the open one current', () => {
        const { root, headers, header, host, update } = render(Checkout);
        host.linear.set(true);
        update();
        expect(root.querySelector('ol')?.getAttribute('aria-label')).toBe('Checkout');
        expect(root.querySelector('ol')?.hasAttribute('role')).toBe(false);
        expect(header(0).hasAttribute('role')).toBe(false);
        expect(headers().length).toBe(4);
        expect(header(0).getAttribute('type')).toBe('button');
        expect(header(0).getAttribute('aria-current')).toBe('step');
        expect(header(1).hasAttribute('aria-current')).toBe(false);
        expect(header(1).textContent).toContain('Optional');
        expect(header(1).querySelector('.duc-stepper__description')?.textContent).toBe(
            'A line on the card'
        );
    });

    it('are tabs when the steps go in any order, each panel a tabpanel', () => {
        const { root, header, shown, click } = render(Checkout);
        const list = root.querySelector('ol');
        expect(list?.getAttribute('role')).toBe('tablist');
        expect(list?.querySelector('li')?.getAttribute('role')).toBe('presentation');
        expect(header(0).getAttribute('role')).toBe('tab');
        expect(header(0).getAttribute('aria-selected')).toBe('true');
        expect(header(1).getAttribute('aria-selected')).toBe('false');
        expect(header(0).hasAttribute('aria-current')).toBe(false);
        expect(shown()[0]?.getAttribute('role')).toBe('tabpanel');
        click(header(2));
        expect(header(2).getAttribute('aria-selected')).toBe('true');
    });

    it('keep a list in a vertical stepper, whose panels sit in it', () => {
        const { root, header, host, update, shown } = render(Checkout);
        host.orientation.set('vertical');
        update();
        expect(root.querySelector('ol')?.hasAttribute('role')).toBe(false);
        expect(header(0).hasAttribute('role')).toBe(false);
        expect(header(0).getAttribute('aria-current')).toBe('step');
        expect(shown()[0]?.getAttribute('role')).toBe('region');
    });

    it('fade a disabled step, but only hold back a step that cannot be opened yet', () => {
        const { header, host, update } = render(Checkout);
        host.linear.set(true);
        host.payDisabled.set(true);
        update();
        expect(header(3).classList).toContain('duc-stepper__header--disabled');
        expect(header(2).classList).toContain('duc-stepper__header--unreachable');
        expect(header(2).classList).not.toContain('duc-stepper__header--disabled');
    });

    it('say where each step stands, as the marks cannot', () => {
        const { status, header } = render(Checkout);
        expect(status(0)).toBe('Step 1 of 4');
        // A description, not the name: the label alone names the header, and its panel.
        expect(header(0).textContent).not.toContain('Step 1');
        expect(status(3)).toBe('Step 4 of 4');
    });

    it('make the open header the tab stop, and move by the arrows', () => {
        const { headers, header, press } = render(Checkout);
        expect(headers().map(each => each.getAttribute('tabindex'))).toEqual([
            '0',
            '-1',
            '-1',
            '-1'
        ]);
        header(0).focus();
        press('ArrowRight');
        expect(document.activeElement).toBe(header(1));
        press('End');
        expect(document.activeElement).toBe(header(3));
        press('Home');
        expect(document.activeElement).toBe(header(0));
        press('ArrowLeft');
        expect(document.activeElement).toBe(header(0));
    });

    it('move with ↑ and ↓ when vertical, and say which is open', () => {
        const { header, press, host, update } = render(Checkout);
        host.orientation.set('vertical');
        update();
        expect(header(0).getAttribute('aria-expanded')).toBe('true');
        expect(header(1).getAttribute('aria-expanded')).toBe('false');
        header(0).focus();
        press('ArrowDown');
        expect(document.activeElement).toBe(header(1));
    });

    it('draw a label template, and a set icon, for this stepper only', () => {
        const { header, root } = render(Nested);
        expect(header(0).querySelector('.rich')?.textContent).toBe('Rich');
        expect(header(1).querySelector('.custom')?.textContent).toBe('#1');
        const inner = root.querySelectorAll('.inner .duc-stepper__header');
        expect(inner.length).toBe(3);
        expect(inner[0]?.querySelector('.custom')).toBe(null);
    });
});

describe('opening steps', () => {
    it('opens a step from its header, two-way, and says so', () => {
        const { header, click, host, shown } = render(Checkout);
        click(header(2));
        expect(host.index()).toBe(2);
        expect(shown()[0]?.textContent).toContain('Shipping');
        expect(host.changes).toEqual([
            expect.objectContaining({ selectedIndex: 2, previouslySelectedIndex: 0 })
        ]);
    });

    it('builds a panel when first opened, and keeps it', () => {
        const { header, click, panels, root } = render(Checkout);
        expect(panels().length).toBe(1);
        expect(root.querySelector('.lazy')).toBe(null);
        click(header(1));
        expect(root.querySelector('.lazy')).not.toBe(null);
        click(header(0));
        expect(panels().length).toBe(2);
        expect(panels()[1]?.hidden).toBe(true);
    });

    it('builds every panel when eager', () => {
        const { panels, host, update } = render(Checkout);
        host.renderMode.set('eager');
        update();
        expect(panels().length).toBe(4);
    });

    it('labels each panel by its stepper’s name and its header, so two steppers’ panels differ', () => {
        const { header, shown, root } = render(Checkout);
        const list = root.querySelector('ol');
        expect(list?.id).toMatch(/^duc-stepper-list-/);
        expect(shown()[0]?.getAttribute('aria-labelledby')).toBe(`${list?.id} ${header(0).id}`);
        expect(header(0).getAttribute('aria-controls')).toBe(shown()[0]?.id);
    });

    it('marks a step left as done, and fills the line after it; a step in error fills none', () => {
        const { header, click, mark, status, root } = render(Checkout);
        click(header(1));
        click(header(2));
        expect(mark(1)).toContain('duc-stepper__mark--done');
        const lines = [...root.querySelectorAll('.duc-stepper__connector')];
        expect(lines.map(line => line.classList.contains('duc-stepper__connector--done'))).toEqual([
            false,
            true,
            false
        ]);
        expect(status(1)).toBe('Step 2 of 4, completed, can be changed');
    });

    it('does not count where it starts as a visit', () => {
        const { mark, header } = render(StartingLater);
        expect(header(2).getAttribute('aria-current')).toBe('step');
        expect(mark(0)).toContain('duc-stepper__mark--number');
        expect(mark(1)).toContain('duc-stepper__mark--number');
    });

    it('never opens a disabled step, and leaves one opened', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const { header, click, host, update, fixture } = render(Checkout);
        host.payDisabled.set(true);
        update();
        click(header(3));
        expect(host.index()).toBe(0);
        host.payDisabled.set(false);
        update();
        click(header(3));
        host.payDisabled.set(true);
        update();
        fixture.detectChanges();
        expect(host.index()).toBe(0);
        warn.mockRestore();
    });

    it('opens a step from code by the rules with select(), as a header would', () => {
        const { host, update, stepper } = render(Checkout);
        host.linear.set(true);
        update();
        expect(stepper().select(2)).toBe(false);
        expect(host.index()).toBe(0);
        host.email.setValue('ada@example.com');
        update();
        expect(stepper().select(2)).toBe(true);
        update();
        expect(host.index()).toBe(2);
        expect(host.changes.slice(-1)[0]?.selectedIndex).toBe(2);
    });

    it('goes back with Previous to the nearest step it can', () => {
        const { header, click, root, host } = render(Checkout);
        click(header(2));
        click(root.querySelector('.back'));
        expect(host.index()).toBe(1);
    });
});

describe('linear', () => {
    it('holds the next steps until each before is done', () => {
        const { header, click, host, update, status } = render(Checkout);
        host.linear.set(true);
        update();
        click(header(2));
        expect(host.index()).toBe(0);
        expect(header(2).getAttribute('aria-disabled')).toBe('true');
        expect(status(2)).toBe('Step 3 of 4, not available yet');
        host.email.setValue('ada@example.com');
        update();
        // The gift note is optional: it holds nothing back.
        click(header(2));
        expect(host.index()).toBe(2);
    });

    it('shows why on Next: touches the form and marks the step in error', () => {
        const { root, click, host, update, mark, status } = render(Checkout);
        host.linear.set(true);
        update();
        click(root.querySelector('.next'));
        expect(host.index()).toBe(0);
        expect(host.email.touched).toBe(true);
        expect(mark(0)).toContain('duc-stepper__mark--error');
        expect(status(0)).toBe('Step 1 of 4, has an error');
        host.email.setValue('ada@example.com');
        update();
        click(root.querySelector('.next'));
        expect(host.index()).toBe(1);
    });

    it('marks a step without a form in error when Next finds it not completed', () => {
        const { host, update, stepper, mark } = render(Checkout);
        host.email.setValue('ada@example.com');
        host.linear.set(true);
        host.index.set(2);
        update();
        stepper().next();
        update();
        expect(host.index()).toBe(2);
        expect(mark(2)).toContain('--error');
        host.shipped.set(true);
        update();
        expect(mark(2)).not.toContain('--error');
    });

    it('keeps a done step closed when it is not editable', () => {
        const { header, click, host, update, stepper } = render(Checkout);
        host.email.setValue('ada@example.com');
        host.shippingEditable.set(false);
        host.shipped.set(true);
        host.linear.set(true);
        update();
        click(header(2));
        stepper().next();
        update();
        expect(host.index()).toBe(3);
        click(header(2));
        expect(host.index()).toBe(3);
    });

    it('starts again with reset()', () => {
        const { header, click, host, update, stepper, mark, panels } = render(Checkout);
        click(header(1));
        click(header(2));
        stepper().reset();
        update();
        expect(host.index()).toBe(0);
        expect(mark(1)).toContain('duc-stepper__mark--number');
        expect(panels().length).toBe(1);
    });
});

describe('edge cases', () => {
    it('passes over a disabled step: it holds nothing back, and Next goes past it', () => {
        const { root, click, host, header } = render(Edges);
        click(root.querySelector('.next'));
        expect(host.index()).toBe(2);
        expect(header(1).getAttribute('aria-disabled')).toBe('true');
    });

    it('does not count a step with an error as done, even marked completed', () => {
        const { host, update, header, click } = render(Edges);
        host.steps.set(['First', 'Faulty', 'Third']);
        update();
        click(header(1));
        click(header(2));
        expect(host.index()).toBe(1);
    });

    it('counts a disabled form as done', () => {
        const { header, click, stepper } = render(DisabledForm);
        click(header(1));
        expect(stepper().selectedIndex()).toBe(1);
    });

    it('keeps each step its own state when a step is added before it', () => {
        const { host, update, click, header, mark, root } = render(Edges);
        host.steps.set(['First', 'Second', 'Third']);
        update();
        click(header(1));
        expect(mark(0)).toContain('--done');
        // A step before them all: the visited step and the built panels move with their steps.
        host.steps.set(['Intro', 'First', 'Second', 'Third']);
        host.index.set(2);
        update();
        expect(mark(1)).toContain('--done');
        expect(mark(0)).toContain('--done');
        const built = [...root.querySelectorAll('.content')].map(each => each.textContent);
        expect(built).toEqual(['First', 'Second']);
    });

    it('stays on its open step as steps before it come and go', () => {
        const { host, update, root } = render(Edges);
        const selected = () =>
            root
                .querySelector('.duc-stepper__header--selected .duc-stepper__label')
                ?.textContent?.trim();
        host.steps.set(['First', 'Second', 'Third']);
        host.index.set(1);
        update();
        host.steps.set(['Second', 'Third']);
        update();
        expect([selected(), host.index()]).toEqual(['Second', 0]);
        host.steps.set(['Intro', 'First', 'Second', 'Third']);
        update();
        expect([selected(), host.index()]).toEqual(['Second', 2]);
    });

    it('shows on Next the step before the open one that is no longer done', () => {
        const { host, update, stepper, mark, click, header } = render(Checkout);
        host.linear.set(true);
        host.email.setValue('a@b.c');
        host.shipped.set(true);
        update();
        click(header(2));
        host.email.setValue('');
        host.shipped.set(true);
        stepper().next();
        update();
        expect(host.index()).toBe(2);
        expect(mark(0)).toContain('--error');
        expect(host.email.touched).toBe(true);
    });

    it('resets to the first step, with nothing visited', () => {
        const { host, update, stepper, mark } = render(Checkout);
        host.index.set(2);
        update();
        host.index.set(1);
        update();
        expect(mark(2)).toContain('--done');
        stepper().reset();
        update();
        expect(host.index()).toBe(0);
        expect([mark(1), mark(2)].join()).not.toContain('--done');
    });

    it('passes over a disabled first step in reset(), with no warning', () => {
        const { host, update, stepper } = render(Edges);
        host.steps.set(['Skipped', 'First', 'Third']);
        host.index.set(2);
        update();
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        stepper().reset();
        update();
        expect(host.index()).toBe(1);
        expect(warn).not.toHaveBeenCalled();
        warn.mockRestore();
    });

    it('moves focus out of a panel closed by its binding', async () => {
        const { root, fixture, header, host, update } = render(Edges);
        root.querySelector<HTMLButtonElement>('.next')?.focus();
        host.index.set(2);
        update();
        await fixture.whenStable();
        expect(document.activeElement).toBe(header(2));
    });

    it('moves focus to the open header when a Next in the panel closes it', async () => {
        const { root, fixture, header, update } = render(Edges);
        const next = root.querySelector<HTMLButtonElement>('.next');
        next?.focus();
        next?.click();
        update();
        await fixture.whenStable();
        expect(document.activeElement).toBe(header(2));
        expect(header(2).getAttribute('tabindex')).toBe('0');
        expect(header(0).getAttribute('tabindex')).toBe('-1');
    });

    it('keeps the tab stop on the open step after the arrows wandered', () => {
        const { header, press, root, update } = render(Edges);
        header(0).focus();
        press('ArrowRight');
        root.querySelector<HTMLButtonElement>('.next')?.click();
        update();
        expect(header(2).getAttribute('tabindex')).toBe('0');
    });

    it('draws nothing, and breaks nothing, with no steps', () => {
        const { host, update, root, stepper } = render(Edges);
        host.steps.set([]);
        update();
        expect(root.querySelectorAll('.duc-stepper__header').length).toBe(0);
        stepper().next();
        stepper().previous();
        stepper().reset();
        update();
        expect(stepper().selectedStep()).toBe(null);
    });
});

describe('defaults and parts', () => {
    it('is linear by default', () => {
        const { header, click, stepper } = render(StartingLater);
        expect(header(0).hasAttribute('role')).toBe(false);
        stepper().reset();
        click(header(2));
        expect(stepper().selectedIndex()).toBe(0);
        expect(header(2).getAttribute('aria-disabled')).toBe('true');
    });

    it('warns once in development of fewer than three steps or more than six', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const { host, update } = render(Edges);
        expect(warn).not.toHaveBeenCalled();
        host.steps.set(['First', 'Third']);
        update();
        host.steps.set(['First']);
        update();
        expect(warn).toHaveBeenCalledTimes(1);
        expect(String(warn.mock.calls[0]?.[0])).toContain('Use three to six');
        warn.mockRestore();
    });

    it('lays out the actions row, and its buttons work', () => {
        const { root, click, stepper } = render(WithActions);
        const actions = root.querySelector('durusu-step-actions');
        expect(actions?.classList).toContain('duc-stepper__actions');
        click(root.querySelector('.go'));
        expect(stepper().selectedIndex()).toBe(1);
        expect(root.querySelector('.go')?.getAttribute('type')).toBe('button');
    });

    it('gives an icon template the step’s index as its implicit value', () => {
        const { header } = render(WithActions);
        expect(header(2).querySelector('.implicit')?.textContent).toBe('2');
    });
});

describe('labels', () => {
    it('speaks another language', () => {
        const { header, status } = render(Checkout, [
            provideStepperLabels({
                optional: 'Facultatif',
                position: (position, total) => `Étape ${position} sur ${total}`
            }),
            provideStepperConfig({ orientation: 'vertical' })
        ]);
        expect(header(1).textContent).toContain('Facultatif');
        expect(status(0)).toBe('Étape 1 sur 4');
        expect(header(0).getAttribute('aria-expanded')).toBe('true');
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the stepper stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        const logger = { warn: (message: string) => warnings.push(message) };
        css = compile(here('./stepper.scss'), { ...options, logger }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('reads every token through its hook', () => {
        for (const token of [
            'mark-size',
            'mark-border-color',
            'connector-width',
            'header-border-radius',
            'active-mark-background-color',
            'done-mark-background-color',
            'invalid-mark-background-color',
            'invalid-label-text-color',
            'done-connector-color',
            'connector-fill-duration',
            'panel-enter-duration',
            'label-font',
            'description-font'
        ]) {
            expect(css).toContain(`var(--duc-stepper-${token}`);
        }
    });

    it('defaults to the design system values', () => {
        // A size, so a fixed length that `spacing-scale` leaves alone.
        expect(css).toContain('var(--duc-stepper-mark-size, 32px)');
        for (const [token, system] of [
            ['mark-border-radius', 'radius-full'],
            ['mark-border-color', 'outline'],
            ['mark-text-color', 'on-surface-muted'],
            ['label-text-color', 'on-surface-muted'],
            ['active-label-text-color', 'on-surface'],
            ['active-mark-background-color', 'primary'],
            ['active-mark-text-color', 'on-primary'],
            ['invalid-mark-background-color', 'danger'],
            ['invalid-label-text-color', 'danger'],
            ['connector-color', 'outline-subtle'],
            ['done-connector-color', 'primary'],
            ['hover-label-text-color', 'on-surface']
        ]) {
            expect(css).toContain(`var(--duc-stepper-${token}, var(--durusu-sys-${system}))`);
        }
        expect(css).toContain(
            'var(--duc-stepper-press-label-text-color, light-dark(color-mix(in oklab, var(--durusu-sys-primary), var(--durusu-sys-on-surface) 20%), var(--durusu-sys-primary)))'
        );
        expect(css).toContain('var(--durusu-sys-label-medium-font-size)/');
        expect(css).toContain('var(--durusu-sys-body-medium-font-size)/');
        expect(css).toContain(
            'var(--duc-stepper-connector-fill-easing, var(--durusu-sys-easing-move))'
        );
        expect(css).toContain(
            'var(--duc-stepper-connector-fill-duration, var(--durusu-sys-duration-250)'
        );
        expect(css).toContain('var(--duc-stepper-gap, 12px)');
        // The number is sized by its mark, not the type scale.
        expect(css).toContain(
            'var(--duc-stepper-mark-font, var(--durusu-sys-font-weight-medium) 0.875rem/var(--durusu-sys-label-medium-line-height) var(--durusu-sys-font-family))'
        );
    });

    it('fills a line from the step before, by scale, so it moves on the compositor', () => {
        expect(css).toMatch(/\.duc-stepper__connector::after \{[^}]*scale: 0 1/);
        expect(css).toMatch(/\.duc-stepper__connector--done::after \{\s*scale: 1 1/);
    });

    it('compacts by its own width', () => {
        expect(css).toContain('container: duc-stepper/inline-size');
        expect(css).toMatch(/@container duc-stepper \(inline-size < 32\.5rem\)/);
    });

    it('compacted, hides the other steps’ labels from sight only: each header keeps its name', () => {
        expect(css).not.toMatch(/\.duc-stepper__text \{\s*display: none/);
        expect(css).toMatch(
            /\.duc-stepper__header:not\(\.duc-stepper__header--selected\) \.duc-stepper__text \{[^}]*clip-path: inset\(50%\)/
        );
    });

    it('shows panels without motion where it is reduced', () => {
        expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*animation: none/);
    });
});

describe('stepper overrides', () => {
    const themeOnly = (body: string) =>
        compileString(`@use 'stepper/stepper-theme' as stepper;\n${body}`, options).css;

    it('writes a known token as its hook', () => {
        expect(themeOnly(`.t { @include stepper.overrides((mark-size: 2rem)); }`)).toContain(
            '--duc-stepper-mark-size: 2rem'
        );
    });

    it('fails the build on an earlier draft’s token', () => {
        for (const old of [
            'indicator-size',
            'selected-indicator-border-color',
            'header-text-color',
            'selected-label-font-weight',
            'optional-font-size',
            'header-gap'
        ]) {
            expect(() => themeOnly(`.t { @include stepper.overrides((${old}: red)); }`)).toThrow();
        }
    });

    it('is in the index, as stepper-overrides', () => {
        const themed = compileString(
            `@use 'index' as durusu;\n.t { @include durusu.stepper-overrides((gap: 4px)); }`,
            options
        ).css;
        expect(themed).toContain('--duc-stepper-gap: 4px');
    });
});

describe('a stepper whose room changes', () => {
    afterEach(() => {
        uninstallResizeObserverMock();
        vi.restoreAllMocks();
    });

    it('compacts by the width its labels take now, not the one a narrow row hid', async () => {
        installResizeObserverMock();
        let width = 300;
        // Under 520px the styles hide the labels, and the row takes 400px; whole it takes 800px.
        vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => width);
        vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(() =>
            width < 520 ? 400 : 800
        );
        const fixture = TestBed.createComponent(Checkout);
        fixture.autoDetectChanges();
        await fixture.whenStable();
        const host = required(
            (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('durusu-stepper')
        );
        const compact = async (next: number) => {
            width = next;
            resize(host, required(host.querySelector('.duc-stepper__list')));
            await fixture.whenStable();
            return host.classList.contains('duc-stepper--compact');
        };
        expect(await compact(300)).toBe(true);
        expect(await compact(600)).toBe(true);
        expect(await compact(900)).toBe(false);
    });
});
