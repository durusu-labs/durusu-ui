import {
    reflectComponentType,
    ChangeDetectionStrategy,
    Component,
    CUSTOM_ELEMENTS_SCHEMA,
    EnvironmentProviders,
    Provider,
    signal,
    Type
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { form, FormField, required } from '@angular/forms/signals';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { LiveAnnouncer } from '@durusu/base/a11y';
import { provideMotionConfig } from '@durusu/base/motion';
import { FieldModule } from '@durusu/ui/field';
import { InputGroupModule } from '@durusu/ui/input-group';
import { Chip } from './chip';
import { ChipGrid } from './chip-grid';
import { ChipInput } from './chip-input';
import { ChipListbox } from './chip-listbox';
import { ChipSet } from './chip-set';
import { provideChipsConfig, provideChipsLabels } from './chips-config';
import { unnamedChipGridWarning } from './chips-errors';
import { ChipInputEnd, ChipListboxChange } from './chips-types';
import { ChipsModule } from './chips-module';
import { ChipFilter } from './chip-filter';
import * as api from './index';

/** Turns motion off, so removals and panels happen at once. */
const ANIMATIONS_OFF: EnvironmentProviders = provideMotionConfig({ animationsDisabled: true });

/** Captures announcements without a live region. */
const announced: string[] = [];
const ANNOUNCER: Provider = {
    provide: LiveAnnouncer,
    useValue: { announce: (message: string) => announced.push(message) }
};

beforeEach(() => {
    announced.length = 0;
    TestBed.configureTestingModule({ providers: [ANNOUNCER, ANIMATIONS_OFF] });
});

afterEach(() => {
    TestBed.resetTestingModule();
    document.body.replaceChildren();
});

function render<T>(component: Type<T>, providers: (Provider | EnvironmentProviders)[] = []) {
    TestBed.configureTestingModule({ providers });
    const fixture: ComponentFixture<T> = TestBed.createComponent(component);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const chips = () => [...root.querySelectorAll<HTMLElement>('durusu-chip')];
    const chip = (name: string) => {
        const found = chips().find(each => each.textContent?.trim() === name);
        if (!found) throw new Error(`No chip "${name}".`);
        return found;
    };
    const update = () => {
        fixture.detectChanges();
        fixture.detectChanges();
    };
    const set = (change: (host: T) => void) => {
        change(fixture.componentInstance);
        update();
    };
    const press = (target: Element, key: string, init: KeyboardEventInit = {}) => {
        const event = new KeyboardEvent('keydown', {
            key,
            bubbles: true,
            cancelable: true,
            ...init
        });
        target.dispatchEvent(event);
        update();
        return event;
    };
    const click = (target: Element) => {
        (target as HTMLElement).click();
        update();
    };
    return {
        fixture,
        host: fixture.componentInstance,
        root,
        chips,
        chip,
        set,
        press,
        click,
        update
    };
}

/** Returns an element's or class string's classes as a set, since bindings keep no order. */
const classes = (from: Element | string) =>
    new Set(typeof from === 'string' ? from.split(' ') : [...from.classList]);
const names = (elements: readonly Element[]) => elements.map(each => each.textContent?.trim());
const removeButton = (chip: Element) => chip.querySelector<HTMLButtonElement>('.duc-chip__remove');

@Component({
    imports: [ChipsModule],
    template: `
        <durusu-chip
            [removable]="removable()"
            [disabled]="disabled()"
            [appearance]="appearance()"
            [color]="color()"
            (removed)="removed.push($event)"
            >Angular</durusu-chip
        >
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Standalone {
    readonly removable = signal(false);
    readonly disabled = signal(false);
    readonly appearance = signal<'outlined' | 'tonal' | 'filled' | undefined>(undefined);
    readonly color = signal<'danger' | undefined>(undefined);
    readonly removed: unknown[] = [];
}

describe('a chip on its own', () => {
    it('shows text, and takes no focus', () => {
        const { chip } = render(Standalone);
        const angular = chip('Angular');
        expect(angular.getAttribute('role')).toBeNull();
        expect(angular.hasAttribute('tabindex')).toBe(false);
        expect(removeButton(angular)).toBeNull();
        // Outlined is the default, and no colour role adds no modifier.
        expect(classes(chip('Angular'))).toEqual(classes('duc-chip duc-chip--outlined'));
    });

    it('draws its appearance and colour role as modifiers', () => {
        const { chip, set } = render(Standalone);
        set(host => {
            host.appearance.set('tonal');
            host.color.set('danger');
        });
        expect(classes(chip('Angular'))).toEqual(
            classes('duc-chip duc-chip--tonal duc-chip--danger')
        );
    });

    it('falls back to the config', () => {
        const { chip } = render(Standalone, [
            provideChipsConfig({ appearance: 'filled', color: 'info' })
        ]);
        expect(classes(chip('Angular'))).toEqual(
            classes('duc-chip duc-chip--filled duc-chip--info')
        );
    });

    it('has no size: one height, as the design system’s chips', () => {
        const { chip } = render(Standalone);
        expect(chip('Angular').getAttribute('ng-reflect-size')).toBeNull();
        const inputs = reflectComponentType(api.Chip)?.inputs.map(each => each.templateName) ?? [];
        expect(inputs).not.toContain('size');
        expect(inputs).toContain('appearance');
    });

    it('removable: a tab stop, a named remove button, and Delete', () => {
        const { host, chip, set, press, click } = render(Standalone);
        set(each => each.removable.set(true));
        const angular = chip('Angular');
        expect(angular.getAttribute('tabindex')).toBe('0');
        const button = removeButton(angular);
        expect(button?.getAttribute('aria-label')).toBe('Remove Angular');
        expect(button?.getAttribute('tabindex')).toBe('-1');
        if (button) click(button);
        press(angular, 'Delete');
        // Held down, it removes once.
        press(angular, 'Backspace', { repeat: true });
        expect(host.removed).toEqual(['Angular', 'Angular']);
        expect(announced).toEqual(['Angular removed', 'Angular removed']);
    });

    it('names its remove button in the labels given', () => {
        const { chip, set } = render(Standalone, [
            provideChipsLabels({ remove: label => `Retirer ${label}` })
        ]);
        set(host => host.removable.set(true));
        expect(removeButton(chip('Angular'))?.getAttribute('aria-label')).toBe('Retirer Angular');
    });

    it('a press on the remove button keeps focus where it is', () => {
        const { chip, set } = render(Standalone);
        set(host => host.removable.set(true));
        const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
        removeButton(chip('Angular'))?.dispatchEvent(down);
        expect(down.defaultPrevented).toBe(true);
    });

    it('disabled: neither the button nor Delete removes it', () => {
        const { host, chip, set, press } = render(Standalone);
        set(each => {
            each.removable.set(true);
            each.disabled.set(true);
        });
        const angular = chip('Angular');
        expect(angular.getAttribute('aria-disabled')).toBe('true');
        expect(removeButton(angular)?.disabled).toBe(true);
        press(angular, 'Delete');
        expect(host.removed).toEqual([]);
    });
});

describe('a chip’s icons', () => {
    it('sit before the label, or after it with ="end"', () => {
        @Component({
            imports: [ChipsModule],
            template: `
                <durusu-chip>
                    <span chipIcon="end" class="count">3</span>
                    Jackets
                    <svg chipIcon class="lead"></svg>
                </durusu-chip>
            `,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Icons {}
        const { chips } = render(Icons);
        const [jackets] = chips();
        const action = jackets?.querySelector('.duc-chip__action');
        const order = [...(action?.children ?? [])].map(each =>
            each.classList.contains('count') ? 'count' : each.classList[0]
        );
        expect(order).toEqual(['duc-chip__leading', 'duc-chip__label', 'count']);
        expect(jackets?.querySelector('.duc-chip__leading .lead')).not.toBeNull();
        expect(jackets?.querySelector('.count')?.classList).toContain('duc-chip__icon--end');
    });

    it('warn of a side that is neither start nor end', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        @Component({
            imports: [ChipsModule],
            template: `<durusu-chip><svg chipIcon="middle"></svg>Jackets</durusu-chip>`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Unknown {}
        const { chips } = render(Unknown);
        expect(warn.mock.calls.some(call => String(call[0]).includes('is not a side'))).toBe(true);
        // Placed at the start.
        expect(chips()[0]?.querySelector('.duc-chip__leading svg')).not.toBeNull();
        warn.mockRestore();
    });
});

@Component({
    imports: [ChipsModule],
    // The chip takes a badge by its element name alone.
    schemas: [CUSTOM_ELEMENTS_SCHEMA],
    template: `
        <button durusuChip (click)="clicks.push('weather')">Weather this weekend</button>
        <button durusuChip type="submit">Send</button>
        <button durusuChip [(selected)]="liked" [disabled]="disabled()">
            Like <durusu-badge>12</durusu-badge>
        </button>
        <a durusuChip href="#docs" [disabled]="linkDisabled()" (click)="clicks.push('link')"
            >Docs</a
        >
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Actions {
    readonly liked = signal(false);
    readonly disabled = signal(false);
    readonly linkDisabled = signal(false);
    readonly clicks: string[] = [];
}

describe('a button or link chip', () => {
    const button = (root: HTMLElement, text: string) => {
        const found = [...root.querySelectorAll<HTMLElement>('button[durusuChip]')].find(each =>
            each.textContent?.includes(text)
        );
        if (!found) throw new Error(`No button chip "${text}".`);
        return found;
    };

    it('is a button that submits no form, unless told, with its own role and focus', () => {
        const { host, root, click } = render(Actions);
        const weather = button(root, 'Weather');
        expect(weather.getAttribute('type')).toBe('button');
        expect(button(root, 'Send').getAttribute('type')).toBe('submit');
        expect(weather.hasAttribute('role')).toBe(false);
        expect(weather.hasAttribute('tabindex')).toBe(false);
        expect(weather.classList).toContain('duc-chip--interactive');
        click(weather);
        expect(host.clicks).toEqual(['weather']);
    });

    it('bound to [(selected)], is a toggle, said pressed', () => {
        const { host, root, click } = render(Actions);
        const like = button(root, 'Like');
        expect(like.getAttribute('aria-pressed')).toBe('false');
        expect(button(root, 'Weather').hasAttribute('aria-pressed')).toBe(false);
        click(like);
        expect(host.liked()).toBe(true);
        expect(like.getAttribute('aria-pressed')).toBe('true');
        expect(like.classList).toContain('duc-chip--selected');
        click(like);
        expect(host.liked()).toBe(false);
    });

    it('a toggle shows the leading check as it is pressed; a plain button none', () => {
        const { root } = render(Actions);
        expect(button(root, 'Like').querySelector('.duc-chip__checkmark')).not.toBeNull();
        expect(button(root, 'Like').classList).toContain('duc-chip--checkmark');
        expect(button(root, 'Weather').querySelector('.duc-chip__checkmark')).toBeNull();
    });

    it('a toggle’s check follows the config', () => {
        const { root } = render(Actions, [provideChipsConfig({ showCheckmark: false })]);
        expect(button(root, 'Like').querySelector('.duc-chip__checkmark')).toBeNull();
    });

    it('disabled, a button is natively so, and does not flip', () => {
        const { host, root, set } = render(Actions);
        set(each => each.disabled.set(true));
        const like = button(root, 'Like');
        expect(like.hasAttribute('disabled')).toBe(true);
        expect(like.hasAttribute('aria-disabled')).toBe(false);
        like.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        expect(host.liked()).toBe(false);
    });

    it('disabled, a link leaves the tab order and goes nowhere', () => {
        const { host, root, set } = render(Actions);
        set(each => each.linkDisabled.set(true));
        const link = root.querySelector<HTMLAnchorElement>('a[durusuChip]');
        expect(link?.getAttribute('aria-disabled')).toBe('true');
        expect(link?.getAttribute('tabindex')).toBe('-1');
        const press = new MouseEvent('click', { bubbles: true, cancelable: true });
        link?.dispatchEvent(press);
        expect(press.defaultPrevented).toBe(true);
        expect(host.clicks).toEqual([]);
    });

    it('takes a badge at its end', () => {
        const { root } = render(Actions);
        const action = button(root, 'Like').querySelector('.duc-chip__action');
        expect(action?.lastElementChild?.tagName).toBe('DURUSU-BADGE');
        expect(button(root, 'Like').querySelector('.duc-chip__label')?.textContent?.trim()).toBe(
            'Like'
        );
    });
});

@Component({
    imports: [ChipsModule],
    template: `
        <durusu-chip-set aria-label="Suggestions">
            @for (suggestion of suggestions; track suggestion) {
                <button durusuChip (click)="picked = suggestion">{{ suggestion }}</button>
            }
        </durusu-chip-set>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Suggestions {
    readonly suggestions = ['Weather', 'News', 'Traffic'];
    picked = '';
}

describe('button chips in a set', () => {
    it('make a group, one tab stop, the arrows between them', () => {
        const { root, chips, press } = render(Suggestions);
        const set = root.querySelector('.duc-chip-set__list');
        expect(set?.getAttribute('role')).toBe('group');
        expect(chips().length).toBe(0);
        const buttons = [...root.querySelectorAll<HTMLButtonElement>('button[durusuChip]')];
        expect(buttons.every(each => !each.hasAttribute('role'))).toBe(true);
        expect(buttons.map(each => each.getAttribute('tabindex'))).toEqual(['0', '-1', '-1']);
        buttons[0]?.focus();
        if (buttons[0]) press(buttons[0], 'ArrowRight');
        expect(document.activeElement).toBe(buttons[1]);
        expect(buttons.map(each => each.getAttribute('tabindex'))).toEqual(['-1', '0', '-1']);
    });

    it('leave Enter to the button', () => {
        const { root, press } = render(Suggestions);
        const [weather] = [...root.querySelectorAll<HTMLButtonElement>('button[durusuChip]')];
        if (!weather) throw new Error('No chip.');
        expect(press(weather, 'Enter').defaultPrevented).toBe(false);
    });
});

describe('a chip that can hold no button', () => {
    it('warns of `removable`, and shows none', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        @Component({
            imports: [ChipsModule],
            template: `<button durusuChip removable>Send</button>`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class RemovableButton {}
        const { root } = render(RemovableButton);
        expect(root.querySelector('.duc-chip__remove')).toBeNull();
        expect(warn.mock.calls.some(call => String(call[0]).includes('can hold no button'))).toBe(
            true
        );
        warn.mockRestore();
    });

    it('warns of a button chip in a listbox', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        @Component({
            imports: [ChipsModule],
            template: `<durusu-chip-listbox><button durusuChip>Thai</button></durusu-chip-listbox>`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class ButtonInListbox {}
        render(ButtonInListbox);
        expect(warn.mock.calls.some(call => String(call[0]).includes('belongs on its own'))).toBe(
            true
        );
        warn.mockRestore();
    });
});

@Component({
    imports: [ChipsModule],
    template: `
        <durusu-chip-set aria-label="Skills" [color]="color()" [disabled]="disabled()">
            @for (skill of skills(); track skill) {
                <durusu-chip
                    [removable]="removable()"
                    [disabled]="skill === disabledSkill()"
                    (removed)="drop(skill)"
                    >{{ skill }}</durusu-chip
                >
            }
        </durusu-chip-set>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Skills {
    readonly skills = signal(['Angular', 'Sass', 'RxJS', 'Vitest']);
    readonly removable = signal(true);
    readonly disabled = signal(false);
    readonly disabledSkill = signal<string | null>(null);
    readonly color = signal<'success' | undefined>(undefined);
    /** Whether `removed` takes the chip out; a confirmation may keep it. */
    keep = false;

    drop(skill: string): void {
        if (!this.keep) this.skills.update(all => all.filter(each => each !== skill));
    }
}

describe('a chip set', () => {
    const tabStops = (chips: HTMLElement[]) =>
        names(chips.filter(each => each.getAttribute('tabindex') === '0'));

    it('is a list of list items, its colour each chip’s', () => {
        const { root, chip, set } = render(Skills);
        const list = root.querySelector('.duc-chip-set__list');
        expect(list?.getAttribute('role')).toBe('list');
        expect(chip('Sass').getAttribute('role')).toBe('listitem');
        set(host => host.color.set('success'));
        expect(chip('Sass').classList).toContain('duc-chip--success');
    });

    it('chips that only show text take no focus', () => {
        const { chips, set } = render(Skills);
        set(host => host.removable.set(false));
        expect(chips().every(each => !each.hasAttribute('tabindex'))).toBe(true);
    });

    it('is one tab stop; the arrows move it, round the ends, past disabled chips', () => {
        const { chips, chip, set, press } = render(Skills);
        expect(tabStops(chips())).toEqual(['Angular']);
        set(host => host.disabledSkill.set('Sass'));
        chip('Angular').focus();
        press(chip('Angular'), 'ArrowRight');
        expect(document.activeElement).toBe(chip('RxJS'));
        expect(tabStops(chips())).toEqual(['RxJS']);
        press(chip('RxJS'), 'ArrowDown');
        expect(document.activeElement).toBe(chip('Vitest'));
        press(chip('Vitest'), 'ArrowRight');
        expect(document.activeElement).toBe(chip('Angular'));
        press(chip('Angular'), 'End');
        expect(document.activeElement).toBe(chip('Vitest'));
        press(chip('Vitest'), 'Home');
        expect(document.activeElement).toBe(chip('Angular'));
    });

    it('Delete passes focus on; Backspace back', async () => {
        const { fixture, chip, press } = render(Skills);
        chip('Sass').focus();
        press(chip('Sass'), 'Delete');
        await fixture.whenStable();
        expect(document.activeElement).toBe(chip('RxJS'));
        press(chip('RxJS'), 'Backspace');
        await fixture.whenStable();
        expect(document.activeElement).toBe(chip('Angular'));
    });

    it('the last chip removed passes focus back', async () => {
        const { fixture, chip, chips, press } = render(Skills);
        chip('Vitest').focus();
        press(chip('Vitest'), 'Delete');
        await fixture.whenStable();
        expect(document.activeElement).toBe(chip('RxJS'));
        expect(names(chips())).toEqual(['Angular', 'Sass', 'RxJS']);
    });

    it('a chip `removed` keeps keeps focus', async () => {
        const { fixture, host, chip, press } = render(Skills);
        host.keep = true;
        chip('Sass').focus();
        press(chip('Sass'), 'Delete');
        await fixture.whenStable();
        expect(document.activeElement).toBe(chip('Sass'));
    });

    it('disabled, disables every chip', () => {
        const { chips, set } = render(Skills);
        set(host => host.disabled.set(true));
        expect(chips().every(each => each.getAttribute('aria-disabled') === 'true')).toBe(true);
    });
});

@Component({
    imports: [ChipsModule],
    template: `
        <durusu-chip-listbox
            aria-label="Cuisine"
            [multiple]="multiple()"
            [required]="required()"
            [showCheckmark]="checkmark()"
            [(value)]="value"
            (selectionChange)="changes.push($event)"
        >
            <durusu-chip value="thai">Thai</durusu-chip>
            <durusu-chip value="mexican">Mexican</durusu-chip>
            <durusu-chip value="greek" [disabled]="greekDisabled()">Greek</durusu-chip>
            <durusu-chip>Vegan</durusu-chip>
        </durusu-chip-listbox>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Cuisine {
    readonly multiple = signal(false);
    readonly required = signal(false);
    readonly checkmark = signal<boolean | undefined>(undefined);
    readonly greekDisabled = signal(false);
    readonly value = signal<unknown>(null);
    readonly changes: ChipListboxChange[] = [];
}

describe('a chip listbox', () => {
    const selected = (chips: HTMLElement[]) =>
        names(chips.filter(each => each.getAttribute('aria-selected') === 'true'));

    it('is a listbox of options', () => {
        const { root, chip } = render(Cuisine);
        const listbox = root.querySelector('.duc-chip-listbox__list');
        expect(listbox?.getAttribute('role')).toBe('listbox');
        expect(listbox?.getAttribute('aria-multiselectable')).toBe('false');
        expect(listbox?.getAttribute('aria-orientation')).toBe('horizontal');
        expect(chip('Thai').getAttribute('role')).toBe('option');
        expect(chip('Thai').getAttribute('aria-selected')).toBe('false');
        expect(chip('Thai').classList).toContain('duc-chip--interactive');
    });

    it('picks one; a press on it again unpicks it', () => {
        const { host, chip, chips, click } = render(Cuisine);
        click(chip('Thai'));
        expect(host.value()).toBe('thai');
        click(chip('Mexican'));
        expect(selected(chips())).toEqual(['Mexican']);
        click(chip('Mexican'));
        expect(host.value()).toBeNull();
        expect(host.changes.map(({ selected: on, value }) => [on, value])).toEqual([
            [true, 'thai'],
            [true, 'mexican'],
            [false, null]
        ]);
    });

    it('required, a single choice stays made', () => {
        const { host, chip, set, click } = render(Cuisine);
        set(each => each.required.set(true));
        click(chip('Thai'));
        click(chip('Thai'));
        expect(host.value()).toBe('thai');
    });

    it('a chip with no value stands for its text', () => {
        const { host, chip, click } = render(Cuisine);
        click(chip('Vegan'));
        expect(host.value()).toBe('Vegan');
    });

    it('multiple: in the order picked; Space and Enter; Ctrl+A all or none', () => {
        const { host, chip, set, press } = render(Cuisine);
        set(each => each.multiple.set(true));
        press(chip('Mexican'), ' ');
        press(chip('Thai'), 'Enter');
        expect(host.value()).toEqual(['mexican', 'thai']);
        // Held down, it chooses once.
        press(chip('Thai'), ' ', { repeat: true });
        expect(host.value()).toEqual(['mexican', 'thai']);
        // All of them, in page order.
        press(chip('Thai'), 'a', { ctrlKey: true });
        expect(host.value()).toEqual(['thai', 'mexican', 'greek', 'Vegan']);
        press(chip('Thai'), 'a', { metaKey: true });
        expect(host.value()).toEqual([]);
    });

    it('a disabled chip is not picked, and Ctrl+A leaves its choice alone', () => {
        const { host, chip, set, click, press } = render(Cuisine);
        set(each => {
            each.multiple.set(true);
            each.greekDisabled.set(true);
            each.value.set(['greek']);
        });
        click(chip('Greek'));
        expect(host.value()).toEqual(['greek']);
        press(chip('Thai'), 'a', { ctrlKey: true });
        press(chip('Thai'), 'a', { ctrlKey: true });
        expect(host.value()).toEqual(['greek']);
    });

    it('a value written in selects, and says nothing', () => {
        const { host, chips, set } = render(Cuisine);
        set(each => each.value.set('greek'));
        expect(selected(chips())).toEqual(['Greek']);
        expect(host.changes).toEqual([]);
    });

    it('the tab stop is the chip selected, else the first', () => {
        const { chip, set } = render(Cuisine);
        expect(chip('Thai').getAttribute('tabindex')).toBe('0');
        set(host => host.value.set('mexican'));
        expect(chip('Thai').getAttribute('tabindex')).toBe('-1');
        expect(chip('Mexican').getAttribute('tabindex')).toBe('0');
    });

    it('typing moves to a chip by its text', () => {
        const { chip, press } = render(Cuisine);
        chip('Thai').focus();
        press(chip('Thai'), 'm');
        expect(document.activeElement).toBe(chip('Mexican'));
    });

    it('a selected chip shows a checkmark, unless told not to', () => {
        const { chip, set } = render(Cuisine);
        expect(chip('Thai').querySelector('.duc-chip__checkmark')).not.toBeNull();
        set(host => host.checkmark.set(false));
        expect(chip('Thai').querySelector('.duc-chip__checkmark')).toBeNull();
    });

    it('warns of a removable chip, which an option cannot hold', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        @Component({
            imports: [ChipsModule],
            template: `<durusu-chip-listbox
                ><durusu-chip removable>Thai</durusu-chip></durusu-chip-listbox
            >`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Removable {}
        render(Removable);
        expect(warn.mock.calls[0]?.[0]).toContain('can hold no button');
        warn.mockRestore();
    });
});

@Component({
    imports: [ChipsModule, ReactiveFormsModule],
    template: `
        <durusu-chip-listbox aria-label="Sizes" multiple [formControl]="sizes" [compareWith]="byId">
            @for (size of options; track size.id) {
                <durusu-chip [value]="size">{{ size.name }}</durusu-chip>
            }
        </durusu-chip-listbox>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class ReactiveListbox {
    readonly options = [
        { id: 1, name: 'Small' },
        { id: 2, name: 'Medium' },
        { id: 3, name: 'Large' }
    ];
    readonly sizes = new FormControl<{ id: number }[]>([{ id: 2 }], { nonNullable: true });
    readonly byId = (first: { id: number }, second: { id: number }) => first.id === second.id;
}

describe('a chip listbox in a reactive form', () => {
    it('matches objects refetched, by compareWith', () => {
        const { host, chip, click } = render(ReactiveListbox);
        expect(chip('Medium').getAttribute('aria-selected')).toBe('true');
        click(chip('Large'));
        expect(host.sizes.value.map(({ id }) => id)).toEqual([2, 3]);
        click(chip('Medium'));
        expect(host.sizes.value.map(({ id }) => id)).toEqual([3]);
    });

    it('is disabled by its control, and touched once focus leaves', () => {
        const { host, chip, chips, update } = render(ReactiveListbox);
        chip('Small').dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
        expect(host.sizes.touched).toBe(true);
        host.sizes.disable();
        update();
        expect(chips().every(each => each.getAttribute('aria-disabled') === 'true')).toBe(true);
    });
});

@Component({
    imports: [ChipsModule, FormField],
    template: `
        <durusu-chip-listbox aria-label="Diet" [formField]="profile.diet">
            <durusu-chip value="vegan">Vegan</durusu-chip>
            <durusu-chip value="halal">Halal</durusu-chip>
        </durusu-chip-listbox>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class SignalListbox {
    readonly model = signal<{ diet: string | null }>({ diet: 'halal' });
    readonly profile = form(this.model, path => required(path.diet));
}

describe('a chip listbox in a signal form', () => {
    it('binds its value, and is required by the rule', () => {
        const { host, root, chip, click } = render(SignalListbox);
        expect(chip('Halal').getAttribute('aria-selected')).toBe('true');
        expect(root.querySelector('.duc-chip-listbox__list')?.getAttribute('aria-required')).toBe(
            'true'
        );
        click(chip('Vegan'));
        expect(host.model().diet).toBe('vegan');
    });
});

@Component({
    imports: [InputGroupModule, ChipsModule, FieldModule, ReactiveFormsModule],
    template: `
        <durusu-field>
            <durusu-input-group>
                <label fieldLabel>Tags</label>
                <durusu-chip-grid [formControl]="tags" [allowDuplicates]="duplicates()">
                    @for (tag of tags.value; track $index) {
                        <durusu-chip [value]="tag" removable>{{ tag }}</durusu-chip>
                    }
                    <input
                        chipInput
                        [placeholder]="placeholder()"
                        [separators]="separators()"
                        [addOnBlur]="addOnBlur()"
                        [parse]="parse()"
                        (chipEnd)="ends.push($event)"
                    />
                </durusu-chip-grid>
            </durusu-input-group>
            <durusu-hint>Up to five</durusu-hint>
            <durusu-error>Add a tag</durusu-error>
        </durusu-field>
        <button type="button">After</button>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Tags {
    readonly tags = new FormControl<string[]>(['news', 'sport'], {
        nonNullable: true,
        validators: [Validators.required]
    });
    readonly duplicates = signal(false);
    readonly placeholder = signal('');
    readonly separators = signal<string[] | undefined>(undefined);
    readonly addOnBlur = signal<boolean | undefined>(undefined);
    readonly parse = signal<((text: string) => unknown) | null>(null);
    readonly ends: ChipInputEnd[] = [];
}

function renderGrid(providers: (Provider | EnvironmentProviders)[] = []) {
    const harness = render(Tags, providers);
    const input = () => {
        const found = harness.root.querySelector<HTMLInputElement>('input[chipInput]');
        if (!found) throw new Error('No chip input.');
        return found;
    };
    const type = (text: string) => {
        input().value = text;
        input().dispatchEvent(new Event('input', { bubbles: true }));
        harness.update();
    };
    const cell = (name: string) => {
        const found = harness.chip(name).querySelector<HTMLElement>('.duc-chip__action');
        if (!found) throw new Error(`No cell in "${name}".`);
        return found;
    };
    return { ...harness, input, type, cell };
}

describe('a chip grid', () => {
    it('is a grid of rows named by the field’s label, which is for its input', () => {
        const { root, chip, input } = renderGrid();
        const label = root.querySelector('.duc-field-label');
        expect(label?.getAttribute('for')).toBe(input().id);
        const grid = root.querySelector('.duc-chip-grid__rows');
        expect(grid?.getAttribute('role')).toBe('grid');
        expect(grid?.getAttribute('aria-labelledby')).toBe(label?.id);
        const news = chip('news');
        expect(news.getAttribute('role')).toBe('row');
        expect(news.hasAttribute('tabindex')).toBe(false);
        const cells = [...news.querySelectorAll('[role="gridcell"]')];
        expect(cells.length).toBe(2);
        expect(cells[0]?.getAttribute('tabindex')).toBe('-1');
        expect(root.querySelector('durusu-chip-grid')?.classList).toContain('duc-chip-grid--bare');
    });

    it('no chips, no grid', () => {
        const { root, host, update } = renderGrid();
        host.tags.setValue([]);
        update();
        expect(root.querySelector('.duc-chip-grid__rows')?.hasAttribute('role')).toBe(false);
    });

    it('draws its chips as in-field chips, the field’s line tall', () => {
        const { chip } = renderGrid();
        expect(chip('news').classList).toContain('duc-chip--in-field');
    });

    it('describes its input by the field’s hint', () => {
        const { root, input } = renderGrid();
        const hint = root.querySelector('durusu-hint');
        expect(input().getAttribute('aria-describedby')).toBe(hint?.id);
    });

    it('Enter adds what is typed, and empties the input', () => {
        const { host, input, type, press } = renderGrid();
        type('  travel ');
        const enter = press(input(), 'Enter');
        expect(enter.defaultPrevented).toBe(true);
        expect(host.tags.value).toEqual(['news', 'sport', 'travel']);
        expect(input().value).toBe('');
        expect(host.ends.map(({ text, added }) => [text, added])).toEqual([['travel', true]]);
    });

    it('Enter with nothing typed is the form’s', () => {
        const { input, press } = renderGrid();
        expect(press(input(), 'Enter').defaultPrevented).toBe(false);
    });

    it('refuses a duplicate, unless allowed', () => {
        const { host, input, type, set, press } = renderGrid();
        type('news');
        press(input(), 'Enter');
        expect(host.tags.value).toEqual(['news', 'sport']);
        expect(input().value).toBe('news');
        expect(host.ends[0]?.added).toBe(false);
        set(each => each.duplicates.set(true));
        press(input(), 'Enter');
        expect(host.tags.value).toEqual(['news', 'sport', 'news']);
    });

    it('ends a chip on a separator of its own; one typed alone types nothing', () => {
        const { host, input, type, set, press } = renderGrid();
        set(each => each.separators.set(['Enter', ',']));
        expect(press(input(), ',').defaultPrevented).toBe(true);
        type('music');
        press(input(), ',');
        expect(host.tags.value).toEqual(['news', 'sport', 'music']);
    });

    it('`parse` makes the entry, or refuses it and leaves the text', () => {
        const { host, input, type, set, press } = renderGrid();
        set(each => each.parse.set(text => (/^[a-z]+$/.test(text) ? text.toUpperCase() : null)));
        type('art');
        press(input(), 'Enter');
        type('4rt');
        press(input(), 'Enter');
        expect(host.tags.value).toEqual(['news', 'sport', 'ART']);
        expect(input().value).toBe('4rt');
        expect(host.ends.map(({ value, added }) => [value, added])).toEqual([
            ['ART', true],
            [null, false]
        ]);
    });

    it('pasted text splits into chips by line and by separator; the refused stay', () => {
        const { host, input, set, update } = renderGrid();
        set(each => each.separators.set(['Enter', ';']));
        const paste = new Event('paste', { bubbles: true, cancelable: true }) as ClipboardEvent;
        Object.defineProperty(paste, 'clipboardData', {
            value: { getData: () => 'film; news\nbooks\n\n games ' }
        });
        input().dispatchEvent(paste);
        update();
        expect(paste.defaultPrevented).toBe(true);
        expect(host.tags.value).toEqual(['news', 'sport', 'film', 'books', 'games']);
        expect(input().value).toBe('news');
    });

    it('pasted text joins what is typed around the caret, and the suggestions follow', () => {
        const { host, input, type, update } = renderGrid();
        type('fi');
        input().setSelectionRange(2, 2);
        const paste = new Event('paste', { bubbles: true, cancelable: true }) as ClipboardEvent;
        Object.defineProperty(paste, 'clipboardData', { value: { getData: () => 'lm\nbooks' } });
        input().dispatchEvent(paste);
        update();
        expect(host.tags.value).toEqual(['news', 'sport', 'film', 'books']);
        expect(input().value).toBe('');
    });

    it('a single piece pasted is the input’s own paste', () => {
        const { input } = renderGrid();
        const paste = new Event('paste', { bubbles: true, cancelable: true }) as ClipboardEvent;
        Object.defineProperty(paste, 'clipboardData', { value: { getData: () => 'film' } });
        input().dispatchEvent(paste);
        expect(paste.defaultPrevented).toBe(false);
    });

    it('Backspace with nothing typed moves into the chips, and removes one there', async () => {
        const { fixture, host, input, cell, press } = renderGrid();
        input().focus();
        press(input(), 'Backspace');
        expect(document.activeElement).toBe(cell('sport'));
        press(cell('sport'), 'Backspace');
        await fixture.whenStable();
        expect(host.tags.value).toEqual(['news']);
        expect(document.activeElement).toBe(cell('news'));
        expect(announced).toEqual(['sport removed']);
    });

    it('the last chip removed, focus is back in the input', async () => {
        const { fixture, host, input, cell, press } = renderGrid();
        host.tags.setValue(['news']);
        fixture.detectChanges();
        cell('news').focus();
        press(cell('news'), 'Delete');
        await fixture.whenStable();
        expect(host.tags.value).toEqual([]);
        expect(document.activeElement).toBe(input());
    });

    it('← at the start of the input into the chips; → past the last back out', () => {
        const { input, type, cell, press } = renderGrid();
        type('ab');
        input().setSelectionRange(1, 1);
        expect(press(input(), 'ArrowLeft').defaultPrevented).toBe(false);
        input().setSelectionRange(0, 0);
        press(input(), 'ArrowLeft');
        expect(document.activeElement).toBe(cell('sport'));
        press(cell('sport'), 'ArrowLeft');
        expect(document.activeElement).toBe(cell('news'));
        // No wrapping at the grid's ends.
        press(cell('news'), 'ArrowLeft');
        expect(document.activeElement).toBe(cell('news'));
        press(cell('news'), 'End');
        press(cell('sport'), 'ArrowRight');
        expect(document.activeElement).toBe(input());
    });

    it('typing on a chip types nothing there: no typeahead in a grid', () => {
        const { cell, press } = renderGrid();
        cell('news').focus();
        expect(press(cell('news'), 's').defaultPrevented).toBe(false);
        expect(document.activeElement).toBe(cell('news'));
    });

    it('the remove button takes the entry out', () => {
        const { host, chip, click } = renderGrid();
        const button = removeButton(chip('news'));
        if (button) click(button);
        expect(host.tags.value).toEqual(['sport']);
        // The user's change.
        expect(host.tags.dirty).toBe(true);
    });

    it('adds what is left typed as focus leaves, when asked', () => {
        const { host, input, type, set } = renderGrid();
        set(each => each.addOnBlur.set(true));
        type('travel');
        input().dispatchEvent(new FocusEvent('blur'));
        expect(host.tags.value).toEqual(['news', 'sport', 'travel']);
    });

    it('touched as focus leaves the grid; then its errors show', () => {
        const { host, root, input, update } = renderGrid();
        host.tags.setValue([]);
        update();
        input().dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: null }));
        update();
        expect(host.tags.touched).toBe(true);
        expect(input().getAttribute('aria-invalid')).toBe('true');
        expect(input().getAttribute('aria-required')).toBe('true');
        expect(root.querySelector('durusu-field')?.classList).toContain('duc-field--invalid');
        const error = root.querySelector('durusu-error');
        expect(input().getAttribute('aria-describedby')).toBe(error?.id);
    });

    it('focus moving from chip to input is no touch', () => {
        const { host, input, cell } = renderGrid();
        cell('news').dispatchEvent(
            new FocusEvent('focusout', { bubbles: true, relatedTarget: input() })
        );
        expect(host.tags.touched).toBe(false);
    });

    it('a disabled form disables the input and every chip', () => {
        const { host, chips, input, update } = renderGrid();
        host.tags.disable();
        update();
        expect(input().disabled).toBe(true);
        expect(chips().every(each => each.getAttribute('aria-disabled') === 'true')).toBe(true);
    });

    it('the label rests with no chips and nothing typed; floats otherwise', () => {
        const { host, root, type, update } = renderGrid();
        const field = () => root.querySelector('durusu-input-group');
        expect(field()?.classList).not.toContain('duc-input-group--resting');
        host.tags.setValue([]);
        update();
        expect(field()?.classList).toContain('duc-input-group--resting');
        type('a');
        expect(field()?.classList).not.toContain('duc-input-group--resting');
    });

    it('a click in the box beside the chips focuses the input', () => {
        const { root, input, click } = renderGrid();
        const box = root.querySelector('.duc-input-group');
        if (box) click(box);
        expect(document.activeElement).toBe(input());
    });

    it('separators fall back to the config', () => {
        const { host, input, type, press } = renderGrid([
            provideChipsConfig({ separators: [';'] })
        ]);
        type('art');
        press(input(), 'Enter');
        expect(host.tags.value).toEqual(['news', 'sport']);
        press(input(), ';');
        expect(host.tags.value).toEqual(['news', 'sport', 'art']);
    });
});

@Component({
    imports: [ChipsModule, FieldModule, FormField],
    template: `
        <durusu-field>
            <label fieldLabel>Recipients</label>
            <durusu-chip-grid #grid [formField]="mail.to">
                @for (address of grid.value(); track address) {
                    <durusu-chip [value]="address" removable>{{ address }}</durusu-chip>
                }
                <input chipInput />
            </durusu-chip-grid>
        </durusu-field>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class SignalGrid {
    readonly model = signal({ to: ['ada@example.com'] as readonly string[] });
    readonly mail = form(this.model, path => required(path.to));
}

describe('a chip grid in a signal form', () => {
    it('binds its value, and is required by the rule', () => {
        const { host, root, chip, update } = render(SignalGrid);
        const input = root.querySelector<HTMLInputElement>('input[chipInput]');
        expect(input?.getAttribute('aria-required')).toBe('true');
        if (!input) return;
        input.value = 'grace@example.com';
        input.dispatchEvent(new Event('input'));
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
        update();
        expect(host.model().to).toEqual(['ada@example.com', 'grace@example.com']);
        removeButton(chip('ada@example.com'))?.click();
        update();
        expect(host.model().to).toEqual(['grace@example.com']);
    });
});

@Component({
    imports: [ChipsModule, FormsModule],
    template: `
        <durusu-chip-grid aria-label="Keywords" [(ngModel)]="keywords">
            @for (keyword of keywords; track keyword) {
                <durusu-chip [value]="keyword" removable>{{ keyword }}</durusu-chip>
            }
            <input chipInput />
        </durusu-chip-grid>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class TemplateGrid {
    keywords: string[] = ['solar'];
}

describe('a chip grid with ngModel', () => {
    it('is named by its own label with no field, and writes the model', async () => {
        const { fixture, host, root, update } = render(TemplateGrid);
        await fixture.whenStable();
        update();
        expect(root.querySelector('.duc-chip-grid__rows')?.getAttribute('aria-label')).toBe(
            'Keywords'
        );
        const input = root.querySelector<HTMLInputElement>('input[chipInput]');
        if (!input) return;
        input.value = 'wind';
        input.dispatchEvent(new Event('input'));
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
        update();
        expect(host.keywords).toEqual(['solar', 'wind']);
    });
});

describe('a chip input outside a grid', () => {
    it('says where it belongs', () => {
        @Component({
            imports: [ChipInput],
            template: `<input chipInput />`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Lost {}
        expect(() => render(Lost)).toThrow(/inside a <durusu-chip-grid>/);
    });
});

describe('the parts, standalone', () => {
    it('each imports alone', () => {
        @Component({
            imports: [ChipSet, Chip, ChipListbox, ChipGrid, ChipInput],
            template: `
                <durusu-chip-set><durusu-chip>One</durusu-chip></durusu-chip-set>
                <durusu-chip-listbox><durusu-chip>Two</durusu-chip></durusu-chip-listbox>
                <durusu-chip-grid aria-label="Three"><input chipInput /></durusu-chip-grid>
            `,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class Parts {}
        const { chips } = render(Parts);
        expect(names(chips())).toEqual(['One', 'Two']);
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the chip stylesheets', () => {
    const warnings: string[] = [];
    let css = '';
    let gridCss = '';
    let filterCss = '';

    beforeAll(() => {
        const logger = { warn: (message: string) => warnings.push(message) };
        css = compile(here('./chip.scss'), { ...options, logger }).css;
        gridCss = compile(here('./chip-grid.scss'), { ...options, logger }).css;
        filterCss = compile(here('./chip-filter.scss'), { ...options, logger }).css;
    });

    it('compile without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css).toMatch(/^@layer durusu/);
        expect(gridCss).toMatch(/^@layer durusu/);
        expect(filterCss).toMatch(/^@layer durusu/);
    });

    it('draw the suggestions and a filter chip’s list as the select’s panel', () => {
        for (const panel of [gridCss, filterCss]) {
            for (const slot of [
                'var(--duc-chip-panel-border-radius, var(--duc-panel-border-radius, var(--durusu-sys-radius-lg)))',
                'var(--duc-chip-panel-background-color, var(--duc-panel-background-color, var(--durusu-sys-surface-overlay)))',
                'var(--duc-chip-panel-border-color, var(--duc-panel-border-color, var(--durusu-sys-outline-subtle)))',
                'var(--duc-chip-panel-elevation-shadow, var(--duc-panel-elevation-shadow, var(--durusu-sys-elevation-2)))',
                'var(--duc-chip-panel-padding, 4px)',
                'var(--duc-chip-panel-max-height, 18rem)',
                'var(--duc-chip-panel-offset, var(--duc-panel-offset, 2px))'
            ]) {
                expect(panel).toContain(slot);
            }
            expect(panel).not.toContain('scaleY');
        }
    });

    it('centre the letters, not their line box, keeping descenders and the ellipsis', () => {
        expect(css).toMatch(
            /@supports \(text-box: trim-both cap alphabetic\)[\s\S]*?\.duc-chip__label \{\s*text-box: trim-both cap alphabetic;\s*overflow: clip visible;/
        );
        // Text avatars are padded by half of what the capitals leave; images keep their box.
        expect(css).toContain('.duc-chip__avatar:not(img, :has(img, svg, picture, video))');
        expect(css).toContain(
            'padding-block: calc((var(--duc-chip-avatar-size, 24px) - 1cap) / 2)'
        );
    });

    it('bake neutral, and write every palette as a modifier', () => {
        for (const palette of [
            'primary',
            'secondary',
            'tertiary',
            'success',
            'warning',
            'danger',
            'info'
        ]) {
            expect(css).toContain(`.duc-chip.duc-chip--${palette}`);
        }
        expect(css).toMatch(
            /\.duc-chip\.duc-chip--danger \{[^}]*--duc-chip-selected-background-color/
        );
        expect(css).not.toContain('duc-chip--neutral');
        expect(css).not.toContain('duc-chip--raised');
    });

    it('draw the design system’s chip: its height, padding, gap, pill, type and edge', () => {
        for (const slot of [
            'var(--duc-chip-height, 1.75rem)',
            'var(--duc-chip-padding-inline, 12px)',
            'var(--duc-chip-gap, 8px)',
            'var(--duc-chip-border-radius, var(--durusu-sys-radius-lg))',
            'var(--duc-chip-font, var(--durusu-sys-font-weight-medium) var(--durusu-sys-label-small-font-size)/var(--durusu-sys-label-small-line-height) var(--durusu-sys-font-family))',
            'var(--duc-chip-outlined-background-color, var(--durusu-sys-surface))',
            'var(--duc-chip-outlined-text-color, var(--durusu-sys-on-surface))',
            'var(--duc-chip-outlined-border-color, var(--durusu-sys-outline-subtle))',
            'var(--duc-chip-border-width, 1px)'
        ]) {
            expect(css).toContain(slot);
        }
        // In a field: 24px tall and padded 8px. Sets: 8px apart.
        expect(css).toMatch(
            /\.duc-chip--in-field \{[^}]*var\(--duc-chip-in-field-height, 24px\)[^}]*var\(--duc-chip-in-field-padding-inline, 8px\)/
        );
        expect(css).toContain('gap: var(--duc-chip-set-gap, 8px)');
    });

    it('select with the chosen-row tint, no edge; neutral selects in primary', () => {
        expect(css).not.toMatch(/--_duc-chip-(?!leave-size)/);
        expect(css).toMatch(
            /\.duc-chip--selected:where\(:not\(\.duc-chip--filled\)\) \{\s*border-color: transparent;[^}]*background-color: color-mix\(in oklab, [^}]*var\(--duc-chip-selected-background-color, color-mix\(in oklch, var\(--durusu-sys-primary\) calc\(var\(--durusu-sys-opacity-hover\) \* 100%\), transparent\)\)\);/
        );
    });

    it('fade disabled chips with the system’s disabled opacities', () => {
        expect(css).toContain(
            'color-mix(in oklch, var(--durusu-sys-on-surface) calc(var(--durusu-sys-opacity-disabled-content) * 100%), transparent)'
        );
    });

    it('give the remove button its own 20px target and layer', () => {
        expect(css).toMatch(
            /\.duc-chip__remove \{[^}]*inline-size: var\(--duc-chip-remove-size, 20px\)/
        );
    });

    it('write no radius or size modifier: the corner is the border-radius token', () => {
        expect(css).not.toContain('.duc-chip--radius-');
        for (const size of ['small', 'medium', 'large']) {
            expect(css).not.toContain(`.duc-chip--${size}`);
        }
    });

    it('enter and leave in 150ms, the gap closing on easing-move', () => {
        expect(css).toMatch(/\.duc-chip--entering \{[^}]*duc-chip-enter/);
        expect(css).toMatch(/\.duc-chip--leaving \{[^}]*opacity: 0/);
        expect(css).toMatch(
            /\.duc-chip--leaving \{[^}]*margin-inline-end var\(--duc-chip-exit-duration, var\(--durusu-sys-duration-150\)\) var\(--duc-chip-move-easing, var\(--durusu-sys-easing-move\)\)/
        );
        expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*\.duc-chip--leaving/);
    });
});

describe('chip overrides', () => {
    const themeOnly = (body: string) =>
        compileString(`@use 'chips/chip-theme' as chip;\n${body}`, options).css;

    it('writes a known token as its hook', () => {
        expect(
            themeOnly(`.t { @include chip.overrides((selected-background-color: red)); }`)
        ).toContain('--duc-chip-selected-background-color: red');
    });

    it('fails the build on a token that is not the chip’s', () => {
        for (const old of [
            'tint',
            'radius',
            'small-height',
            'box-shadow',
            'remove-padding',
            'grid-gap',
            'background-color'
        ]) {
            expect(() => themeOnly(`.t { @include chip.overrides((${old}: red)); }`)).toThrow();
        }
    });

    it('is in the index, as chip-overrides', () => {
        const themed = compileString(
            `@use 'index' as durusu;\n.t { @include durusu.chip-overrides((gap: 4px)); }`,
            options
        ).css;
        expect(themed).toContain('--duc-chip-gap: 4px');
    });
});

// jsdom does no layout and has no `scrollIntoView`.
Element.prototype.scrollIntoView ??= () => undefined;

@Component({
    imports: [ChipsModule, FieldModule],
    template: `
        <durusu-field>
            <label fieldLabel>Recipients</label>
            <durusu-chip-grid
                [(value)]="people"
                [editable]="editable()"
                [reorderable]="reorderable()"
                [maxLength]="max()"
                [entryError]="check"
            >
                @for (person of people(); track $index) {
                    <durusu-chip [value]="person" removable>{{ person }}</durusu-chip>
                }
                <input chipInput [suggestions]="suggestions()" (chipEnd)="ends.push($event)" />
            </durusu-chip-grid>
        </durusu-field>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Recipients {
    readonly people = signal<string[]>(['ada@x.io', 'grace@x.io', 'alan@x.io']);
    readonly editable = signal(true);
    readonly reorderable = signal(true);
    readonly max = signal<number | undefined>(undefined);
    readonly suggestions = signal<string[] | null>(null);
    readonly check = (value: string) => (value.includes('@') ? null : 'Not an email address.');
    readonly ends: ChipInputEnd[] = [];
}

function renderRecipients() {
    const harness = render(Recipients, [ANIMATIONS_OFF]);
    const update = () => {
        harness.update();
        TestBed.tick();
    };
    const input = () => {
        const found = harness.root.querySelector<HTMLInputElement>('input[chipInput]');
        if (!found) throw new Error('No chip input.');
        return found;
    };
    const cell = (name: string) => {
        const found = harness.chip(name).querySelector<HTMLElement>('.duc-chip__action');
        if (!found) throw new Error(`No cell in "${name}".`);
        return found;
    };
    const editor = () => harness.root.querySelector<HTMLInputElement>('.duc-chip__editor');
    const type = (text: string) => {
        input().value = text;
        input().dispatchEvent(new Event('input', { bubbles: true }));
        update();
    };
    const press = (target: Element, key: string, init: KeyboardEventInit = {}) => {
        const event = new KeyboardEvent('keydown', {
            key,
            bubbles: true,
            cancelable: true,
            ...init
        });
        target.dispatchEvent(event);
        update();
        return event;
    };
    return { ...harness, update, input, cell, editor, type, press };
}

describe('a chip grid, editing', () => {
    it('turns a chip into its text on a double-click; Enter keeps the change', () => {
        const { host, chip, cell, editor, press, update } = renderRecipients();
        cell('grace@x.io').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
        update();
        const field = editor();
        expect(field?.value).toBe('grace@x.io');
        expect(field?.getAttribute('aria-label')).toBe('Edit grace@x.io');
        expect(document.activeElement).toBe(field);
        expect(chip('grace@x.io').classList).toContain('duc-chip--editing');
        if (!field) return;
        field.value = 'grace@hopper.io';
        press(field, 'Enter');
        expect(host.people()).toEqual(['ada@x.io', 'grace@hopper.io', 'alan@x.io']);
        expect(editor()).toBeNull();
        expect(document.activeElement).toBe(cell('grace@hopper.io'));
    });

    it('starts on Enter or F2; Escape drops the change, and stops there', () => {
        const { host, cell, editor, press } = renderRecipients();
        press(cell('ada@x.io'), 'F2');
        const field = editor();
        expect(field).not.toBeNull();
        if (!field) return;
        field.value = 'nobody';
        const escape = press(field, 'Escape');
        expect(escape.defaultPrevented).toBe(true);
        expect(editor()).toBeNull();
        expect(host.people()[0]).toBe('ada@x.io');
        press(cell('ada@x.io'), 'Enter');
        expect(editor()).not.toBeNull();
    });

    it('emptied, the entry goes; a duplicate is refused and stays to mend', () => {
        const { host, cell, editor, press } = renderRecipients();
        press(cell('alan@x.io'), 'Enter');
        let field = editor();
        if (!field) throw new Error('No editor.');
        field.value = 'ada@x.io';
        press(field, 'Enter');
        expect(editor()).toBe(field);
        expect(field.getAttribute('aria-invalid')).toBe('true');
        expect(host.people()).toEqual(['ada@x.io', 'grace@x.io', 'alan@x.io']);
        field.value = '  ';
        press(field, 'Enter');
        expect(host.people()).toEqual(['ada@x.io', 'grace@x.io']);
        expect(announced).toContain('alan@x.io removed');
        field = editor();
        expect(field).toBeNull();
    });

    it('leaves a chip alone when the grid is not editable', () => {
        const { host, set, cell, editor, press } = renderRecipients();
        set(each => each.editable.set(false));
        press(cell('ada@x.io'), 'Enter');
        expect(editor()).toBeNull();
        expect(host.people().length).toBe(3);
    });
});

describe('a chip grid, moving', () => {
    it('moves a chip with Alt and an arrow, says where, and keeps focus on it', () => {
        const { host, cell, press } = renderRecipients();
        press(cell('ada@x.io'), 'ArrowRight', { altKey: true });
        expect(host.people()).toEqual(['grace@x.io', 'ada@x.io', 'alan@x.io']);
        expect(announced).toContain('ada@x.io moved to 2 of 3');
        expect(document.activeElement).toBe(cell('ada@x.io'));
        press(cell('ada@x.io'), 'ArrowLeft', { altKey: true });
        press(cell('ada@x.io'), 'ArrowLeft', { altKey: true });
        expect(host.people()[0]).toBe('ada@x.io');
    });

    it('moves a chip dragged past another', () => {
        const { host, chips, update } = renderRecipients();
        chips().forEach((each, index) => {
            each.getBoundingClientRect = () =>
                ({
                    left: index * 110,
                    right: index * 110 + 100,
                    width: 100,
                    top: 0,
                    bottom: 24,
                    height: 24
                }) as DOMRect;
        });
        const first = chips()[0];
        if (!first) throw new Error('No chip.');
        const pointer = (type: string, clientX: number) => {
            (type === 'pointerdown' ? first : document).dispatchEvent(
                new MouseEvent(type, {
                    bubbles: true,
                    cancelable: true,
                    button: 0,
                    clientX,
                    clientY: 10
                })
            );
            update();
        };
        pointer('pointerdown', 10);
        pointer('pointermove', 290);
        expect(chips()[2]?.classList).toContain('duc-chip--drop-after');
        expect(first.classList).toContain('duc-chip--dragging');
        pointer('pointerup', 290);
        expect(host.people()).toEqual(['grace@x.io', 'alan@x.io', 'ada@x.io']);
        expect(chips().some(each => each.classList.contains('duc-chip--drop-after'))).toBe(false);
    });

    /** Drags the first chip past the last and lets go there. */
    function dragFirstToEnd(harness: ReturnType<typeof renderRecipients>, release = true) {
        harness.chips().forEach((each, index) => {
            each.getBoundingClientRect = () =>
                ({ left: index * 110, width: 100, top: 0, bottom: 24, height: 24 }) as DOMRect;
        });
        const first = harness.chips()[0];
        if (!first) throw new Error('No chip.');
        const pointer = (type: string, clientX: number) => {
            (type === 'pointerdown' ? first : document).dispatchEvent(
                new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, clientX })
            );
            harness.update();
        };
        pointer('pointerdown', 10);
        pointer('pointermove', 290);
        if (release) pointer('pointerup', 290);
        return first;
    }

    it('takes the click that ends a drag, and no later press on that chip', async () => {
        const harness = renderRecipients();
        const first = dragFirstToEnd(harness);
        const presses: Event[] = [];
        first.addEventListener('click', event => presses.push(event));
        // The drag's own click, in the same turn.
        first.click();
        expect(presses).toHaveLength(0);
        await new Promise(resolve => setTimeout(resolve));
        // Let go over another chip there is no such click: the next press is the user's.
        first.click();
        expect(presses).toHaveLength(1);
    });

    it('ends a drag under way when the grid is destroyed', () => {
        const harness = renderRecipients();
        const first = dragFirstToEnd(harness, false);
        expect(first.classList).toContain('duc-chip--dragging');
        const removed = vi.spyOn(document, 'removeEventListener');
        harness.fixture.destroy();
        expect(removed.mock.calls.map(call => call[0])).toEqual(
            expect.arrayContaining(['pointermove', 'pointerup', 'pointercancel'])
        );
    });

    it('does not move when not reorderable', () => {
        const { host, set, cell, press } = renderRecipients();
        set(each => each.reorderable.set(false));
        press(cell('ada@x.io'), 'ArrowRight', { altKey: true });
        expect(host.people()[0]).toBe('ada@x.io');
    });
});

@Component({
    imports: [ChipsModule],
    template: `<durusu-chip-grid><input chipInput /></durusu-chip-grid>`,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class UnnamedGrid {}

describe('a chip grid with no name', () => {
    it('warns in development', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const { fixture } = render(UnnamedGrid);
        await fixture.whenStable();
        expect(warn).toHaveBeenCalledWith(unnamedChipGridWarning());
    });
});

describe('a chip grid, its limit and its faults', () => {
    it('refuses an entry past maxLength, and says so', () => {
        const { host, set, type, input, press } = renderRecipients();
        set(each => each.max.set(3));
        type('tim@x.io');
        press(input(), 'Enter');
        expect(host.people().length).toBe(3);
        expect(host.ends.slice(-1)[0]).toMatchObject({ added: false, reason: 'limit' });
        expect(announced).toContain('No more than 3.');
        expect(input().value).toBe('tim@x.io');
    });

    it('keeps an entry its entryError faults, marked, read and announced', () => {
        const { root, chips, type, input, press } = renderRecipients();
        type('bob');
        press(input(), 'Enter');
        const bob = chips().find(
            each => each.querySelector('.duc-chip__label')?.textContent?.trim() === 'bob'
        );
        if (!bob) throw new Error('No chip "bob".');
        expect(bob.classList).toContain('duc-chip--invalid');
        const cell = bob.querySelector('.duc-chip__action');
        expect(cell?.getAttribute('aria-invalid')).toBe('true');
        const error = root.querySelector(`#${cell?.getAttribute('aria-describedby') ?? 'none'}`);
        expect(error?.textContent).toBe('Not an email address.');
        expect(announced).toContain('bob: Not an email address.');
        // Without a form, the grid is invalid.
        expect(input().getAttribute('aria-invalid')).toBe('true');
    });
});

@Component({
    imports: [ChipsModule, FieldModule, ReactiveFormsModule],
    template: `
        <durusu-field>
            <label fieldLabel>Emails</label>
            <durusu-chip-grid [formControl]="emails" [maxLength]="2" [entryError]="check">
                @for (email of emails.value; track $index) {
                    <durusu-chip [value]="email" removable>{{ email }}</durusu-chip>
                }
                <input chipInput />
            </durusu-chip-grid>
        </durusu-field>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class ValidatedEmails {
    readonly emails = new FormControl<string[]>(['a@x.io'], { nonNullable: true });
    readonly check = (value: string) => (value.includes('@') ? null : 'Not an email address.');
}

describe('a chip grid in a reactive form, validating its entries', () => {
    it('is invalid with chipEntries and maxEntries', () => {
        const { host, update } = render(ValidatedEmails);
        expect(host.emails.valid).toBe(true);
        host.emails.setValue(['a@x.io', 'oops', 'c@x.io']);
        update();
        expect(host.emails.errors).toEqual({
            chipEntries: [{ value: 'oops', error: 'Not an email address.' }],
            maxEntries: { max: 2, actual: 3 }
        });
    });
});

describe('a chip grid with suggestions', () => {
    const rows = () => [
        ...document.querySelectorAll<HTMLElement>('.duc-chip-grid__panel durusu-option')
    ];

    it('is a combobox of them, less what the grid holds, filtered by what is typed', () => {
        const { set, input, type } = renderRecipients();
        set(each => each.suggestions.set(['ada@x.io', 'adele@x.io', 'adam@x.io', 'tim@x.io']));
        expect(input().getAttribute('role')).toBe('combobox');
        expect(input().getAttribute('aria-expanded')).toBe('false');
        type('ad');
        expect(input().getAttribute('aria-expanded')).toBe('true');
        expect(rows().map(row => row.textContent?.trim())).toEqual(['adele@x.io', 'adam@x.io']);
        expect(input().getAttribute('aria-controls')).toBe(
            document.querySelector('.duc-chip-grid__list')?.id
        );
        expect(input().getAttribute('aria-activedescendant')).toBe(rows()[0]?.id);
    });

    it('adds the one picked with Enter, and empties the input', () => {
        const { host, set, input, type, press } = renderRecipients();
        set(each => each.suggestions.set(['adele@x.io', 'adam@x.io']));
        type('ad');
        press(input(), 'ArrowDown');
        press(input(), 'Enter');
        expect(host.people().slice(-1)[0]).toBe('adam@x.io');
        expect(host.ends.slice(-1)[0]).toMatchObject({
            text: 'adam@x.io',
            added: true,
            reason: null
        });
        expect(input().value).toBe('');
        expect(input().getAttribute('aria-expanded')).toBe('false');
    });

    it('closes on Escape, and stops it there; ↓ opens it again', () => {
        const { set, input, type, press } = renderRecipients();
        set(each => each.suggestions.set(['adele@x.io']));
        type('ad');
        const escape = press(input(), 'Escape');
        expect(escape.defaultPrevented).toBe(true);
        expect(input().getAttribute('aria-expanded')).toBe('false');
        press(input(), 'ArrowDown');
        expect(input().getAttribute('aria-expanded')).toBe('true');
    });

    it('adds what is typed, not a suggestion, when none is active', () => {
        const { host, set, input, type, press } = renderRecipients();
        set(each => each.suggestions.set(['adele@x.io']));
        type('zed@x.io');
        press(input(), 'Enter');
        expect(host.people().slice(-1)[0]).toBe('zed@x.io');
    });
});

@Component({
    imports: [ChipsModule],
    template: `
        <durusu-chip-set aria-label="Skills" [maxVisible]="max()" [(expanded)]="expanded">
            @for (skill of skills; track skill) {
                <durusu-chip removable>{{ skill }}</durusu-chip>
            }
        </durusu-chip-set>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class ManySkills {
    readonly skills = ['Angular', 'Sass', 'RxJS', 'Signals', 'Vitest'];
    readonly max = signal<number | undefined>(2);
    readonly expanded = signal(false);
}

describe('chips kept back', () => {
    const more = (root: HTMLElement) => root.querySelector<HTMLButtonElement>('.duc-chip--more');

    it('hides those past maxVisible behind a button that says how many', () => {
        const { root, chips } = render(ManySkills);
        expect(
            chips()
                .filter(each => !each.hidden)
                .map(each => each.textContent?.trim())
        ).toEqual(['Angular', 'Sass']);
        const button = more(root);
        expect(button?.textContent?.trim()).toBe('+3 more');
        expect(button?.getAttribute('aria-expanded')).toBe('false');
        expect(button?.getAttribute('aria-controls')).toBe(
            root.querySelector('.duc-chip-set__list')?.id
        );
        // Outside the list, whose children are its items.
        expect(button?.closest('[role="list"]')).toBeNull();
    });

    it('shows them on a press, focus on the first shown, and hides them again', () => {
        const { root, host, chips, click, update } = render(ManySkills);
        const button = more(root);
        if (!button) throw new Error('No button.');
        click(button);
        update();
        expect(host.expanded()).toBe(true);
        expect(chips().every(each => !each.hidden)).toBe(true);
        expect(document.activeElement?.textContent?.trim()).toBe('RxJS');
        expect(more(root)?.textContent?.trim()).toBe('Show less');
        expect(more(root)?.getAttribute('aria-expanded')).toBe('true');
        click(more(root) as HTMLButtonElement);
        expect(chips().filter(each => each.hidden).length).toBe(3);
    });

    it('skips them with the arrows', () => {
        const { chip, press } = render(ManySkills);
        chip('Sass').focus();
        press(chip('Sass'), 'ArrowRight');
        expect(document.activeElement).toBe(chip('Angular'));
    });

    it('has no button with no limit', () => {
        const { root, set, chips } = render(ManySkills);
        set(each => each.max.set(undefined));
        expect(more(root)).toBeNull();
        expect(chips().every(each => !each.hidden)).toBe(true);
    });
});

@Component({
    imports: [ChipsModule],
    template: `
        <durusu-chip-set aria-label="Skills" maxRows="1">
            @for (skill of skills(); track skill) {
                <durusu-chip removable>{{ skill }}</durusu-chip>
            }
        </durusu-chip-set>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class OneRow {
    readonly skills = signal(['Angular', 'Sass', 'RxJS', 'Signals']);
}

describe('chips kept to a number of lines', () => {
    /** Lays chips out two to a line by their laid-out top, as jsdom lays out nothing. */
    function layOut(chips: readonly HTMLElement[]) {
        const shown = () => chips.filter(each => !each.hidden && each.isConnected);
        for (const chip of chips) {
            Object.defineProperty(chip, 'offsetTop', {
                configurable: true,
                get: () => Math.floor(shown().indexOf(chip) / 2) * 32
            });
            // A chip scaled by its entrance reads lower on screen than it is laid out.
            chip.getBoundingClientRect = () => ({ top: shown().indexOf(chip) * 3 }) as DOMRect;
        }
    }

    it('counts the lines by where the chips are laid out, not where they are drawn', () => {
        const { root, host, chips, update } = render(OneRow);
        layOut(chips());
        // A render lays the chips out again.
        host.skills.set([...host.skills()]);
        update();
        expect(names(chips().filter(each => !each.hidden))).toEqual(['Angular', 'Sass']);
        expect(root.querySelector('.duc-chip--more')?.textContent?.trim()).toBe('+2 more');
    });

    it('gives the room of a chip that has left to one kept back', async () => {
        const { root, host, chips, update } = render(OneRow);
        layOut(chips());
        host.skills.set(['Sass', 'RxJS', 'Signals']);
        // No render follows the chip's leaving; the list's own change is what is seen.
        const [angular] = chips();
        angular?.remove();
        await new Promise(resolve => setTimeout(resolve));
        expect(names(chips().filter(each => !each.hidden))).toEqual(['Sass', 'RxJS']);
        update();
        expect(root.querySelector('.duc-chip--more')?.textContent?.trim()).toBe('+1 more');
    });
});

interface Topic {
    readonly id: number;
    readonly name: string;
    readonly archived?: boolean;
}

const TOPICS: readonly Topic[] = [
    { id: 1, name: 'Design' },
    { id: 2, name: 'Research' },
    { id: 3, name: 'Archive', archived: true },
    { id: 4, name: 'Writing' }
];

@Component({
    imports: [ChipsModule],
    template: `
        <durusu-chip-set
            aria-label="Topics"
            [items]="topics()"
            itemLabel="name"
            removable
            (removed)="drop($event)"
        >
            <durusu-chip>Pinned</durusu-chip>
        </durusu-chip-set>
        <durusu-chip-listbox
            aria-label="Pick"
            multiple
            [maxLength]="2"
            [options]="topics()"
            optionLabel="name"
            optionValue="id"
            optionDisabled="archived"
            [(value)]="picked"
        />
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class TopicChips {
    readonly topics = signal<readonly Topic[]>(TOPICS);
    readonly picked = signal<number[]>([]);
    drop(topic: Topic): void {
        this.topics.update(all => all.filter(each => each !== topic));
    }
}

describe('chips from data', () => {
    it('a set makes one for each item, after those written, and removes the item', () => {
        const { root, host, click, update } = render(TopicChips);
        const set = root.querySelector('durusu-chip-set');
        const texts = () =>
            [...(set?.querySelectorAll('durusu-chip') ?? [])].map(each => each.textContent?.trim());
        expect(texts()).toEqual(['Pinned', 'Design', 'Research', 'Archive', 'Writing']);
        const research = [...(set?.querySelectorAll('durusu-chip') ?? [])].find(
            each => each.textContent?.trim() === 'Research'
        );
        click(removeButton(research as Element) as HTMLButtonElement);
        update();
        expect(host.topics().map(each => each.name)).toEqual(['Design', 'Archive', 'Writing']);
    });

    it('a listbox picks values from its options, up to maxLength', () => {
        const { root, host, click } = render(TopicChips);
        const listbox = root.querySelector('durusu-chip-listbox');
        const option = (name: string) =>
            [...(listbox?.querySelectorAll<HTMLElement>('durusu-chip') ?? [])].find(
                each => each.textContent?.trim() === name
            ) as HTMLElement;
        expect(option('Archive').getAttribute('aria-disabled')).toBe('true');
        click(option('Design'));
        click(option('Writing'));
        expect(host.picked()).toEqual([1, 4]);
        // At its maximum, the rest are disabled.
        expect(option('Research').getAttribute('aria-disabled')).toBe('true');
        click(option('Research'));
        expect(host.picked()).toEqual([1, 4]);
        click(option('Design'));
        expect(option('Research').hasAttribute('aria-disabled')).toBe(false);
    });
});

@Component({
    imports: [ChipFilter, ReactiveFormsModule],
    template: `
        <durusu-chip-filter
            label="Status"
            [options]="statuses"
            optionLabel="name"
            optionValue="id"
            [multiple]="multiple()"
            [formControl]="status"
        />
        <button type="button" id="after">After</button>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class StatusFilter {
    readonly statuses = [
        { id: 'open', name: 'Open' },
        { id: 'review', name: 'In review' },
        { id: 'closed', name: 'Closed' }
    ];
    readonly multiple = signal(false);
    readonly status = new FormControl<unknown>(null);
}

describe('a filter chip', () => {
    function renderFilter() {
        const harness = render(StatusFilter, [ANIMATIONS_OFF]);
        const update = () => {
            harness.update();
            TestBed.tick();
        };
        const trigger = () => {
            const found = harness.root.querySelector<HTMLButtonElement>(
                '.duc-chip-filter__trigger'
            );
            if (!found) throw new Error('No trigger.');
            return found;
        };
        const options = () => [
            ...document.querySelectorAll<HTMLElement>('.duc-chip-filter__panel durusu-option')
        ];
        const option = (name: string) => {
            const found = options().find(each => each.textContent?.trim() === name);
            if (!found) throw new Error(`No option "${name}".`);
            return found;
        };
        const click = (target: HTMLElement) => {
            target.click();
            update();
        };
        const press = (target: Element, key: string) => {
            target.dispatchEvent(
                new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
            );
            update();
        };
        return { ...harness, update, trigger, options, option, click, press };
    }

    it('is a button that opens a listbox of its choices', () => {
        const { trigger, options, click } = renderFilter();
        expect(trigger().getAttribute('aria-haspopup')).toBe('listbox');
        expect(trigger().getAttribute('aria-expanded')).toBe('false');
        expect(trigger().textContent?.trim()).toBe('Status');
        click(trigger());
        expect(trigger().getAttribute('aria-expanded')).toBe('true');
        expect(options().map(each => each.textContent?.trim())).toEqual([
            'Open',
            'In review',
            'Closed'
        ]);
        expect(trigger().getAttribute('aria-controls')).toBe(
            document.querySelector('.duc-chip-filter__list')?.id
        );
        expect(document.activeElement).toBe(options()[0]);
    });

    it('picks one, closes, shows it on the chip in the selected colours', () => {
        const { host, trigger, option, click } = renderFilter();
        click(trigger());
        click(option('In review'));
        expect(host.status.value).toBe('review');
        expect(trigger().getAttribute('aria-expanded')).toBe('false');
        expect(trigger().textContent?.replace(/\s+/g, ' ').trim()).toBe('Status: In review');
        expect(trigger().classList).toContain('duc-chip--selected');
    });

    it('multiple: stays open, summarises, and clears', () => {
        const { host, set, trigger, option, click } = renderFilter();
        set(each => each.multiple.set(true));
        click(trigger());
        click(option('Closed'));
        click(option('Open'));
        const list = document.querySelector('.duc-chip-filter__list');
        for (const repeat of [false, true]) {
            list?.dispatchEvent(
                new KeyboardEvent('keydown', { key: ' ', repeat, bubbles: true, cancelable: true })
            );
        }
        set(() => undefined);
        // A held Space cleared the option once, and did not choose it again.
        expect(host.status.value).toEqual(['closed']);
        click(option('Open'));
        expect(host.status.value).toEqual(['open', 'closed']);
        expect(trigger().getAttribute('aria-expanded')).toBe('true');
        expect(trigger().textContent?.replace(/\s+/g, ' ').trim()).toBe('Status: Open +1 more');
        const clear = document.querySelector<HTMLElement>('.duc-chip-filter__clear');
        if (!clear) throw new Error('No Clear.');
        click(clear);
        expect(host.status.value).toEqual([]);
        expect(trigger().classList).not.toContain('duc-chip--selected');
        expect(document.activeElement).toBe(trigger());
    });

    it('closes on Escape with focus back on the chip', () => {
        const { trigger, options, click, press } = renderFilter();
        click(trigger());
        const [first] = options();
        if (!first) throw new Error('No option.');
        press(first, 'Escape');
        expect(trigger().getAttribute('aria-expanded')).toBe('false');
        expect(document.activeElement).toBe(trigger());
    });

    it('follows its form: a value written in, and disabled', () => {
        const { host, trigger, update } = renderFilter();
        host.status.setValue('closed');
        update();
        expect(trigger().textContent?.replace(/\s+/g, ' ').trim()).toBe('Status: Closed');
        host.status.disable();
        update();
        expect(trigger().disabled).toBe(true);
    });
});

@Component({
    imports: [ChipsModule, ReactiveFormsModule],
    template: `
        <durusu-chip-set aria-label="Filters">
            <durusu-chip-filter
                label="Status"
                [options]="['Open', 'Closed']"
                [formControl]="status"
            />
            <durusu-chip-filter label="Owner" [options]="['Ada', 'Alan']" />
            <button durusuChip>Reset</button>
        </durusu-chip-set>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class FiltersInSet {
    readonly status = new FormControl<string | null>(null);
}

describe('filter chips in a chip set', () => {
    it('are tab stops of their own, as the set does not hold them', () => {
        const { root } = render(FiltersInSet);
        const triggers = [...root.querySelectorAll('.duc-chip-filter__trigger')];
        expect(triggers).toHaveLength(2);
        for (const trigger of triggers) expect(trigger.hasAttribute('tabindex')).toBe(false);
        expect(root.querySelector('button[durusuChip]:not(.duc-chip-filter__trigger)')).toBe(
            root.querySelector('[tabindex="0"]')
        );
    });

    it('are touched once focus leaves the chip with its list closed', () => {
        const { root, host, update } = render(FiltersInSet);
        const trigger = root.querySelector<HTMLElement>('.duc-chip-filter__trigger');
        trigger?.dispatchEvent(new FocusEvent('blur'));
        update();
        expect(host.status.touched).toBe(true);
    });
});
