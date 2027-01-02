import { ChangeDetectionStrategy, Component, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { required } from '@durusu/base/testing';
import { MotionService } from '@durusu/base/motion';
import { Scrollspy } from './scrollspy';
import { provideScrollspyConfig } from './scrollspy-config';
import { ScrollspyItem } from './scrollspy-item';
import { ScrollspyContainer } from './scrollspy-types';
import { ScrollspyModule } from './scrollspy-module';

const nextFrame = () =>
    new Promise(resolve => {
        requestAnimationFrame(resolve);
        if (vi.isFakeTimers()) vi.advanceTimersToNextFrame();
    });

/** The timers and the frames, together: the DOM draws its frames on the timers. */
const fakeTimers = () =>
    vi.useFakeTimers({
        toFake: ['setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame']
    });

let motion: 'enabled' | 'reduced' | 'disabled' = 'enabled';
const animation = {
    provide: MotionService,
    useValue: {
        animate: () => motion === 'enabled',
        state: () => motion,
        disabled: () => motion === 'disabled',
        scrollBehavior: (requested: ScrollBehavior = 'smooth') =>
            motion === 'enabled' ? requested : 'instant'
    }
};

/** Top of each section down the page or container content. */
const TOPS: Record<string, number> = { a: 0, b: 600, c: 1200 };
const PAGE = 1600;
/** Default activation line, 4rem, in pixels. */
const LINE = 64;

let scrollY = 0;

beforeEach(() => {
    motion = 'enabled';
    scrollY = 0;
    history.replaceState(null, '', '/');
    Object.defineProperty(window, 'scrollY', { configurable: true, get: () => scrollY });
    Object.defineProperty(document.documentElement, 'scrollHeight', {
        configurable: true,
        get: () => PAGE
    });
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
});

afterEach(() => {
    vi.restoreAllMocks();
    // A frame the DOM is still waiting for would hold up those of the next tests.
    if (vi.isFakeTimers()) vi.runOnlyPendingTimers();
    vi.useRealTimers();
    document.body.innerHTML = '';
});

const rect = (top: number, height = 100) => ({ top, bottom: top + height, height }) as DOMRect;

/** Lays the sections out down the page, below `origin`, scrolled by `scrolled()`. */
function layOut(origin = 0, scrolled = () => scrollY) {
    for (const [id, top] of Object.entries(TOPS)) {
        const section = document.getElementById(id);
        if (section) section.getBoundingClientRect = () => rect(origin + top - scrolled());
    }
}

/** Lays the links out down the list, 32px each, the list 10px from the top. */
function layOutLinks() {
    const nav = required(document.querySelector<HTMLElement>('.duc-scrollspy'), 'the list');
    nav.getBoundingClientRect = () => rect(10, 200);
    document.querySelectorAll<HTMLElement>('.duc-scrollspy__link').forEach((link, index) => {
        link.getBoundingClientRect = () => rect(10 + index * 32, 32);
    });
}

@Component({
    imports: [Scrollspy, ScrollspyItem],
    template: `
        <nav
            durusuScrollspy
            #spy="durusuScrollspy"
            aria-label="On this page"
            [container]="container()"
            [offset]="offset()"
            [activationLine]="line()"
            [updateHash]="hash()"
            (activeChange)="changes.push($event)"
        >
            @for (id of links(); track id) {
                <a [href]="'#' + id" scrollspyItem>{{ id }}</a>
            }
            @if (named()) {
                <a href="/elsewhere" scrollspyItem="b">Named</a>
            }
        </nav>
        @for (id of sections(); track id) {
            <section [id]="id">
                <h2>Heading {{ id }}</h2>
            </section>
        }
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Host {
    readonly container = signal<ScrollspyContainer>(null);
    readonly offset = signal<number | undefined>(undefined);
    readonly line = signal<number | string | undefined>(undefined);
    readonly hash = signal<boolean | undefined>(undefined);
    readonly links = signal(['a', 'b', 'c']);
    readonly sections = signal(['a', 'b', 'c']);
    readonly named = signal(false);
    changes: (string | null)[] = [];
}

function render<T>(type: Type<T>, providers: unknown[] = []) {
    TestBed.configureTestingModule({
        providers: [animation, ...(providers as never[])]
    });
    const fixture: ComponentFixture<T> = TestBed.createComponent(type);
    document.body.appendChild(fixture.nativeElement);
    fixture.detectChanges();
    return fixture;
}

async function settle(fixture: ComponentFixture<unknown>) {
    await fixture.whenStable();
    await nextFrame();
    fixture.detectChanges();
}

/** Scrolls the page to `top`, and waits a frame. */
async function scrollPage(fixture: ComponentFixture<unknown>, top: number) {
    scrollY = top;
    window.dispatchEvent(new Event('scroll'));
    await nextFrame();
    fixture.detectChanges();
}

const spyOf = (fixture: ComponentFixture<unknown>) =>
    required(
        fixture.debugElement.query(each => each.name === 'nav'),
        'the nav'
    ).injector.get(Scrollspy);

const link = (fixture: ComponentFixture<unknown>, name: string) =>
    required(
        [...(fixture.nativeElement as HTMLElement).querySelectorAll('a')].find(
            anchor => anchor.textContent?.trim() === name
        ),
        `the link to ${name}`
    );

const current = (fixture: ComponentFixture<unknown>) =>
    [...(fixture.nativeElement as HTMLElement).querySelectorAll('[aria-current]')].map(each =>
        each.textContent?.trim()
    );

const nav = () => required(document.querySelector<HTMLElement>('nav'), 'the nav');

describe('Scrollspy on the page', () => {
    it('makes the last section above the activation line, 4rem down, current', async () => {
        const fixture = render(Host);
        layOut();
        await settle(fixture);
        expect(spyOf(fixture).activeId()).toBe('a');
        expect(current(fixture)).toEqual(['a']);

        // b, at 600 − 500 = 100, is still below the line at 64.
        await scrollPage(fixture, 500);
        expect(spyOf(fixture).activeId()).toBe('a');

        await scrollPage(fixture, 600 - LINE);
        expect(spyOf(fixture).activeId()).toBe('b');
        expect(current(fixture)).toEqual(['b']);
        expect(link(fixture, 'b').classList).toContain('duc-scrollspy__link--active');
        expect(link(fixture, 'a').classList).not.toContain('duc-scrollspy__link--active');
    });

    it('has none current above the first section', async () => {
        const fixture = render(Host);
        layOut(300);
        await settle(fixture);
        expect(spyOf(fixture).activeId()).toBeNull();
        expect(current(fixture)).toEqual([]);
    });

    it('emits each change once', async () => {
        const fixture = render(Host);
        layOut();
        await settle(fixture);
        await scrollPage(fixture, 560);
        await scrollPage(fixture, 580);
        expect(fixture.componentInstance.changes).toEqual(['a', 'b']);
    });

    it('measures the line below a sticky header', async () => {
        const fixture = render(Host);
        layOut();
        await settle(fixture);
        // b at 250: below the plain line at 64.
        await scrollPage(fixture, 350);
        expect(spyOf(fixture).activeId()).toBe('a');

        // Below a 200px header: 200 + 64 = 264.
        fixture.componentInstance.offset.set(200);
        fixture.detectChanges();
        await scrollPage(fixture, 350);
        expect(spyOf(fixture).activeId()).toBe('b');
    });

    it('drops a negative offset with a warning', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const fixture = render(Host);
        fixture.componentInstance.offset.set(-40);
        fixture.detectChanges();
        layOut();
        await settle(fixture);
        expect(String(warn.mock.calls[0]?.[0])).toContain('-40');
        await scrollPage(fixture, 560);
        expect(spyOf(fixture).activeId()).toBe('b');
    });

    it('moves the line with activationLine: pixels, rem or a share of the height', async () => {
        const fixture = render(Host);
        layOut();
        await settle(fixture);
        for (const line of [250, '250px', '15.625rem', '32.552%']) {
            fixture.componentInstance.line.set(line);
            fixture.detectChanges();
            // b at 600 − 400 = 200: above a line 250px down.
            await scrollPage(fixture, 400);
            expect(spyOf(fixture).activeId(), String(line)).toBe('b');
            await scrollPage(fixture, 0);
        }
    });

    it('drops an activationLine it can’t measure, with a warning', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const fixture = render(Host);
        fixture.componentInstance.line.set('2em');
        fixture.detectChanges();
        layOut();
        await settle(fixture);
        expect(String(warn.mock.calls[0]?.[0])).toContain('activationLine ignored "2em"');
        await scrollPage(fixture, 400);
        expect(spyOf(fixture).activeId()).toBe('a');
    });

    it('takes the sections in document order, whatever order the links are in', async () => {
        const fixture = render(Host);
        fixture.componentInstance.links.set(['b', 'a', 'c']);
        fixture.detectChanges();
        layOut();
        await settle(fixture);
        await scrollPage(fixture, 560);
        expect(spyOf(fixture).activeId()).toBe('b');
    });

    it('makes the last section current at the bottom, too short to reach the line', async () => {
        const fixture = render(Host);
        layOut();
        await settle(fixture);
        await scrollPage(fixture, PAGE - window.innerHeight);
        // c at 368, below the line, but nothing further down to bring it up.
        expect(spyOf(fixture).activeId()).toBe('c');
    });

    it('stops spying on a section whose link is gone', async () => {
        const fixture = render(Host);
        layOut();
        await settle(fixture);
        fixture.componentInstance.links.set(['a', 'b']);
        fixture.detectChanges();
        await scrollPage(fixture, PAGE - window.innerHeight);
        expect(spyOf(fixture).activeId()).toBe('b');
    });

    it('finds a section added after it started', async () => {
        const fixture = render(Host);
        fixture.componentInstance.sections.set(['a', 'b']);
        fixture.detectChanges();
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        layOut();
        await settle(fixture);
        fixture.componentInstance.sections.set(['a', 'b', 'c']);
        fixture.detectChanges();
        layOut();
        await scrollPage(fixture, 1150);
        expect(spyOf(fixture).activeId()).toBe('c');
    });

    it('warns once in dev mode for a link to an id not on the page', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const fixture = render(Host);
        fixture.componentInstance.links.set(['a', 'b', 'c', 'missing']);
        fixture.detectChanges();
        layOut();
        await settle(fixture);
        await scrollPage(fixture, 10);
        const messages = warn.mock.calls.map(([message]) => String(message));
        expect(messages.filter(message => message.includes('"missing"'))).toHaveLength(1);
        expect(messages[0]).toContain('[durusu-scrollspy]');
    });

    it('takes its id from the input over the href', async () => {
        const fixture = render(Host);
        fixture.componentInstance.named.set(true);
        fixture.detectChanges();
        layOut();
        await settle(fixture);
        await scrollPage(fixture, 560);
        expect(current(fixture)).toEqual(['b', 'Named']);
    });
});

describe('Scrollspy in a container', () => {
    @Component({
        imports: [Scrollspy, ScrollspyItem],
        template: `
            <nav durusuScrollspy [container]="useArea ? area : box" aria-label="Contents">
                <a href="#a" scrollspyItem>a</a>
                <a href="#b" scrollspyItem>b</a>
                <a href="#c" scrollspyItem>c</a>
            </nav>
            <div #box class="box">
                <section id="a">a</section>
                <section id="b">b</section>
                <section id="c">c</section>
            </div>
        `
    })
    class ContainerHost {
        useArea = false;
        area = { viewport: document.createElement('div') };
    }

    function layOutBox(box: HTMLElement) {
        let top = 0;
        Object.defineProperty(box, 'clientHeight', { configurable: true, get: () => 400 });
        Object.defineProperty(box, 'scrollHeight', { configurable: true, get: () => PAGE });
        Object.defineProperty(box, 'scrollTop', {
            configurable: true,
            get: () => top,
            set: (value: number) => (top = value)
        });
        box.getBoundingClientRect = () => rect(100);
        layOut(100, () => top);
        return (value: number) => {
            top = value;
            box.dispatchEvent(new Event('scroll'));
        };
    }

    it('measures the line from the container’s top, and listens to its scrolling', async () => {
        const fixture = render(ContainerHost);
        const box = required(document.querySelector<HTMLElement>('.box'), 'the box');
        const scroll = layOutBox(box);
        await settle(fixture);
        expect(spyOf(fixture).activeId()).toBe('a');

        // The line: 100 + 64 = 164. b, at 100 + 600 − 540 = 160, is above it.
        scroll(540);
        await nextFrame();
        expect(spyOf(fixture).activeId()).toBe('b');

        // The page scrolling moves nothing.
        await scrollPage(fixture, 5000);
        expect(spyOf(fixture).activeId()).toBe('b');

        scroll(PAGE - 400);
        await nextFrame();
        expect(spyOf(fixture).activeId()).toBe('c');
    });

    it('takes a scroll area, by its viewport', async () => {
        const fixture = TestBed.configureTestingModule({ providers: [animation] }).createComponent(
            ContainerHost
        );
        const box = document.createElement('div');
        fixture.componentInstance.useArea = true;
        fixture.componentInstance.area = { viewport: box };
        document.body.appendChild(fixture.nativeElement);
        fixture.detectChanges();
        const scroll = layOutBox(box);
        await settle(fixture);
        scroll(540);
        await nextFrame();
        expect(spyOf(fixture).activeId()).toBe('b');
    });

    it('scrolls the container, not the page, to a section', async () => {
        const fixture = render(ContainerHost);
        const box = required(document.querySelector<HTMLElement>('.box'), 'the box');
        layOutBox(box);
        const scrollTo = vi.fn();
        box.scrollTo = scrollTo as typeof box.scrollTo;
        await settle(fixture);
        expect(spyOf(fixture).scrollTo('c')).toBe(true);
        expect(scrollTo).toHaveBeenCalledWith({ top: 1200, behavior: 'smooth' });
        expect(window.scrollTo).not.toHaveBeenCalled();
    });
});

describe('following a link', () => {
    it('scrolls there below the header, makes it current at once, focuses its heading', async () => {
        const fixture = render(Host);
        fixture.componentInstance.offset.set(64);
        fixture.detectChanges();
        layOut();
        await settle(fixture);

        const event = new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 });
        link(fixture, 'c').dispatchEvent(event);
        fixture.detectChanges();

        expect(event.defaultPrevented).toBe(true);
        expect(window.scrollTo).toHaveBeenCalledWith({ top: 1200 - 64, behavior: 'smooth' });
        expect(current(fixture)).toEqual(['c']);
        const heading = required(document.querySelector('#c h2'), 'heading c');
        expect(heading.getAttribute('tabindex')).toBe('-1');
        expect(document.activeElement).toBe(heading);
        expect(document.getElementById('c')?.hasAttribute('tabindex')).toBe(false);
        expect(location.hash).toBe('#c');
    });

    it('focuses the target itself when it is a heading, or has none', async () => {
        const fixture = render(Host);
        layOut();
        await settle(fixture);
        const section = required(document.getElementById('b'), 'section b');
        section.innerHTML = 'No heading';
        link(fixture, 'b').click();
        expect(document.activeElement).toBe(section);

        const heading = document.createElement('h3');
        heading.id = 'd';
        document.body.appendChild(heading);
        spyOf(fixture).scrollTo('d', { focus: true });
        expect(document.activeElement).toBe(heading);
    });

    it('keeps it current while the scroll runs, then follows the reader again', async () => {
        const fixture = render(Host);
        layOut();
        await settle(fixture);
        fakeTimers();
        link(fixture, 'c').click();

        // Sections passed on the way don't flash by.
        await scrollPage(fixture, 560);
        expect(spyOf(fixture).activeId()).toBe('c');

        window.dispatchEvent(new Event('scrollend'));
        await scrollPage(fixture, 560);
        expect(spyOf(fixture).activeId()).toBe('b');
    });

    it('counts a quiet moment as the end where scrollend is missing', async () => {
        const fixture = render(Host);
        layOut();
        await settle(fixture);
        fakeTimers();
        link(fixture, 'c').click();
        await scrollPage(fixture, 560);
        vi.advanceTimersByTime(200);
        await scrollPage(fixture, 560);
        expect(spyOf(fixture).activeId()).toBe('b');
    });

    it('jumps rather than glides when motion is reduced or off', async () => {
        motion = 'reduced';
        const fixture = render(Host);
        layOut();
        await settle(fixture);
        link(fixture, 'b').click();
        expect(window.scrollTo).toHaveBeenCalledWith({ top: 600, behavior: 'instant' });
    });

    it('takes the section’s own scroll-margin-top into account', async () => {
        const fixture = render(Host);
        layOut();
        await settle(fixture);
        required(document.getElementById('b'), 'section b').style.scrollMarginTop = '24px';
        link(fixture, 'b').click();
        expect(window.scrollTo).toHaveBeenCalledWith({ top: 576, behavior: 'smooth' });
    });

    it('leaves the address alone with updateHash off', async () => {
        const fixture = render(Host);
        fixture.componentInstance.hash.set(false);
        fixture.detectChanges();
        layOut();
        await settle(fixture);
        link(fixture, 'b').click();
        expect(location.hash).toBe('');
    });

    it('leaves a click with a modifier, or to no section, to the browser', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const fixture = render(Host);
        fixture.componentInstance.links.set(['a', 'b', 'c', 'gone']);
        fixture.detectChanges();
        layOut();
        await settle(fixture);
        for (const init of [{ metaKey: true }, { ctrlKey: true }, { shiftKey: true }]) {
            const event = new MouseEvent('click', { bubbles: true, cancelable: true, ...init });
            link(fixture, 'b').dispatchEvent(event);
            expect(event.defaultPrevented).toBe(false);
        }
        const missing = new MouseEvent('click', { bubbles: true, cancelable: true });
        link(fixture, 'gone').dispatchEvent(missing);
        expect(missing.defaultPrevented).toBe(false);
        expect(window.scrollTo).not.toHaveBeenCalled();
    });

    it('keeps a tabindex the heading already has', async () => {
        const fixture = render(Host);
        layOut();
        await settle(fixture);
        const heading = required(document.querySelector('#b h2'), 'heading b');
        heading.setAttribute('tabindex', '0');
        link(fixture, 'b').click();
        expect(heading.getAttribute('tabindex')).toBe('0');
    });
});

describe('the rail and its indicator', () => {
    const style = (name: string) => nav().style.getPropertyValue(name);

    it('runs the rail from the first link to the last, the indicator over the current one', async () => {
        const fixture = render(Host);
        layOut();
        layOutLinks();
        await settle(fixture);
        expect(style('--_rail-start')).toBe('0px');
        expect(style('--_rail-size')).toBe('96px');
        expect(style('--_indicator-start')).toBe('0px');
        expect(style('--_indicator-size')).toBe('32px');
        expect(nav().classList).toContain('duc-scrollspy--indicator');
        // It appears where it is, rather than sliding in.
        expect(nav().classList).not.toContain('duc-scrollspy--sliding');
    });

    it('slides the indicator from link to link', async () => {
        const fixture = render(Host);
        layOut();
        layOutLinks();
        await settle(fixture);
        await scrollPage(fixture, 1150);
        expect(style('--_indicator-start')).toBe('64px');
        expect(nav().classList).toContain('duc-scrollspy--sliding');
    });

    it('hides the indicator above the first section, and keeps the rail', async () => {
        const fixture = render(Host);
        layOut(300);
        layOutLinks();
        await settle(fixture);
        expect(nav().classList).not.toContain('duc-scrollspy--indicator');
        expect(style('--_rail-size')).toBe('96px');
    });

    it('draws nothing while no link is shown', async () => {
        const fixture = render(Host);
        layOut();
        await settle(fixture);
        expect(style('--_rail-size')).toBe('0px');
        expect(nav().classList).not.toContain('duc-scrollspy--indicator');
    });
});

describe('nested links', () => {
    @Component({
        imports: [ScrollspyModule],
        template: `
            <nav durusuScrollspy aria-label="On this page">
                <ul>
                    <li>
                        <a href="#a" scrollspyItem>a</a>
                        <ul>
                            <li>
                                <a href="#b" scrollspyItem>b</a>
                                <ul>
                                    <li><a href="#c" scrollspyItem>c</a></li>
                                </ul>
                            </li>
                        </ul>
                    </li>
                </ul>
            </nav>
            <section id="a"></section>
            <section id="b"></section>
            <section id="c"></section>
        `
    })
    class NestedHost {}

    it('indents a second-level link, and warns for a third level', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const fixture = render(NestedHost);
        await settle(fixture);
        const levels = [...document.querySelectorAll('a')].map(anchor =>
            anchor.classList.contains('duc-scrollspy__link--nested')
        );
        expect(levels).toEqual([false, true, true]);
        const messages = warn.mock.calls.map(([message]) => String(message));
        expect(messages).toHaveLength(1);
        expect(messages[0]).toContain('"c" is nested more than two levels deep');
    });
});

describe('Scrollspy API and config', () => {
    it('scrollTo takes a behaviour, and is false for an id not on the page', async () => {
        const fixture = render(Host);
        layOut();
        await settle(fixture);
        const spy = spyOf(fixture);
        expect(spy.scrollTo('nowhere')).toBe(false);
        expect(spy.scrollTo('b', 'auto')).toBe(true);
        expect(window.scrollTo).toHaveBeenCalledWith({ top: 600, behavior: 'auto' });
        expect(document.activeElement).toBe(document.body);
    });

    it('refresh works out the current section at once', async () => {
        const fixture = render(Host);
        layOut();
        await settle(fixture);
        spyOf(fixture).scrollTo('c');
        scrollY = 560;
        spyOf(fixture).refresh();
        expect(spyOf(fixture).activeId()).toBe('b');
    });

    it('takes its defaults from provideScrollspyConfig, and the inputs win', async () => {
        const fixture = render(Host, [
            provideScrollspyConfig({ offset: 200, activationLine: 0, updateHash: false })
        ]);
        layOut();
        await settle(fixture);
        // The line at 200: b at 250 is below it, at 200 on it.
        await scrollPage(fixture, 350);
        expect(spyOf(fixture).activeId()).toBe('a');
        await scrollPage(fixture, 400);
        expect(spyOf(fixture).activeId()).toBe('b');
        link(fixture, 'a').click();
        expect(location.hash).toBe('');
        window.dispatchEvent(new Event('scrollend'));

        fixture.componentInstance.offset.set(0);
        fixture.detectChanges();
        await scrollPage(fixture, 560);
        expect(spyOf(fixture).activeId()).toBe('a');
        await scrollPage(fixture, 600);
        expect(spyOf(fixture).activeId()).toBe('b');
    });

    it('exposes activeId read-only', () => {
        const fixture = render(Host);
        expect('set' in spyOf(fixture).activeId).toBe(false);
    });

    it('comes in one module', () => {
        @Component({
            imports: [ScrollspyModule],
            template: `<nav durusuScrollspy aria-label="x">
                <a href="#a" scrollspyItem>a</a>
            </nav>`
        })
        class ModuleHost {}
        render(ModuleHost);
        expect(required(document.querySelector('a'), 'the link').classList).toContain(
            'duc-scrollspy__link'
        );
        expect(nav().classList).toContain('duc-scrollspy');
    });

    it('warns in dev mode for a link that names no section', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        @Component({
            imports: [ScrollspyModule],
            template: `<nav durusuScrollspy aria-label="x">
                <a href="/x" scrollspyItem>x</a>
            </nav>`
        })
        class UnnamedHost {}
        const fixture = render(UnnamedHost);
        await settle(fixture);
        expect(String(warn.mock.calls[0]?.[0])).toContain('names no section');
    });
});

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the scrollspy stylesheet', () => {
    let css = '';
    const warnings: string[] = [];

    beforeAll(() => {
        css = compile(here('./scrollspy.scss'), {
            ...options,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('reads only tokens it defines', () => {
        expect(css).not.toMatch(/var\(--duc-scrollspy-[a-z0-9-]+\)/);
    });

    it('draws the spec: a 12rem list, its rail and indicator, body-small links', () => {
        for (const reference of [
            'var(--duc-scrollspy-width, 12rem)',
            'var(--duc-scrollspy-rail-width, 2px)',
            'var(--duc-scrollspy-rail-background-color, var(--durusu-sys-outline-subtle))',
            'var(--duc-scrollspy-indicator-background-color, var(--durusu-sys-primary))',
            'var(--duc-scrollspy-link-padding-block, 8px)',
            'var(--duc-scrollspy-link-padding-inline, 16px)',
            'var(--duc-scrollspy-nested-indent, 16px)',
            'var(--duc-scrollspy-font, var(--durusu-sys-font-weight-medium) var(--durusu-sys-label-small-font-size)/var(--durusu-sys-label-small-line-height) var(--durusu-sys-font-family))',
            'var(--duc-scrollspy-link-text-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-scrollspy-hover-link-text-color, var(--durusu-sys-on-surface))',
            'var(--duc-scrollspy-active-link-text-color, light-dark(color-mix(in oklab, var(--durusu-sys-primary), var(--durusu-sys-on-surface) 20%), var(--durusu-sys-primary)))',
            'var(--duc-focus-ring-color, var(--durusu-sys-primary))',
            'var(--duc-scrollspy-indicator-transition-duration, var(--durusu-sys-duration-250))',
            'var(--duc-scrollspy-indicator-transition-easing, var(--durusu-sys-easing-move))'
        ]) {
            expect(css, reference).toContain(reference);
        }
    });

    it('slides the indicator only from link to link', () => {
        expect(css).toMatch(
            /\.duc-scrollspy--sliding::after \{[^}]*transition-property: opacity, translate, block-size/
        );
        expect(css).toMatch(/\.duc-scrollspy::after \{[^}]*translate: 0 var\(--_indicator-start/);
    });

    it('drops the transitions for reduced motion, and uses system colours when forced', () => {
        expect(css).toMatch(/prefers-reduced-motion: reduce[\s\S]*transition: none/);
        expect(css).toMatch(/forced-colors: active[\s\S]*background-color: Highlight/);
        expect(css).toMatch(/forced-colors: active[\s\S]*text-decoration: underline/);
    });

    it('uses only system tokens that exist', () => {
        expect(css).not.toMatch(/--durusu-sys-(text|fill-primary|border)[-)]/);
    });
});

describe('scrollspy overrides', () => {
    const themed = (body: string) =>
        compileString(`@use 'scrollspy/scrollspy-theme' as scrollspy;\n${body}`, options).css;

    it('writes a known token as its property', () => {
        expect(themed('.toc { @include scrollspy.overrides((rail-width: 3px)); }')).toContain(
            '--duc-scrollspy-rail-width: 3px'
        );
    });

    it('fails the build on an unknown token', () => {
        for (const name of ['marker-width', 'item-text-color', 'transition-duration', 'nope']) {
            expect(() => themed(`.x { @include scrollspy.overrides((${name}: red)); }`)).toThrow();
        }
    });
});
