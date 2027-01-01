import { ChangeDetectionStrategy, Component, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { Orientation, Size } from '@durusu/ui/common';
import { ToggleButton } from './toggle-button';
import { provideToggleButtonConfig } from './toggle-button-config';
import {
    groupedCheckedWarning,
    toggleButtonCountWarning,
    unnamedToggleGroupWarning,
    unnamedToggleButtonWarning,
    valuelessToggleButtonWarning
} from './toggle-button-errors';
import { ToggleGroup } from './toggle-group';
import { ToggleButtonChange } from './toggle-button-types';
import { ToggleButtonModule } from './toggle-button-module';

afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
});

function render<T>(component: Type<T>) {
    const fixture: ComponentFixture<T> = TestBed.createComponent(component);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();
    TestBed.tick();
    const root = fixture.nativeElement as HTMLElement;
    const toggles = () => [...root.querySelectorAll<HTMLButtonElement>('[durusuToggleButton]')];
    const toggle = (name: string) => {
        const found = toggles().find(
            item => item.textContent?.trim() === name || item.getAttribute('aria-label') === name
        );
        if (!found) throw new Error(`No toggle "${name}".`);
        return found;
    };
    const group = () => {
        const found = root.querySelector<HTMLElement>('durusu-toggle-group');
        if (!found) throw new Error('No group.');
        return found;
    };
    const set = (update: (host: T) => void) => {
        update(fixture.componentInstance);
        fixture.detectChanges();
    };
    const click = (name: string) => {
        toggle(name).click();
        fixture.detectChanges();
    };
    const key = (name: string, key: string, init: KeyboardEventInit = {}) => {
        const event = new KeyboardEvent('keydown', {
            key,
            bubbles: true,
            cancelable: true,
            ...init
        });
        toggle(name).dispatchEvent(event);
        fixture.detectChanges();
        return event;
    };
    return {
        fixture,
        host: fixture.componentInstance,
        root,
        toggles,
        toggle,
        group,
        set,
        click,
        key
    };
}

/** Silences and records development warnings. */
const silence = () => vi.spyOn(console, 'warn').mockImplementation(() => undefined);

@Component({
    imports: [ToggleButton],
    template: `
        <button
            durusuToggleButton
            [(checked)]="pinned"
            [size]="size()"
            [disabled]="disabled()"
            [disabledInteractive]="interactive()"
            (click)="clicks = clicks + 1"
        >
            Pin
        </button>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Standalone {
    readonly pinned = signal(false);
    readonly size = signal<Size | undefined>(undefined);
    readonly disabled = signal(false);
    readonly interactive = signal<boolean | undefined>(undefined);
    clicks = 0;
}

describe('a standalone toggle', () => {
    it('is a pressed button, never a submit, flipped by a click', () => {
        const { host, toggle, click } = render(Standalone);
        expect(toggle('Pin').getAttribute('type')).toBe('button');
        expect(toggle('Pin').getAttribute('aria-pressed')).toBe('false');
        expect(toggle('Pin').hasAttribute('role')).toBe(false);
        click('Pin');
        expect(host.pinned()).toBe(true);
        expect(toggle('Pin').getAttribute('aria-pressed')).toBe('true');
        expect(toggle('Pin').classList).toContain('duc-toggle-button--checked');
        click('Pin');
        expect(host.pinned()).toBe(false);
    });

    it('follows `checked` set in code', () => {
        const { toggle, set } = render(Standalone);
        set(host => host.pinned.set(true));
        expect(toggle('Pin').getAttribute('aria-pressed')).toBe('true');
    });

    it('is medium by default and takes a size', () => {
        const { toggle, set } = render(Standalone);
        expect(toggle('Pin').classList).toContain('duc-toggle-button--medium');
        set(host => host.size.set('large'));
        expect(toggle('Pin').classList).toContain('duc-toggle-button--large');
        expect(toggle('Pin').classList).not.toContain('duc-toggle-button--medium');
    });

    it('writes no radius modifier: the corner is the border-radius token', () => {
        const { toggle } = render(Standalone);
        expect([...toggle('Pin').classList].some(name => name.includes('--radius-'))).toBe(false);
    });

    it('is never a segment', () => {
        const { toggle } = render(Standalone);
        for (const modifier of ['grouped', 'first', 'last']) {
            expect(toggle('Pin').classList).not.toContain(`duc-toggle-button--${modifier}`);
        }
    });

    it('is natively disabled, and a click changes nothing', () => {
        const { host, toggle, set } = render(Standalone);
        set(host => host.disabled.set(true));
        expect(toggle('Pin').disabled).toBe(true);
        expect(toggle('Pin').classList).toContain('duc-toggle-button--disabled');
        expect(toggle('Pin').hasAttribute('aria-disabled')).toBe(false);
        expect(host.pinned()).toBe(false);
    });

    it('disabled but interactive: focusable, marked, and runs none of your clicks', () => {
        const { host, toggle, set, click } = render(Standalone);
        set(host => {
            host.disabled.set(true);
            host.interactive.set(true);
        });
        expect(toggle('Pin').disabled).toBe(false);
        expect(toggle('Pin').getAttribute('aria-disabled')).toBe('true');
        click('Pin');
        expect(host.pinned()).toBe(false);
        expect(host.clicks).toBe(0);
        toggle('Pin').focus();
        expect(document.activeElement).toBe(toggle('Pin'));
    });

    it('draws no ripple while the app’s ripples are off, the default', () => {
        const { toggle } = render(Standalone);
        expect(toggle('Pin').hasAttribute('data-duc-ripple')).toBe(false);
        expect(toggle('Pin').querySelector('.duc-ripple-layer')).toBeNull();
    });

    it('draws a hit area, hidden from assistive technology', () => {
        const { toggle } = render(Standalone);
        const element = toggle('Pin').querySelector('.duc-toggle-button__touch-target');
        expect(element?.getAttribute('aria-hidden')).toBe('true');
    });

    it('never shows a checkmark on its own', () => {
        const { toggle, click } = render(Standalone);
        click('Pin');
        expect(toggle('Pin').querySelector('.duc-toggle-button__checkmark')).toBeNull();
    });
});

@Component({
    imports: [ToggleButton],
    template: `
        <button durusuToggleButton rippleDisabled tabindex="3">Static</button>
        <button
            durusuToggleButton
            [tabIndex]="5"
            aria-disabled="false"
            disabled
            disabledInteractive
        >
            Bound
        </button>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Attributes {}

describe('a toggle’s attributes', () => {
    it('takes tabindex either way, and keeps your aria-disabled', () => {
        const { toggle } = render(Attributes);
        expect(toggle('Static').tabIndex).toBe(3);
        expect(toggle('Static').hasAttribute('data-duc-ripple')).toBe(false);
        expect(toggle('Bound').tabIndex).toBe(5);
        expect(toggle('Bound').getAttribute('aria-disabled')).toBe('false');
    });
});

@Component({
    imports: [ToggleGroup, ToggleButton],
    template: `
        <durusu-toggle-group
            aria-label="View"
            [(value)]="view"
            [disabled]="disabled()"
            [size]="size()"
            [orientation]="orientation()"
            [errorState]="invalid()"
            (selectionChange)="changes.push($event)"
        >
            <button durusuToggleButton value="day">Day</button>
            <button durusuToggleButton value="week" [disabled]="weekDisabled()">Week</button>
            <button durusuToggleButton value="month">Month</button>
        </durusu-toggle-group>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Single {
    readonly view = signal<string | null>('day');
    readonly disabled = signal(false);
    readonly weekDisabled = signal(false);
    readonly size = signal<Size | undefined>(undefined);
    readonly orientation = signal<Orientation>('horizontal');
    readonly invalid = signal<boolean | undefined>(undefined);
    readonly changes: ToggleButtonChange<string | null>[] = [];
}

describe('a single-selection group', () => {
    it('is a radio group of radios, the value the selected one', () => {
        const { group, toggle, toggles } = render(Single);
        expect(group().getAttribute('role')).toBe('radiogroup');
        expect(toggles().map(item => item.getAttribute('role'))).toEqual([
            'radio',
            'radio',
            'radio'
        ]);
        expect(toggle('Day').getAttribute('aria-checked')).toBe('true');
        expect(toggle('Week').getAttribute('aria-checked')).toBe('false');
        expect(toggle('Day').hasAttribute('aria-pressed')).toBe(false);
    });

    it('selects on a press, says so, and keeps the selection on a second press', () => {
        const { host, click } = render(Single);
        click('Week');
        expect(host.view()).toBe('week');
        expect(
            host.changes.map(change => [change.source.value(), change.checked, change.value])
        ).toEqual([['week', true, 'week']]);
        click('Week');
        expect(host.view()).toBe('week');
        expect(host.changes).toHaveLength(1);
    });

    it('follows a value set in code, and says nothing of it', () => {
        const { host, set, toggle } = render(Single);
        set(host => host.view.set('month'));
        expect(toggle('Month').getAttribute('aria-checked')).toBe('true');
        expect(host.changes).toEqual([]);
        set(host => host.view.set(null));
        expect(toggle('Month').getAttribute('aria-checked')).toBe('false');
    });

    it('keeps one tab stop, the selected toggle, and moves with the arrow keys', () => {
        const { host, toggles, key, toggle } = render(Single);
        expect(toggles().map(item => item.tabIndex)).toEqual([0, -1, -1]);
        toggle('Day').focus();
        key('Day', 'ArrowRight');
        expect(host.view()).toBe('week');
        expect(document.activeElement).toBe(toggle('Week'));
        expect(toggles().map(item => item.tabIndex)).toEqual([-1, 0, -1]);
        key('Week', 'End');
        expect(host.view()).toBe('month');
        key('Month', 'ArrowRight');
        expect(host.view()).toBe('day');
        key('Day', 'ArrowUp');
        expect(host.view()).toBe('month');
        key('Month', 'Home');
        expect(host.view()).toBe('day');
        key('Day', 'ArrowDown');
        expect(host.view()).toBe('week');
    });

    it('makes the first toggle the tab stop when none is selected', () => {
        const { set, toggles } = render(Single);
        set(host => host.view.set(null));
        expect(toggles().map(item => item.tabIndex)).toEqual([0, -1, -1]);
    });

    it('swaps left and right on a right-to-left page', () => {
        const { host, group, key, fixture } = render(Single);
        group().setAttribute('dir', 'rtl');
        group().setAttribute('dir', 'rtl');
        fixture.detectChanges();
        key('Day', 'ArrowLeft');
        expect(host.view()).toBe('week');
        key('Week', 'ArrowRight');
        expect(host.view()).toBe('day');
    });

    it('leaves a modified key, and keys it does not use, to the page', () => {
        const { host, key } = render(Single);
        for (const modifier of ['altKey', 'ctrlKey', 'metaKey', 'shiftKey']) {
            const event = key('Day', 'ArrowRight', { [modifier]: true });
            expect(event.defaultPrevented, modifier).toBe(false);
        }
        expect(key('Day', 'a').defaultPrevented).toBe(false);
        expect(host.view()).toBe('day');
    });

    it('passes a disabled toggle by, and disables every toggle when disabled', () => {
        const { host, set, key, toggle, toggles, group } = render(Single);
        set(host => host.weekDisabled.set(true));
        expect(toggle('Week').disabled).toBe(true);
        toggle('Day').focus();
        key('Day', 'ArrowRight');
        expect(host.view()).toBe('month');
        set(host => host.disabled.set(true));
        expect(toggles().every(item => item.disabled)).toBe(true);
        expect(group().getAttribute('aria-disabled')).toBe('true');
        expect(group().classList).toContain('duc-toggle-group--disabled');
    });

    it('marks its segments, and the first and last', () => {
        const { toggles } = render(Single);
        expect(toggles().every(item => item.classList.contains('duc-toggle-button--grouped'))).toBe(
            true
        );
        const places = toggles().map(item =>
            ['first', 'last'].filter(place =>
                item.classList.contains(`duc-toggle-button--${place}`)
            )
        );
        expect(places).toEqual([['first'], [], ['last']]);
    });

    it('sizes the group and every segment', () => {
        const { set, group, toggles } = render(Single);
        expect(group().classList).toContain('duc-toggle-group--medium');
        set(host => host.size.set('small'));
        expect(group().classList).toContain('duc-toggle-group--small');
        expect(toggles().every(item => item.classList.contains('duc-toggle-button--small'))).toBe(
            true
        );
    });

    it('stacks', () => {
        const { set, group } = render(Single);
        set(host => host.orientation.set('vertical'));
        expect(group().classList).toContain('duc-toggle-group--vertical');
    });

    it('shows the invalid state when told', () => {
        const { set, group } = render(Single);
        expect(group().hasAttribute('aria-invalid')).toBe(false);
        set(host => host.invalid.set(true));
        expect(group().getAttribute('aria-invalid')).toBe('true');
        expect(group().classList).toContain('duc-toggle-group--invalid');
    });
});

@Component({
    imports: [ToggleGroup, ToggleButton],
    template: `
        <durusu-toggle-group
            multiple
            showCheckmark
            aria-label="Days"
            [(value)]="days"
            (selectionChange)="changes.push($event)"
        >
            <button durusuToggleButton value="mon">Mon</button>
            <button durusuToggleButton value="tue">Tue</button>
            <button durusuToggleButton value="wed">Wed</button>
        </durusu-toggle-group>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Multiple {
    readonly days = signal<string[]>([]);
    readonly changes: ToggleButtonChange<string[]>[] = [];
}

describe('a multiple group', () => {
    it('is a group of pressed buttons, the value in page order', () => {
        const { host, group, toggle, click } = render(Multiple);
        expect(group().getAttribute('role')).toBe('group');
        expect(toggle('Mon').getAttribute('aria-pressed')).toBe('false');
        expect(toggle('Mon').hasAttribute('role')).toBe(false);
        click('Wed');
        click('Mon');
        expect(host.days()).toEqual(['mon', 'wed']);
        expect(toggle('Mon').getAttribute('aria-pressed')).toBe('true');
        click('Wed');
        expect(host.days()).toEqual(['mon']);
        expect(host.changes.map(change => change.checked)).toEqual([true, true, false]);
    });

    it('drops a value no toggle has at the next press', () => {
        const { host, set, click } = render(Multiple);
        set(host => host.days.set(['gone', 'tue']));
        click('Mon');
        expect(host.days()).toEqual(['mon', 'tue']);
    });

    it('has one tab stop, and the arrow keys move focus without selecting', () => {
        const { host, toggles, toggle, key } = render(Multiple);
        expect(toggles().map(item => item.tabIndex)).toEqual([0, -1, -1]);
        toggle('Mon').focus();
        expect(key('Mon', 'ArrowRight').defaultPrevented).toBe(true);
        expect(document.activeElement).toBe(toggle('Tue'));
        expect(host.days()).toEqual([]);
        key('Tue', 'End');
        expect(document.activeElement).toBe(toggle('Wed'));
        key('Wed', 'ArrowRight');
        expect(document.activeElement).toBe(toggle('Mon'));
        key('Mon', 'Home');
        expect(document.activeElement).toBe(toggle('Mon'));
    });

    it('keeps the tab stop on the toggle that focus last reached', () => {
        const { toggles, toggle, key, fixture } = render(Multiple);
        toggle('Mon').focus();
        key('Mon', 'ArrowRight');
        fixture.detectChanges();
        expect(toggles().map(item => item.tabIndex)).toEqual([-1, 0, -1]);
    });

    it('starts its tab stop on the first selected toggle', () => {
        const { toggles, set } = render(Multiple);
        set(host => host.days.set(['wed']));
        expect(toggles().map(item => item.tabIndex)).toEqual([-1, -1, 0]);
    });

    it('grows a checkmark in each toggle, shown once selected', () => {
        const { click, toggle } = render(Multiple);
        const mark = toggle('Mon').querySelector('.duc-toggle-button__checkmark');
        expect(mark?.getAttribute('aria-hidden')).toBe('true');
        click('Mon');
        expect(toggle('Mon').classList).toContain('duc-toggle-button--checked');
    });
});

@Component({
    imports: [ToggleGroup, ToggleButton],
    template: `
        <durusu-toggle-group
            aria-label="Alignment"
            allowEmpty
            [separated]="separated()"
            [errorState]="invalid()"
            [(value)]="align"
            (selectionChange)="changes.push($event)"
        >
            <button durusuToggleButton value="start">Start</button>
            <button durusuToggleButton value="center">Center</button>
            <button durusuToggleButton value="end">End</button>
        </durusu-toggle-group>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Emptiable {
    readonly align = signal<string | null>('center');
    readonly separated = signal(false);
    readonly invalid = signal(false);
    readonly changes: ToggleButtonChange<string | null>[] = [];
}

describe('a single group that can be emptied', () => {
    it('is a group of pressed buttons, since a radio cannot be unchecked', () => {
        const { group, toggle } = render(Emptiable);
        expect(group().getAttribute('role')).toBe('group');
        expect(group().hasAttribute('aria-required')).toBe(false);
        expect(toggle('Center').getAttribute('aria-pressed')).toBe('true');
        expect(toggle('Start').getAttribute('aria-pressed')).toBe('false');
        expect(toggle('Center').hasAttribute('role')).toBe(false);
        expect(toggle('Center').hasAttribute('aria-checked')).toBe(false);
    });

    it('clears the value when the selected toggle is pressed again', () => {
        const { host, click, toggle } = render(Emptiable);
        click('Center');
        expect(host.align()).toBeNull();
        expect(toggle('Center').getAttribute('aria-pressed')).toBe('false');
        expect(host.changes[0]).toMatchObject({ checked: false, value: null });
    });

    it('still holds one value at a time', () => {
        const { host, click, toggle } = render(Emptiable);
        click('End');
        expect(host.align()).toBe('end');
        expect(toggle('Center').getAttribute('aria-pressed')).toBe('false');
        expect(host.changes[0]).toMatchObject({ checked: true, value: 'end' });
    });

    it('moves focus with the arrow keys without selecting', () => {
        const { host, toggles, toggle, key } = render(Emptiable);
        expect(toggles().map(item => item.tabIndex)).toEqual([-1, 0, -1]);
        toggle('Center').focus();
        key('Center', 'ArrowRight');
        expect(document.activeElement).toBe(toggle('End'));
        expect(host.align()).toBe('center');
    });
});

describe('a separated group', () => {
    it('draws each toggle as a standalone one, in one group with one tab stop', () => {
        const { group, toggles, set } = render(Emptiable);
        expect(toggles().every(item => item.classList.contains('duc-toggle-button--grouped'))).toBe(
            true
        );
        set(host => host.separated.set(true));
        expect(group().classList).toContain('duc-toggle-group--separated');
        for (const item of toggles()) {
            expect(item.classList).not.toContain('duc-toggle-button--grouped');
            expect(item.classList).not.toContain('duc-toggle-button--first');
            expect(item.classList).not.toContain('duc-toggle-button--last');
        }
        expect(toggles().map(item => item.tabIndex)).toEqual([-1, 0, -1]);
        expect(group().getAttribute('role')).toBe('group');
    });

    it('keeps the group’s invalid state', () => {
        const { group, set } = render(Emptiable);
        set(host => {
            host.separated.set(true);
            host.invalid.set(true);
        });
        expect(group().classList).toContain('duc-toggle-group--invalid');
        expect(group().getAttribute('aria-invalid')).toBe('true');
    });
});

@Component({
    imports: [ToggleGroup, ToggleButton],
    template: `
        <durusu-toggle-group aria-label="Size" disabledInteractive [(value)]="size">
            <button durusuToggleButton value="s">S</button>
            <button durusuToggleButton value="m" disabled (click)="clicked = true">M</button>
            <button durusuToggleButton value="l">L</button>
        </durusu-toggle-group>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Interactive {
    readonly size = signal<string | null>('s');
    clicked = false;
}

describe('disabled but interactive in a group', () => {
    it('stays focusable, marked aria-disabled, and a press does nothing', () => {
        const { host, toggle, click } = render(Interactive);
        expect(toggle('M').disabled).toBe(false);
        expect(toggle('M').getAttribute('aria-disabled')).toBe('true');
        click('M');
        expect(host.clicked).toBe(false);
        expect(host.size()).toBe('s');
    });

    it('is reached by the arrow keys but not selected', () => {
        const { host, toggle, key } = render(Interactive);
        key('S', 'ArrowRight');
        expect(document.activeElement).toBe(toggle('M'));
        expect(host.size()).toBe('s');
        key('M', 'ArrowRight');
        expect(host.size()).toBe('l');
    });
});

@Component({
    imports: [ToggleGroup, ToggleButton, ReactiveFormsModule],
    template: `
        <durusu-toggle-group aria-label="Delivery" [formControl]="control">
            <button durusuToggleButton value="post">Post</button>
            <button durusuToggleButton value="pickup">Pickup</button>
        </durusu-toggle-group>
        <button type="button">Outside</button>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Reactive {
    // The validator itself, so the group can read `required` off it.
    readonly control = new FormControl<string | null>(null, Validators.required);
}

describe('in a reactive form', () => {
    it('writes, reads and disables with its control', () => {
        const { host, toggle, toggles, click, fixture } = render(Reactive);
        host.control.setValue('post');
        fixture.detectChanges();
        expect(toggle('Post').getAttribute('aria-checked')).toBe('true');
        click('Pickup');
        expect(host.control.value).toBe('pickup');
        host.control.disable();
        fixture.detectChanges();
        expect(toggles().every(item => item.disabled)).toBe(true);
    });

    it('is required by the validator, and touched only once focus leaves the group', () => {
        const { host, group, toggle, root, fixture } = render(Reactive);
        expect(group().getAttribute('aria-required')).toBe('true');
        toggle('Post').focus();
        toggle('Pickup').focus();
        expect(host.control.touched).toBe(false);
        root.querySelector<HTMLButtonElement>(
            'button[type="button"]:not([durusuToggleButton])'
        )?.focus();
        fixture.detectChanges();
        expect(host.control.touched).toBe(true);
        expect(group().getAttribute('aria-invalid')).toBe('true');
    });
});

@Component({
    imports: [ToggleGroup, ToggleButton, FormsModule],
    template: `
        <durusu-toggle-group multiple aria-label="Extras" [(ngModel)]="extras">
            <button durusuToggleButton value="wrap">Wrap</button>
            <button durusuToggleButton value="card">Card</button>
        </durusu-toggle-group>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class TemplateDriven {
    extras: string[] = ['card'];
}

describe('in a template-driven form', () => {
    it('binds ngModel', async () => {
        const { host, toggle, click, fixture } = render(TemplateDriven);
        await fixture.whenStable();
        fixture.detectChanges();
        expect(toggle('Card').getAttribute('aria-pressed')).toBe('true');
        click('Wrap');
        expect(host.extras).toEqual(['wrap', 'card']);
    });
});

@Component({
    imports: [ToggleGroup, ToggleButton],
    template: `
        <durusu-toggle-group aria-label="Configured">
            <button durusuToggleButton value="a">A</button>
            <button durusuToggleButton value="b" size="large">B</button>
        </durusu-toggle-group>
        <button durusuToggleButton>Alone</button>
    `,
    providers: [provideToggleButtonConfig({ size: 'small', showCheckmark: true })],
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Configured {}

@Component({
    imports: [ToggleGroup, ToggleButton],
    template: `
        <durusu-toggle-group aria-label="Plan" [(value)]="plan" [selectionFollowsFocus]="follows()">
            <button durusuToggleButton value="free">Free</button>
            <button durusuToggleButton value="pro">Pro</button>
        </durusu-toggle-group>
        <durusu-toggle-group aria-label="Configured plan" [(value)]="configured">
            <button durusuToggleButton value="free">Monthly</button>
            <button durusuToggleButton value="pro">Yearly</button>
        </durusu-toggle-group>
    `,
    providers: [provideToggleButtonConfig({ selectionFollowsFocus: false })],
    changeDetection: ChangeDetectionStrategy.OnPush
})
class FocusOnly {
    readonly plan = signal<string | null>('free');
    readonly configured = signal<string | null>('free');
    readonly follows = signal<boolean | undefined>(false);
}

describe('toggle button config', () => {
    it('moves focus without selecting when selection does not follow focus', () => {
        const { host, key, click, toggle, set } = render(FocusOnly);
        toggle('Free').focus();
        key('Free', 'ArrowRight');
        expect(document.activeElement).toBe(toggle('Pro'));
        expect(host.plan()).toBe('free');
        click('Pro');
        expect(host.plan()).toBe('pro');
        // The config applies where the group sets nothing.
        key('Monthly', 'ArrowRight');
        expect(document.activeElement).toBe(toggle('Yearly'));
        expect(host.configured()).toBe('free');
        // The group's input wins over the config.
        set(host => host.follows.set(true));
        key('Pro', 'ArrowLeft');
        expect(host.plan()).toBe('free');
    });

    it('takes its defaults from the provider; in a group, the group’s win', () => {
        const { toggle, group } = render(Configured);
        expect(group().classList).toContain('duc-toggle-group--small');
        expect(toggle('A').classList).toContain('duc-toggle-button--small');
        expect(toggle('A').querySelector('.duc-toggle-button__checkmark')).not.toBeNull();
        // The group's size wins over a segment's.
        expect(toggle('B').classList).toContain('duc-toggle-button--small');
        expect(toggle('Alone').classList).toContain('duc-toggle-button--small');
    });
});

describe('ToggleButtonModule', () => {
    it('brings the toggle and the group', () => {
        @Component({
            imports: [ToggleButtonModule],
            template: `
                <durusu-toggle-group aria-label="Module" [(value)]="value">
                    <button durusuToggleButton value="a">A</button>
                    <button durusuToggleButton value="b">B</button>
                </durusu-toggle-group>
            `,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class ModuleHost {
            readonly value = signal('a');
        }
        const { group, toggle } = render(ModuleHost);
        expect(group().getAttribute('role')).toBe('radiogroup');
        expect(toggle('A').getAttribute('aria-checked')).toBe('true');
    });
});

@Component({
    imports: [ToggleGroup, ToggleButton],
    template: `
        <durusu-toggle-group [(value)]="value">
            <button durusuToggleButton>One</button>
        </durusu-toggle-group>
        <durusu-toggle-group aria-label="Named" [(value)]="value">
            <button durusuToggleButton value="a" [checked]="true">A</button>
            <button durusuToggleButton value="b"><svg aria-hidden="true"></svg></button>
        </durusu-toggle-group>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Faulty {
    readonly value = signal<string | null>(null);
}

describe('development warnings', () => {
    it('names an unnamed group, a group of one, a checked segment and a nameless toggle', () => {
        const warn = silence();
        render(Faulty);
        const messages = warn.mock.calls.map(call => call[0] as string);
        expect(messages).toContain(unnamedToggleGroupWarning());
        expect(messages).toContain(toggleButtonCountWarning(1));
        expect(messages).toContain(groupedCheckedWarning());
        expect(messages).toContain(unnamedToggleButtonWarning());
        expect(messages.filter(message => message === unnamedToggleGroupWarning())).toHaveLength(1);
    });

    it('warns when a valueless toggle is pressed', () => {
        const warn = silence();
        const { click } = render(Faulty);
        warn.mockClear();
        click('One');
        expect(warn.mock.calls.map(call => call[0] as string)).toContain(
            valuelessToggleButtonWarning()
        );
    });

    it('counts six toggles as too many', () => {
        expect(toggleButtonCountWarning(6)).toContain('6 toggles');
        expect(toggleButtonCountWarning(1)).toContain('1 toggle.');
    });

    it('stays quiet for a well-formed group', () => {
        const warn = silence();
        render(Single);
        render(Multiple);
        expect(warn).not.toHaveBeenCalled();
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the toggle button stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./toggle-button.scss'), {
            ...options,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    // An unknown token has no fallback, so the property silently drops.
    it('reads only tokens it defines, with one corner for every size', () => {
        expect(css).not.toMatch(/var\(--duc-toggle-button-[a-z0-9-]+\)/);
        expect(css).toContain(
            'var(--duc-toggle-button-border-radius, var(--durusu-sys-radius-lg))'
        );
    });

    it('reads the engine’s system tokens, as the design system names them', () => {
        for (const reference of [
            'var(--duc-toggle-button-border-width, 1px)',
            'var(--duc-toggle-button-divider-width, 1px)',
            'var(--duc-toggle-button-background-color, var(--durusu-sys-surface))',
            'var(--duc-toggle-button-text-color, var(--durusu-sys-on-surface))',
            'var(--duc-toggle-button-border-color, var(--durusu-sys-outline))',
            'var(--duc-toggle-button-divider-color, var(--durusu-sys-outline))',
            'var(--duc-toggle-button-selected-background-color, color-mix(in oklch, var(--durusu-sys-primary) calc(var(--durusu-sys-opacity-hover) * 100%), transparent))',
            'var(--duc-toggle-button-selected-text-color, light-dark(color-mix(in oklch, var(--durusu-sys-primary), var(--durusu-sys-on-surface) 20%), var(--durusu-sys-primary)))',
            'var(--duc-focus-ring-color, var(--durusu-sys-primary))',
            'var(--duc-toggle-button-selected-segment-focus-ring-color, var(--durusu-sys-primary))',
            'var(--duc-toggle-button-invalid-border-color, var(--durusu-sys-danger))',
            'var(--duc-toggle-button-disabled-text-color,',
            'var(--duc-toggle-button-disabled-border-color,',
            'var(--duc-toggle-button-selected-disabled-background-color,',
            'var(--durusu-sys-opacity-disabled-content)',
            'var(--durusu-sys-opacity-disabled-container)',
            'var(--durusu-sys-opacity-hover)',
            'var(--durusu-sys-opacity-press)',
            'var(--duc-toggle-button-small-height, 2rem)',
            'var(--duc-toggle-button-medium-height, 2.25rem)',
            'var(--duc-toggle-button-large-height, 2.5rem)',
            'var(--duc-toggle-button-small-padding-inline, 12px)',
            'var(--duc-toggle-button-medium-padding-inline, 16px)',
            'var(--duc-toggle-button-large-padding-inline, 20px)',
            'var(--duc-toggle-button-small-icon-size, 1rem)',
            'var(--duc-toggle-button-medium-icon-size, 1.25rem)',
            'var(--duc-toggle-button-large-icon-size, 1.5rem)',
            'var(--duc-toggle-button-gap, 8px)',
            'var(--duc-toggle-button-font, var(--durusu-sys-font-weight-medium) var(--durusu-sys-label-medium-font-size)/var(--durusu-sys-label-medium-line-height) var(--durusu-sys-font-family))',
            'letter-spacing: var(--duc-toggle-button-letter-spacing, var(--durusu-sys-label-medium-letter-spacing))',
            'var(--duc-toggle-button-transition-duration, var(--durusu-sys-duration-150))',
            'var(--duc-toggle-button-transition-easing, var(--durusu-sys-easing-move))',
            'var(--duc-toggle-button-touch-target-size, 1.5rem)',
            'var(--duc-toggle-button-coarse-touch-target-size, 2.75rem)',
            'var(--duc-toggle-button-segment-focus-ring-offset, -2px)'
        ]) {
            expect(css, reference).toContain(reference);
        }
    });

    it('takes each size’s height from the control ladder', () => {
        expect(css).toContain('block-size: var(--duc-toggle-button-small-height, 2rem)');
        expect(css).toContain('block-size: var(--duc-toggle-button-medium-height, 2.25rem)');
        expect(css).toContain('block-size: var(--duc-toggle-button-large-height, 2.5rem)');
        expect(css).not.toMatch(/--_[\w-]+:/);
    });

    it('lays the state layer in the content’s own colour', () => {
        expect(css).toMatch(
            /:hover:not\(\.duc-toggle-button--disabled\) \{\s*background-color: color-mix\(in srgb, var\(--duc-toggle-button-background-color[^;]*, var\(--duc-toggle-button-text-color/
        );
        expect(css).not.toMatch(/overlay-color/);
    });

    it('draws the group’s edge in its segments, one height, one divider between two', () => {
        // The group draws no border of its own.
        expect(css).not.toMatch(/\.duc-toggle-group \{[^}]*border:/);
        expect(css).not.toMatch(/calc\(var\(--_height\) - 2/);
        expect(css).toMatch(
            /--grouped:not\(\.duc-toggle-button--checked\) \{\s*border-block-color: var\(--duc-toggle-button-border-color/
        );
        expect(css).not.toMatch(/margin-(inline|block)-start: calc\(-1/);
        expect(css).toMatch(
            /--grouped:not\(\.duc-toggle-button--last\) \{\s*border-inline-end-width: 0/
        );
        expect(css).toMatch(
            /--grouped:not\(\.duc-toggle-button--last\) \{\s*border-block-end-width: 0/
        );
        expect(css).toMatch(
            /--checked:not\(\.duc-toggle-button--disabled\) \+ \.duc-toggle-button--grouped \{\s*border-inline-start-color: var\(--duc-toggle-button-selected-border-color/
        );
    });

    it('gives a selected segment’s edge and dividers the selected edge colour, raised, its ring inside the edge', () => {
        expect(css).toMatch(/--grouped\.duc-toggle-button--checked \{\s*z-index: 1/);
        expect(css).toMatch(
            /--grouped:focus-visible \{[^}]*outline-offset: calc\(var\(--duc-toggle-button-segment-focus-ring-offset, -2px\) - var\(--duc-toggle-button-border-width/
        );
    });

    it('parts the toggles of a separated group by a token, and rings each when invalid', () => {
        expect(css).toMatch(
            /\.duc-toggle-group--separated \{[^}]*gap: var\(--duc-toggle-button-separated-gap, 8px\);/
        );
        expect(css).toMatch(
            /\.duc-toggle-group--invalid:not\(\.duc-toggle-group--separated\) \{\s*box-shadow:/
        );
        expect(css).toMatch(
            /\.duc-toggle-group--invalid\.duc-toggle-group--separated > \.duc-toggle-button:not\(\.duc-toggle-button--checked, \.duc-toggle-button--disabled\) \{\s*border-color:/
        );
    });

    it('keeps the corner in the border-radius token, with no radius modifiers', () => {
        expect(css).toContain(
            'var(--duc-toggle-button-border-radius, var(--durusu-sys-radius-lg))'
        );
        expect(css).not.toContain('--radius-');
    });

    it('keeps the selection in forced colours', () => {
        expect(css).toMatch(/forced-colors: active[\s\S]*--checked,[^{]*\{[^}]*SelectedItem/);
    });
});

describe('toggle button overrides', () => {
    const themeOnly = (body: string) =>
        compileString(`@use 'toggle-button/toggle-button-theme' as toggle;\n${body}`, options).css;

    it('writes a known token on the rule it is in', () => {
        const css = themeOnly(
            `.t { @include toggle.overrides((selected-background-color: red, border-radius: 0)); }`
        );
        expect(css).toMatch(/\.t \{[^}]*--duc-toggle-button-selected-background-color: red/);
        expect(css).toContain('--duc-toggle-button-border-radius: 0');
    });

    it('fails the build on an unknown token', () => {
        for (const unknown of ['overlay-color', 'medium-icon-gap', 'vertical-border-radius']) {
            expect(() => themeOnly(`@include toggle.overrides((${unknown}: 0));`), unknown).toThrow(
                /is not one of the component's tokens/
            );
        }
    }, 30_000);
});
