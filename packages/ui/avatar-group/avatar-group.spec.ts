// @vitest-environment jsdom
//
// jsdom has no layout, so these tests check classes, attributes, focus and the compiled stylesheet.

import { Component, Directive, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { _A11yStylesLoader, FORCED_FOCUS_CLASS } from '@durusu/base/a11y';
import { StylesRegistry } from '@durusu/base/utils';
import { required } from '@durusu/base/testing';
import { Avatar, AvatarShape, provideAvatarConfig } from '@durusu/ui/avatar';
import { Size } from '@durusu/ui/common';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { AvatarGroup, AvatarGroupOverflow } from './avatar-group';
import { provideAvatarGroupConfig } from './avatar-group-config';
import { AvatarGroupLayout } from './avatar-group-types';
import { AvatarGroupModule } from './avatar-group-module';
import { fileURLToPath } from 'node:url';

const PEOPLE = [
    'Ada Lovelace',
    'Grace Hopper',
    'Alan Turing',
    'Katherine Johnson',
    'Edsger Dijkstra',
    'Barbara Liskov'
];

/** Custom directive on "+N", standing in for a menu trigger. */
@Directive({
    selector: '[testMenuTrigger]',
    host: { 'aria-haspopup': 'menu', '(click)': 'opened = true' }
})
class TestMenuTrigger {
    opened = false;
}

@Component({
    imports: [Avatar, AvatarGroup, AvatarGroupOverflow, TestMenuTrigger],
    template: `
        <durusu-avatar-group
            [maxVisible]="max()"
            [layout]="layout()"
            [size]="size()"
            [showOverflow]="showOverflow()"
            [aria-label]="ariaLabel()"
        >
            @if (customOverflow()) {
                <!-- Declared first to check that the group still places it last. -->
                <button
                    avatarGroupOverflow
                    testMenuTrigger
                    #more="avatarGroupOverflow"
                    type="button"
                    class="test-more"
                    [attr.aria-label]="overflowName()"
                    (click)="clicks.push(more.count())"
                >
                    +{{ more.count() }}
                </button>
            }
            @for (person of people(); track person; let first = $first) {
                <durusu-avatar
                    [attr.data-person]="person"
                    [imageUrl]="'/' + person + '.png'"
                    [size]="first ? firstSize() : undefined"
                    [shape]="first ? firstShape() : undefined"
                    >{{ person.slice(0, 2) }}</durusu-avatar
                >
            }
        </durusu-avatar-group>
    `
})
class GroupHost {
    readonly people = signal(PEOPLE.slice(0, 4));
    readonly max = signal<number | string>(3);
    readonly layout = signal<AvatarGroupLayout>('stack');
    readonly size = signal<Size | undefined>(undefined);
    readonly firstSize = signal<Size | undefined>(undefined);
    readonly firstShape = signal<AvatarShape | undefined>(undefined);
    readonly showOverflow = signal(true);
    readonly customOverflow = signal(false);
    readonly overflowName = signal<string | undefined>(undefined);
    readonly ariaLabel = signal<string | undefined>(undefined);
    readonly clicks: number[] = [];
}

@Component({
    imports: [AvatarGroupOverflow],
    template: `<button avatarGroupOverflow type="button">+?</button>`
})
class StrayOverflowHost {}

@Component({
    imports: [Avatar, AvatarGroup, AvatarGroupOverflow],
    template: `
        <durusu-avatar-group [maxVisible]="1">
            <durusu-avatar data-person="Ada Lovelace" />
            <durusu-avatar data-person="Grace Hopper" />
            <div><button avatarGroupOverflow type="button">+1</button></div>
        </durusu-avatar-group>
    `
})
class WrappedOverflowHost {}

@Component({
    imports: [Avatar, AvatarGroup, AvatarGroupOverflow],
    template: `
        <durusu-avatar-group [maxVisible]="1">
            <durusu-avatar data-person="Ada Lovelace" />
            <durusu-avatar data-person="Grace Hopper" />
            <a avatarGroupOverflow href="/team" aria-label="View all members">View all</a>
        </durusu-avatar-group>
    `
})
class LinkOverflowHost {}

@Component({
    imports: [Avatar, AvatarGroup],
    template: `
        <durusu-avatar-group size="large" [maxVisible]="1">
            <durusu-avatar data-person="Ada Lovelace" />
            <button type="button"><durusu-avatar data-person="Grace Hopper" /></button>
        </durusu-avatar-group>
    `
})
class WrappedHost {}

@Component({
    imports: [Avatar, AvatarGroup],
    template: `
        <durusu-avatar-group>
            @for (person of people; track person) {
                <durusu-avatar [attr.data-person]="person" />
            }
        </durusu-avatar-group>
    `
})
class DefaultsHost {
    readonly people = PEOPLE;
}

let fixture: ComponentFixture<GroupHost>;
let host: GroupHost;

function setup(providers: unknown[] = []): void {
    TestBed.configureTestingModule({ providers: providers as never[] });
    fixture = TestBed.createComponent(GroupHost);
    host = fixture.componentInstance;
    fixture.detectChanges();
}

const apply = () => {
    fixture.detectChanges();
    TestBed.tick();
};
const root = () => fixture.nativeElement as HTMLElement;
const groupEl = () =>
    required(root().querySelector<HTMLElement>('durusu-avatar-group'), 'the group');
const avatars = () => [...root().querySelectorAll<HTMLElement>('durusu-avatar')];
const visibleNames = () =>
    avatars()
        .filter(avatar => avatar.style.display !== 'none')
        .map(avatar => avatar.getAttribute('data-person'));
const overflow = () => groupEl().querySelector<HTMLElement>('.duc-avatar-group__overflow');

afterEach(() => {
    document.body.replaceChildren();
    TestBed.resetTestingModule();
});

describe('visible window', () => {
    it('shows max avatars and hides the rest', () => {
        setup();
        expect(visibleNames()).toEqual(['Ada Lovelace', 'Grace Hopper', 'Alan Turing']);
    });

    it('follows max and the members as they change', () => {
        setup();
        host.max.set(2);
        apply();
        expect(visibleNames()).toHaveLength(2);
        host.people.set(PEOPLE.slice(0, 1));
        apply();
        expect(visibleNames()).toEqual(['Ada Lovelace']);
        expect(overflow()).toBeNull();
        host.people.set(PEOPLE);
        apply();
        expect(visibleNames()).toHaveLength(2);
        expect(overflow()?.textContent?.trim()).toBe('+4');
    });

    it.each([
        ['3', 3],
        [2.7, 2],
        [0, 1],
        [-4, 1],
        [Infinity, 6],
        ['abc', 4]
    ])('treats max %s as %s', (given, shown) => {
        setup();
        host.people.set(PEOPLE);
        host.max.set(given);
        apply();
        expect(visibleNames()).toHaveLength(shown);
    });
});

describe('overflow', () => {
    it('counts the hidden avatars in a decorative "+N"', () => {
        setup();
        const indicator = required(overflow(), 'the overflow');
        expect(indicator.tagName).toBe('SPAN');
        expect(indicator.textContent?.trim()).toBe('+1');
        expect(indicator.getAttribute('aria-hidden')).toBe('true');
    });

    it('can be turned off', () => {
        setup();
        host.showOverflow.set(false);
        apply();
        expect(overflow()).toBeNull();
        expect(visibleNames()).toHaveLength(3);
    });

    it('takes your own button as "+N", filled by the group, named by you', () => {
        setup();
        host.people.set(PEOPLE.slice(0, 5));
        host.customOverflow.set(true);
        host.overflowName.set('2 more members');
        apply();
        expect(groupEl().querySelectorAll('.duc-avatar-group__overflow')).toHaveLength(1);
        const button = required(
            groupEl().querySelector<HTMLButtonElement>('button.test-more'),
            'your "+N"'
        );
        expect(button.classList).toContain('duc-avatar-group__overflow');
        expect(button.getAttribute('type')).toBe('button');
        expect(button.getAttribute('aria-label')).toBe('2 more members');
        expect(button.textContent?.trim()).toBe('+2');
        button.click();
        expect(host.clicks).toEqual([2]);
    });

    it('takes a menu trigger, or any directive of yours, on the same element', () => {
        setup();
        host.customOverflow.set(true);
        apply();
        const button = required(
            groupEl().querySelector<HTMLButtonElement>('button.test-more'),
            'your "+N"'
        );
        expect(button.getAttribute('aria-haspopup')).toBe('menu');
        button.click();
        const trigger = fixture.debugElement
            .query(node => node.nativeElement === button)
            .injector.get(TestMenuTrigger);
        expect(trigger.opened).toBe(true);
    });

    it('places your "+N" after the avatars, wherever it is written', () => {
        setup();
        host.customOverflow.set(true);
        apply();
        expect(groupEl().lastElementChild?.classList).toContain('test-more');
    });

    it('hides your "+N" when nothing is hidden or overflow is off', () => {
        setup();
        host.customOverflow.set(true);
        apply();
        const button = () =>
            required(groupEl().querySelector<HTMLElement>('button.test-more'), 'your "+N"');
        expect(button().style.display).toBe('');
        host.max.set(10);
        apply();
        expect(button().style.display).toBe('none');
        host.max.set(3);
        host.showOverflow.set(false);
        apply();
        expect(button().style.display).toBe('none');
    });

    it('brings the decorative "+N" back when yours goes', () => {
        setup();
        host.customOverflow.set(true);
        apply();
        expect(groupEl().querySelector('span.duc-avatar-group__overflow')).toBeNull();
        host.customOverflow.set(false);
        apply();
        expect(
            groupEl().querySelector('span.duc-avatar-group__overflow')?.textContent?.trim()
        ).toBe('+1');
    });

    it('takes a link as "+N", such as one to the full member list', () => {
        TestBed.configureTestingModule({});
        const linked = TestBed.createComponent(LinkOverflowHost);
        linked.detectChanges();
        const element = linked.nativeElement as HTMLElement;
        const link = required(
            element.querySelector('a.duc-avatar-group__overflow'),
            'the link "+N"'
        );
        expect(link.getAttribute('href')).toBe('/team');
        // A custom label wins, so the visible text stays part of it.
        expect(link.getAttribute('aria-label')).toBe('View all members');
        expect(element.querySelectorAll('.duc-avatar-group__overflow')).toHaveLength(1);
    });

    it('keeps the decorative "+N" and hides yours when yours is wrapped, and says why', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        TestBed.configureTestingModule({});
        const wrapped = TestBed.createComponent(WrappedOverflowHost);
        wrapped.detectChanges();
        await wrapped.whenStable();
        const element = wrapped.nativeElement as HTMLElement;
        const yours = required(
            element.querySelector<HTMLElement>('button.duc-avatar-group__overflow'),
            'your "+N"'
        );
        expect(yours.style.display).toBe('none');
        expect(element.querySelector('span.duc-avatar-group__overflow')?.textContent?.trim()).toBe(
            '+1'
        );
        expect(warn).toHaveBeenCalledWith(
            expect.stringContaining('avatarGroupOverflow must be a direct child'),
            yours
        );
        warn.mockRestore();
    });

    it('moves focus to the group when your focused "+N" hides', () => {
        setup();
        host.customOverflow.set(true);
        apply();
        const button = required(
            groupEl().querySelector<HTMLButtonElement>('button.test-more'),
            'your "+N"'
        );
        button.focus();
        host.max.set(10);
        apply();
        expect(button.style.display).toBe('none');
        expect(document.activeElement).toBe(groupEl());
        expect(groupEl().getAttribute('tabindex')).toBe('-1');
    });

    it('keeps your own name for "+N"', () => {
        setup();
        host.customOverflow.set(true);
        host.overflowName.set('Show everyone');
        apply();
        const button = required(groupEl().querySelector('button.test-more'), 'your "+N"');
        expect(button.getAttribute('aria-label')).toBe('Show everyone');
    });

    it('leaves focus alone when "+N" hides unfocused', () => {
        setup();
        host.customOverflow.set(true);
        apply();
        host.max.set(10);
        apply();
        expect(groupEl().hasAttribute('tabindex')).toBe(false);
    });

    it('hides a "+N" placed outside a group, and says why in dev mode', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        TestBed.configureTestingModule({});
        const stray = TestBed.createComponent(StrayOverflowHost);
        stray.detectChanges();
        const button = required(
            (stray.nativeElement as HTMLElement).querySelector<HTMLElement>('button'),
            'the stray "+N"'
        );
        expect(button.style.display).toBe('none');
        expect(warn.mock.calls.map(call => String(call[0]))).toEqual([
            expect.stringContaining('avatarGroupOverflow must be a direct child')
        ]);
        warn.mockRestore();
    });

    it('exposes how many are hidden, for the menu or the name you give "+N"', () => {
        setup();
        const group = fixture.debugElement.children[0]?.injector.get(AvatarGroup);
        expect(group?.overflowCount()).toBe(1);
        host.max.set(1);
        apply();
        expect(group?.overflowCount()).toBe(3);
    });

    it('warns in dev mode when your "+N" is named by its count alone', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        setup();
        host.customOverflow.set(true);
        apply();
        await fixture.whenStable();
        expect(warn.mock.calls.map(call => String(call[0]))).toContainEqual(
            expect.stringContaining('Name the "+N" with aria-label')
        );
        warn.mockRestore();
    });

    it('says nothing of a "+N" you named', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        setup();
        host.overflowName.set('1 more reviewer');
        host.customOverflow.set(true);
        apply();
        await fixture.whenStable();
        expect(warn).not.toHaveBeenCalled();
        warn.mockRestore();
    });
});

describe('name', () => {
    it('is skipped unnamed: the text beside it says who is in it', () => {
        setup();
        expect(groupEl().hasAttribute('role')).toBe(false);
        expect(groupEl().hasAttribute('aria-label')).toBe(false);
    });

    it('is a group with your name when you give one', () => {
        setup();
        host.ariaLabel.set('Shared with Ada, Grace and 2 others');
        apply();
        expect(groupEl().getAttribute('role')).toBe('group');
        expect(groupEl().getAttribute('aria-label')).toBe('Shared with Ada, Grace and 2 others');
        host.ariaLabel.set(undefined);
        apply();
        expect(groupEl().hasAttribute('role')).toBe(false);
    });

    it('leaves its avatars decorative', () => {
        setup();
        for (const avatar of avatars()) {
            expect(avatar.querySelector('.duc-avatar__content')?.getAttribute('aria-hidden')).toBe(
                'true'
            );
        }
    });
});

describe('pair', () => {
    it('shows the first two, whatever max says, with no "+N"', () => {
        setup();
        host.layout.set('pair');
        host.max.set(5);
        apply();
        expect(visibleNames()).toEqual(['Ada Lovelace', 'Grace Hopper']);
        expect(overflow()).toBeNull();
        expect([...groupEl().classList]).toContain('duc-avatar-group--pair');
    });

    it('hides your "+N" too', () => {
        setup();
        host.customOverflow.set(true);
        host.layout.set('pair');
        apply();
        expect(
            required(groupEl().querySelector<HTMLElement>('button.test-more'), 'your "+N"').style
                .display
        ).toBe('none');
    });

    it('goes back to max when the layout changes', () => {
        setup();
        host.layout.set('pair');
        apply();
        host.layout.set('stack');
        apply();
        expect(visibleNames()).toHaveLength(3);
    });
});

describe('a pair of one', () => {
    it('draws its one avatar at full size, and pairs up once a second joins', () => {
        setup();
        host.layout.set('pair');
        host.people.set(PEOPLE.slice(0, 1));
        apply();
        expect([...groupEl().classList]).not.toContain('duc-avatar-group--pair');
        host.people.set(PEOPLE.slice(0, 2));
        apply();
        expect([...groupEl().classList]).toContain('duc-avatar-group--pair');
    });
});

describe('unknown and blank values', () => {
    afterEach(() => vi.restoreAllMocks());

    it('drops an unknown layout and size with a warning', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        setup();
        host.layout.set('circle' as AvatarGroupLayout);
        host.size.set('huge' as Size);
        apply();
        expect([...groupEl().classList].sort()).toEqual([
            'duc-avatar-group',
            'duc-avatar-group--medium',
            'duc-avatar-group--stack'
        ]);
        expect(warn).toHaveBeenCalledTimes(2);
    });

    it('is no group with a blank name', () => {
        setup();
        host.ariaLabel.set('  ');
        apply();
        expect(groupEl().hasAttribute('role')).toBe(false);
        expect(groupEl().hasAttribute('aria-label')).toBe(false);
    });
});

describe('size and shape', () => {
    const groupClasses = () => [...groupEl().classList];
    const avatarClasses = (index: number) => [
        ...required(avatars()[index], `avatar ${index}`).classList
    ];

    it('passes its size to avatars without their own', () => {
        setup();
        host.size.set('small');
        apply();
        expect(avatarClasses(1)).toContain('duc-avatar--small');
        expect(groupClasses()).toContain('duc-avatar-group--small');
    });

    it('lets an avatar keep its own size, and sizes "+N" after the first avatar', () => {
        setup();
        host.size.set('small');
        host.firstSize.set('large');
        apply();
        expect(avatarClasses(0)).toContain('duc-avatar--large');
        expect(avatarClasses(1)).toContain('duc-avatar--small');
        expect(groupClasses()).toContain('duc-avatar-group--large');
    });

    it('falls back to the avatar config when the group sets no size', () => {
        setup([provideAvatarConfig({ size: 'large' })]);
        expect(avatarClasses(1)).toContain('duc-avatar--large');
        expect(groupClasses()).toContain('duc-avatar-group--large');
    });

    it('mirrors the first avatar\'s shape, so that "+N" matches', () => {
        setup();
        expect(groupClasses()).not.toContain('duc-avatar-group--square');
        host.firstShape.set('square');
        apply();
        expect(groupClasses()).toContain('duc-avatar-group--square');
    });

    it('carries the layout as a modifier', () => {
        setup();
        expect(groupClasses()).toContain('duc-avatar-group--stack');
        host.layout.set('grid');
        apply();
        expect(groupClasses()).toContain('duc-avatar-group--grid');
    });
});

describe('configuration', () => {
    it('takes layout and max from provideAvatarGroupConfig()', () => {
        TestBed.configureTestingModule({
            providers: [provideAvatarGroupConfig({ layout: 'grid', maxVisible: 2 })]
        });
        const defaults = TestBed.createComponent(DefaultsHost);
        defaults.detectChanges();
        const element = defaults.nativeElement as HTMLElement;
        const group = required(element.querySelector('durusu-avatar-group'), 'the group');
        expect(group.classList).toContain('duc-avatar-group--grid');
        const shown = [...element.querySelectorAll<HTMLElement>('durusu-avatar')].filter(
            avatar => avatar.style.display !== 'none'
        );
        expect(shown).toHaveLength(2);
        expect(element.querySelector('.duc-avatar-group__overflow')?.textContent?.trim()).toBe(
            '+4'
        );
    });

    it.each([0, -3, Number.NaN])(
        'never shows fewer than one avatar for a configured max of %s',
        max => {
            TestBed.configureTestingModule({
                providers: [provideAvatarGroupConfig({ maxVisible: max })]
            });
            const defaults = TestBed.createComponent(DefaultsHost);
            defaults.detectChanges();
            const shown = [
                ...(defaults.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
                    'durusu-avatar'
                )
            ].filter(avatar => avatar.style.display !== 'none');
            expect(shown).toHaveLength(Number.isNaN(max) ? 4 : 1);
        }
    );

    it('defaults to four shown, stacked, with a decorative "+N"', () => {
        TestBed.configureTestingModule({});
        const defaults = TestBed.createComponent(DefaultsHost);
        defaults.detectChanges();
        const element = defaults.nativeElement as HTMLElement;
        expect(element.querySelector('durusu-avatar-group')?.classList).toContain(
            'duc-avatar-group--stack'
        );
        expect(element.querySelector('span.duc-avatar-group__overflow')?.textContent?.trim()).toBe(
            '+2'
        );
    });
});

describe('a wrapped avatar', () => {
    it('inherits the group size but is not counted or hidden', () => {
        TestBed.configureTestingModule({});
        const wrapped = TestBed.createComponent(WrappedHost);
        wrapped.detectChanges();
        const element = wrapped.nativeElement as HTMLElement;
        const [direct, nested] = [...element.querySelectorAll<HTMLElement>('durusu-avatar')];
        expect(nested?.classList).toContain('duc-avatar--large');
        expect(direct?.style.display).toBe('');
        expect(nested?.style.display).toBe('');
        expect(element.querySelector('.duc-avatar-group__overflow')).toBeNull();
    });
});

describe('focus when your "+N" hides', () => {
    /** Group attached to the document so focus can land on it. */
    function setupInDocument(): { group: HTMLElement; button: HTMLButtonElement } {
        setup();
        host.customOverflow.set(true);
        apply();
        document.body.appendChild(root());
        return {
            group: groupEl(),
            button: required(
                groupEl().querySelector<HTMLButtonElement>('button.test-more'),
                'your "+N"'
            )
        };
    }

    afterEach(() => root().remove());

    // Focus moved programmatically, so `:focus-visible` wouldn't show a ring.
    it('forces the focus indicator on the group', () => {
        const { group, button } = setupInDocument();
        button.focus();

        host.max.set(10);
        apply();

        expect(document.activeElement).toBe(group);
        expect(group.classList).toContain(FORCED_FOCUS_CLASS);
    });

    // The class is styled by the a11y stylesheet, which nothing else here loads.
    it('registers the stylesheet that styles the indicator', () => {
        TestBed.configureTestingModule({});
        const register = vi.spyOn(TestBed.inject(StylesRegistry), 'register');
        const created = TestBed.createComponent(GroupHost);
        created.componentInstance.customOverflow.set(true);
        created.detectChanges();

        expect(register).toHaveBeenCalledWith(_A11yStylesLoader);
        created.destroy();
    });

    // Only focusable while it holds focus, so it isn't a tab stop.
    it('drops the tabindex and the indicator once focus leaves', () => {
        const { group, button } = setupInDocument();
        button.focus();
        host.max.set(10);
        apply();
        expect(group.getAttribute('tabindex')).toBe('-1');

        group.blur();

        expect(group.hasAttribute('tabindex')).toBe(false);
        expect(group.classList).not.toContain(FORCED_FOCUS_CLASS);
    });

    it('leaves the group alone when "+N" hides unfocused', () => {
        const { group } = setupInDocument();

        host.max.set(10);
        apply();

        expect(group.hasAttribute('tabindex')).toBe(false);
        expect(group.classList).not.toContain(FORCED_FOCUS_CLASS);
    });

    // Each show, focus and hide cycle cleans up after itself.
    it('does not strand a tabindex across repeated hides', () => {
        const { group, button } = setupInDocument();
        button.focus();
        host.max.set(10);
        apply();
        group.blur();

        host.max.set(3);
        apply();
        button.focus();
        host.max.set(10);
        apply();
        expect(group.getAttribute('tabindex')).toBe('-1');
        group.blur();

        expect(group.hasAttribute('tabindex')).toBe(false);
    });
});

describe('AvatarGroupModule', () => {
    it('brings the group and its "+N"', () => {
        @Component({
            imports: [AvatarGroupModule, Avatar],
            template: `
                <durusu-avatar-group [maxVisible]="1" aria-label="Reviewers">
                    <durusu-avatar>AL</durusu-avatar>
                    <durusu-avatar>GH</durusu-avatar>
                    <button avatarGroupOverflow type="button" aria-label="1 more reviewer">
                        +1
                    </button>
                </durusu-avatar-group>
            `
        })
        class ModuleHost {}
        TestBed.configureTestingModule({});
        const created = TestBed.createComponent(ModuleHost);
        created.detectChanges();
        const element = created.nativeElement as HTMLElement;
        expect(element.querySelector('button.duc-avatar-group__overflow')).not.toBeNull();
        expect(element.querySelector('durusu-avatar-group')?.getAttribute('role')).toBe('group');
    });
});

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const sassOptions = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./avatar-group.scss'), {
            ...sassOptions,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('overlaps stacked avatars by 8px, small ones by 4px, ringed 2px in surface', () => {
        expect(css).toContain(
            'margin-inline-start: calc(-1 * var(--duc-avatar-group-overlap, 8px))'
        );
        expect(css).toMatch(
            /\.duc-avatar-group--stack\.duc-avatar-group--small > \* \+ \* \{\s*margin-inline-start: calc\(-1 \* var\(--duc-avatar-group-small-overlap, 4px\)\)/
        );
        expect(css).toContain(
            'box-shadow: 0 0 0 var(--duc-avatar-group-ring-width, 2px) var(--duc-avatar-group-ring-color, var(--durusu-sys-surface))'
        );
    });

    it("lays a stacked avatar's wash over an opaque surface disc", () => {
        expect(css).toMatch(
            /:is\(\.duc-avatar-group--stack, \.duc-avatar-group--pair\) > \.duc-avatar,\s*\.duc-avatar-group--stack > :not\(\.duc-avatar\) > \.duc-avatar \{\s*background-image: linear-gradient\(var\(--duc-avatar-background-color, var\(--durusu-sys-surface-strong\)\), var\(--duc-avatar-background-color,/
        );
        expect(css).toMatch(
            /:is\(\.duc-avatar-group--stack, \.duc-avatar-group--pair\) > \.duc-avatar,\s*\.duc-avatar-group--stack > :not\(\.duc-avatar\) > \.duc-avatar,\s*\.duc-avatar-group--stack > \.duc-avatar-group__overflow \{\s*background-color: var\(--duc-avatar-group-ring-color/
        );
    });

    it('draws "+N" in the neutral pair, at the avatar\'s size, type and shape', () => {
        expect(css).toContain(
            'var(--duc-avatar-group-overflow-background-color, var(--durusu-sys-surface-strong))'
        );
        expect(css).toContain(
            'color: var(--duc-avatar-group-overflow-text-color, var(--durusu-sys-on-surface))'
        );
        // The least width, so that a long count grows it.
        expect(css).toMatch(
            /medium > \.duc-avatar-group__overflow \{\s*min-inline-size: var\(--duc-avatar-medium-size, 2.5rem\)/
        );
        expect(css).toContain(
            'font: var(--duc-avatar-medium-font, var(--durusu-sys-font-weight-medium) 0.875rem/1 var(--durusu-sys-font-family))'
        );
        expect(css).toContain(
            'border-radius: var(--duc-avatar-border-radius, var(--durusu-sys-radius-full))'
        );
        expect(css).toContain(
            'border-radius: var(--duc-avatar-square-border-radius, var(--durusu-sys-radius-lg))'
        );
    });

    it('gives your "+N" a state layer and a primary focus ring', () => {
        expect(css).toContain('opacity: var(--durusu-sys-opacity-hover)');
        expect(css).toContain('opacity: var(--durusu-sys-opacity-press)');
        expect(css).toContain(
            'transition: opacity var(--durusu-sys-duration-80) var(--durusu-sys-easing-linear)'
        );
        expect(css).toContain(
            'outline: var(--duc-focus-ring-width, 2px) solid var(--duc-focus-ring-color, var(--durusu-sys-primary))'
        );
    });

    it("lays a pair in one avatar's box", () => {
        expect(css).toContain('var(--duc-avatar-group-pair-scale, 0.7)');
        expect(css).toMatch(
            /\.duc-avatar-group--pair:where\(\.duc-avatar-group--medium\) \{\s*inline-size: var\(--duc-avatar-medium-size/
        );
    });

    it('takes overrides by name, and fails the build on an unknown one', () => {
        const themed = (body: string) =>
            compileString(`@use 'avatar-group/avatar-group-theme' as group;\n${body}`, sassOptions)
                .css;
        expect(themed('.x { @include group.overrides((pair-scale: 0.6)); }')).toContain(
            '--duc-avatar-group-pair-scale: 0.6'
        );
        for (const token of ['medium-overlap', 'border-color', 'overflow-hover-background-color']) {
            expect(
                () => themed(`.x { @include group.overrides((${token}: 1px)); }`),
                token
            ).toThrow(/is not one of the component's tokens/);
        }
    });
});
