// @vitest-environment jsdom
//
// jsdom has no layout, so these tests check classes, attributes and the compiled stylesheet.

import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { required } from '@durusu/base/testing';
import { BadgeDirective } from '@durusu/ui/badge';
import { ColorWithNeutral, Size } from '@durusu/ui/common';
import { Avatar } from './avatar';
import { provideAvatarConfig } from './avatar-config';
import { AvatarInitialsPipe, formatAvatarInitials } from './avatar-initials';
import { AvatarShape, AvatarStatus, AvatarStatusPosition } from './avatar-types';
import { AvatarModule } from './avatar-module';

@Component({
    imports: [Avatar, AvatarInitialsPipe, BadgeDirective],
    template: `
        <durusu-avatar
            [imageUrl]="imageUrl()"
            [aria-label]="ariaLabel()"
            [color]="color()"
            [size]="size()"
            [shape]="shape()"
            [ring]="ring()"
            [status]="status()"
            [statusPosition]="statusPosition()"
            [durusuBadge]="withBadge() ? 3 : null"
            (imageError)="imageErrors.push($event)"
        >
            {{ name() | avatarInitials }}
        </durusu-avatar>
    `
})
class AvatarHost {
    readonly imageUrl = signal<string | undefined>(undefined);
    readonly name = signal<string | undefined>('Sarah Connor');
    readonly ariaLabel = signal<string | undefined>(undefined);
    readonly color = signal<ColorWithNeutral | undefined>(undefined);
    readonly size = signal<Size | undefined>(undefined);
    readonly shape = signal<AvatarShape | undefined>(undefined);
    readonly ring = signal(false);
    readonly status = signal<AvatarStatus | undefined>(undefined);
    readonly statusPosition = signal<AvatarStatusPosition | undefined>(undefined);
    readonly withBadge = signal(false);
    readonly imageErrors: Event[] = [];
}

@Component({
    imports: [Avatar],
    template: `<durusu-avatar
        ><svg viewBox="0 0 24 24"><path d="M0 0h24v24H0z" /></svg
    ></durusu-avatar>`
})
class IconHost {}

@Component({ imports: [Avatar], template: `<durusu-avatar />` })
class EmptyHost {}

@Component({
    imports: [Avatar],
    template: `<durusu-avatar aria-label="Sarah Connor">SC</durusu-avatar>`
})
class StaticNameHost {}

@Component({
    imports: [Avatar],
    template: `
        <button type="button" class="bare"><durusu-avatar>SC</durusu-avatar></button>
        <button type="button" class="labelled" aria-label="Account, Sarah Connor">
            <durusu-avatar>SC</durusu-avatar>
        </button>
        <a href="/sarah" class="text"><durusu-avatar>SC</durusu-avatar> Sarah Connor</a>
        <button type="button" class="named-avatar">
            <durusu-avatar aria-label="Sarah Connor">SC</durusu-avatar>
        </button>
        <button type="button" class="titled" title="Account">
            <durusu-avatar>SC</durusu-avatar>
        </button>
        <button type="button" class="pictured">
            <durusu-avatar>SC</durusu-avatar><img alt="Account" />
        </button>
        <label for="account">Account</label>
        <button id="account" type="button"><durusu-avatar>SC</durusu-avatar></button>
        <button type="button" class="blank" aria-label=" ">
            <durusu-avatar>SC</durusu-avatar>
        </button>
        <button type="button" class="hidden-name">
            <durusu-avatar>SC</durusu-avatar>
            <span aria-hidden="true">Account <img alt="Account" /></span>
        </button>
        <div class="row"><durusu-avatar>SC</durusu-avatar></div>
    `
})
class ControlsHost {}

let fixture: ComponentFixture<AvatarHost>;
let host: AvatarHost;

function setup(providers: unknown[] = []): void {
    TestBed.configureTestingModule({ providers: providers as never[] });
    fixture = TestBed.createComponent(AvatarHost);
    host = fixture.componentInstance;
    render();
}

function render(): void {
    fixture.detectChanges();
    TestBed.tick();
}

/** Renders a component other than the main host. */
function create<T>(component: new () => T): HTMLElement {
    const created = TestBed.createComponent(component);
    created.detectChanges();
    TestBed.tick();
    return created.nativeElement as HTMLElement;
}

const root = () => fixture.nativeElement as HTMLElement;
const avatarEl = () => required(root().querySelector<HTMLElement>('durusu-avatar'), 'the avatar');
const content = () =>
    required(avatarEl().querySelector<HTMLElement>('.duc-avatar__content'), 'the content');
const fallback = () =>
    required(avatarEl().querySelector<HTMLElement>('.duc-avatar__fallback'), 'the fallback');
const image = () => avatarEl().querySelector<HTMLImageElement>('.duc-avatar__image');
const statusEl = () => avatarEl().querySelector<HTMLElement>('.duc-avatar__status');
/** Sorted classes of an element, for comparing as a set. */
const classes = (element: Element) => [...element.classList].sort();

/** Silences `console.warn` and returns a function that reads the warnings. */
function captureWarnings(): () => string[] {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    return () => spy.mock.calls.map(call => String(call[0]));
}

afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
});

describe('formatAvatarInitials()', () => {
    it("takes the first and last words' first characters, upper-cased", () => {
        expect(formatAvatarInitials('Sarah Connor')).toBe('SC');
        expect(formatAvatarInitials('Ada King Lovelace')).toBe('AL');
        expect(formatAvatarInitials('plato')).toBe('P');
        expect(formatAvatarInitials('  grace   hopper  ')).toBe('GH');
    });

    it('gives nothing for nothing, so that the avatar draws its placeholder', () => {
        expect(formatAvatarInitials('')).toBe('');
        expect(formatAvatarInitials('   ')).toBe('');
        expect(formatAvatarInitials(undefined)).toBe('');
        expect(formatAvatarInitials(null)).toBe('');
    });

    it('keeps a character whole as a reader sees it', () => {
        // E and a combining acute accent: two code points, one letter.
        expect(formatAvatarInitials('Ébène Ngô')).toBe('ÉN');
        // A family emoji: several code points joined.
        expect(formatAvatarInitials('👨‍👩‍👧 Smith')).toBe('👨‍👩‍👧S');
        // A flag: two regional indicators.
        expect(formatAvatarInitials('🇰🇪 Team')).toBe('🇰🇪T');
    });

    it('skips the punctuation that a word starts with, and asides in brackets', () => {
        expect(formatAvatarInitials('Sarah Connor (she/her)')).toBe('SC');
        expect(formatAvatarInitials('Sarah Connor [Admin]')).toBe('SC');
        expect(formatAvatarInitials('"Ada" Lovelace')).toBe('AL');
        expect(formatAvatarInitials('@ada')).toBe('A');
        expect(formatAvatarInitials('Ada Lovelace -')).toBe('AL');
        // Invisible direction marks, as pasted names carry.
        expect(formatAvatarInitials('\u200fSarah \u202aConnor\u202c')).toBe('SC');
        // All in brackets, or nothing but punctuation.
        expect(formatAvatarInitials('(Ada)')).toBe('A');
        expect(formatAvatarInitials('...')).toBe('');
        expect(formatAvatarInitials('(Ada')).toBe('A');
    });

    it("upper-cases in the locale's way", () => {
        expect(formatAvatarInitials('ilker iz', { locale: 'tr' })).toBe('İİ');
        expect(formatAvatarInitials('ilker iz', { locale: 'en' })).toBe('II');
    });

    it('formats through the pipe, with a locale', () => {
        const pipe = new AvatarInitialsPipe();
        expect(pipe.transform('Sarah Connor')).toBe('SC');
        expect(pipe.transform('ilker iz', 'tr')).toBe('İİ');
        expect(pipe.transform(undefined)).toBe('');
    });
});

describe('content', () => {
    it('draws what it is given, as given', () => {
        setup();
        expect(fallback().textContent?.trim()).toBe('SC');
        host.name.set('Grace Hopper');
        render();
        expect(fallback().textContent?.trim()).toBe('GH');
    });

    it('draws an icon it is given in the same place', () => {
        expect(create(IconHost).querySelector('.duc-avatar__fallback > svg')).not.toBeNull();
    });

    it('carries a placeholder figure, which the stylesheet shows while it is given nothing', () => {
        const element = create(EmptyHost);
        expect(element.querySelector('.duc-avatar__fallback')?.childNodes).toHaveLength(0);
        const placeholder = required(
            element.querySelector('svg.duc-avatar__placeholder'),
            'the placeholder'
        );
        expect(placeholder.getAttribute('focusable')).toBe('false');
    });

    it('marks itself empty when given only spaces, as a template with no name leaves', async () => {
        setup();
        await fixture.whenStable();
        expect(content().classList).not.toContain('duc-avatar__content--empty');
        host.name.set(undefined);
        render();
        await fixture.whenStable();
        render();
        expect(fallback().textContent).not.toBe('');
        expect(content().classList).toContain('duc-avatar__content--empty');
        host.name.set('Grace Hopper');
        render();
        await fixture.whenStable();
        render();
        expect(content().classList).not.toContain('duc-avatar__content--empty');
    });

    it('puts the fallback and the placeholder before the image, so that the image covers them', () => {
        setup();
        host.imageUrl.set('/sarah.png');
        render();
        expect([...content().children].map(child => child.classList[0])).toEqual([
            'duc-avatar__fallback',
            'duc-avatar__placeholder',
            'duc-avatar__image'
        ]);
    });
});

describe('image', () => {
    it('sets loading before src, so that a lazy image waits, and an empty alt', () => {
        setup();
        host.imageUrl.set('/sarah.png');
        render();
        const img = required(image(), 'the image');
        const names = img.getAttributeNames();
        expect(names.indexOf('loading')).toBeLessThan(names.indexOf('src'));
        expect(img.getAttribute('loading')).toBe('lazy');
        expect(img.getAttribute('src')).toBe('/sarah.png');
        expect(img.getAttribute('alt')).toBe('');
    });

    it('marks the content loaded once the image draws, which fades it in', () => {
        setup();
        host.imageUrl.set('/sarah.png');
        render();
        expect(content().classList).not.toContain('duc-avatar__content--loaded');
        required(image(), 'the image').dispatchEvent(new Event('load'));
        render();
        expect(content().classList).toContain('duc-avatar__content--loaded');
    });

    it('marks the content loading only while the image is on its way', () => {
        setup();
        render();
        expect(content().classList).not.toContain('duc-avatar__content--loading');
        host.imageUrl.set('/sarah.png');
        render();
        expect(content().classList).toContain('duc-avatar__content--loading');
        required(image(), 'the image').dispatchEvent(new Event('load'));
        render();
        expect(content().classList).not.toContain('duc-avatar__content--loading');
        host.imageUrl.set('/missing.png');
        render();
        required(image(), 'the image').dispatchEvent(new Event('error'));
        render();
        expect(content().classList).not.toContain('duc-avatar__content--loading');
    });

    it('drops a failed image and draws the content, and a new URL tries again', () => {
        setup();
        host.imageUrl.set('/missing.png');
        render();
        required(image(), 'the image').dispatchEvent(new Event('error'));
        render();
        expect(image()).toBeNull();
        expect(host.imageErrors).toHaveLength(1);
        expect(content().classList).not.toContain('duc-avatar__content--loaded');
        host.imageUrl.set('/sarah.png');
        render();
        expect(image()?.getAttribute('src')).toBe('/sarah.png');
    });

    it('starts over unloaded when the URL changes', () => {
        setup();
        host.imageUrl.set('/a.png');
        render();
        required(image(), 'the image').dispatchEvent(new Event('load'));
        render();
        host.imageUrl.set('/b.png');
        render();
        expect(content().classList).not.toContain('duc-avatar__content--loaded');
    });
});

describe('accessibility', () => {
    it('is decorative unnamed: the drawing is hidden, with no role and no name', () => {
        setup();
        expect(content().getAttribute('aria-hidden')).toBe('true');
        expect(content().hasAttribute('role')).toBe(false);
        expect(content().hasAttribute('aria-label')).toBe(false);
        expect(avatarEl().hasAttribute('role')).toBe(false);
        expect(avatarEl().hasAttribute('aria-label')).toBe(false);
    });

    it('is one image with its name when named', () => {
        setup();
        host.ariaLabel.set('Sarah Connor');
        render();
        expect(content().getAttribute('role')).toBe('img');
        expect(content().getAttribute('aria-label')).toBe('Sarah Connor');
        expect(content().hasAttribute('aria-hidden')).toBe(false);
        host.ariaLabel.set('');
        render();
        expect(content().getAttribute('aria-hidden')).toBe('true');
    });

    it('moves a name written as an attribute off the host and onto the drawing', () => {
        const element = required(
            create(StaticNameHost).querySelector<HTMLElement>('durusu-avatar'),
            'the avatar'
        );
        expect(element.hasAttribute('aria-label')).toBe(false);
        expect(element.querySelector('.duc-avatar__content')?.getAttribute('aria-label')).toBe(
            'Sarah Connor'
        );
    });

    it('hides the status, which the text beside it says in words', () => {
        setup();
        host.status.set('online');
        render();
        expect(statusEl()?.getAttribute('aria-hidden')).toBe('true');
    });
});

describe('appearance', () => {
    it('is a medium primary circle by default', () => {
        setup();
        expect(classes(avatarEl())).toEqual([
            'duc-avatar',
            'duc-avatar--medium',
            'duc-avatar--primary',
            'duc-badge-host'
        ]);
    });

    it('takes neutral and a colour role as modifiers', () => {
        setup();
        host.color.set('neutral');
        render();
        expect(classes(avatarEl())).toEqual([
            'duc-avatar',
            'duc-avatar--medium',
            'duc-avatar--neutral',
            'duc-badge-host'
        ]);
        host.color.set('success');
        render();
        expect(avatarEl().classList).toContain('duc-avatar--success');
    });

    it('takes every size', () => {
        setup();
        for (const size of ['small', 'medium', 'large'] as const) {
            host.size.set(size);
            render();
            expect(avatarEl().classList).toContain(`duc-avatar--${size}`);
        }
    });

    it('takes its colour, size and shape from the config, its own winning', () => {
        setup([provideAvatarConfig({ color: 'tertiary', size: 'large', shape: 'square' })]);
        expect(avatarEl().classList).toContain('duc-avatar--tertiary');
        expect(avatarEl().classList).toContain('duc-avatar--large');
        expect(avatarEl().classList).toContain('duc-avatar--square');
        host.color.set('info');
        host.size.set('small');
        host.shape.set('circle');
        render();
        expect(avatarEl().classList).toContain('duc-avatar--info');
        expect(avatarEl().classList).toContain('duc-avatar--small');
        expect(avatarEl().classList).not.toContain('duc-avatar--square');
    });

    it('draws a square, and a ring', () => {
        setup();
        host.shape.set('square');
        host.ring.set(true);
        render();
        expect(avatarEl().classList).toContain('duc-avatar--square');
        expect(avatarEl().classList).toContain('duc-avatar--ring');
    });

    it('drops an unknown colour, with a warning, and falls back to the config', () => {
        const warnings = captureWarnings();
        setup();
        host.color.set('purple' as ColorWithNeutral);
        render();
        expect(avatarEl().classList).toContain('duc-avatar--primary');
        expect(warnings().some(message => message.includes('purple'))).toBe(true);
    });
});

describe('missing and unknown values', () => {
    it('takes null, as a profile with a missing field gives', () => {
        const warnings = captureWarnings();
        @Component({
            imports: [Avatar],
            template: `<durusu-avatar
                [imageUrl]="none"
                [size]="none"
                [shape]="none"
                [color]="none"
                [status]="none"
                [statusPosition]="none"
                [aria-label]="none"
            />`
        })
        class NullHost {
            readonly none = null;
        }
        const avatar = required(create(NullHost).querySelector('durusu-avatar'), 'the avatar');
        expect(classes(avatar)).toEqual([
            'duc-avatar',
            'duc-avatar--medium',
            'duc-avatar--primary'
        ]);
        expect(avatar.querySelector('img, .duc-avatar__status, [role]')).toBeNull();
        expect(warnings()).toEqual([]);
    });

    it('takes a blank URL as no photo and a blank name as no name', () => {
        setup();
        host.imageUrl.set('  ');
        host.ariaLabel.set('  ');
        render();
        expect(image()).toBeNull();
        expect(content().hasAttribute('role')).toBe(false);
        expect(content().getAttribute('aria-hidden')).toBe('true');
    });

    it('drops an unknown word with a warning, rather than drawing an avatar with no size', () => {
        const warnings = captureWarnings();
        setup();
        host.size.set('huge' as Size);
        host.shape.set('hexagon' as AvatarShape);
        host.status.set('asleep' as AvatarStatus);
        host.statusPosition.set('middle' as AvatarStatusPosition);
        render();
        expect(classes(avatarEl())).toEqual([
            'duc-avatar',
            'duc-avatar--medium',
            'duc-avatar--primary',
            'duc-badge-host'
        ]);
        expect(statusEl()).toBeNull();
        expect(warnings()).toHaveLength(4);
        host.status.set('online');
        render();
        expect(classes(required(statusEl(), 'the status'))).toContain(
            'duc-avatar__status--bottom-end'
        );
    });
});

describe('status', () => {
    it('draws a dot at the bottom end by default, in its status', () => {
        setup();
        expect(statusEl()).toBeNull();
        host.status.set('busy');
        render();
        expect(classes(required(statusEl(), 'the status'))).toEqual([
            'duc-avatar__status',
            'duc-avatar__status--bottom-end',
            'duc-avatar__status--busy'
        ]);
    });

    it('sits on the corner it is given, else on the config’s', () => {
        setup([provideAvatarConfig({ statusPosition: 'top start' })]);
        host.status.set('away');
        render();
        expect(statusEl()?.classList).toContain('duc-avatar__status--top-start');
        host.statusPosition.set('bottom start');
        render();
        expect(statusEl()?.classList).toContain('duc-avatar__status--bottom-start');
    });
});

describe('a durusuBadge on the avatar', () => {
    it('pins the badge to a corner, hidden, at its root', async () => {
        setup();
        host.withBadge.set(true);
        render();
        await fixture.whenStable();
        const badge = required(avatarEl().querySelector<HTMLElement>('.duc-badge'), 'the badge');
        expect(badge.classList).toContain('duc-badge--pinned');
        expect(badge.classList).toContain('duc-badge--top-end');
        expect(badge.getAttribute('aria-hidden')).toBe('true');
        expect(badge.parentElement).toBe(avatarEl());
        // The badge isn't part of the avatar's text.
        expect(fallback().textContent?.trim()).toBe('SC');
    });

    it("writes its corner's inset on the badge", async () => {
        setup();
        host.withBadge.set(true);
        render();
        await fixture.whenStable();
        const badge = required(avatarEl().querySelector<HTMLElement>('.duc-badge'), 'the badge');
        expect(badge.style.getPropertyValue('--_badge-corner')).toMatch(/px$/);
    });
});

describe('dev-mode warnings', () => {
    it('warns of each unnamed avatar alone in a control with no other name', () => {
        const warnings = captureWarnings();
        create(ControlsHost);
        expect(warnings().every(message => message.includes('decorative'))).toBe(true);
        const warned = vi
            .mocked(console.warn)
            .mock.calls.map(call => (call[1] as HTMLElement).closest('button')?.className);
        expect(warned).toEqual(['bare', 'blank', 'hidden-name']);
    });
});

describe('AvatarModule', () => {
    it('brings the avatar and the initials pipe', () => {
        @Component({
            imports: [AvatarModule],
            template: `<durusu-avatar status="online">{{
                'Ada Lovelace' | avatarInitials
            }}</durusu-avatar>`
        })
        class ModuleHost {}
        const element = create(ModuleHost);
        expect(element.querySelector('.duc-avatar__fallback')?.textContent?.trim()).toBe('AL');
        expect(element.querySelector('.duc-avatar__status--online')).not.toBeNull();
    });
});

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const sassOptions = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./avatar.scss'), {
            ...sassOptions,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('is a neutral surface-strong wash with on-surface text at its base, a disc', () => {
        for (const reference of [
            'var(--duc-avatar-background-color, var(--durusu-sys-surface-strong))',
            'var(--duc-avatar-text-color, var(--durusu-sys-on-surface))',
            'var(--duc-avatar-border-radius, var(--durusu-sys-radius-full))'
        ]) {
            expect(css, reference).toContain(reference);
        }
    });

    it('draws a colour role tonal, on its container', () => {
        expect(css).toMatch(
            /\.duc-avatar\.duc-avatar--primary\s*\{[^}]*--duc-avatar-background-color: var\(--durusu-sys-primary-container\);[^}]*--duc-avatar-text-color: var\(--durusu-sys-on-primary-container\)/
        );
        expect(css).toContain('.duc-avatar.duc-avatar--danger');
    });

    it('draws a square at radius-lg', () => {
        expect(css).toMatch(
            /\.duc-avatar--square \{\s*border-radius: var\(--duc-avatar-square-border-radius, var\(--durusu-sys-radius-lg\)\)/
        );
    });

    it('sizes each step from the spacing scale, in its type style', () => {
        expect(css).toContain('inline-size: var(--duc-avatar-small-size, 2rem)');
        expect(css).toContain('inline-size: var(--duc-avatar-medium-size, 2.5rem)');
        expect(css).toContain('inline-size: var(--duc-avatar-large-size, 3rem)');
        expect(css).toContain(
            'var(--duc-avatar-small-font, var(--durusu-sys-font-weight-medium) 0.75rem/1 var(--durusu-sys-font-family))'
        );
        expect(css).toContain(
            'var(--duc-avatar-medium-font, var(--durusu-sys-font-weight-medium) 0.875rem/1 var(--durusu-sys-font-family))'
        );
        expect(css).toContain(
            'var(--duc-avatar-large-font, var(--durusu-sys-font-weight-medium) 1rem/1 var(--durusu-sys-font-family))'
        );
        expect(css).toContain(
            'letter-spacing: var(--duc-avatar-large-letter-spacing, var(--durusu-sys-label-large-letter-spacing))'
        );
        expect(css).not.toContain('extra-large');
        expect(css).not.toContain('--durusu-sys-density');
    });

    it('draws a 10px status, ringed 2px in surface, in its status colour', () => {
        for (const reference of [
            'var(--duc-avatar-status-size, 10px)',
            'var(--duc-avatar-status-ring-width, 2px)',
            'var(--duc-avatar-status-ring-color, var(--durusu-sys-surface))',
            'var(--duc-avatar-status-online-color, var(--durusu-sys-success))',
            'var(--duc-avatar-status-away-color, var(--durusu-sys-warning))',
            'var(--duc-avatar-status-offline-color, var(--durusu-sys-outline))'
        ]) {
            expect(css, reference).toContain(reference);
        }
        expect(css).toMatch(
            /:where\(\.duc-avatar\) \.duc-avatar__status--bottom-end \{\s*inset-block-end: calc\(min\(var\(--duc-avatar-border-radius, [^;]*\);\s*inset-inline-end: calc\(/
        );
    });

    it('fades the image in over the fallback in 150ms, then hides the fallback', () => {
        expect(css).toContain(
            'transition: opacity var(--duc-avatar-image-fade-duration, var(--durusu-sys-duration-150)) var(--duc-avatar-image-fade-easing, var(--durusu-sys-easing-linear))'
        );
        expect(css).toMatch(
            /\.duc-avatar__content--loaded > :is\(\.duc-avatar__fallback, \.duc-avatar__placeholder\) \{\s*visibility: hidden;\s*transition: visibility 0s linear/
        );
    });

    it('holds the content back for 300ms while the image loads, so that a quick photo paints alone', () => {
        expect(css).toMatch(
            /\.duc-avatar__content--loading > :is\(\.duc-avatar__fallback, \.duc-avatar__placeholder\) \{\s*animation: duc-avatar-fallback-wait 0s var\(--duc-avatar-fallback-delay, 300ms\) both;/
        );
        expect(css).toMatch(
            /@keyframes duc-avatar-fallback-wait \{\s*from \{\s*visibility: hidden;/
        );
    });

    it('shows the placeholder only while given nothing', () => {
        expect(css).toMatch(
            /\.duc-avatar__fallback:empty ~ \.duc-avatar__placeholder,\s*\.duc-avatar__content--empty > \.duc-avatar__placeholder\s*\{\s*display: block/
        );
    });

    it('moves the status and pinned badges out to a ring', () => {
        expect(css).toMatch(
            /\.duc-avatar--ring \{[^}]*--duc-badge-host-outset: calc\(\(var\(--duc-avatar-ring-offset, 2px\) \+ var\(--duc-avatar-ring-width, 2px\)\) \* 0\.707/
        );
        expect(css).toMatch(
            /:where\(\.duc-avatar--ring\) \.duc-avatar__status--bottom-end \{\s*inset-block-end: calc\(\(min\(/
        );
    });

    it('takes overrides by name, and fails the build on an unknown one', () => {
        const themed = (body: string) =>
            compileString(`@use 'avatar/avatar-theme' as avatar;\n${body}`, sassOptions).css;
        expect(themed('.x { @include avatar.overrides((status-size: 12px)); }')).toContain(
            '--duc-avatar-status-size: 12px'
        );
        for (const token of ['overlay-border-width', 'medium-overlay-size', 'font-weight']) {
            expect(
                () => themed(`.x { @include avatar.overrides((${token}: 1px)); }`),
                token
            ).toThrow(/is not one of the component's tokens/);
        }
    });
});
