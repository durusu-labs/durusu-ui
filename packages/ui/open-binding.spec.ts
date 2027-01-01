// The two-way `open` every overlay has, and the events beside it. Bound the same way on each: set
// it and the overlay opens, clear it and it closes, close it by other means and it is cleared.

import { Component, signal, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { provideMotionConfig } from '@durusu/base/motion';
import { AlertDialogModule } from '@durusu/ui/alert-dialog';
import { AutocompleteModule } from '@durusu/ui/autocomplete';
import { ComboboxModule } from '@durusu/ui/combobox';
import { CommandMenuModule } from '@durusu/ui/command-menu';
import { DatepickerModule } from '@durusu/ui/datepicker';
import { DialogModule } from '@durusu/ui/dialog';
import { DrawerModule } from '@durusu/ui/drawer';
import { FloatingPanelModule } from '@durusu/ui/floating-panel';
import { MenuModule } from '@durusu/ui/menu';
import { PopoverModule } from '@durusu/ui/popover';
import { SelectModule } from '@durusu/ui/select';
import { TimepickerModule } from '@durusu/ui/timepicker';
import { TreeselectModule } from '@durusu/ui/treeselect';

/** An overlay's markup, and whether it can be disabled. */
interface Case {
    readonly markup: string;
    readonly disableable?: true;
}

const BOUND = '[(open)]="open" (opened)="seen.push(\'opened\')" (closed)="seen.push(\'closed\')"';
const trigger = (name: string) =>
    `[(${name}Open)]="open" (${name}Opened)="seen.push('opened')" (${name}Closed)="seen.push('closed')"`;

const CASES: Record<string, Case> = {
    dialog: {
        markup: `<durusu-dialog #it aria-label="A" ${BOUND}><ng-template>A</ng-template></durusu-dialog>`
    },
    'alert dialog': {
        markup: `<durusu-alert-dialog #it aria-label="A" ${BOUND}><ng-template>A</ng-template></durusu-alert-dialog>`
    },
    drawer: {
        markup: `<durusu-drawer #it aria-label="A" ${BOUND}><ng-template>A</ng-template></durusu-drawer>`
    },
    'floating panel': {
        markup: `<durusu-floating-panel #it label="A" ${BOUND}><ng-template>A</ng-template></durusu-floating-panel>`
    },
    'command menu': {
        markup: `<durusu-command-menu-dialog #it ${BOUND}><ng-template><durusu-command-menu><button commandMenuItem>A</button></durusu-command-menu></ng-template></durusu-command-menu-dialog>`
    },
    popover: {
        markup: `<button #it="popoverTrigger" [popoverTriggerFor]="p" ${trigger('popover')} [popoverDisabled]="disabled()">A</button><durusu-popover #p aria-label="A">A</durusu-popover>`,
        disableable: true
    },
    menu: {
        markup: `<button #it="menuTrigger" [menuTriggerFor]="m" ${trigger('menu')} [menuDisabled]="disabled()">A</button><durusu-menu #m><button menuItem>A</button></durusu-menu>`,
        disableable: true
    },
    select: {
        markup: `<durusu-select #it aria-label="A" ${BOUND} [disabled]="disabled()"><durusu-option value="a">A</durusu-option></durusu-select>`,
        disableable: true
    },
    combobox: {
        markup: `<durusu-combobox #it aria-label="A" [options]="['A']" ${BOUND} [disabled]="disabled()" />`,
        disableable: true
    },
    treeselect: {
        markup: `<durusu-treeselect #it aria-label="A" [nodes]="[{ key: 'a', label: 'A' }]" ${BOUND} [disabled]="disabled()" />`,
        disableable: true
    },
    datepicker: {
        markup: `<input aria-label="A" [datepickerInput]="it" /><durusu-datepicker #it ${BOUND} [disabled]="disabled()" />`,
        disableable: true
    },
    timepicker: {
        markup: `<input aria-label="A" [timepickerInput]="it" /><durusu-timepicker #it ${BOUND} [disabled]="disabled()" />`,
        disableable: true
    },
    autocomplete: {
        markup: `<input #it="autocompleteTrigger" aria-label="A" [autocompleteTriggerFor]="a" [(autocompleteOpen)]="open" [autocompleteDisabled]="disabled()" /><durusu-autocomplete #a (opened)="seen.push('opened')" (closed)="seen.push('closed')">@for (option of options(); track option) {<durusu-option [value]="option">{{ option }}</durusu-option>}</durusu-autocomplete>`,
        disableable: true
    }
};

@Component({
    imports: [
        AlertDialogModule,
        AutocompleteModule,
        ComboboxModule,
        CommandMenuModule,
        DatepickerModule,
        DialogModule,
        DrawerModule,
        FloatingPanelModule,
        MenuModule,
        PopoverModule,
        SelectModule,
        TimepickerModule,
        TreeselectModule
    ],
    template: ''
})
class Host {
    readonly open = signal(false);
    readonly disabled = signal(false);
    readonly options = signal<readonly string[]>(['a']);
    readonly seen: string[] = [];
    readonly it = viewChild.required<{ open: unknown; close(): void }>('it');
}

let fixture: ComponentFixture<Host>;
let host: Host;

const panels = () => document.querySelectorAll('.dub-overlay__panel > *').length;

async function settle(): Promise<void> {
    for (let i = 0; i < 4; i++) {
        fixture.detectChanges();
        await fixture.whenStable();
        await new Promise(resolve => setTimeout(resolve));
    }
}

function render({ markup }: Case, setup?: (host: Host) => void): Promise<void> {
    TestBed.overrideComponent(Host, { set: { template: markup } });
    fixture = TestBed.createComponent(Host);
    host = fixture.componentInstance;
    setup?.(host);
    document.body.append(fixture.nativeElement as HTMLElement);
    return settle();
}

beforeEach(() => {
    // jsdom lays nothing out, so it has nothing to scroll.
    Element.prototype.scrollIntoView = () => undefined;
    TestBed.configureTestingModule({
        providers: [provideMotionConfig({ animationsDisabled: true })]
    });
});

afterEach(() => {
    fixture.destroy();
    document.body.replaceChildren();
});

describe.each(Object.entries(CASES))('%s', (_, each) => {
    it('opens and closes as `open` is set, with an event for each', async () => {
        await render(each);
        expect(panels()).toBe(0);
        expect(host.seen).toEqual([]);

        host.open.set(true);
        await settle();
        expect(panels()).toBe(1);
        expect(host.open()).toBe(true);
        expect(host.seen).toEqual(['opened']);

        host.open.set(false);
        await settle();
        expect(panels()).toBe(0);
        expect(host.open()).toBe(false);
        expect(host.seen).toEqual(['opened', 'closed']);

        // Again, so nothing is left from the first time.
        host.open.set(true);
        await settle();
        expect(panels()).toBe(1);
        expect(host.open()).toBe(true);
    });

    it('starts open, and clears `open` once closed by other means', async () => {
        await render(each, ({ open }) => open.set(true));
        expect(panels()).toBe(1);
        expect(host.open()).toBe(true);

        host.it().close();
        await settle();
        expect(panels()).toBe(0);
        expect(host.open()).toBe(false);
        expect(host.seen).toEqual(['opened', 'closed']);
    });
});

describe.each(Object.entries(CASES).filter(([, { disableable }]) => disableable))(
    'a disabled %s',
    (_, each) => {
        it('refuses to open, and clears `open`', async () => {
            await render(each, ({ open, disabled }) => {
                open.set(true);
                disabled.set(true);
            });
            expect(panels()).toBe(0);
            expect(host.open()).toBe(false);

            // Once it can open, `open` works as before.
            host.disabled.set(false);
            await settle();
            expect(panels()).toBe(0);
            host.open.set(true);
            await settle();
            expect(panels()).toBe(1);

            host.disabled.set(true);
            await settle();
            expect(panels()).toBe(0);
            expect(host.open()).toBe(false);
        });

        it('says so when it opens by other means', async () => {
            await render(each);
            (host.it().open as () => void)();
            await settle();
            expect(panels()).toBe(1);
            expect(host.open()).toBe(true);
        });
    }
);

describe('an autocomplete asked to open with no suggestions', () => {
    it('opens once they arrive', async () => {
        await render(CASES['autocomplete'] as Case, ({ open, options }) => {
            options.set([]);
            open.set(true);
        });
        expect(panels()).toBe(0);
        expect(host.open()).toBe(true);
        host.options.set(['a']);
        await settle();
        expect(panels()).toBe(1);
        expect(host.open()).toBe(true);
    });

    it('stays closed once `open` is cleared', async () => {
        await render(CASES['autocomplete'] as Case, ({ open, options }) => {
            options.set([]);
            open.set(true);
        });
        host.open.set(false);
        await settle();
        host.options.set(['a']);
        await settle();
        expect(panels()).toBe(0);
        expect(host.open()).toBe(false);
    });
});
