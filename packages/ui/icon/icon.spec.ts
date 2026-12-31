import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import {
    ChangeDetectionStrategy,
    Component,
    createComponent,
    EnvironmentInjector,
    EnvironmentProviders,
    inputBinding,
    Provider,
    signal
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DomSanitizer } from '@angular/platform-browser';
import { firstValueFrom } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, MockInstance, vi } from 'vitest';
import { MotionService } from '@durusu/base/motion';
import { Size } from '@durusu/ui/common';
import { Icon } from './icon';
import { provideIconConfig } from './icon-config';
import {
    provideIconFont,
    provideIconResolver,
    provideIcons,
    provideIconSet
} from './icon-providers';
import { IconRegistry, parseIconName } from './icon-registry';
import { IconColor, IconFlip } from './icon-types';
import { DURUSU_ICONS } from './icons';

const STAR = '<svg viewBox="0 0 24 24"><path d="M12 2l3 7h7l-6 4 2 8-6-5-6 5 2-8-6-4h7z"/></svg>';
const DOT = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/></svg>';
const SPRITE =
    '<svg fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24" style="display:none">' +
    '<symbol id="one" viewBox="0 0 16 16"><path d="M1 1h14"/></symbol>' +
    '<g id="two" transform="translate(1 1)"><path d="M2 2h10"/></g>' +
    '</svg>';

function animations(animate: boolean): Provider {
    return {
        provide: MotionService,
        useValue: {
            animate: () => animate,
            state: () => (animate ? 'enabled' : 'disabled'),
            disabled: () => !animate
        }
    };
}

@Component({
    imports: [Icon],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-icon
            [name]="name()"
            [size]="size()"
            [color]="color()"
            [rotate]="rotate()"
            [flip]="flip()"
            [directional]="directional()"
            [spin]="spin()"
            [aria-label]="label()"
        />
    `
})
class IconHost {
    readonly name = signal<string | null>('star');
    readonly size = signal<Size | undefined>(undefined);
    readonly color = signal<IconColor | undefined>(undefined);
    readonly rotate = signal<number | string>(0);
    readonly flip = signal<IconFlip | undefined>(undefined);
    readonly directional = signal(false);
    readonly spin = signal(false);
    readonly label = signal<string | undefined>(undefined);
}

function setup(providers: (Provider | EnvironmentProviders)[] = [], animate = true) {
    TestBed.configureTestingModule({
        providers: [
            provideHttpClient(),
            provideHttpClientTesting(),
            animations(animate),
            provideIcons({ star: STAR, dot: DOT }),
            ...providers
        ]
    });
    const fixture = TestBed.createComponent(IconHost);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    const icon = () => fixture.nativeElement.querySelector('durusu-icon') as HTMLElement;
    const instance = () =>
        fixture.debugElement.query(each => each.name === 'durusu-icon').componentInstance as Icon;
    const set = <K extends keyof IconHost>(key: K, value: unknown) => {
        (fixture.componentInstance[key] as unknown as { set(value: unknown): void }).set(value);
        fixture.detectChanges();
    };
    return { fixture, icon, instance, set, host: fixture.componentInstance };
}

let warn: MockInstance<Console['warn']>;

beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
    warn.mockRestore();
    document.body.replaceChildren();
});

describe('parseIconName', () => {
    it('reads a bare name as the default namespace', () => {
        expect(parseIconName('search')).toEqual(['', 'search']);
    });

    it('splits a namespace from the name at the first colon, trimmed', () => {
        expect(parseIconName(' brand:logo ')).toEqual(['brand', 'logo']);
        expect(parseIconName('a:b:c')).toEqual(['a', 'b:c']);
    });
});

describe('IconRegistry', () => {
    let registry: IconRegistry;
    let http: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [provideHttpClient(), provideHttpClientTesting()]
        });
        registry = TestBed.inject(IconRegistry);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    it('draws a registered icon as a fresh, hidden copy each time', async () => {
        registry.register('star', STAR);
        const first = await firstValueFrom(registry.get('star'));
        const second = await firstValueFrom(registry.get('star'));
        expect(first).not.toBe(second);
        expect(first.localName).toBe('svg');
        expect(first.getAttribute('aria-hidden')).toBe('true');
        expect(first.getAttribute('fill')).toBe('currentColor');
    });

    it('keeps an icon apart in its namespace', async () => {
        registry.register('brand:star', DOT).register('star', STAR);
        const branded = await firstValueFrom(registry.get('brand:star'));
        expect(branded.querySelector('circle')).not.toBeNull();
        expect(registry.names('brand')).toEqual(['star']);
        expect(registry.names()).toEqual(['star']);
    });

    it('registers many with one set of options, which an icon’s own attributes win over', async () => {
        registry.registerMany(
            {
                bare: '<svg width="16" height="16"><path d="M0 0h16"/></svg>',
                own: '<svg viewBox="0 0 24 24" stroke="red"><path d="M0 0h24"/></svg>'
            },
            { namespace: 'set', attributes: { fill: 'none', stroke: 'currentColor' } }
        );
        const bare = await firstValueFrom(registry.get('set:bare'));
        expect(bare.getAttribute('viewBox')).toBe('0 0 16 16');
        expect(bare.hasAttribute('width')).toBe(false);
        expect(bare.getAttribute('stroke')).toBe('currentColor');
        const own = await firstValueFrom(registry.get('set:own'));
        expect(own.getAttribute('stroke')).toBe('red');
        expect(own.getAttribute('fill')).toBe('none');
    });

    it('takes a viewBox from the options for an icon with neither one nor a size', async () => {
        registry.register('plain', '<svg><path d="M0 0h20"/></svg>', { viewBox: '0 0 20 20' });
        const svg = await firstValueFrom(registry.get('plain'));
        expect(svg.getAttribute('viewBox')).toBe('0 0 20 20');
    });

    it('takes markup marked safe', async () => {
        const safe = TestBed.inject(DomSanitizer).bypassSecurityTrustHtml(STAR);
        registry.register('safe', safe);
        const svg = await firstValueFrom(registry.get('safe'));
        expect(svg.querySelector('path')).not.toBeNull();
    });

    it('strips scripts, embedded HTML, handlers and unsafe links', async () => {
        registry.register(
            'hostile',
            '<svg viewBox="0 0 24 24" onload="alert(1)">' +
                '<script>alert(1)</script>' +
                '<foreignObject><div>html</div></foreignObject>' +
                '<a href="javascript:alert(1)"><path d="M0 0" onclick="alert(1)"/></a>' +
                '<image href="data:text/html,x"/>' +
                '<image href="data:image/png;base64,AAAA"/>' +
                '<set attributeName="href" to="javascript:alert(1)"/>' +
                '<animate attributeName=" onclick " values="alert(1)"/>' +
                '<animate attributeName="opacity" values="0;1" dur="1s"/>' +
                '</svg>'
        );
        const svg = await firstValueFrom(registry.get('hostile'));
        expect(svg.hasAttribute('onload')).toBe(false);
        expect(svg.querySelector('script, foreignObject, set')).toBeNull();
        expect(svg.querySelectorAll('animate')).toHaveLength(1);
        expect(svg.querySelector('a')?.hasAttribute('href')).toBe(false);
        expect(svg.querySelector('path')?.hasAttribute('onclick')).toBe(false);
        const images = svg.querySelectorAll('image');
        expect(images[0]?.hasAttribute('href')).toBe(false);
        expect(images[1]?.getAttribute('href')).toBe('data:image/png;base64,AAAA');
    });

    it('strips a script link whose scheme is broken up by tabs, breaks or spaces', async () => {
        // A browser drops these characters from a URL before it reads the scheme.
        const links = ['java&#9;script:alert(1)', ' jav&#10;ascript:alert(1)', 'JAVA&#13;SCRIPT:x'];
        registry.register(
            'tabbed',
            '<svg viewBox="0 0 24 24">' +
                links.map(link => `<a href="${link}"><path d="M0 0"/></a>`).join('') +
                '<a xlink:href="vb&#9;script:x"/><a href="#local"/><a href="https://durusu.dev"/>' +
                '</svg>'
        );
        const svg = await firstValueFrom(registry.get('tabbed'));
        const kept = Array.from(svg.querySelectorAll('a')).map(
            link => link.getAttribute('href') ?? link.getAttribute('xlink:href')
        );
        expect(kept).toEqual([null, null, null, null, '#local', 'https://durusu.dev']);
    });

    it('strips a handler that the options’ attributes would add', async () => {
        registry.register('plain', STAR, { attributes: { onload: 'alert(1)', 'data-set': 'a' } });
        const svg = await firstValueFrom(registry.get('plain'));
        expect(svg.hasAttribute('onload')).toBe(false);
        expect(svg.getAttribute('data-set')).toBe('a');
    });

    it('drops a title, which would show as a tooltip over a hidden drawing', async () => {
        registry.register(
            'titled',
            '<svg viewBox="0 0 1 1"><title>Star</title><desc>d</desc></svg>'
        );
        const svg = await firstValueFrom(registry.get('titled'));
        expect(svg.querySelector('title')).toBeNull();
        expect(svg.querySelector('desc')).not.toBeNull();
    });

    it('makes a viewBox from a size in user units or px, and from no other unit', async () => {
        const sized = (width: string, height: string) =>
            `<svg width="${width}" height="${height}"><path d="M0 0"/></svg>`;
        registry
            .register('units', sized('20', '10'))
            .register('px', sized('20px', ' 10PX '))
            .register('em', sized('1em', '1em'))
            .register('percent', sized('100%', '100%'))
            .register('none', sized('0', '24'));
        const viewBox = async (name: string) =>
            (await firstValueFrom(registry.get(name))).getAttribute('viewBox');
        expect(await viewBox('units')).toBe('0 0 20 10');
        expect(await viewBox('px')).toBe('0 0 20 10');
        expect(await viewBox('em')).toBeNull();
        expect(await viewBox('percent')).toBeNull();
        expect(await viewBox('none')).toBeNull();
    });

    it('gives each copy ids of its own, and points its references at them', async () => {
        registry.register(
            'gradient',
            '<svg viewBox="0 0 24 24"><defs>' +
                '<linearGradient id="fade"><stop offset="0"/></linearGradient>' +
                '<clipPath id="clip"><rect width="24" height="24"/></clipPath>' +
                '<path id="shape" d="M0 0h24"/>' +
                '<style>.a { fill: url("#fade"); }</style></defs>' +
                '<path fill="url(#fade)" clip-path="url( \'#clip\' )" style="stroke: url(#fade)"/>' +
                '<use href="#shape"/><use xlink:href="#shape"/>' +
                '<path fill="url(#elsewhere)"/><a href="https://durusu.dev/#fade"/></svg>'
        );
        const first = await firstValueFrom(registry.get('gradient'));
        const second = await firstValueFrom(registry.get('gradient'));
        const ids = (svg: SVGElement) =>
            Array.from(svg.querySelectorAll('[id]')).map(each => each.id);
        expect(new Set([...ids(first), ...ids(second)]).size).toBe(6);

        const [fade, clip, shape] = ids(second);
        expect(fade).toMatch(/^duc-icon-.*\d+-fade$/);
        const paths = second.querySelectorAll('svg > path');
        expect(paths[0]?.getAttribute('fill')).toBe(`url(#${fade})`);
        expect(paths[0]?.getAttribute('clip-path')).toBe(`url(#${clip})`);
        expect(paths[0]?.getAttribute('style')).toBe(`stroke: url(#${fade})`);
        expect(second.querySelector('style')?.textContent).toBe(`.a { fill: url(#${fade}); }`);
        const uses = second.querySelectorAll('use');
        expect(uses[0]?.getAttribute('href')).toBe(`#${shape}`);
        expect(uses[1]?.getAttribute('xlink:href')).toBe(`#${shape}`);
        // A reference to nothing in the icon, and a link elsewhere, stay as written.
        expect(paths[1]?.getAttribute('fill')).toBe('url(#elsewhere)');
        expect(second.querySelector('a')?.getAttribute('href')).toBe('https://durusu.dev/#fade');
    });

    it('accepts markup written for HTML, without the SVG namespace', async () => {
        registry.register('html', '<svg viewBox="0 0 24 24"><use xlink:href="#x"/></svg>');
        const svg = await firstValueFrom(registry.get('html'));
        expect(svg.namespaceURI).toBe('http://www.w3.org/2000/svg');
    });

    it('errors the stream for markup that is not SVG, and for an unknown icon', async () => {
        registry.register('broken', '<div>no</div>');
        await expect(firstValueFrom(registry.get('broken'))).rejects.toThrow(/not a well-formed/);
        await expect(firstValueFrom(registry.get('nothing'))).rejects.toThrow(/No icon is named/);
        await expect(firstValueFrom(registry.get(''))).rejects.toThrow(/No icon is named/);
    });

    it('loads a URL once, however many icons ask at the same time', async () => {
        registry.registerUrl('remote', '/icons/remote.svg');
        const firstRequest = firstValueFrom(registry.get('remote'));
        const secondRequest = firstValueFrom(registry.get('remote'));
        http.expectOne('/icons/remote.svg').flush(STAR);
        const [first, second] = await Promise.all([firstRequest, secondRequest]);
        expect(first).not.toBe(second);
        // Read once: no further request.
        await firstValueFrom(registry.get('remote'));
    });

    it('draws a sprite’s symbols and groups, with the sprite’s drawing attributes', async () => {
        registry.registerSet(SPRITE, { namespace: 'sprite' });
        const one = await firstValueFrom(registry.get('sprite:one'));
        expect(one.getAttribute('viewBox')).toBe('0 0 16 16');
        expect(one.getAttribute('stroke')).toBe('currentColor');
        expect(one.hasAttribute('style')).toBe(false);
        const two = await firstValueFrom(registry.get('sprite:two'));
        expect(two.getAttribute('viewBox')).toBe('0 0 24 24');
        expect(two.querySelector('g')?.getAttribute('transform')).toBe('translate(1 1)');
        await expect(firstValueFrom(registry.get('sprite:three'))).rejects.toThrow(/No icon/);
    });

    it('loads the next sprite only when the ones before lack the icon', async () => {
        registry.registerSet(SPRITE).registerSetUrl('/sprites/more.svg');
        await firstValueFrom(registry.get('one'));
        http.expectNone('/sprites/more.svg');
        const more = firstValueFrom(registry.get('three'));
        http.expectOne('/sprites/more.svg').flush(
            '<svg><symbol id="three" viewBox="0 0 8 8"><path d="M0 0h8"/></symbol></svg>'
        );
        expect((await more).getAttribute('viewBox')).toBe('0 0 8 8');
    });

    it('passes over a sprite that fails, and gives its error when no other has the icon', async () => {
        registry
            .registerSetUrl('/sprites/gone.svg')
            .registerSet('<div>not a sprite</div>')
            .registerSet(SPRITE);
        const found = firstValueFrom(registry.get('one'));
        http.expectOne('/sprites/gone.svg').flush('', { status: 404, statusText: 'Not Found' });
        expect((await found).getAttribute('viewBox')).toBe('0 0 16 16');

        const missing = firstValueFrom(registry.get('three'));
        http.expectOne('/sprites/gone.svg').flush('', { status: 404, statusText: 'Not Found' });
        await expect(missing).rejects.toThrow(/404/);
    });

    it('asks the resolvers for an icon its namespace’s sprites lack', async () => {
        registry.registerSet(SPRITE).addResolver(name => `/r/${name}.svg`);
        await firstValueFrom(registry.get('one'));
        const resolved = firstValueFrom(registry.get('three'));
        http.expectOne('/r/three.svg').flush(DOT);
        expect((await resolved).querySelector('circle')).not.toBeNull();
    });

    it('keeps what a sprite gave when other icons are registered', async () => {
        registry.registerSet(SPRITE);
        const before = await firstValueFrom(registry._original('one'));
        registry.register('star', STAR).registerSet('<svg><symbol id="one"/></svg>');
        expect(await firstValueFrom(registry._original('one'))).toBe(before);
    });

    it('asks resolvers in order, and each of them once per icon', async () => {
        const first = vi.fn(() => null);
        const second = vi.fn((name: string, namespace: string) => ({
            url: `/flags/${namespace}/${name}.svg`,
            options: { viewBox: '0 0 3 2' }
        }));
        registry.addResolver(first).addResolver(second);
        const flag = firstValueFrom(registry.get('flags:ke'));
        http.expectOne('/flags/flags/ke.svg').flush('<svg><rect width="3" height="2"/></svg>');
        expect((await flag).getAttribute('viewBox')).toBe('0 0 3 2');
        await firstValueFrom(registry.get('flags:ke'));
        expect(first).toHaveBeenCalledTimes(1);
        expect(second).toHaveBeenCalledTimes(1);
    });

    it('loads a URL marked safe', async () => {
        const url = TestBed.inject(DomSanitizer).bypassSecurityTrustResourceUrl('/safe.svg');
        registry.registerUrl('safe', url);
        const safe = firstValueFrom(registry.get('safe'));
        http.expectOne('/safe.svg').flush(DOT);
        expect((await safe).querySelector('circle')).not.toBeNull();
    });

    it('errors the stream, not the caller, for a URL marked safe that will not resolve', async () => {
        const sanitizer = TestBed.inject(DomSanitizer);
        vi.spyOn(sanitizer, 'sanitize').mockReturnValue(null);
        registry.addResolver(() => sanitizer.bypassSecurityTrustResourceUrl('/x.svg'));
        const stream = registry.get('x');
        await expect(firstValueFrom(stream)).rejects.toThrow(/could not be resolved/);
    });

    it('lists the names registered in a namespace, and forgets everything on clear', async () => {
        registry
            .register('star', STAR)
            .register('brand:mark', DOT)
            .registerMany({ dot: DOT, arrow: STAR })
            .registerFont('symbols', { className: 'material-symbols-outlined', glyph: 'ligature' });
        expect(registry.names()).toEqual(['arrow', 'dot', 'star']);
        expect(registry.names('brand')).toEqual(['mark']);
        expect(registry.font('symbols')?.glyph).toBe('ligature');
        const version = registry.version();
        registry.clear();
        expect(registry.version()).toBe(version + 1);
        expect(registry.names()).toEqual([]);
        expect(registry.font('symbols')).toBeNull();
        await expect(firstValueFrom(registry.get('star'))).rejects.toThrow(/No icon is named/);
    });
});

describe('Icon', () => {
    it('draws its icon, decorative and hidden from assistive technology', () => {
        const { icon } = setup();
        expect(icon().classList).toContain('duc-icon');
        expect(icon().querySelector('svg path')).not.toBeNull();
        expect(icon().getAttribute('aria-hidden')).toBe('true');
        expect(icon().hasAttribute('role')).toBe(false);
        expect(icon().getAttribute('data-icon')).toBe('star');
    });

    it('is an image named by aria-label', () => {
        const { icon, set } = setup();
        set('label', 'Favourite');
        expect(icon().getAttribute('role')).toBe('img');
        expect(icon().getAttribute('aria-label')).toBe('Favourite');
        expect(icon().hasAttribute('aria-hidden')).toBe(false);
        set('label', '  ');
        expect(icon().getAttribute('aria-hidden')).toBe('true');
    });

    it('is an image named by aria-labelledby', () => {
        @Component({
            imports: [Icon],
            template: `<span id="t">Starred</span><durusu-icon name="star" aria-labelledby="t" />`
        })
        class Labelled {}
        TestBed.configureTestingModule({
            providers: [animations(true), provideIcons({ star: STAR })]
        });
        const fixture = TestBed.createComponent(Labelled);
        fixture.detectChanges();
        const icon = fixture.nativeElement.querySelector('durusu-icon') as HTMLElement;
        expect(icon.getAttribute('role')).toBe('img');
        expect(icon.getAttribute('aria-labelledby')).toBe('t');
    });

    it('follows the text’s size until given one of the three sizes', () => {
        const { icon, set } = setup();
        expect(icon().className).toBe('duc-icon');
        for (const size of ['small', 'medium', 'large']) {
            set('size', size);
            expect(icon().classList).toContain(`duc-icon--${size}`);
        }
    });

    it('drops a size that is not one of the three, with a warning', () => {
        const { icon, set } = setup();
        set('size', '2rem' as Size);
        expect(icon().className).toBe('duc-icon');
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('size ignored "2rem"'));
    });

    it('takes its size from the config when it names none', () => {
        const { icon, set } = setup([provideIconConfig({ size: 'small' })]);
        expect(icon().classList).toContain('duc-icon--small');
        set('size', 'large');
        expect(icon().classList).toContain('duc-icon--large');
        expect(icon().classList).not.toContain('duc-icon--small');
    });

    it('takes a colour role or muted, and drops anything else', () => {
        const { icon, set } = setup();
        set('color', 'danger');
        expect(icon().classList).toContain('duc-icon--danger');
        set('color', 'muted');
        expect(icon().classList).toContain('duc-icon--muted');
        set('color', 'pink' as IconColor);
        expect(icon().className).toBe('duc-icon');
    });

    it('turns and mirrors', () => {
        const { icon, set } = setup();
        expect(icon().style.transform).toBe('');
        set('rotate', '90');
        expect(icon().style.transform).toBe('rotate(90deg)');
        set('flip', 'both');
        expect(icon().style.transform).toBe('rotate(90deg) scaleX(-1) scaleY(-1)');
        set('rotate', 'nope');
        set('flip', 'vertical');
        expect(icon().style.transform).toBe('scaleY(-1)');
    });

    it('marks a directional icon, which its stylesheet mirrors in right-to-left text', () => {
        const { icon, set } = setup();
        set('directional', true);
        expect(icon().classList).toContain('duc-icon--directional');
    });

    it('spins only while motion is on', () => {
        const on = setup();
        on.set('spin', true);
        expect(on.icon().classList).toContain('duc-icon--spin');
        TestBed.resetTestingModule();
        document.body.replaceChildren();
        const off = setup([], false);
        off.set('spin', true);
        expect(off.icon().classList).not.toContain('duc-icon--spin');
    });

    it('replaces its drawing when its name changes, and empties for no name', () => {
        const { icon, set, instance } = setup();
        set('name', 'dot');
        expect(icon().querySelectorAll('svg')).toHaveLength(1);
        expect(icon().querySelector('circle')).not.toBeNull();
        set('name', '');
        expect(icon().childNodes).toHaveLength(0);
        expect(instance().found()).toBe(true);
        expect(icon().hasAttribute('data-icon')).toBe(false);
    });

    it('keeps an empty box for a missing icon, warning once', () => {
        const { icon, set, instance } = setup();
        set('name', 'missing-one');
        expect(instance().found()).toBe(false);
        expect(icon().classList).toContain('duc-icon--missing');
        expect(icon().childNodes).toHaveLength(0);
        set('name', 'star');
        set('name', 'missing-one');
        const missing = warn.mock.calls.filter(([message]: unknown[]) =>
            String(message).includes('"missing-one"')
        );
        expect(missing).toHaveLength(1);
    });

    it('appears when its icon is registered later', () => {
        const { icon, set, instance, fixture } = setup();
        set('name', 'late');
        expect(instance().found()).toBe(false);
        TestBed.inject(IconRegistry).register('late', DOT);
        fixture.detectChanges();
        expect(instance().found()).toBe(true);
        expect(icon().querySelector('circle')).not.toBeNull();
    });

    it('appears when its URL loads', () => {
        const { icon, set, fixture } = setup([provideIconSet('/sprite.svg', { namespace: 's' })]);
        set('name', 's:one');
        TestBed.inject(HttpTestingController).expectOne('/sprite.svg').flush(SPRITE);
        fixture.detectChanges();
        expect(icon().querySelector('svg path')?.getAttribute('d')).toBe('M1 1h14');
    });

    it('keeps the icon before it until a loading one arrives, and empties if it fails', () => {
        const { icon, set, instance } = setup();
        const http = TestBed.inject(HttpTestingController);
        TestBed.inject(IconRegistry)
            .registerUrl('slow', '/slow.svg')
            .registerUrl('gone', '/gone.svg');
        const star = icon().querySelector('svg');

        set('name', 'slow');
        expect(icon().querySelector('svg')).toBe(star);
        http.expectOne('/slow.svg').flush(DOT);
        expect(icon().querySelectorAll('svg')).toHaveLength(1);
        expect(icon().querySelector('circle')).not.toBeNull();

        set('name', 'gone');
        expect(icon().querySelector('circle')).not.toBeNull();
        http.expectOne('/gone.svg').flush('', { status: 404, statusText: 'Not Found' });
        expect(icon().childNodes).toHaveLength(0);
        expect(instance().found()).toBe(false);
    });

    it('keeps the server’s drawing until its own arrives', () => {
        TestBed.configureTestingModule({
            providers: [provideHttpClient(), provideHttpClientTesting()]
        });
        TestBed.inject(IconRegistry).registerUrl('remote', '/remote.svg');
        const hostElement = document.createElement('durusu-icon');
        const icon = createComponent(Icon, {
            hostElement,
            environmentInjector: TestBed.inject(EnvironmentInjector),
            bindings: [inputBinding('name', () => 'remote')]
        });
        // As hydration leaves it: the host already holds what the server drew.
        hostElement.innerHTML = STAR;
        const rendered = hostElement.firstChild;
        icon.changeDetectorRef.detectChanges();
        expect(hostElement.firstChild).toBe(rendered);
        TestBed.inject(HttpTestingController).expectOne('/remote.svg').flush(DOT);
        expect(hostElement.childNodes).toHaveLength(1);
        expect(hostElement.querySelector('circle')).not.toBeNull();
        icon.destroy();
    });

    it('drops a request for an icon it no longer names', () => {
        const { set, fixture } = setup();
        const http = TestBed.inject(HttpTestingController);
        TestBed.inject(IconRegistry).registerUrl('slow', '/slow.svg');
        set('name', 'slow');
        set('name', 'dot');
        expect(http.expectOne('/slow.svg').cancelled).toBe(true);
        set('name', 'slow');
        fixture.destroy();
        expect(http.expectOne('/slow.svg').cancelled).toBe(true);
    });

    it('leaves its drawing alone when other icons are registered, and redraws for its own', () => {
        const { icon, fixture } = setup();
        const registry = TestBed.inject(IconRegistry);
        const drawn = icon().querySelector('svg');
        registry
            .register('other', DOT)
            .registerSet(SPRITE)
            .addResolver(() => null);
        fixture.detectChanges();
        expect(icon().querySelector('svg')).toBe(drawn);

        registry.register('star', DOT);
        fixture.detectChanges();
        expect(icon().querySelectorAll('svg')).toHaveLength(1);
        expect(icon().querySelector('circle')).not.toBeNull();
    });

    it('reads a name that is not text', () => {
        const { icon, set } = setup();
        TestBed.inject(IconRegistry).register('7', DOT);
        set('name', 7);
        expect(icon().querySelector('circle')).not.toBeNull();
        set('name', null);
        expect(icon().childNodes).toHaveLength(0);
    });

    it('draws a URL a provided resolver finds', () => {
        const { icon, set } = setup([provideIconResolver(name => `/r/${name}.svg`)]);
        set('name', 'found');
        TestBed.inject(HttpTestingController).expectOne('/r/found.svg').flush(DOT);
        expect(icon().querySelector('circle')).not.toBeNull();
    });

    it('draws an icon font’s ligature as text in a glyph that takes the font’s classes', () => {
        const { icon, set } = setup([
            provideIconFont('symbols', {
                className: 'material-symbols-outlined',
                glyph: 'ligature'
            })
        ]);
        set('name', 'symbols:home');
        const glyph = icon().querySelector('.duc-icon__glyph');
        expect(glyph?.classList).toContain('material-symbols-outlined');
        expect(glyph?.textContent).toBe('home');
        // A translator would rewrite the name, and so the glyph.
        expect(glyph?.getAttribute('translate')).toBe('no');
        expect(icon().className).toBe('duc-icon');
    });

    it('draws an icon font’s glyph by its class', () => {
        const { icon, set } = setup([
            provideIconFont('fa', { className: 'fa-solid', glyph: { classPrefix: 'fa-' } })
        ]);
        set('name', 'fa:house');
        const glyph = icon().querySelector('.duc-icon__glyph');
        expect(glyph?.className).toBe('duc-icon__glyph fa-solid fa-house');
        expect(glyph?.textContent).toBe('');
        set('name', 'star');
        expect(icon().querySelector('.duc-icon__glyph')).toBeNull();
        expect(icon().querySelector('svg')).not.toBeNull();
    });

    it('takes an icon font’s name of several classes, and keeps a glyph it has drawn', () => {
        const { icon, set, fixture } = setup([
            provideIconFont('fa', { className: 'fa-solid', glyph: { classPrefix: 'fa-' } })
        ]);
        set('name', 'fa:spinner fa-fw');
        const glyph = icon().querySelector('.duc-icon__glyph');
        expect(glyph?.className).toBe('duc-icon__glyph fa-solid fa-spinner fa-fw');
        TestBed.inject(IconRegistry).register('other', DOT);
        fixture.detectChanges();
        expect(icon().querySelector('.duc-icon__glyph')).toBe(glyph);
        set('name', 'fa:house');
        expect(icon().querySelectorAll('.duc-icon__glyph')).toHaveLength(1);
        expect(icon().querySelector('.fa-house')).not.toBeNull();
    });

    describe('in a button or link', () => {
        @Component({ imports: [Icon], template: '<durusu-icon name="close" />' })
        class InControl {}

        function render(template: string) {
            TestBed.configureTestingModule({
                providers: [animations(true), provideIcons({ close: STAR })]
            });
            TestBed.overrideTemplate(InControl, template);
            const fixture = TestBed.createComponent(InControl);
            document.body.appendChild(fixture.nativeElement);
            fixture.detectChanges();
            TestBed.tick();
        }
        const nameless = () =>
            warn.mock.calls.filter(([message]: unknown[]) =>
                String(message).includes('has no name')
            );

        it('warns when a decorative icon is all a button holds', () => {
            render('<button type="button"><durusu-icon name="close" /></button>');
            expect(nameless()).toHaveLength(1);
        });

        it('stays quiet when the control or the icon is named, or has text', () => {
            render(`
                <button type="button" aria-label="Close"><durusu-icon name="close" /></button>
                <button type="button" title="Close"><durusu-icon name="close" /></button>
                <button type="button"><durusu-icon name="close" aria-label="Close" /></button>
                <a href="/x"><durusu-icon name="close" /> <span>Close</span></a>
                <div aria-hidden="true"><button type="button"><durusu-icon name="close" /></button></div>
            `);
            expect(nameless()).toHaveLength(0);
        });
    });
});

describe('DURUSU_ICONS', () => {
    it('are well-formed outline icons on a 24-unit grid, with round caps and joins', async () => {
        TestBed.configureTestingModule({ providers: [provideIcons(DURUSU_ICONS)] });
        const registry = TestBed.inject(IconRegistry);
        const names = registry.names();
        expect(names.length).toBe(Object.keys(DURUSU_ICONS).length);
        for (const name of names) {
            const svg = await firstValueFrom(registry.get(name));
            expect(svg.getAttribute('viewBox'), name).toBe('0 0 24 24');
            expect(svg.getAttribute('stroke-linecap'), name).toBe('round');
            expect(svg.getAttribute('stroke-linejoin'), name).toBe('round');
            expect(svg.getAttribute('fill'), name).toBe('none');
            expect(svg.hasAttribute('data-durusu-stroke'), name).toBe(true);
        }
    });
});
