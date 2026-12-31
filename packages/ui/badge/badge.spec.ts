// @vitest-environment jsdom
//
// jsdom has no layout, so these tests stub the host's size and check what the directive writes.

import {
    ApplicationRef,
    ChangeDetectionStrategy,
    Component,
    LOCALE_ID,
    Provider,
    signal,
    TemplateRef,
    Type,
    viewChild
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
    installResizeObserverMock,
    observersWatching,
    required,
    resize,
    uninstallResizeObserverMock
} from '@durusu/base/testing';
import { ColorWithNeutral } from '@durusu/ui/common';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { BadgeComponent } from './badge';
import { provideBadgeConfig } from './badge-config';
import { BadgeCountPipe, formatBadgeCount } from './badge-count';
import { BadgeAppearance, BadgeContent, BadgePosition } from './badge-types';
import { BadgeModule } from './badge-module';
import { BadgeDirective } from './badge-directive';
import { fileURLToPath } from 'node:url';

afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
});

let fixture: ComponentFixture<unknown>;

function setup<T>(component: Type<T>, providers: Provider[] = []): T {
    TestBed.configureTestingModule({ providers });
    fixture = TestBed.createComponent(component);
    fixture.detectChanges();
    TestBed.tick();
    return fixture.componentInstance as T;
}

const render = () => {
    fixture.detectChanges();
    TestBed.tick();
};
const root = () => fixture.nativeElement as HTMLElement;
const one = (selector: string, from: ParentNode = root()) =>
    required(from.querySelector<HTMLElement>(selector), selector);
const settle = () => new Promise(resolve => setTimeout(resolve, 0));
/** Sorted classes of an element, for comparing as a set. */
const classes = (element: Element) => [...element.classList].sort();
const sorted = (list: string) => list.split(' ').sort();

/** Gives an element a box, since jsdom has no layout. */
function size(element: HTMLElement, width: number, height = width): void {
    Object.defineProperty(element, 'offsetWidth', { configurable: true, value: width });
    Object.defineProperty(element, 'offsetHeight', { configurable: true, value: height });
}

/** Sets each corner's radius, since jsdom doesn't expand the `border-radius` shorthand. */
function setRadius(element: HTMLElement, value: string): void {
    const [topLeft = '0px', topRight = topLeft, bottomRight = topLeft, bottomLeft = topRight] =
        value.split(' ');
    element.style.borderTopLeftRadius = topLeft;
    element.style.borderTopRightRadius = topRight;
    element.style.borderBottomRightRadius = bottomRight;
    element.style.borderBottomLeftRadius = bottomLeft;
}

/** Gets the `durusuBadge` directive on an element. */
function directiveOf(element: HTMLElement): BadgeDirective {
    return fixture.debugElement
        .query(node => node.nativeNode === element)
        .injector.get(BadgeDirective);
}

/** Gets the badge element inside a `durusuBadge` host. */
const badgeOf = (host: HTMLElement) => one(':scope > .duc-badge--pinned', host);

describe('formatting a count', () => {
    it('writes a count in the locale’s digits and grouping', () => {
        expect(formatBadgeCount(3, { locale: 'en' })).toBe('3');
        expect(formatBadgeCount(1284, { locale: 'en', max: Infinity })).toBe('1,284');
        expect(formatBadgeCount(42, { locale: 'ar-EG' })).toBe('٤٢');
    });

    it('caps a count at 99+ unless told otherwise', () => {
        expect(formatBadgeCount(99, { locale: 'en' })).toBe('99');
        expect(formatBadgeCount(120, { locale: 'en' })).toBe('99+');
        expect(formatBadgeCount(12, { max: 9, locale: 'en' })).toBe('9+');
        expect(formatBadgeCount(120, { max: Infinity, locale: 'en' })).toBe('120');
        expect(formatBadgeCount(120, { max: undefined, locale: 'en' })).toBe('99+');
    });

    it('drops a fraction, since a count is of whole things', () => {
        expect(formatBadgeCount(2.6, { locale: 'en' })).toBe('2');
        expect(formatBadgeCount(99.6, { locale: 'en' })).toBe('99');
    });

    it('shortens a large count when compact', () => {
        expect(formatBadgeCount(1284, { compact: true, max: Infinity, locale: 'en' })).toBe('1.3K');
        expect(formatBadgeCount(2_400_000, { compact: true, max: Infinity, locale: 'en' })).toBe(
            '2.4M'
        );
    });

    it('builds a formatter once for each locale and notation', () => {
        const Original = Intl.NumberFormat;
        let built = 0;
        class Counting extends Original {
            constructor(...args: ConstructorParameters<typeof Intl.NumberFormat>) {
                super(...args);
                built++;
            }
        }
        Intl.NumberFormat = Counting as typeof Intl.NumberFormat;
        try {
            formatBadgeCount(1, { locale: 'fr-CA' });
            formatBadgeCount(2, { locale: 'fr-CA' });
            formatBadgeCount(3, { locale: ['fr-CA'] });
            formatBadgeCount(4, { locale: 'fr-CA', compact: true });
        } finally {
            Intl.NumberFormat = Original;
        }
        expect(built).toBe(2);
    });

    it('formats through the pipe, with the same options, and nothing for no count', () => {
        const pipe = TestBed.runInInjectionContext(() => new BadgeCountPipe());
        expect(pipe.transform(120, { locale: 'en' })).toBe('99+');
        expect(pipe.transform(1284, { compact: true, max: Infinity, locale: 'en' })).toBe('1.3K');
        expect(pipe.transform(7)).toBe('7');
        expect(pipe.transform(null)).toBe('');
        expect(pipe.transform(NaN)).toBe('');
        expect(pipe.transform(undefined)).toBe('');
    });

    it('formats through the pipe in the app’s locale, as the directive does', () => {
        TestBed.configureTestingModule({ providers: [{ provide: LOCALE_ID, useValue: 'ar-EG' }] });
        const pipe = TestBed.runInInjectionContext(() => new BadgeCountPipe());
        expect(pipe.transform(42)).toBe('٤٢');
        expect(pipe.transform(42, { locale: 'en' })).toBe('42');
    });

    it('formats in a label, from the module', () => {
        @Component({
            imports: [BadgeModule],
            template: `<durusu-badge>{{
                count | badgeCount: { max: 9, locale: 'en' }
            }}</durusu-badge>`
        })
        class PipeHost {
            count = 12;
        }
        const created = TestBed.createComponent(PipeHost);
        created.detectChanges();
        expect((created.nativeElement as HTMLElement).textContent?.trim()).toBe('9+');
    });
});

@Component({
    selector: 'durusu-label-host',
    imports: [BadgeModule],
    template: `
        <p>
            Status
            <durusu-badge id="label" [appearance]="appearance()" [color]="color()" [dot]="dot()"
                >Paid</durusu-badge
            >
            <durusu-badge id="icon" color="info" aria-label="Verified">
                <svg badgeIcon></svg>
            </durusu-badge>
            <durusu-badge id="sides">
                <svg id="end" [badgeIcon]="iconPosition()"></svg>
                <svg id="start" badgeIcon></svg>
                Synced
            </durusu-badge>
        </p>
    `
})
class LabelHost {
    readonly appearance = signal<BadgeAppearance | undefined>(undefined);
    readonly color = signal<ColorWithNeutral | undefined>(undefined);
    readonly dot = signal(false);
    readonly iconPosition = signal<'start' | 'end'>('end');
}

describe('<durusu-badge>, a label', () => {
    it('draws what it is given, as a neutral tonal label', () => {
        setup(LabelHost);
        const label = one('#label');
        expect(label.textContent?.trim()).toBe('Paid');
        expect(classes(label)).toEqual(sorted('duc-badge duc-badge--neutral duc-badge--tonal'));
    });

    it('takes its appearance and colour role from its inputs', () => {
        const host = setup(LabelHost);
        host.appearance.set('filled');
        host.color.set('success');
        render();
        expect(classes(one('#label'))).toEqual(
            sorted('duc-badge duc-badge--filled duc-badge--success')
        );
    });

    it('drops a colour that is not a role, and says so', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const host = setup(LabelHost);
        host.color.set('purple' as ColorWithNeutral);
        render();
        expect(classes(one('#label'))).toEqual(
            sorted('duc-badge duc-badge--neutral duc-badge--tonal')
        );
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('color ignored "purple"'));
    });

    it('takes null for unset, and drops an appearance it does not know', () => {
        @Component({
            imports: [BadgeModule],
            template: `<durusu-badge
                id="label"
                [appearance]="appearance()"
                [color]="null"
                [aria-label]="label()"
                >Paid</durusu-badge
            >`
        })
        class LooseLabel {
            readonly appearance = signal<BadgeAppearance | null>(null);
            readonly label = signal<string | null>(null);
        }
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const host = setup(LooseLabel);
        const plain = sorted('duc-badge duc-badge--neutral duc-badge--tonal');
        expect(classes(one('#label'))).toEqual(plain);
        expect(warn).not.toHaveBeenCalled();

        host.appearance.set('outlined' as BadgeAppearance);
        host.label.set('  ');
        render();
        expect(classes(one('#label'))).toEqual(plain);
        expect(one('#label').hasAttribute('role')).toBe(false);
        expect(one('#label').hasAttribute('aria-label')).toBe(false);
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('appearance ignored "outlined"'));
    });

    it('is read with the text around it: no role, not hidden', () => {
        setup(LabelHost);
        expect(one('#label').hasAttribute('aria-hidden')).toBe(false);
        expect(one('#label').hasAttribute('role')).toBe(false);
    });

    it('is an image named by its label when it is icon-only', () => {
        setup(LabelHost);
        expect(one('#icon').getAttribute('role')).toBe('img');
        expect(one('#icon').getAttribute('aria-label')).toBe('Verified');
        expect(one('#icon svg').getAttribute('aria-hidden')).toBe('true');
        expect(one('#icon .duc-badge__text').childNodes.length).toBe(0);
    });

    it('puts an icon after the text when its position is end, bound or not', () => {
        const host = setup(LabelHost);
        expect(one('#end').classList).toContain('duc-badge__icon--end');
        expect(one('#start').classList).toContain('duc-badge__icon--start');
        host.iconPosition.set('start');
        render();
        expect(one('#end').classList).not.toContain('duc-badge__icon--end');
    });

    it('draws a status dot before its text', () => {
        const host = setup(LabelHost);
        expect(root().querySelector('#label .duc-badge__dot')).toBeNull();
        host.dot.set(true);
        render();
        expect(one('#label').firstElementChild?.className).toBe('duc-badge__dot');
        expect(one('#label').classList).not.toContain('duc-badge--dot');
    });

    it('never pops: it is a label, not a count', async () => {
        @Component({
            imports: [BadgeModule],
            template: `<durusu-badge id="label">{{ text() }}</durusu-badge>`
        })
        class ChangingLabel {
            readonly text = signal('Draft');
        }
        const host = setup(ChangingLabel);
        await settle();
        host.text.set('Sent');
        render();
        await settle();
        expect(classes(one('#label'))).toEqual(
            sorted('duc-badge duc-badge--neutral duc-badge--tonal')
        );
    });
});

@Component({
    selector: 'durusu-pinned-host',
    imports: [BadgeModule],
    template: `
        <button
            id="inbox"
            type="button"
            aria-label="Inbox"
            [durusuBadge]="content()"
            [badgePosition]="position()"
            [badgeColor]="color()"
            [badgeAppearance]="appearance()"
            [badgeMax]="max()"
            [badgeDescription]="description()"
        >
            <svg aria-hidden="true"></svg>
        </button>
        <span id="presence" durusuBadge badgeColor="success" role="img" aria-label="Ada">A</span>
        <span id="static" durusuBadge="120" role="img" aria-label="Bell">B</span>
        <span
            id="icon"
            [durusuBadge]="tick"
            badgePosition="bottom end"
            role="img"
            aria-label="Grace"
            >G</span
        >
        <ng-template #tick><svg id="tick"></svg></ng-template>
    `
})
class PinnedHost {
    readonly content = signal<BadgeContent>(3);
    readonly position = signal<BadgePosition | undefined>(undefined);
    readonly color = signal<ColorWithNeutral | undefined>(undefined);
    readonly appearance = signal<BadgeAppearance | undefined>(undefined);
    readonly max = signal<number | undefined>(undefined);
    readonly description = signal<string | undefined>(undefined);
    readonly tick = viewChild.required<TemplateRef<unknown>>('tick');
}

describe('durusuBadge, a badge pinned to its host', () => {
    it('is a filled danger count on the top end corner, at the end of its host', () => {
        setup(PinnedHost);
        const inbox = one('#inbox');
        expect(inbox.classList).toContain('duc-badge-host');
        const badge = badgeOf(inbox);
        expect(badge.textContent).toBe('3');
        expect(inbox.lastElementChild).toBe(badge);
        expect(classes(badge)).toEqual(
            sorted(
                'duc-badge duc-badge--danger duc-badge--filled duc-badge--pinned duc-badge--top-end'
            )
        );
    });

    it('is hidden from assistive technology, and leaves the host’s name alone', () => {
        setup(PinnedHost);
        expect(badgeOf(one('#inbox')).getAttribute('aria-hidden')).toBe('true');
        expect(one('#inbox').getAttribute('aria-label')).toBe('Inbox');
    });

    it('caps a count at 99+, in the locale’s digits, and takes another cap', () => {
        const host = setup(PinnedHost);
        host.content.set(120);
        render();
        expect(badgeOf(one('#inbox')).textContent).toBe('99+');
        host.max.set(9);
        render();
        expect(badgeOf(one('#inbox')).textContent).toBe('9+');
        host.max.set(Infinity);
        render();
        expect(badgeOf(one('#inbox')).textContent).toBe('120');
        host.content.set(1284);
        render();
        expect(badgeOf(one('#inbox')).textContent).toBe('1,284');
    });

    it('reads a string of digits as a count: durusuBadge="120"', () => {
        setup(PinnedHost);
        expect(badgeOf(one('#static')).textContent).toBe('99+');
    });

    it('hides at zero and with no content, and shows again', () => {
        const host = setup(PinnedHost);
        for (const content of [0, '0', null, undefined, false, -2, Number.NaN] as BadgeContent[]) {
            host.content.set(content);
            render();
            expect(badgeOf(one('#inbox')).classList, String(content)).toContain(
                'duc-badge--hidden'
            );
        }
        host.content.set(5);
        render();
        expect(badgeOf(one('#inbox')).classList).not.toContain('duc-badge--hidden');
        expect(badgeOf(one('#inbox')).textContent).toBe('5');
    });

    it('hides a count below one, and drops the fraction of a larger one', () => {
        const host = setup(PinnedHost);
        host.content.set(0.4);
        render();
        expect(badgeOf(one('#inbox')).classList).toContain('duc-badge--hidden');
        host.content.set(NaN);
        render();
        expect(badgeOf(one('#inbox')).classList).toContain('duc-badge--hidden');
        host.content.set(2.6);
        render();
        expect(badgeOf(one('#inbox')).textContent).toBe('2');
    });

    it('takes badgeMax="Infinity" as an attribute', () => {
        @Component({
            imports: [BadgeDirective],
            template: `<span id="bell" durusuBadge="1284" badgeMax="Infinity">B</span>`
        })
        class Uncapped {}
        setup(Uncapped);
        expect(badgeOf(one('#bell')).textContent).toBe('1,284');
    });

    it('drops a corner or an appearance it does not know, and takes null for unset', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const host = setup(PinnedHost);
        const usual = sorted(
            'duc-badge duc-badge--pinned duc-badge--filled duc-badge--danger duc-badge--top-end'
        );
        host.position.set(null as never);
        host.appearance.set(null as never);
        render();
        expect(classes(badgeOf(one('#inbox')))).toEqual(usual);
        expect(warn).not.toHaveBeenCalled();

        host.position.set('top-end' as BadgePosition);
        host.appearance.set('outlined' as BadgeAppearance);
        render();
        expect(classes(badgeOf(one('#inbox')))).toEqual(usual);
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('position ignored "top-end"'));
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('appearance ignored "outlined"'));
    });

    it('is a dot as a bare attribute, an empty string or true', () => {
        const host = setup(PinnedHost);
        expect(badgeOf(one('#presence')).classList).toContain('duc-badge--dot');
        expect(badgeOf(one('#presence')).classList).toContain('duc-badge--success');
        expect(badgeOf(one('#presence')).textContent).toBe('');
        for (const content of ['', ' ', true] as BadgeContent[]) {
            host.content.set(content);
            render();
            expect(badgeOf(one('#inbox')).classList, String(content)).toContain('duc-badge--dot');
        }
    });

    it('shows other text as it is', () => {
        const host = setup(PinnedHost);
        host.content.set('!');
        render();
        expect(badgeOf(one('#inbox')).textContent).toBe('!');
        expect(badgeOf(one('#inbox')).classList).not.toContain('duc-badge--dot');
    });

    it('draws a template inside the badge, as an icon', () => {
        setup(PinnedHost);
        const badge = badgeOf(one('#icon'));
        expect(badge.querySelector('#tick')).not.toBeNull();
        expect(badge.classList).toContain('duc-badge--icon');
        expect(badge.classList).toContain('duc-badge--bottom-end');
        // The template's nodes are inside the badge, not next to the host.
        expect(one('#icon').nextElementSibling?.id).not.toBe('tick');
    });

    it('keeps a template’s bindings and blocks up to date, and adds nothing beside its host', () => {
        @Component({
            imports: [BadgeDirective],
            changeDetection: ChangeDetectionStrategy.OnPush,
            template: `<span id="bell" [durusuBadge]="mark">B</span
                ><ng-template #mark>
                    @if (on()) {
                        <i>{{ word() }}</i>
                    }
                </ng-template>`
        })
        class LiveTemplate {
            readonly on = signal(true);
            readonly word = signal('a');
        }
        const host = setup(LiveTemplate);
        const badge = badgeOf(one('#bell'));
        expect(badge.textContent).toBe('a');
        host.word.set('b');
        render();
        expect(badge.textContent).toBe('b');
        host.on.set(false);
        render();
        expect(badge.querySelector('i')).toBeNull();
        host.on.set(true);
        render();
        expect(badge.querySelector('i')?.textContent).toBe('b');
        // Hydration reads the host's siblings, so the badge may not put a view's anchor there.
        expect(one('#bell').nextSibling?.textContent).not.toContain('b');
        expect(root().querySelectorAll('i')).toHaveLength(1);
        fixture.destroy();
        expect(TestBed.inject(ApplicationRef).viewCount).toBe(0);
    });

    it('swaps a template for text, and removes the template’s nodes', () => {
        const host = setup(PinnedHost);
        host.content.set(host.tick());
        render();
        expect(badgeOf(one('#inbox')).querySelector('#tick')).not.toBeNull();
        expect(root().querySelectorAll('#tick')).toHaveLength(2);
        host.content.set(1);
        render();
        expect(badgeOf(one('#inbox')).textContent).toBe('1');
        expect(root().querySelectorAll('#tick')).toHaveLength(1);
    });

    it('sits on the corner its position names', () => {
        const host = setup(PinnedHost);
        host.position.set('bottom start');
        render();
        expect(badgeOf(one('#inbox')).classList).toContain('duc-badge--bottom-start');
        expect(badgeOf(one('#inbox')).classList).not.toContain('duc-badge--top-end');
    });

    it('takes another colour and appearance, neutral included', () => {
        const host = setup(PinnedHost);
        host.color.set('neutral');
        host.appearance.set('tonal');
        render();
        expect(classes(badgeOf(one('#inbox')))).toEqual(
            sorted(
                'duc-badge duc-badge--neutral duc-badge--tonal duc-badge--pinned duc-badge--top-end'
            )
        );
    });

    it('describes its host while it shows, and withdraws the description', () => {
        const host = setup(PinnedHost);
        const inbox = one('#inbox');
        const description = () =>
            (inbox.getAttribute('aria-describedby') ?? '')
                .split(' ')
                .filter(Boolean)
                .map(id => document.getElementById(id)?.textContent)
                .join(' ');
        expect(inbox.hasAttribute('aria-describedby')).toBe(false);
        host.description.set('3 unread');
        render();
        expect(description()).toBe('3 unread');
        host.description.set('4 unread');
        render();
        expect(description()).toBe('4 unread');
        host.content.set(0);
        render();
        expect(description()).toBe('');
        host.content.set(4);
        render();
        expect(description()).toBe('4 unread');
        fixture.destroy();
        expect(description()).toBe('');
    });

    it('takes its element away when destroyed', () => {
        setup(PinnedHost);
        const inbox = one('#inbox');
        fixture.destroy();
        expect(inbox.querySelector('.duc-badge')).toBeNull();
    });

    it('formats counts in the app’s locale', () => {
        setup(PinnedHost, [{ provide: LOCALE_ID, useValue: 'ar-EG' }]);
        expect(badgeOf(one('#inbox')).textContent).toBe('٣');
    });
});

describe('a count changing', () => {
    it('pops, restarting the animation at each change, and not before the first', () => {
        const host = setup(PinnedHost);
        const badge = badgeOf(one('#inbox'));
        expect(badge.classList).not.toContain('duc-badge--pop');
        expect(badge.classList).not.toContain('duc-badge--pop-again');

        host.content.set(4);
        render();
        expect(badge.classList).toContain('duc-badge--pop');
        expect(badge.classList).not.toContain('duc-badge--pop-again');

        host.content.set(5);
        render();
        expect(badge.classList).toContain('duc-badge--pop-again');
        expect(badge.classList).not.toContain('duc-badge--pop');
    });

    it('forgets the pop once it ends, so showing the page again does not replay it', () => {
        const host = setup(PinnedHost);
        const badge = badgeOf(one('#inbox'));
        host.content.set(4);
        render();
        expect(badge.classList).toContain('duc-badge--pop');
        badge.dispatchEvent(new Event('animationend'));
        expect(badge.classList).not.toContain('duc-badge--pop');
        host.color.set('info');
        render();
        expect(badge.className).not.toContain('--pop');
        host.content.set(5);
        render();
        expect(badge.classList).toContain('duc-badge--pop-again');
    });

    it('pops as it appears, but not as it hides', () => {
        const host = setup(PinnedHost);
        const badge = badgeOf(one('#inbox'));
        host.content.set(0);
        render();
        expect(badge.classList).not.toContain('duc-badge--pop');
        host.content.set(1);
        render();
        expect(badge.classList).toContain('duc-badge--pop');
    });

    it('does not pop for the same text, nor lose a pop when its inputs change', () => {
        const host = setup(PinnedHost);
        const badge = badgeOf(one('#inbox'));
        host.content.set('3');
        render();
        expect(badge.classList).not.toContain('duc-badge--pop');
        host.content.set(4);
        render();
        host.position.set('bottom end');
        render();
        expect(badge.classList).toContain('duc-badge--pop');
        expect(badge.classList).toContain('duc-badge--bottom-end');
    });
});

describe('a host’s corner', () => {
    it('writes how far in the corner’s curve draws the badge', () => {
        setup(PinnedHost);
        const inbox = one('#inbox');
        size(inbox, 40);
        setRadius(inbox, '20px');
        directiveOf(inbox).measure();
        // 20px × (1 − √2/2) = 5.86, rounded.
        expect(badgeOf(inbox).style.getPropertyValue('--_badge-corner')).toBe('6px');
    });

    it('writes nothing in for a square corner', () => {
        setup(PinnedHost);
        const inbox = one('#inbox');
        size(inbox, 40);
        setRadius(inbox, '0px');
        directiveOf(inbox).measure();
        expect(badgeOf(inbox).style.getPropertyValue('--_badge-corner')).toBe('0px');
    });

    it('never draws in further than half the shorter side allows', () => {
        setup(PinnedHost);
        const inbox = one('#inbox');
        size(inbox, 100, 40);
        setRadius(inbox, '9999px');
        directiveOf(inbox).measure();
        // Capped at 20px, half the height.
        expect(badgeOf(inbox).style.getPropertyValue('--_badge-corner')).toBe('6px');
    });

    it('reads a percentage radius against the width', () => {
        setup(PinnedHost);
        const presence = one('#presence');
        size(presence, 40);
        setRadius(presence, '50%');
        directiveOf(presence).measure();
        expect(badgeOf(presence).style.getPropertyValue('--_badge-corner')).toBe('6px');
    });

    it('reads the corner its position names, and again when it moves', () => {
        const host = setup(PinnedHost);
        const inbox = one('#inbox');
        size(inbox, 40);
        setRadius(inbox, '0px 20px 0px 0px');
        directiveOf(inbox).measure();
        expect(badgeOf(inbox).style.getPropertyValue('--_badge-corner')).toBe('6px');
        host.position.set('top start');
        render();
        expect(badgeOf(inbox).style.getPropertyValue('--_badge-corner')).toBe('0px');
    });
});

@Component({
    selector: 'durusu-rtl-host',
    imports: [BadgeModule],
    template: `
        <div [dir]="direction()">
            <span id="bell" durusuBadge="2" role="img" aria-label="Bell">B</span>
        </div>
    `
})
class RtlHost {
    readonly direction = signal<'ltr' | 'rtl'>('rtl');
}

describe('a host right to left', () => {
    it('reads the end corner on the left', () => {
        const host = setup(RtlHost);
        const bell = one('#bell');
        size(bell, 40);
        // Only the top left is rounded, which is the top end in RTL.
        setRadius(bell, '20px 0px 0px 0px');
        directiveOf(bell).measure();
        expect(badgeOf(bell).style.getPropertyValue('--_badge-corner')).toBe('6px');

        host.direction.set('ltr');
        render();
        directiveOf(bell).measure();
        expect(badgeOf(bell).style.getPropertyValue('--_badge-corner')).toBe('0px');
    });
});

describe('what makes a host measure again', () => {
    beforeEach(() => installResizeObserverMock());
    afterEach(() => uninstallResizeObserverMock());

    it('a change to its style', async () => {
        setup(PinnedHost);
        await settle();
        const inbox = one('#inbox');
        size(inbox, 40);
        setRadius(inbox, '20px');
        await settle();
        expect(badgeOf(inbox).style.getPropertyValue('--_badge-corner')).toBe('6px');
    });

    it('a change to its class', async () => {
        setup(PinnedHost);
        await settle();
        const inbox = one('#inbox');
        size(inbox, 40);
        setRadius(inbox, '20px');
        await settle();
        setRadius(inbox, '0px');
        inbox.classList.add('squared');
        await settle();
        expect(badgeOf(inbox).style.getPropertyValue('--_badge-corner')).toBe('0px');
    });

    it('a resize, which changes the cap', async () => {
        setup(PinnedHost);
        await settle();
        const inbox = one('#inbox');
        setRadius(inbox, '9999px');
        size(inbox, 40);
        resize(inbox);
        await settle();
        expect(badgeOf(inbox).style.getPropertyValue('--_badge-corner')).toBe('6px');
        size(inbox, 100);
        resize(inbox);
        await settle();
        expect(badgeOf(inbox).style.getPropertyValue('--_badge-corner')).toBe('15px');
    });

    it('watches its host, and lets go when destroyed', async () => {
        setup(PinnedHost);
        await settle();
        const inbox = one('#inbox');
        expect(observersWatching(inbox)).toBeGreaterThan(0);
        fixture.destroy();
        expect(observersWatching(inbox)).toBe(0);
    });
});

@Component({
    selector: 'durusu-plain-host',
    imports: [BadgeComponent, BadgeDirective],
    template: `
        <durusu-badge id="label">Draft</durusu-badge>
        <span id="bell" durusuBadge="120" role="img" aria-label="Bell">B</span>
    `
})
class PlainHost {}

describe('configuration', () => {
    it('configures the labels and the directives apart, from one provider', () => {
        setup(PlainHost, [
            provideBadgeConfig({
                appearance: 'filled',
                color: 'info',
                badgeAppearance: 'tonal',
                badgeColor: 'primary',
                badgePosition: 'bottom end',
                badgeMax: 9
            })
        ]);
        expect(classes(one('#label'))).toEqual(
            sorted('duc-badge duc-badge--filled duc-badge--info')
        );
        const badge = badgeOf(one('#bell'));
        expect(classes(badge)).toEqual(
            sorted(
                'duc-badge duc-badge--primary duc-badge--tonal duc-badge--pinned duc-badge--bottom-end'
            )
        );
        expect(badge.textContent).toBe('9+');
    });

    it('keeps each side’s defaults when only the other is set, and merges nested providers', () => {
        TestBed.configureTestingModule({
            providers: [provideBadgeConfig({ badgeColor: 'neutral' })]
        });
        TestBed.overrideComponent(PlainHost, {
            set: { providers: [provideBadgeConfig({ color: 'success' })] }
        });
        fixture = TestBed.createComponent(PlainHost);
        render();
        expect(classes(one('#label'))).toEqual(
            sorted('duc-badge duc-badge--success duc-badge--tonal')
        );
        expect(badgeOf(one('#bell')).classList).toContain('duc-badge--neutral');
        expect(badgeOf(one('#bell')).classList).toContain('duc-badge--filled');
    });
});

describe('errors and warnings', () => {
    it('says when an icon badge has no name', () => {
        @Component({
            imports: [BadgeModule],
            template: `<durusu-badge id="unnamed"><svg badgeIcon></svg></durusu-badge>`
        })
        class Unnamed {}
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        setup(Unnamed);
        expect(warn).toHaveBeenCalledWith(
            expect.stringContaining('An icon badge with no text has no name'),
            one('#unnamed')
        );
    });

    it('stays quiet for named badges', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        setup(LabelHost);
        TestBed.resetTestingModule();
        setup(PinnedHost);
        expect(warn).not.toHaveBeenCalled();
    });

    it('stays quiet for a badge that names itself, or has nothing to show', () => {
        @Component({
            imports: [BadgeModule],
            template: `
                <durusu-badge><img alt="Kenya" /></durusu-badge>
                <durusu-badge>{{ count | badgeCount }}</durusu-badge>
            `
        })
        class Quiet {
            readonly count: number | null = null;
        }
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        setup(Quiet);
        expect(warn).not.toHaveBeenCalled();
    });

    it('says when its host cannot draw a badge', () => {
        @Component({
            imports: [BadgeDirective],
            template: `<img alt="Ada" durusuBadge="3" />`
        })
        class OnImage {}
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        setup(OnImage);
        expect(warn).toHaveBeenCalledWith(
            expect.stringContaining('A <img> does not draw the elements inside it'),
            one('img')
        );
    });

    it('throws for a durusuBadge on an <ng-container>', () => {
        @Component({
            imports: [BadgeDirective],
            template: `<ng-container durusuBadge="3" />`
        })
        class OnContainer {}
        expect(() => setup(OnContainer)).toThrow(/durusuBadge must be on an element/);
    });
});

describe('BadgeModule', () => {
    it('brings the label, its icon, the directive and the pipe', () => {
        setup(PinnedHost);
        expect(root().querySelectorAll('.duc-badge--pinned').length).toBe(4);
        TestBed.resetTestingModule();
        setup(LabelHost);
        expect(root().querySelectorAll('.duc-badge__icon').length).toBe(3);
    });
});

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const sassOptions = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./badge.scss'), {
            ...sassOptions,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('is neutral by default: a surface-subtle wash with on-surface text, in label-small', () => {
        for (const reference of [
            'var(--duc-badge-background-color, var(--durusu-sys-surface-subtle))',
            'var(--duc-badge-text-color, var(--durusu-sys-on-surface))',
            'var(--duc-badge-font, var(--durusu-sys-font-weight-medium) 0.75rem/1rem var(--durusu-sys-font-family))',
            'var(--duc-badge-font, var(--durusu-sys-font-weight-medium) 0.75rem/1rem var(--durusu-sys-font-family))',
            'var(--duc-badge-padding-inline, 8px)',
            'var(--duc-badge-border-radius, var(--durusu-sys-radius-full))'
        ]) {
            expect(css, reference).toContain(reference);
        }
    });

    it('is 20px tall', () => {
        expect(css).toMatch(/\.duc-badge \{[^}]*min-block-size: var\(--duc-badge-height, 20px\)/);
    });

    it('keeps a pinned badge at 20px', () => {
        expect(css).toMatch(
            /\.duc-badge--pinned \{[^}]*min-block-size: var\(--duc-badge-pinned-size, 20px\);\s*min-inline-size: var\(--duc-badge-pinned-size/
        );
    });

    it('positions a host only if nothing else does', () => {
        expect(css).toMatch(/:where\(\.duc-badge-host\) \{\s*position: relative/);
    });

    it('pins a badge offset past the corner, its centre never outside the curve', () => {
        const reach =
            'calc(100% - (max(var(--duc-badge-pinned-size, 20px) / 2 - var(--duc-badge-offset, 4px), var(--_badge-corner, 0px)) + var(--duc-badge-pinned-size, 20px) / 2 - var(--duc-badge-host-outset, 0px)))';
        expect(css.replace(/\s+/g, ' ')).toContain(
            `.duc-badge--pinned.duc-badge--top-end { inset-block-end: ${reach}; inset-inline-start: ${reach};`
        );
    });

    it('rings every pinned badge in the surface colour', () => {
        expect(css).toContain(
            'box-shadow: 0 0 0 var(--duc-badge-ring-width, 2px) var(--duc-badge-ring-color, var(--durusu-sys-surface))'
        );
    });

    it('draws a dot as a 8px dot, and hides a hidden badge', () => {
        expect(css).toContain('inline-size: var(--duc-badge-pinned-dot-size, 8px)');
        expect(css).toContain('var(--duc-badge-pinned-dot-size, 8px) / 2');
        expect(css).toMatch(/\.duc-badge--hidden \{\s*display: none/);
    });

    it('lets a pinned count grow wider than its host', () => {
        expect(css).toMatch(/\.duc-badge--pinned \{[^}]*max-inline-size: none/);
    });

    it('draws no empty label', () => {
        expect(css).toMatch(
            /\.duc-badge:has\(> \.duc-badge__text:empty\):not\(:has\(> \.duc-badge__icon, > \.duc-badge__dot\)\) \{\s*display: none/
        );
    });

    it('keeps every dot apart from the fill around it', () => {
        const flat = css.replace(/\s+/g, ' ');
        expect(flat).toMatch(
            /\.duc-badge--filled > \.duc-badge__dot \{ background-color: var\(--duc-badge-filled-dot-color/
        );
        expect(flat).toMatch(
            /\.duc-badge--pinned\.duc-badge--dot \{ background: linear-gradient\(var\(--duc-badge-dot-color/
        );
        // The shorthand, since a pinned dot's fill is a gradient.
        expect(flat).toMatch(/forced-color-adjust: none; background: CanvasText/);
    });

    it('pops a count with two keyframes of the same shape, in 150ms on overshoot', () => {
        expect(css).toContain(
            'animation: duc-badge-pop var(--duc-badge-pop-duration, var(--durusu-sys-duration-150)) var(--duc-badge-pop-easing, var(--durusu-sys-easing-overshoot))'
        );
        expect(css).toContain('animation: duc-badge-pop-again');
        expect(css).toMatch(/@keyframes duc-badge-pop \{/);
        expect(css).toMatch(/@keyframes duc-badge-pop-again \{/);
    });

    it('draws a disabled host’s badge disabled, but not a busy one', () => {
        expect(css).toMatch(
            /\.duc-badge-host:is\(:disabled, \[aria-disabled=["']?true["']?\]:not\(\[aria-busy=["']?true["']?\]\)\) > \.duc-badge--pinned/
        );
        expect(css).toContain('var(--durusu-sys-opacity-disabled-container)');
        expect(css).toContain('var(--durusu-sys-opacity-disabled-content)');
    });

    it('points each role at its container when tonal and at the role when filled', () => {
        expect(css).toMatch(
            /\.duc-badge\.duc-badge--danger\s*\{[^}]*--duc-badge-background-color: var\(--durusu-sys-danger-container\);[^}]*--duc-badge-text-color: var\(--durusu-sys-on-danger-container\);[^}]*--duc-badge-filled-background-color: var\(--durusu-sys-danger\);[^}]*--duc-badge-filled-text-color: var\(--durusu-sys-on-danger\)/
        );
        expect(css).toContain('.duc-badge.duc-badge--primary');
        expect(css).not.toContain('--radius-');
    });

    it('takes overrides by name, and fails the build on an unknown one', () => {
        const themed = (body: string) =>
            compileString(`@use 'badge/badge-theme' as badge;\n${body}`, sassOptions).css;
        expect(themed('.x { @include badge.overrides((ring-width: 3px)); }')).toContain(
            '--duc-badge-ring-width: 3px'
        );
        for (const token of ['small-height', 'border-color', 'outlined-text-color']) {
            expect(
                () => themed(`.x { @include badge.overrides((${token}: 1px)); }`),
                token
            ).toThrow(/is not one of the component's tokens/);
        }
    });
});
