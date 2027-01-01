import { ChangeDetectionStrategy, Component, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { provideMotionConfig } from '@durusu/base/motion';
import {
    installResizeObserverMock,
    required,
    resize,
    uninstallResizeObserverMock
} from '@durusu/base/testing';
import { BrowserFrame } from './browser-frame';
import { provideBrowserFrameConfig, provideBrowserFrameLabels } from './browser-frame-config';
import { BrowserFrameModule } from './browser-frame-module';
import { BrowserFrameActions, BrowserFrameMedia } from './browser-frame-slots';
import { BrowserFrameRatio } from './browser-frame-types';

/** Width the page pretends the screen has, as jsdom lays nothing out. */
let screenWidth = 640;

/** The watchers of what is in view, so a spec can say that a recording is. */
let watchers: { callback: IntersectionObserverCallback; target?: Element }[] = [];

let warn: ReturnType<typeof vi.spyOn>;
let play: ReturnType<typeof vi.spyOn>;
let pause: ReturnType<typeof vi.spyOn>;
const clientWidth = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth');

beforeEach(() => {
    screenWidth = 640;
    watchers = [];
    installResizeObserverMock();
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue();
    pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined);
    Object.defineProperty(Element.prototype, 'clientWidth', {
        configurable: true,
        get(this: Element) {
            return this.classList.contains('duc-browser-frame__screen') ? screenWidth : 0;
        }
    });
    vi.stubGlobal(
        'IntersectionObserver',
        class {
            private readonly _watcher: (typeof watchers)[number];
            constructor(callback: IntersectionObserverCallback) {
                this._watcher = { callback };
                watchers.push(this._watcher);
            }
            observe(target: Element): void {
                this._watcher.target = target;
            }
            disconnect(): void {
                watchers = watchers.filter(each => each !== this._watcher);
            }
        }
    );
});

afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    uninstallResizeObserverMock();
    if (clientWidth) Object.defineProperty(Element.prototype, 'clientWidth', clientWidth);
});

/** Messages of the warnings raised. */
const warnings = () => warn.mock.calls.map((call: unknown[]) => String(call[0]));

async function render<T>(component: Type<T>) {
    const fixture: ComponentFixture<T> = TestBed.createComponent(component);
    const settle = async () => {
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    };
    await settle();
    const root = fixture.nativeElement as HTMLElement;
    const frame = () =>
        required(root.querySelector<HTMLElement>('durusu-browser-frame'), 'browser frame');
    const part = (name: string) =>
        frame().querySelector<HTMLElement>(`.duc-browser-frame__${name}`);
    const screen = () => required(part('screen'), 'screen');
    const page = () => required(part('page'), 'page');
    const set = async (update: (host: T) => void) => {
        update(fixture.componentInstance);
        await settle();
    };
    /** Gives the screen a new width, and tells the frame as a real resize would. */
    const sized = async (width: number) => {
        screenWidth = width;
        resize(screen());
        await settle();
    };
    /** Says whether the recording is in view, as the browser would. */
    const inView = async (isIntersecting: boolean) => {
        for (const watcher of watchers) {
            watcher.callback(
                [{ isIntersecting } as IntersectionObserverEntry],
                {} as IntersectionObserver
            );
        }
        await settle();
    };
    return { fixture, root, frame, part, screen, page, set, sized, inView, settle };
}

const classes = (element: Element) => [...element.classList].sort();

@Component({
    imports: [BrowserFrame, BrowserFrameMedia],
    template: `
        <durusu-browser-frame
            [url]="url()"
            [ratio]="ratio()"
            [viewportWidth]="viewportWidth()"
            [scrollable]="scrollable()"
            [showNavigation]="showNavigation()"
        >
            <img browserFrameMedia src="shop.png" alt="The shop" />
        </durusu-browser-frame>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Host {
    readonly url = signal<string | undefined>('https://kahawa.example/shop');
    readonly ratio = signal<BrowserFrameRatio | undefined>(undefined);
    readonly viewportWidth = signal<number | string | undefined>(undefined);
    readonly scrollable = signal(false);
    readonly showNavigation = signal<boolean | undefined>(undefined);
}

@Component({
    imports: [BrowserFrame, BrowserFrameMedia],
    template: `
        <durusu-browser-frame url="kahawa.example">
            <video browserFrameMedia src="shop.webm" aria-label="The shop, scrolling"></video>
        </durusu-browser-frame>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class RecordingHost {}

describe('a browser frame', () => {
    it('draws a window: three buttons, the arrows, an address bar and a 16 by 10 screen', async () => {
        const { frame, screen } = await render(Host);
        expect(classes(frame())).toEqual(['duc-browser-frame']);
        expect(frame().querySelectorAll('.duc-browser-frame__control').length).toBe(3);
        expect(frame().querySelectorAll('.duc-browser-frame__icon--navigation').length).toBe(3);
        // The sidebar, the shield, share, new tab and tabs.
        expect(frame().querySelectorAll('.duc-browser-frame__icon--extra').length).toBe(5);
        expect(screen().style.aspectRatio).toBe('16 / 10');
        expect(screen().hasAttribute('tabindex')).toBe(false);
        expect(screen().hasAttribute('role')).toBe(false);
    });

    it('hides the drawing from assistive technology, and not what the screen shows', async () => {
        const { part, screen } = await render(Host);
        expect(part('chrome')?.getAttribute('aria-hidden')).toBe('true');
        expect(part('chrome--end')?.getAttribute('aria-hidden')).toBe('true');
        expect(part('address')?.getAttribute('aria-hidden')).toBe('true');
        expect(screen().closest('[aria-hidden]')).toBeNull();
        expect(screen().querySelector('img')?.alt).toBe('The shop');
    });

    it('writes the address as an address bar does, left to right', async () => {
        const { part, set } = await render(Host);
        const address = () => part('url')?.textContent;
        expect(address()).toBe('kahawa.example/shop');
        expect(part('url')?.getAttribute('dir')).toBe('ltr');
        await set(host => host.url.set('  https://kahawa.example/  '));
        expect(address()).toBe('kahawa.example');
        await set(host => host.url.set('localhost:4200/docs/'));
        expect(address()).toBe('localhost:4200/docs/');
    });

    it('shows a padlock, but not on an address written with http', async () => {
        const { frame, set } = await render(Host);
        const padlock = () => frame().querySelector('.duc-browser-frame__icon--lock');
        expect(padlock()).not.toBeNull();
        await set(host => host.url.set('kahawa.example'));
        expect(padlock()).not.toBeNull();
        await set(host => host.url.set('http://localhost:4200'));
        expect(padlock()).toBeNull();
    });

    it('leaves the address bar out without an address', async () => {
        const { part, set } = await render(Host);
        await set(host => host.url.set(undefined));
        expect(part('address')).toBeNull();
        await set(host => host.url.set('   '));
        expect(part('address')).toBeNull();
    });

    it('leaves the toolbar’s icons out with showNavigation off', async () => {
        const { frame, part, set } = await render(Host);
        await set(host => host.showNavigation.set(false));
        expect(frame().querySelectorAll('.duc-browser-frame__icon').length).toBe(1);
        expect(frame().querySelector('.duc-browser-frame__icon--lock')).not.toBeNull();
        expect(part('chrome--end')).toBeNull();
        expect(frame().querySelectorAll('.duc-browser-frame__control').length).toBe(3);
    });

    it('takes a ratio as a number or as text, and auto for a screen as tall as its page', async () => {
        const { frame, screen, set } = await render(Host);
        await set(host => host.ratio.set(1.5));
        expect(screen().style.aspectRatio).toBe('1.5 / 1');
        await set(host => host.ratio.set('21:9'));
        expect(screen().style.aspectRatio).toBe('21 / 9');
        await set(host => host.ratio.set('auto'));
        expect(screen().style.aspectRatio).toBe('');
        expect(classes(frame())).toEqual(['duc-browser-frame', 'duc-browser-frame--auto']);
        expect(warnings()).toEqual([]);
    });

    it('warns of a ratio it cannot read, and keeps the default', async () => {
        const { screen, set } = await render(Host);
        await set(host => host.ratio.set('wide'));
        expect(screen().style.aspectRatio).toBe('16 / 10');
        expect(warnings().some((message: string) => message.includes('ratio ignored "wide"'))).toBe(
            true
        );
    });

    it('fills the screen with its media', async () => {
        const { screen } = await render(Host);
        expect(screen().querySelector('img')?.classList).toContain('duc-browser-frame__media');
    });
});

describe('a browser frame with a viewport width', () => {
    it('lays the page out at that width, and scales it to the screen', async () => {
        const { frame, page, set, sized } = await render(Host);
        expect(page().style.inlineSize).toBe('');
        expect(page().style.zoom).toBe('');
        await set(host => host.viewportWidth.set(1280));
        await sized(640);
        expect(classes(frame())).toEqual(['duc-browser-frame', 'duc-browser-frame--scaled']);
        expect(page().style.inlineSize).toBe('1280px');
        expect(page().style.zoom).toBe('0.5');
        await sized(960);
        expect(page().style.zoom).toBe('0.75');
    });

    it('goes back to the frame’s own width when it is unset or cannot be read', async () => {
        const { page, set, sized } = await render(Host);
        await set(host => host.viewportWidth.set('1280'));
        await sized(640);
        expect(page().style.zoom).toBe('0.5');
        for (const width of [undefined, 0, -320, 'wide']) {
            await set(host => host.viewportWidth.set(width));
            expect(page().style.inlineSize, String(width)).toBe('');
            expect(page().style.zoom, String(width)).toBe('');
        }
    });
});

describe('a browser frame that scrolls', () => {
    it('makes the screen a named group that the keyboard can scroll', async () => {
        vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(900);
        const { frame, screen, set } = await render(Host);
        expect(screen().hasAttribute('tabindex')).toBe(false);
        await set(host => host.scrollable.set(true));
        expect(classes(frame())).toEqual(['duc-browser-frame', 'duc-browser-frame--scrollable']);
        expect(screen().getAttribute('tabindex')).toBe('0');
        expect(screen().getAttribute('role')).toBe('group');
        expect(screen().getAttribute('aria-label')).toBe('Preview of kahawa.example/shop');
        await set(host => host.url.set(undefined));
        expect(screen().getAttribute('aria-label')).toBe('Page preview');
    });
});

describe('a browser frame that scrolls a page with controls', () => {
    it('is no tab stop: Tab reaches the controls, and the screen scrolls with them', async () => {
        @Component({
            imports: [BrowserFrame],
            template: `<durusu-browser-frame scrollable
                ><a href="#top">Top</a></durusu-browser-frame
            >`,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class LivePage {}
        vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(900);
        const { screen } = await render(LivePage);
        expect(screen().hasAttribute('tabindex')).toBe(false);
        expect(screen().getAttribute('role')).toBe('group');
    });
});

describe('a recording in a browser frame', () => {
    const video = (root: HTMLElement) => required(root.querySelector('video'), 'video');
    const button = (root: HTMLElement) =>
        required(root.querySelector<HTMLElement>('.duc-browser-frame__playback'), 'pause button');

    it('plays without sound, on a loop, once it is in view', async () => {
        const { root, inView } = await render(RecordingHost);
        expect(video(root).muted).toBe(true);
        expect(video(root).loop).toBe(true);
        expect(play).not.toHaveBeenCalled();
        await inView(true);
        expect(play).toHaveBeenCalledOnce();
        await inView(false);
        expect(pause).toHaveBeenCalled();
    });

    it('has a button that stops it and plays it', async () => {
        const { root, inView, settle } = await render(RecordingHost);
        await inView(true);
        expect(button(root).getAttribute('aria-label')).toBe('Pause recording');
        expect(button(root).getAttribute('type')).toBe('button');
        pause.mockClear();
        button(root).click();
        await settle();
        expect(pause).toHaveBeenCalledOnce();
        expect(button(root).getAttribute('aria-label')).toBe('Play recording');
        button(root).click();
        await settle();
        expect(play).toHaveBeenCalledTimes(2);
        expect(button(root).getAttribute('aria-label')).toBe('Pause recording');
    });

    it('waits for the button where motion is off', async () => {
        TestBed.configureTestingModule({
            providers: [provideMotionConfig({ animationsDisabled: true })]
        });
        const { root, inView, settle } = await render(RecordingHost);
        await inView(true);
        expect(play).not.toHaveBeenCalled();
        expect(button(root).getAttribute('aria-label')).toBe('Play recording');
        button(root).click();
        await settle();
        expect(play).toHaveBeenCalledOnce();
    });

    it('shows as stopped where the browser refuses to play it, and plays when asked', async () => {
        play.mockRejectedValueOnce(new DOMException('refused', 'NotAllowedError'));
        const { root, inView, settle } = await render(RecordingHost);
        await inView(true);
        expect(button(root).getAttribute('aria-label')).toBe('Play recording');
        button(root).click();
        await settle();
        expect(play).toHaveBeenCalledTimes(2);
        expect(button(root).getAttribute('aria-label')).toBe('Pause recording');
    });

    it('goes on playing when it is given a new source, unless it was stopped', async () => {
        const { root, inView, settle } = await render(RecordingHost);
        await inView(true);
        // The browser drops the play that was under way.
        play.mockRejectedValueOnce(new DOMException('new load', 'AbortError'));
        video(root).dispatchEvent(new Event('loadstart'));
        await settle();
        expect(play).toHaveBeenCalledTimes(2);
        expect(button(root).getAttribute('aria-label')).toBe('Pause recording');
        button(root).click();
        await settle();
        video(root).dispatchEvent(new Event('loadstart'));
        await settle();
        expect(play).toHaveBeenCalledTimes(2);
    });

    it('follows controls that are bound', async () => {
        @Component({
            imports: [BrowserFrame, BrowserFrameMedia],
            template: `
                <durusu-browser-frame>
                    <video browserFrameMedia [controls]="controls()" src="shop.webm"></video>
                </durusu-browser-frame>
            `,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class BoundControls {
            readonly controls = signal(true);
        }
        const { part, set, inView, settle } = await render(BoundControls);
        await inView(true);
        expect(part('playback')).toBeNull();
        expect(play).not.toHaveBeenCalled();
        await set(host => host.controls.set(false));
        await new Promise(resolve => setTimeout(resolve));
        await settle();
        expect(part('playback')).not.toBeNull();
        expect(play).toHaveBeenCalledOnce();
    });

    it('leaves a video with its own controls, and a picture, alone', async () => {
        @Component({
            imports: [BrowserFrame, BrowserFrameMedia],
            template: `
                <durusu-browser-frame>
                    <video browserFrameMedia controls src="shop.webm"></video>
                </durusu-browser-frame>
            `,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class OwnControls {}
        const own = await render(OwnControls);
        expect(own.part('playback')).toBeNull();
        expect(video(own.root).muted).toBe(false);
        await own.inView(true);
        expect(play).not.toHaveBeenCalled();

        const picture = await render(Host);
        expect(picture.part('playback')).toBeNull();
    });

    it('stops watching when it is destroyed', async () => {
        const { fixture, inView } = await render(RecordingHost);
        await inView(true);
        expect(watchers.length).toBe(1);
        fixture.destroy();
        expect(watchers.length).toBe(0);
    });
});

describe('browser frame actions', () => {
    it('are real controls at the toolbar’s end, outside the drawing', async () => {
        @Component({
            imports: [BrowserFrame, BrowserFrameActions],
            template: `
                <durusu-browser-frame url="kahawa.example">
                    <div browserFrameActions><a href="https://kahawa.example">Open</a></div>
                    <p>Page</p>
                </durusu-browser-frame>
            `,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class WithActions {}
        const { part, page } = await render(WithActions);
        const actions = required(part('actions'), 'actions');
        expect(actions.parentElement).toBe(part('end'));
        expect(part('end')?.parentElement).toBe(part('toolbar'));
        expect(actions.closest('[aria-hidden]')).toBeNull();
        expect(actions.querySelector('a')?.textContent).toBe('Open');
        expect(page().textContent?.trim()).toBe('Page');
    });
});

describe('browser frame config', () => {
    it('sets the defaults, which an input overrides', async () => {
        TestBed.configureTestingModule({
            providers: [provideBrowserFrameConfig({ ratio: '4 / 3', showNavigation: false })]
        });
        const { frame, screen, set } = await render(Host);
        const arrows = () => frame().querySelectorAll('.duc-browser-frame__icon--navigation');
        expect(screen().style.aspectRatio).toBe('4 / 3');
        expect(arrows().length).toBe(0);
        await set(host => {
            host.ratio.set('1:1');
            host.showNavigation.set(true);
        });
        expect(screen().style.aspectRatio).toBe('1 / 1');
        expect(arrows().length).toBe(3);
    });

    it('takes its labels from the labels provider', async () => {
        TestBed.configureTestingModule({
            providers: [
                provideBrowserFrameLabels({
                    pause: 'Simamisha',
                    screen: address => `Onyesho la ${address}`
                })
            ]
        });
        const recording = await render(RecordingHost);
        await recording.inView(true);
        expect(recording.part('playback')?.getAttribute('aria-label')).toBe('Simamisha');

        const { screen, set } = await render(Host);
        await set(host => host.scrollable.set(true));
        expect(screen().getAttribute('aria-label')).toBe('Onyesho la kahawa.example/shop');
    });
});

describe('BrowserFrameModule', () => {
    it('brings the frame, its media and its actions', async () => {
        @Component({
            imports: [BrowserFrameModule],
            template: `
                <durusu-browser-frame url="kahawa.example">
                    <button browserFrameActions type="button">Open</button>
                    <img browserFrameMedia src="shop.png" alt="" />
                </durusu-browser-frame>
            `,
            changeDetection: ChangeDetectionStrategy.OnPush
        })
        class ModuleHost {}
        const { part } = await render(ModuleHost);
        expect(part('actions')?.tagName).toBe('BUTTON');
        expect(part('media')?.tagName).toBe('IMG');
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the browser frame stylesheet', () => {
    const sassWarnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./browser-frame.scss'), {
            ...options,
            logger: { warn: message => sassWarnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(sassWarnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('styles every class the TypeScript and the template write', () => {
        const hooks = [
            'duc-browser-frame',
            'duc-browser-frame--auto',
            'duc-browser-frame--scrollable',
            'duc-browser-frame__toolbar',
            'duc-browser-frame__chrome',
            'duc-browser-frame__controls',
            'duc-browser-frame__control',
            'duc-browser-frame__icon',
            'duc-browser-frame__icon--navigation',
            'duc-browser-frame__icon--directional',
            'duc-browser-frame__icon--dimmed',
            'duc-browser-frame__icon--lock',
            'duc-browser-frame__icon--reload',
            'duc-browser-frame__icon--extra',
            'duc-browser-frame__icon--shield',
            'duc-browser-frame__icon-fill',
            'duc-browser-frame__end',
            'duc-browser-frame__address',
            'duc-browser-frame__url',
            'duc-browser-frame__actions',
            'duc-browser-frame__screen',
            'duc-browser-frame__page',
            'duc-browser-frame__media',
            'duc-browser-frame__playback',
            'duc-browser-frame__playback-icon'
        ];
        // The hook itself, not a longer one it begins.
        for (const hook of hooks) expect(css, hook).toMatch(new RegExp(`\\.${hook}[\\s,{:.)]`));
    });

    it('sets no private custom property', () => {
        expect(css).not.toMatch(/--_/);
    });

    // An unnamed container on the toolbar would answer the page's own container queries.
    it('names the toolbar’s container, and makes the page the container of what it shows', () => {
        expect(css).toMatch(/container: duc-browser-frame-toolbar\s*\/\s*inline-size/);
        expect(css).toMatch(/@container duc-browser-frame-toolbar \(inline-size < 28rem\)/);
        expect(css).toMatch(
            /@container duc-browser-frame-toolbar \(inline-size < 40rem\) \{\s*\.duc-browser-frame__icon--extra \{\s*display: none/
        );
        expect(css).toMatch(/\.duc-browser-frame__page \{\s*container-type: inline-size/);
    });

    it('crops a page from the top, and scrolls it only when asked', () => {
        expect(css).toMatch(/\.duc-browser-frame__screen \{[^}]*overflow: hidden/);
        expect(css).toMatch(/object-fit: cover;\s*object-position: top/);
        expect(css).toMatch(
            /\.duc-browser-frame--scrollable \.duc-browser-frame__screen \{\s*overflow: hidden auto/
        );
    });

    it('turns the back and forward arrows round in right-to-left text', () => {
        expect(css).toMatch(
            /\.duc-browser-frame__icon--directional:where\(:dir\(rtl\)\) \{\s*transform: scaleX\(-1\)/
        );
    });

    it('keeps the window’s buttons visible in forced colours', () => {
        expect(css).toMatch(
            /@media \(forced-colors: active\) \{\s*\.duc-browser-frame__control \{\s*background-color: GrayText/
        );
    });
});

describe('browser frame overrides', () => {
    const themed = (body: string) => compileString(`@use 'index' as durusu;\n${body}`, options).css;

    it('writes a known token as its hook', () => {
        const css = themed(
            `.s { @include durusu.browser-frame-overrides((border-radius: 1rem, elevation-shadow: 0 8px 24px black, control-color: red)); }`
        );
        expect(css).toContain('--duc-browser-frame-border-radius: 1rem');
        expect(css).toContain('--duc-browser-frame-elevation-shadow: 0 8px 24px black');
        expect(css).toContain('--duc-browser-frame-control-color: red');
    });

    it('fails the build on an unknown token', () => {
        for (const unknown of ['radius', 'ratio', 'url-color', 'shadow']) {
            expect(
                () => themed(`@include durusu.browser-frame-overrides((${unknown}: 0));`),
                unknown
            ).toThrow(/is not one of the component's tokens/);
        }
    });
});
