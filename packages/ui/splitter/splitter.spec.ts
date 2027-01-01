import {
    ChangeDetectionStrategy,
    Component,
    effect,
    Provider,
    signal,
    Type,
    viewChild,
    WritableSignal
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import {
    createPointerEvent,
    installResizeObserverMock,
    required,
    resize,
    uninstallResizeObserverMock
} from '@durusu/base/testing';
import { Orientation } from '@durusu/ui/common';
import { Splitter } from './splitter';
import { provideSplitterConfig, provideSplitterLabels } from './splitter-config';
import {
    collapsePane,
    expandPane,
    initialSizes,
    LayoutState,
    normalize,
    PaneBounds,
    resizeAcross,
    resizePair
} from './splitter-layout';
import { SplitterModule } from './splitter-module';
import { splitterSizeAttribute, SplitterResize } from './splitter-types';

beforeEach(() => installResizeObserverMock());
afterEach(() => {
    uninstallResizeObserverMock();
    document.body.replaceChildren();
    localStorage.clear();
    sessionStorage.clear();
});

const open = (min = 0, max = 100): PaneBounds => ({
    min,
    max,
    collapsedSize: 0,
    collapsible: false
});
const shuttable = (min: number, collapsedSize = 0): PaneBounds => ({
    min,
    max: 100,
    collapsedSize,
    collapsible: true
});
const near = (values: readonly number[]) => values.map(value => Math.round(value * 100) / 100);

// ── Layout arithmetic ────────────────────────────────────────────────────

describe('the layout arithmetic', () => {
    it('reads sizes as percent or pixels', () => {
        expect(splitterSizeAttribute(30)).toEqual({ value: 30, unit: '%' });
        expect(splitterSizeAttribute('30')).toEqual({ value: 30, unit: '%' });
        expect(splitterSizeAttribute('30%')).toEqual({ value: 30, unit: '%' });
        expect(splitterSizeAttribute(' 240px ')).toEqual({ value: 240, unit: 'px' });
        for (const bad of ['', 'wide', '-4', '3em', null, undefined, NaN, -1]) {
            expect(splitterSizeAttribute(bad)).toBeNull();
        }
    });

    it('keeps the sizes asked for and shares the rest', () => {
        expect(initialSizes([20, null, null], [open(), open(), open()])).toEqual([20, 40, 40]);
        expect(initialSizes([null, null], [open(), open()])).toEqual([50, 50]);
    });

    it('gives way on a size asked for only when the rest cannot', () => {
        expect(near(initialSizes([20, null], [open(), open(0, 50)]))).toEqual([50, 50]);
    });

    it('settles within each bound, a fixed pane untouched', () => {
        expect(
            near(normalize([10, 10, 10], [open(), open(), open()], [false, false, false]))
        ).toEqual([33.33, 33.33, 33.33]);
        expect(normalize([5, 50, 50], [open(), open(), open()], [true, false, false])).toEqual([
            5, 47.5, 47.5
        ]);
        expect(normalize([90, 10], [open(0, 70), open()], [false, false])).toEqual([70, 30]);
    });

    it('shuts a pane into its neighbour and reopens it where it was', () => {
        const bounds = [shuttable(10), open(), open()];
        const start = {
            sizes: [30, 30, 40],
            restore: [30, 30, 40],
            collapsed: [false, false, false]
        };
        const shut = collapsePane(start, 0, bounds);
        expect(shut.sizes).toEqual([0, 60, 40]);
        expect(shut.collapsed).toEqual([true, false, false]);
        expect(expandPane(shut, 0, bounds).sizes).toEqual([30, 30, 40]);
    });

    it('takes from the pane before when the last one shuts', () => {
        const bounds = [open(), shuttable(10)];
        const shut = collapsePane(
            { sizes: [70, 30], restore: [70, 30], collapsed: [false, false] },
            1,
            bounds
        );
        expect(shut.sizes).toEqual([100, 0]);
    });

    it('never shuts the last open pane', () => {
        const bounds = [shuttable(10), shuttable(10)];
        const state = { sizes: [0, 100], restore: [50, 50], collapsed: [true, false] };
        expect(collapsePane(state, 1, bounds)).toBe(state);
    });

    it('snaps a dragged pane shut past halfway below its minimum', () => {
        const bounds = [shuttable(20), open()];
        const state = { sizes: [30, 70], restore: [30, 70], collapsed: [false, false] };
        expect(resizePair(state, 0, -15, bounds, true)?.sizes).toEqual([20, 80]);
        const shut = resizePair(state, 0, -25, bounds, true);
        expect(shut?.sizes).toEqual([0, 100]);
        expect(shut?.collapsed).toEqual([true, false]);
        expect(shut?.restore[0]).toBe(30);
    });

    it('opens a shut pane at its minimum by key, and keeps it shut shrinking', () => {
        const bounds = [shuttable(20), open()];
        const state = { sizes: [0, 100], restore: [30, 70], collapsed: [true, false] };
        expect(resizePair(state, 0, 2, bounds, false)?.sizes).toEqual([20, 80]);
        // Returns the same state when nothing moves.
        expect(resizePair(state, 0, -2, bounds, false)).toBe(state);
    });

    it('does not move past either bound', () => {
        const bounds = [open(10, 60), open(30)];
        const state = { sizes: [50, 50], restore: [50, 50], collapsed: [false, false] };
        expect(resizePair(state, 0, 30, bounds, true)?.sizes).toEqual([60, 40]);
        expect(resizePair(state, 0, -60, bounds, true)?.sizes).toEqual([10, 90]);
    });
});

// ── Component ────────────────────────────────────────────────────────────

@Component({
    imports: [SplitterModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-splitter
            #split="durusuSplitter"
            aria-label="Mail"
            [orientation]="orientation()"
            [disabled]="disabled()"
            [stateKey]="stateKey()"
            (resizeStart)="events.push(['start', $event])"
            (resizeMove)="events.push(['resize', $event])"
            (resizeEnd)="events.push(['end', $event])"
        >
            <durusu-splitter-pane
                label="Folders"
                [size]="firstSize()"
                [minSize]="firstMin()"
                [collapsible]="collapsible()"
                [collapsedSize]="rail()"
                [(collapsed)]="foldersShut"
            >
                <button class="inside">Inbox</button>
            </durusu-splitter-pane>
            <durusu-splitter-pane minSize="20"><p class="list">List</p></durusu-splitter-pane>
            @if (reading()) {
                <durusu-splitter-pane label="Reading" [size]="readingSize()"
                    ><p class="reading">Mail</p></durusu-splitter-pane
                >
            }
        </durusu-splitter>
    `
})
class Mail {
    readonly orientation = signal<Orientation | undefined>(undefined);
    readonly disabled = signal(false);
    readonly stateKey = signal<string | null>(null);
    readonly firstSize = signal<string | number | null>(25);
    readonly firstMin = signal<string | number | null>(10);
    readonly collapsible = signal(true);
    readonly rail = signal<string | number | null>(null);
    readonly foldersShut = signal(false);
    readonly reading = signal(true);
    readonly readingSize = signal<number | null>(null);
    readonly events: [string, SplitterResize][] = [];
}

@Component({
    imports: [SplitterModule],
    template: `<durusu-splitter stateKey="mail">
        <durusu-splitter-pane size="25">a</durusu-splitter-pane>
        <durusu-splitter-pane>b</durusu-splitter-pane>
        <durusu-splitter-pane>c</durusu-splitter-pane>
    </durusu-splitter>`
})
class Back {}

@Component({
    imports: [SplitterModule],
    template: `<durusu-splitter handle="dots">
        <durusu-splitter-pane>a</durusu-splitter-pane>
        <durusu-splitter-pane>b</durusu-splitter-pane>
    </durusu-splitter>`
})
class Dotted {}

@Component({
    imports: [SplitterModule],
    template: `<durusu-splitter handle="none">
        <durusu-splitter-pane>a</durusu-splitter-pane>
        <durusu-splitter-pane>b</durusu-splitter-pane>
    </durusu-splitter>`
})
class Handleless {}

@Component({
    imports: [SplitterModule],
    template: `<durusu-splitter
        aria-label="Outer"
        (resizeStart)="outer.push(['start', $event])"
        (resizeMove)="outer.push(['resize', $event])"
        (resizeEnd)="outer.push(['end', $event])"
    >
        <durusu-splitter-pane size="30">Explorer</durusu-splitter-pane>
        <durusu-splitter-pane flush>
            <durusu-splitter
                orientation="vertical"
                aria-label="Inner"
                [disabled]="innerDisabled()"
                (resizeStart)="inner.push(['start', $event])"
                (resizeMove)="inner.push(['resize', $event])"
                (resizeEnd)="inner.push(['end', $event])"
            >
                <durusu-splitter-pane>Editor</durusu-splitter-pane>
                <durusu-splitter-pane>Panel</durusu-splitter-pane>
            </durusu-splitter>
        </durusu-splitter-pane>
    </durusu-splitter>`
})
class Workbench {
    readonly innerDisabled = signal(false);
    readonly outer: [string, SplitterResize][] = [];
    readonly inner: [string, SplitterResize][] = [];
}

function render<T>(component: Type<T>, providers: Provider[] = [], room = 1000) {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers });
    const fixture: ComponentFixture<T> = TestBed.createComponent(component);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    const root = fixture.nativeElement as HTMLElement;
    const host = () => root.querySelector<HTMLElement>('durusu-splitter') ?? root;
    const update = () => {
        fixture.detectChanges();
        fixture.detectChanges();
    };
    const setRoom = (size: number) => {
        Object.defineProperty(host(), 'clientWidth', { value: size, configurable: true });
        Object.defineProperty(host(), 'clientHeight', { value: size, configurable: true });
        resize(host());
        update();
    };
    update();
    setRoom(room);
    const splitter = () =>
        fixture.debugElement.query(
            debugElement => debugElement.componentInstance instanceof Splitter
        ).componentInstance as Splitter;
    const panes = () => [...host().querySelectorAll<HTMLElement>(':scope > .duc-splitter__pane')];
    const gutters = () => [
        ...host().querySelectorAll<HTMLElement>(':scope > .duc-splitter__gutter')
    ];
    const grows = () => panes().map(pane => Math.round(Number(pane.style.flexGrow) * 100) / 100);
    const key = (gutter: number, name: string, shiftKey = false) => {
        gutters()[gutter]?.dispatchEvent(
            new KeyboardEvent('keydown', { key: name, shiftKey, bubbles: true, cancelable: true })
        );
        update();
    };
    const pointer = (gutter: number, type: string, clientX: number, clientY = 0) => {
        gutters()[gutter]?.dispatchEvent(
            createPointerEvent(type, clientX, clientY, { pointerId: 1, button: 0 })
        );
        update();
    };
    return {
        fixture,
        app: fixture.componentInstance,
        host,
        update,
        setRoom,
        splitter,
        panes,
        gutters,
        grows,
        key,
        pointer
    };
}

describe('the splitter', () => {
    it('draws each pane’s content in order, a gutter between each two', () => {
        const { host, panes, gutters } = render(Mail);
        expect(panes().map(pane => pane.textContent?.trim())).toEqual(['Inbox', 'List', 'Mail']);
        expect(gutters().length).toBe(2);
        expect(host().getAttribute('role')).toBe('group');
        expect(host().getAttribute('aria-label')).toBe('Mail');
        expect(host().hasAttribute('aria-orientation')).toBe(false);
        expect(host().classList).toContain('duc-splitter--horizontal');
    });

    it('sizes panes as asked, sharing the rest', () => {
        const { grows, splitter } = render(Mail);
        expect(grows()).toEqual([25, 37.5, 37.5]);
        expect(splitter().sizes()).toEqual([25, 37.5, 37.5]);
    });

    it('starts a pixel size once the room is known', () => {
        @Component({
            imports: [SplitterModule],
            template: `<durusu-splitter>
                <durusu-splitter-pane size="200px">a</durusu-splitter-pane>
                <durusu-splitter-pane>b</durusu-splitter-pane>
            </durusu-splitter>`
        })
        class Pixels {}
        const { grows } = render(Pixels, [], 800);
        expect(grows()).toEqual([25, 75]);
    });

    it('keeps a pixel minimum as the room shrinks', () => {
        @Component({
            imports: [SplitterModule],
            template: `<durusu-splitter>
                <durusu-splitter-pane size="20" minSize="200px">a</durusu-splitter-pane>
                <durusu-splitter-pane>b</durusu-splitter-pane>
            </durusu-splitter>`
        })
        class Floor {}
        const { grows, setRoom } = render(Floor, [], 2000);
        expect(grows()).toEqual([20, 80]);
        setRoom(500);
        expect(grows()).toEqual([40, 60]);
    });

    it('keeps a pane sized in pixels at its width as the room changes', () => {
        @Component({
            imports: [SplitterModule],
            template: `<durusu-splitter>
                <durusu-splitter-pane size="200px">a</durusu-splitter-pane>
                <durusu-splitter-pane>b</durusu-splitter-pane>
                <durusu-splitter-pane size="25">c</durusu-splitter-pane>
            </durusu-splitter>`
        })
        class Sidebar {}
        const { grows, setRoom, key } = render(Sidebar, [], 1000);
        expect(grows()).toEqual([20, 55, 25]);
        setRoom(2000);
        // As a splitter opened in this room.
        expect(grows()).toEqual([10, 65, 25]);
        // Keeps the width it was dragged to.
        key(0, 'PageDown');
        expect(grows()[0]).toBe(20);
        setRoom(1000);
        expect(grows()[0]).toBe(40);
    });

    it('gives every pane its place back once a narrow room grows, opened there or not', () => {
        @Component({
            imports: [SplitterModule],
            template: `
                <durusu-splitter>
                    <durusu-splitter-pane size="240px" minSize="180px" />
                    <durusu-splitter-pane minSize="30" />
                    <durusu-splitter-pane />
                    <durusu-splitter-pane
                        collapsible
                        [collapsed]="true"
                        size="100px"
                        minSize="80px"
                    />
                </durusu-splitter>
            `
        })
        class Mail {}
        const wide = render(Mail, [], 1000).grows();
        const { grows, setRoom } = render(Mail, [], 300);
        expect(grows()).not.toEqual(wide);
        setRoom(1000);
        grows().forEach((share, index) => expect(share).toBeCloseTo(wide[index] ?? 0));
        for (const room of [600, 250, 1000]) setRoom(room);
        grows().forEach((share, index) => expect(share).toBeCloseTo(wide[index] ?? 0));
    });

    it('gives moved panes their places back once a narrow room grows', () => {
        @Component({
            imports: [SplitterModule],
            template: `
                <durusu-splitter>
                    <durusu-splitter-pane minSize="180px" />
                    <durusu-splitter-pane />
                    <durusu-splitter-pane />
                </durusu-splitter>
            `
        })
        class Moved {}
        const { grows, setRoom, key } = render(Moved, [], 1000);
        key(0, 'PageUp');
        key(1, 'PageDown');
        const moved = grows();
        setRoom(300);
        expect(grows()[0]).toBeCloseTo(60);
        setRoom(1000);
        grows().forEach((share, index) => expect(share).toBeCloseTo(moved[index] ?? 0));
    });

    it('gives a squeezed pixel pane its width back as the room grows', () => {
        @Component({
            imports: [SplitterModule],
            template: `<durusu-splitter>
                <durusu-splitter-pane size="240px" minSize="180px" maxSize="40%"
                    >a</durusu-splitter-pane
                >
                <durusu-splitter-pane>b</durusu-splitter-pane>
            </durusu-splitter>`
        })
        class Squeezed {}
        const { grows, setRoom } = render(Squeezed, [], 1000);
        expect(grows()).toEqual([24, 76]);
        // 40% is 160px, below the 180px minimum.
        setRoom(400);
        expect(grows()).toEqual([45, 55]);
        setRoom(1000);
        expect(grows()).toEqual([24, 76]);
    });

    it('names each gutter by the pane before it, and says where it stands', () => {
        const { gutters } = render(Mail);
        const [first, second] = gutters();
        expect(first?.getAttribute('role')).toBe('separator');
        expect(first?.getAttribute('aria-label')).toBe('Folders');
        expect(first?.getAttribute('aria-orientation')).toBe('vertical');
        expect(first?.getAttribute('aria-valuenow')).toBe('25');
        expect(first?.getAttribute('aria-valuemin')).toBe('0');
        expect(first?.getAttribute('aria-valuemax')).toBe('100');
        expect(first?.getAttribute('tabindex')).toBe('0');
        expect(second?.getAttribute('aria-label')).toBe('Resize panes');
        expect(second?.getAttribute('aria-valuemin')).toBe('20');
        const controlled = document.getElementById(first?.getAttribute('aria-controls') ?? '');
        expect(controlled?.textContent?.trim()).toBe('Inbox');
    });

    it('takes its words from the labels provider', () => {
        const { gutters } = render(Mail, [provideSplitterLabels({ separator: 'Redimensionner' })]);
        expect(gutters()[1]?.getAttribute('aria-label')).toBe('Redimensionner');
    });

    it('moves a gutter by key: an arrow 1%, with Shift or a page key 10%', () => {
        const { key, grows } = render(Mail);
        key(0, 'ArrowRight');
        expect(grows()).toEqual([26, 36.5, 37.5]);
        key(0, 'ArrowLeft');
        key(0, 'ArrowLeft');
        expect(grows()).toEqual([24, 38.5, 37.5]);
        key(0, 'ArrowRight', true);
        expect(grows()).toEqual([34, 28.5, 37.5]);
        key(0, 'ArrowLeft', true);
        expect(grows()[0]).toBe(24);
        key(0, 'PageDown');
        expect(grows()[0]).toBe(34);
        // The List is at its minimum, so the Preview gives way instead.
        key(0, 'End');
        expect(grows()).toEqual([80, 20, 0]);
        key(0, 'Home');
        expect(grows()).toEqual([10, 90, 0]);
    });

    it('turns the arrows round right to left, and uses up and down stacked', () => {
        const rtl = render(Mail);
        rtl.host().setAttribute('dir', 'rtl');
        rtl.key(0, 'ArrowLeft');
        expect(rtl.grows()[0]).toBe(26);
        document.body.replaceChildren();

        const stacked = render(Mail);
        stacked.app.orientation.set('vertical');
        stacked.update();
        expect(stacked.gutters()[0]?.getAttribute('aria-orientation')).toBe('horizontal');
        stacked.key(0, 'ArrowRight');
        expect(stacked.grows()[0]).toBe(25);
        stacked.key(0, 'ArrowDown');
        expect(stacked.grows()[0]).toBe(26);
    });

    it('takes the step and the axis from the config', () => {
        const { key, grows, host } = render(Mail, [
            provideSplitterConfig({ keyboardStep: 5, orientation: 'vertical' })
        ]);
        expect(host().classList).toContain('duc-splitter--vertical');
        key(0, 'ArrowDown');
        expect(grows()[0]).toBe(30);
    });

    it('follows a drag, and says so', () => {
        const { pointer, grows, app } = render(Mail);
        pointer(0, 'pointerdown', 250);
        pointer(0, 'pointermove', 350);
        expect(grows()).toEqual([35, 27.5, 37.5]);
        pointer(0, 'pointerup', 350);
        expect(app.events.map(([kind]) => kind)).toEqual(['start', 'resize', 'end']);
        expect(app.events[2]?.[1]).toEqual({ sizes: [35, 27.5, 37.5], gutter: 0 });
    });

    it('puts a drag back with Escape', () => {
        const { pointer, key, grows, host } = render(Mail);
        pointer(0, 'pointerdown', 250);
        pointer(0, 'pointermove', 400);
        expect(host().classList).toContain('duc-splitter--dragging');
        key(0, 'Escape');
        expect(grows()).toEqual([25, 37.5, 37.5]);
        expect(host().classList).not.toContain('duc-splitter--dragging');
    });

    it('snaps a collapsible pane shut when dragged past halfway below its minimum', () => {
        const { pointer, grows, app, panes } = render(Mail);
        pointer(0, 'pointerdown', 250);
        pointer(0, 'pointermove', 180);
        expect(grows()[0]).toBe(18);
        pointer(0, 'pointermove', 40);
        expect(grows()[0]).toBe(0);
        expect(app.foldersShut()).toBe(true);
        expect(panes()[0]?.hasAttribute('inert')).toBe(true);
        pointer(0, 'pointermove', 80);
        expect(grows()[0]).toBe(10);
        expect(app.foldersShut()).toBe(false);
        pointer(0, 'pointerup', 80);
    });

    it('shuts and opens by Enter and a double click, and reopens where it was', () => {
        const { key, grows, app, gutters, update, panes } = render(Mail);
        key(0, 'Enter');
        expect(grows()).toEqual([0, 62.5, 37.5]);
        expect(app.foldersShut()).toBe(true);
        expect(panes()[0]?.classList).toContain('duc-splitter__pane--hidden');
        expect(panes()[0]?.hasAttribute('inert')).toBe(true);
        gutters()[0]?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
        update();
        expect(grows()).toEqual([25, 37.5, 37.5]);
        expect(app.foldersShut()).toBe(false);
        expect(panes()[0]?.hasAttribute('inert')).toBe(false);
    });

    it('shuts once for Enter held down, however often it repeats', () => {
        const { key, app, gutters, update } = render(Mail);
        key(0, 'Enter');
        for (let repeat = 0; repeat < 3; repeat++) {
            const held = new KeyboardEvent('keydown', {
                key: 'Enter',
                repeat: true,
                bubbles: true,
                cancelable: true
            });
            gutters()[0]?.dispatchEvent(held);
            update();
            expect(held.defaultPrevented).toBe(true);
            expect(app.foldersShut()).toBe(true);
        }
    });

    it('shuts and opens from the outside, two way', () => {
        const { app, update, grows } = render(Mail);
        app.foldersShut.set(true);
        update();
        expect(grows()).toEqual([0, 62.5, 37.5]);
        app.foldersShut.set(false);
        update();
        expect(grows()).toEqual([25, 37.5, 37.5]);
    });

    it('keeps a rail’s content in reach', () => {
        const { app, update, grows, panes } = render(Mail);
        app.rail.set('56px');
        app.foldersShut.set(true);
        update();
        expect(grows()[0]).toBe(5.6);
        expect(panes()[0]?.classList).toContain('duc-splitter__pane--collapsed');
        expect(panes()[0]?.hasAttribute('inert')).toBe(false);
    });

    it('does not shut a pane that is not collapsible', () => {
        const { app, update, grows, key } = render(Mail);
        app.collapsible.set(false);
        app.foldersShut.set(true);
        update();
        expect(grows()[0]).toBe(25);
        key(0, 'Enter');
        expect(grows()[0]).toBe(25);
    });

    it('keeps the rest of the layout when a pane comes and goes', () => {
        const { app, update, grows, key } = render(Mail);
        key(0, 'PageDown');
        expect(grows()).toEqual([35, 27.5, 37.5]);
        app.reading.set(false);
        update();
        expect(grows()).toEqual([56, 44]);
        app.readingSize.set(40);
        app.reading.set(true);
        update();
        expect(grows()).toEqual([33.6, 26.4, 40]);
    });

    it('holds still when disabled', () => {
        const { app, update, gutters, key, grows, pointer, host } = render(Mail);
        app.disabled.set(true);
        update();
        expect(host().classList).toContain('duc-splitter--disabled');
        expect(gutters()[0]?.hasAttribute('tabindex')).toBe(false);
        expect(gutters()[0]?.hasAttribute('aria-valuenow')).toBe(false);
        key(0, 'ArrowRight');
        key(0, 'Enter');
        pointer(0, 'pointerdown', 250);
        pointer(0, 'pointermove', 400);
        expect(grows()).toEqual([25, 37.5, 37.5]);
    });

    it('sets, resets and reads sizes by method', () => {
        const { splitter, update, grows, app } = render(Mail);
        splitter().setSizes([50, 25, 25]);
        update();
        expect(grows()).toEqual([50, 25, 25]);
        splitter().setSizes([1, 2]);
        expect(splitter().sizes()).toEqual([50, 25, 25]);
        splitter().collapse(0);
        update();
        expect(app.foldersShut()).toBe(true);
        splitter().reset();
        update();
        expect(grows()).toEqual([25, 37.5, 37.5]);
        expect(app.foldersShut()).toBe(false);
        splitter().toggle(0);
        update();
        expect(grows()[0]).toBe(0);
        splitter().expand(0);
        update();
        expect(grows()[0]).toBe(25);
    });

    it('keeps its sizes under a key, and comes back to them', () => {
        const first = render(Mail);
        first.app.stateKey.set('mail');
        first.update();
        first.key(0, 'PageDown');
        first.app.foldersShut.set(true);
        first.update();
        // Stored expanded, so a collapsed pane reopens where it was.
        expect(JSON.parse(localStorage.getItem('mail') ?? '[]')).toEqual([35, 27.5, 37.5]);
        first.fixture.destroy();
        document.body.replaceChildren();

        expect(render(Back).grows()).toEqual([35, 27.5, 37.5]);
    });

    it('ignores kept sizes that do not fit', () => {
        localStorage.setItem('mail', '[50, 50]');
        expect(render(Back).grows()).toEqual([25, 37.5, 37.5]);
        document.body.replaceChildren();
        localStorage.setItem('mail', '{not json');
        expect(render(Back).grows()).toEqual([25, 37.5, 37.5]);
    });

    it('takes up the sizes kept under another key, rather than writing over them', () => {
        localStorage.setItem('drafts', '[50,20,30]');
        const { app, update, grows, key } = render(Mail);
        app.stateKey.set('mail');
        update();
        key(0, 'PageDown');
        update();
        app.stateKey.set('drafts');
        update();
        expect(grows()).toEqual([50, 20, 30]);
        expect(localStorage.getItem('drafts')).toBe('[50,20,30]');
        expect(localStorage.getItem('mail')).toBe('[35,27.5,37.5]');
        // With none kept there yet, it carries on from where it is.
        app.stateKey.set('sent');
        update();
        expect(grows()).toEqual([50, 20, 30]);
        expect(localStorage.getItem('sent')).toBe('[50,20,30]');
    });

    it('forgets them on asking', () => {
        const { splitter } = render(Back);
        expect(localStorage.getItem('mail')).not.toBeNull();
        splitter().clearState();
        expect(localStorage.getItem('mail')).toBeNull();
    });

    it('keeps sizes for the session when asked', () => {
        @Component({
            imports: [SplitterModule],
            template: `<durusu-splitter stateKey="tab" stateStorage="session">
                <durusu-splitter-pane size="30">a</durusu-splitter-pane>
                <durusu-splitter-pane>b</durusu-splitter-pane>
            </durusu-splitter>`
        })
        class Session {}
        render(Session);
        expect(sessionStorage.getItem('tab')).toBe('[30,70]');
        expect(localStorage.getItem('tab')).toBeNull();
    });

    it('keeps the panes’ content alive across a drag', () => {
        const { pointer, host } = render(Mail);
        const button = host().querySelector('.inside');
        pointer(0, 'pointerdown', 250);
        pointer(0, 'pointermove', 300);
        pointer(0, 'pointerup', 300);
        expect(host().querySelector('.inside')).toBe(button);
    });
});

// ── Stress ───────────────────────────────────────────────────────────────

/** Seeded random generator, so failures reproduce. */
function seeded(seed: number) {
    let state = seed;
    const next = () => (state = (state * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
    return {
        next,
        int: (below: number) => Math.floor(next() * below),
        pick: <T>(items: readonly T[]) => items[Math.floor(next() * items.length)] as T
    };
}

const total = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0);

/** Asserts that a layout is finite, filled where possible and within bounds. */
function expectSound(state: LayoutState, bounds: readonly PaneBounds[], context: string) {
    const where = `${context}: ${JSON.stringify(state)} ${JSON.stringify(bounds)}`;
    expect(state.sizes.every(Number.isFinite), where).toBe(true);
    expect(state.collapsed.length === 0 || state.collapsed.some(shut => !shut), where).toBe(true);
    state.collapsed.forEach((shut, index) => {
        if (!shut) return;
        expect(bounds[index]?.collapsible, where).toBe(true);
        expect(state.sizes[index], where).toBeCloseTo(bounds[index]?.collapsedSize ?? 0, 6);
    });
    const lowest = total(
        state.sizes.map((size, index) =>
            state.collapsed[index] ? size : (bounds[index]?.min ?? 0)
        )
    );
    const highest = total(
        state.sizes.map((size, index) =>
            state.collapsed[index] ? size : (bounds[index]?.max ?? 100)
        )
    );
    if (lowest > 100 + 1e-6 || highest < 100 - 1e-6) return;
    expect(total(state.sizes), where).toBeCloseTo(100, 3);
    state.sizes.forEach((size, index) => {
        if (state.collapsed[index]) return;
        expect(size, where).toBeGreaterThanOrEqual((bounds[index]?.min ?? 0) - 1e-4);
        expect(size, where).toBeLessThanOrEqual((bounds[index]?.max ?? 100) + 1e-4);
    });
}

describe('the layout arithmetic, fuzzed', () => {
    function randomBounds(random: ReturnType<typeof seeded>, count: number): PaneBounds[] {
        return Array.from({ length: count }, () => {
            const min = random.next() < 0.5 ? 0 : random.int(40);
            const max = random.next() < 0.5 ? 100 : Math.max(min, min + random.int(80));
            const collapsible = random.next() < 0.5;
            const collapsedSize =
                collapsible && random.next() < 0.4 ? random.int(Math.min(min, 10) + 1) : 0;
            return { min, max, collapsedSize: Math.min(collapsedSize, max), collapsible };
        });
    }

    for (const seed of [1, 2024, 99991]) {
        it(`holds every rule through random moves, seed ${seed}`, () => {
            const random = seeded(seed);
            for (let run = 0; run < 1500; run++) {
                const count = 1 + random.int(7);
                const bounds = randomBounds(random, count);
                const requested = bounds.map(() => (random.next() < 0.5 ? null : random.int(120)));
                const sizes = initialSizes(requested, bounds);
                let state: LayoutState = {
                    sizes,
                    restore: sizes,
                    collapsed: sizes.map(() => false)
                };
                expectSound(state, bounds, `initial ${JSON.stringify(requested)}`);
                for (let step = 0; step < 12; step++) {
                    const kind = random.pick(['drag', 'key', 'collapse', 'expand'] as const);
                    const index = random.int(count);
                    const before = state;
                    if ((kind === 'drag' || kind === 'key') && count > 1) {
                        const gutter = random.int(count - 1);
                        const delta = (random.next() - 0.5) * 120;
                        const next = resizePair(state, gutter, delta, bounds, kind === 'drag');
                        if (next && Math.abs(total(before.sizes) - 100) < 1e-4) {
                            // Only the pair moves.
                            next.sizes.forEach((size, paneIndex) => {
                                if (paneIndex !== gutter && paneIndex !== gutter + 1) {
                                    expect(size).toBeCloseTo(before.sizes[paneIndex] ?? 0, 9);
                                }
                            });
                        }
                        if (next) state = next;
                    } else if (kind === 'collapse') {
                        state = collapsePane(state, index, bounds);
                    } else if (kind === 'expand') {
                        state = expandPane(state, index, bounds);
                    }
                    expectSound(state, bounds, `${kind} ${index}`);
                }
            }
        });
    }

    it('moves no further back for a longer key move', () => {
        const random = seeded(7);
        for (let run = 0; run < 3000; run++) {
            const bounds = randomBounds(random, 2 + random.int(4));
            const sizes = initialSizes(
                bounds.map(() => null),
                bounds
            );
            const state = { sizes, restore: sizes, collapsed: sizes.map(() => false) };
            const gutter = random.int(bounds.length - 1);
            const delta = (random.next() - 0.5) * 60;
            const at = (next: LayoutState | null) => (next ?? state).sizes[gutter] ?? 0;
            const near = at(resizePair(state, gutter, delta, bounds, false));
            const far = at(resizePair(state, gutter, delta * 2, bounds, false));
            if (delta > 0) expect(far).toBeGreaterThanOrEqual(near - 1e-9);
            else expect(far).toBeLessThanOrEqual(near + 1e-9);
        }
    });

    it('settles a snap against the neighbour’s bound, never under the minimum', () => {
        // The neighbour can only take 42, so the pane stops at its minimum.
        const bounds = [open(), shuttable(25), open(29, 42), shuttable(19)];
        const state = {
            sizes: [23.89, 25, 32.11, 19],
            restore: [23.89, 25, 32.11, 19],
            collapsed: [false, false, false, false]
        };
        const next = resizePair(state, 1, -16.29, bounds, true);
        expect(next?.sizes[1]).toBe(25);
        expect(next?.collapsed[1]).toBe(false);
    });

    it('opens a rail dragged under its collapsed size', () => {
        const bounds = [open(), { min: 0, max: 100, collapsedSize: 5, collapsible: true }];
        const state = { sizes: [95, 5], restore: [70, 30], collapsed: [false, true] };
        const next = resizePair(state, 0, 4, bounds, true);
        expect(next?.sizes).toEqual([99, 1]);
        expect(next?.collapsed).toEqual([false, false]);
    });

    it('refuses to shut a pane whose room nobody can take', () => {
        const bounds = [shuttable(10), open(0, 60)];
        const state = { sizes: [50, 50], restore: [50, 50], collapsed: [false, false] };
        expect(collapsePane(state, 0, bounds)).toBe(state);
        // Stops at its minimum instead of snapping shut.
        expect(resizePair(state, 0, -48, bounds, true)?.sizes).toEqual([40, 60]);
    });

    it('fills a gap the moment it can', () => {
        const bounds = [shuttable(0), open(3, 17)];
        const state = { sizes: [0, 17], restore: [50, 50], collapsed: [true, false] };
        const next = resizePair(state, 0, 27.58, bounds, false);
        expect(total(next?.sizes ?? [])).toBeCloseTo(100, 6);
    });
});

@Component({
    imports: [SplitterModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-splitter #split [orientation]="orientation()">
            @for (pane of panes(); track pane.id) {
                <durusu-splitter-pane
                    [size]="pane.size"
                    [minSize]="pane.min"
                    [maxSize]="pane.max"
                    [collapsible]="pane.collapsible"
                    [collapsedSize]="pane.collapsedSize"
                    [(collapsed)]="pane.shut"
                    ><button class="inside">{{ pane.id }}</button></durusu-splitter-pane
                >
            }
        </durusu-splitter>
    `
})
class Many {
    readonly split = viewChild.required<Splitter>('split');
    readonly orientation = signal<Orientation>('horizontal');
    readonly panes = signal<ManyPane[]>([]);
    /** Sizes read by an effect before the pane inputs are set. */
    readonly seen = signal<readonly number[]>([]);

    constructor() {
        effect(() => this.seen.set(this.split().sizes()));
    }
}

interface ManyPane {
    id: number;
    size: number | string | null;
    min: number | string | null;
    max: number | string | null;
    collapsible: boolean;
    collapsedSize: number | string | null;
    shut: WritableSignal<boolean>;
}

describe('the splitter, under stress', () => {
    let nextId = 0;
    const pane = (overrides: Partial<ManyPane> = {}): ManyPane => ({
        id: nextId++,
        size: null,
        min: null,
        max: null,
        collapsible: false,
        collapsedSize: null,
        shut: signal(false),
        ...overrides
    });

    function many(panes: ManyPane[], room = 1000) {
        const harness = render(Many, [], room);
        harness.app.panes.set(panes);
        harness.update();
        harness.setRoom(room);
        return harness;
    }

    it('draws nothing for no panes, and no gutter for one', () => {
        const none = many([]);
        expect(none.panes().length).toBe(0);
        expect(none.gutters().length).toBe(0);
        expect(none.splitter().sizes()).toEqual([]);
        document.body.replaceChildren();

        const only = many([pane({ collapsible: true })]);
        expect(only.grows()).toEqual([100]);
        expect(only.gutters().length).toBe(0);
        only.splitter().collapse(0);
        only.update();
        expect(only.grows()).toEqual([100]);
        expect(only.app.panes()[0]?.shut()).toBe(false);
    });

    it('reads nonsense sizes as unset and keeps bounds in order', () => {
        const { grows, gutters } = many([
            pane({ size: 'wide', min: '-5' }),
            pane({ size: 150 }),
            pane({ min: 40, max: 10 })
        ]);
        expect(grows().every(Number.isFinite)).toBe(true);
        expect(total(grows())).toBeCloseTo(100, 1);
        // A max below the min is raised to it.
        expect(gutters()[1]?.getAttribute('aria-valuemax')).toBe('100');
        expect(grows()[2]).toBeGreaterThanOrEqual(40);
    });

    it('warns when the minimums cannot all hold, and stays finite', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const { grows } = many([pane({ min: 60 }), pane({ min: 60 })]);
        expect(grows().every(Number.isFinite)).toBe(true);
        expect(warn.mock.calls.some(([message]) => String(message).includes('120%'))).toBe(true);
        warn.mockRestore();
    });

    it('places a pane by its size though an effect read the layout before the size arrived', () => {
        const harness = many([pane({ size: 30 }), pane()]);
        expect(harness.app.seen()).toEqual([30, 70]);
        harness.app.panes.update(list => [...list, pane({ size: 40 })]);
        harness.update();
        expect(harness.grows()).toEqual([18, 42, 40]);
        expect(harness.app.seen()).toEqual([18, 42, 40]);
    });

    it('keeps each pane’s size with it when panes are reordered', () => {
        const first = pane({ size: 20 });
        const second = pane({ size: 30 });
        const third = pane();
        const { app, update, grows } = many([first, second, third]);
        app.panes.set([third, first, second]);
        update();
        expect(grows()).toEqual([50, 20, 30]);
    });

    it('starts a drag only when it moves: a click and a double click emit nothing', () => {
        const { pointer, app, gutters, update } = render(Mail);
        pointer(0, 'pointerdown', 250);
        pointer(0, 'pointerup', 250);
        gutters()[1]?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
        update();
        expect(app.events).toEqual([]);
        pointer(0, 'pointerdown', 250);
        pointer(0, 'pointermove', 250);
        pointer(0, 'pointerup', 250);
        expect(app.events).toEqual([]);
    });

    it('emits one start and one end around the moves of a drag, and none for a stuck one', () => {
        const { pointer, app } = render(Mail);
        pointer(0, 'pointerdown', 250);
        for (const clientX of [260, 270, 280, 280]) pointer(0, 'pointermove', clientX);
        pointer(0, 'pointerup', 280);
        expect(app.events.map(([kind]) => kind)).toEqual([
            'start',
            'resize',
            'resize',
            'resize',
            'end'
        ]);
        app.events.length = 0;
        // Stuck at the List's minimum, so nothing moves or emits.
        pointer(0, 'pointerdown', 280);
        pointer(0, 'pointermove', 900);
        const pinned = app.events.length;
        pointer(0, 'pointermove', 950);
        expect(app.events.length).toBe(pinned);
        pointer(0, 'pointerup', 950);
    });

    it('drags though the pointer cannot be captured', () => {
        const { gutters, pointer, grows } = render(Mail);
        const gutter = gutters()[0] as HTMLElement & { setPointerCapture: (id: number) => void };
        gutter.setPointerCapture = () => {
            throw new DOMException(
                'No active pointer with the given id is found.',
                'NotFoundError'
            );
        };
        expect(() => pointer(0, 'pointerdown', 250)).not.toThrow();
        pointer(0, 'pointermove', 300);
        pointer(0, 'pointerup', 300);
        expect(grows()[0]).toBe(30);
    });

    it('ignores another pointer, a second button, and a pointer that is not primary', () => {
        const { gutters, update, grows } = render(Mail);
        const gutter = gutters()[0];
        gutter?.dispatchEvent(
            createPointerEvent('pointerdown', 250, 0, { pointerId: 1, button: 2 })
        );
        gutter?.dispatchEvent(createPointerEvent('pointermove', 400, 0, { pointerId: 1 }));
        gutter?.dispatchEvent(
            createPointerEvent('pointerdown', 250, 0, { pointerId: 2, isPrimary: false })
        );
        gutter?.dispatchEvent(createPointerEvent('pointermove', 400, 0, { pointerId: 2 }));
        update();
        expect(grows()).toEqual([25, 37.5, 37.5]);
        gutter?.dispatchEvent(createPointerEvent('pointerdown', 250, 0, { pointerId: 3 }));
        gutter?.dispatchEvent(createPointerEvent('pointermove', 400, 0, { pointerId: 9 }));
        update();
        expect(grows()).toEqual([25, 37.5, 37.5]);
    });

    it('ends a held key’s resize once, as it comes up, or as focus leaves', () => {
        const { key, gutters, app, update } = render(Mail);
        for (let i = 0; i < 5; i++) key(0, 'ArrowRight');
        expect(app.events.filter(([kind]) => kind === 'end').length).toBe(0);
        gutters()[0]?.dispatchEvent(
            new KeyboardEvent('keyup', { key: 'ArrowRight', bubbles: true })
        );
        update();
        expect(app.events.filter(([kind]) => kind === 'end').length).toBe(1);
        key(0, 'ArrowLeft');
        gutters()[0]?.dispatchEvent(new FocusEvent('blur'));
        update();
        expect(app.events.filter(([kind]) => kind === 'end').length).toBe(2);
        // A key on another gutter ends the first gutter's resize.
        key(0, 'ArrowRight');
        key(1, 'ArrowRight');
        expect(
            app.events.filter(([kind]) => kind === 'end').map(([, event]) => event.gutter)
        ).toEqual([0, 0, 0]);
    });

    it('leaves modified keys, and Escape with no drag, to the page', () => {
        const { gutters, grows } = render(Mail);
        for (const init of [
            { key: 'ArrowRight', altKey: true },
            { key: 'ArrowRight', ctrlKey: true },
            { key: 'Home', metaKey: true },
            { key: 'Escape' }
        ]) {
            const event = new KeyboardEvent('keydown', {
                ...init,
                bubbles: true,
                cancelable: true
            });
            gutters()[0]?.dispatchEvent(event);
            expect(event.defaultPrevented, init.key).toBe(false);
        }
        expect(grows()).toEqual([25, 37.5, 37.5]);
    });

    it('puts a drag back with Escape, and says so', () => {
        const { pointer, key, app, grows } = render(Mail);
        pointer(0, 'pointerdown', 250);
        pointer(0, 'pointermove', 400);
        key(0, 'Escape');
        expect(grows()).toEqual([25, 37.5, 37.5]);
        expect(app.events.map(([kind]) => kind)).toEqual(['start', 'resize', 'resize', 'end']);
        expect(app.events.slice(-1)[0]?.[1].sizes).toEqual([25, 37.5, 37.5]);
        // The later pointerup does nothing.
        pointer(0, 'pointerup', 400);
        expect(app.events.length).toBe(4);
    });

    it('ends a drag where it is when held still mid-drag', () => {
        const { pointer, app, update, grows, host } = render(Mail);
        pointer(0, 'pointerdown', 250);
        pointer(0, 'pointermove', 300);
        app.disabled.set(true);
        update();
        expect(host().classList).not.toContain('duc-splitter--dragging');
        expect(app.events.slice(-1)[0]?.[0]).toBe('end');
        pointer(0, 'pointermove', 500);
        expect(grows()).toEqual([30, 32.5, 37.5]);
    });

    it('ends a drag when its panes change under it', () => {
        const { pointer, app, update, grows, splitter } = render(Mail);
        pointer(0, 'pointerdown', 250);
        pointer(0, 'pointermove', 300);
        app.reading.set(false);
        update();
        pointer(0, 'pointermove', 500);
        expect(grows().length).toBe(2);
        expect(splitter().sizes().length).toBe(2);
        expect(total(grows())).toBeCloseTo(100, 6);
        expect(app.events.slice(-1)[0]?.[0]).toBe('end');
    });

    it('survives being destroyed mid-drag and mid-ease', () => {
        const { pointer, fixture, key } = render(Mail);
        key(0, 'Enter');
        pointer(1, 'pointerdown', 600);
        pointer(1, 'pointermove', 650);
        expect(() => fixture.destroy()).not.toThrow();
    });

    it('moves focus out of a pane shut to nothing, to its gutter', async () => {
        const { host, app, update, gutters, fixture } = render(Mail);
        host().querySelector<HTMLElement>('.inside')?.focus();
        app.foldersShut.set(true);
        update();
        await fixture.whenStable();
        expect(document.activeElement).toBe(gutters()[0]);
    });

    it('keeps focus in a rail', async () => {
        const { host, app, update, fixture } = render(Mail);
        app.rail.set('56px');
        update();
        const inside = host().querySelector<HTMLElement>('.inside');
        inside?.focus();
        app.foldersShut.set(true);
        update();
        await fixture.whenStable();
        expect(document.activeElement).toBe(inside);
    });

    it('eases only a pane shutting or opening', () => {
        const { host, key, app, update, setRoom, panes } = render(Mail);
        const easing = () => host().classList.contains('duc-splitter--easing');
        expect(easing()).toBe(false);
        key(0, 'ArrowRight');
        expect(easing()).toBe(false);
        setRoom(800);
        expect(easing()).toBe(false);
        app.foldersShut.set(true);
        update();
        expect(easing()).toBe(true);
        const end = new Event('transitionend', { bubbles: true }) as TransitionEvent;
        Object.defineProperty(end, 'propertyName', { value: 'flex-grow' });
        panes()[1]?.dispatchEvent(end);
        update();
        expect(easing()).toBe(false);
    });

    it('does not ease a pane snapped shut by a drag', () => {
        const { pointer, host } = render(Mail);
        pointer(0, 'pointerdown', 250);
        pointer(0, 'pointermove', 40);
        expect(host().classList).not.toContain('duc-splitter--easing');
        pointer(0, 'pointerup', 40);
    });

    it('opens the pane left when every open one is gone, and says so', () => {
        const shut = signal(true);
        const { app, update, grows } = many([pane({ collapsible: true, shut }), pane()]);
        expect(grows()).toEqual([0, 100]);
        app.panes.update(list => list.slice(0, 1));
        update();
        expect(grows()).toEqual([100]);
        expect(shut()).toBe(false);
    });

    it('sets collapsed back when the last open pane is told to shut', () => {
        const first = signal(true);
        const second = signal(false);
        const { update, grows } = many([
            pane({ collapsible: true, shut: first }),
            pane({ collapsible: true, shut: second })
        ]);
        second.set(true);
        update();
        expect(grows()).toEqual([0, 100]);
        expect(second()).toBe(false);
    });

    it('refuses to shut a pane whose room the others cannot take, by any way', () => {
        const shut = signal(false);
        const { app, splitter, update, grows, key } = many([
            pane({ collapsible: true, min: 10, shut }),
            pane({ max: 60 })
        ]);
        splitter().collapse(0);
        update();
        expect(shut()).toBe(false);
        key(0, 'Enter');
        expect(grows()).toEqual([50, 50]);
        shut.set(true);
        update();
        expect(grows()).toEqual([50, 50]);
        expect(shut()).toBe(false);
        void app;
    });

    it('keeps a rail and pixel bounds while hidden, as in a closed tab', () => {
        const { app, update, grows, setRoom } = render(Mail);
        app.rail.set('56px');
        app.foldersShut.set(true);
        update();
        expect(grows()[0]).toBe(5.6);
        setRoom(0);
        expect(grows()[0]).toBe(5.6);
        setRoom(1000);
        expect(grows()[0]).toBe(5.6);
    });

    it('keeps the sizes when the axis turns', () => {
        const { app, update, grows, key, gutters } = render(Mail);
        key(0, 'PageDown');
        app.orientation.set('vertical');
        update();
        expect(grows()).toEqual([35, 27.5, 37.5]);
        expect(gutters()[0]?.getAttribute('aria-orientation')).toBe('horizontal');
    });

    it('does not swap the arrows of a stack right to left', () => {
        const { app, update, host, key, grows } = render(Mail);
        app.orientation.set('vertical');
        update();
        host().setAttribute('dir', 'rtl');
        key(0, 'ArrowDown');
        expect(grows()[0]).toBe(26);
    });

    it('rejects sizes that are not numbers', () => {
        const { splitter, update, grows } = render(Mail);
        for (const bad of [
            [NaN, 50, 50],
            [Infinity, 0, 0],
            [-10, 60, 50]
        ]) {
            splitter().setSizes(bad);
            update();
            expect(grows()).toEqual([25, 37.5, 37.5]);
        }
    });

    it('carries on when storage refuses', () => {
        const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new Error('QuotaExceededError');
        });
        const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
            throw new Error('SecurityError');
        });
        const { key, grows } = render(Back);
        key(0, 'PageDown');
        expect(grows()).toEqual([35, 27.5, 37.5]);
        setItem.mockRestore();
        getItem.mockRestore();
    });

    it('keeps nested splitters apart', () => {
        @Component({
            imports: [SplitterModule],
            template: `<durusu-splitter class="outer">
                <durusu-splitter-pane size="30">a</durusu-splitter-pane>
                <durusu-splitter-pane>
                    <durusu-splitter class="inner" orientation="vertical">
                        <durusu-splitter-pane>b</durusu-splitter-pane>
                        <durusu-splitter-pane>c</durusu-splitter-pane>
                    </durusu-splitter>
                </durusu-splitter-pane>
            </durusu-splitter>`
        })
        class Nested {}
        const { host, update } = render(Nested);
        const outer = host();
        const inner = outer.querySelector<HTMLElement>('durusu-splitter.inner');
        expect(outer.querySelectorAll(':scope > .duc-splitter__gutter').length).toBe(1);
        expect(inner?.querySelectorAll(':scope > .duc-splitter__gutter').length).toBe(1);
        Object.defineProperty(inner, 'clientHeight', { value: 500, configurable: true });
        inner
            ?.querySelector<HTMLElement>(':scope > .duc-splitter__gutter')
            ?.dispatchEvent(
                new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })
            );
        update();
        const outerGrows = [
            ...outer.querySelectorAll<HTMLElement>(':scope > .duc-splitter__pane')
        ].map(pane => pane.style.flexGrow);
        const innerGrows = [
            ...(inner?.querySelectorAll<HTMLElement>(':scope > .duc-splitter__pane') ?? [])
        ].map(pane => Number(pane.style.flexGrow));
        expect(outerGrows).toEqual(['30', '70']);
        expect(innerGrows[0]).toBeCloseTo(51, 5);
    });

    for (const seed of [3, 41, 1234]) {
        it(`stays sound through random use, seed ${seed}`, () => {
            const random = seeded(seed);
            const pool = () =>
                pane({
                    size: random.next() < 0.5 ? null : random.pick([10, 25, 40, '120px', '30%']),
                    min: random.next() < 0.5 ? null : random.pick([5, 15, '80px']),
                    max: random.next() < 0.6 ? null : random.pick([50, 70, '400px']),
                    collapsible: random.next() < 0.5,
                    collapsedSize: random.next() < 0.7 ? null : random.pick([0, '40px', 4])
                });
            const harness = many([pool(), pool(), pool()]);
            const { app, update, splitter, gutters, grows, key, pointer, setRoom } = harness;
            for (let step = 0; step < 120; step++) {
                const count = app.panes().length;
                const gutter = random.int(Math.max(1, count - 1));
                switch (random.int(9)) {
                    case 0:
                        key(
                            gutter,
                            random.pick([
                                'ArrowLeft',
                                'ArrowRight',
                                'PageUp',
                                'PageDown',
                                'Home',
                                'End'
                            ])
                        );
                        break;
                    case 1:
                        key(gutter, 'Enter');
                        break;
                    case 2: {
                        const from = random.int(1000);
                        pointer(gutter, 'pointerdown', from);
                        pointer(gutter, 'pointermove', from + (random.next() - 0.5) * 800);
                        pointer(gutter, 'pointerup', 0);
                        break;
                    }
                    case 3:
                        if (count < 7) app.panes.update(list => [...list, pool()]);
                        break;
                    case 4:
                        if (count > 1)
                            app.panes.update(list =>
                                list.filter((_, index) => index !== random.int(count))
                            );
                        break;
                    case 5: {
                        const target = app.panes()[random.int(count)];
                        target?.shut.set(!target.shut());
                        break;
                    }
                    case 6:
                        setRoom(300 + random.int(1500));
                        break;
                    case 7:
                        splitter().setSizes(app.panes().map(() => random.int(60)));
                        break;
                    case 8:
                        app.orientation.set(random.next() < 0.5 ? 'vertical' : 'horizontal');
                        break;
                }
                update();
                const sizes = splitter().sizes();
                const context = `seed ${seed} step ${step} ${JSON.stringify(sizes)}`;
                expect(sizes.length, context).toBe(app.panes().length);
                expect(gutters().length, context).toBe(Math.max(0, app.panes().length - 1));
                expect(
                    sizes.every(size => Number.isFinite(size) && size >= -1e-6),
                    context
                ).toBe(true);
                expect(grows().every(Number.isFinite), context).toBe(true);
                gutters().forEach((gutter, index) => {
                    expect(gutter.getAttribute('aria-valuenow'), context).toBe(
                        String(Math.round(sizes[index] ?? 0))
                    );
                });
                // At least one pane stays open.
                const boxes = harness.panes();
                expect(
                    boxes.length === 0 ||
                        boxes.some(box => !box.classList.contains('duc-splitter__pane--collapsed')),
                    context
                ).toBe(true);
                expect(total(sizes), context).toBeLessThanOrEqual(100 + 1e-3);
                // Each pane is within its current bounds.
                const inside = splitter() as unknown as {
                    _layout(): LayoutState;
                    _bounds(): PaneBounds[];
                };
                expectSound(inside._layout(), inside._bounds(), context);
            }
        });
    }
});

describe('the splitter, pushing on, scaled, and from corners', () => {
    it('passes a move on past a neighbour at its minimum, nearest first', () => {
        const bounds = [open(10), open(10), open(10), open(10)];
        const state: LayoutState = {
            sizes: [25, 25, 25, 25],
            restore: [25, 25, 25, 25],
            collapsed: [false, false, false, false]
        };
        expect(near(resizeAcross(state, 0, 30, bounds, true)?.sizes ?? [])).toEqual([
            55, 10, 10, 25
        ]);
        expect(near(resizeAcross(state, 2, -40, bounds, true)?.sizes ?? [])).toEqual([
            15, 10, 10, 65
        ]);
        // Stops at every pane's minimum and the growing pane's maximum.
        expect(near(resizeAcross(state, 0, 90, bounds, true)?.sizes ?? [])).toEqual([
            70, 10, 10, 10
        ]);
        const capped = [open(10, 40), open(10), open(10), open(10)];
        expect(near(resizeAcross(state, 0, 90, capped, true)?.sizes ?? [])).toEqual([
            40, 10, 25, 25
        ]);
    });

    it('pushes on past a shut pane, which stays shut', () => {
        const bounds = [open(10), shuttable(10), open(10)];
        const state: LayoutState = {
            sizes: [40, 0, 60],
            restore: [40, 30, 60],
            collapsed: [false, true, false]
        };
        const next = resizeAcross(state, 0, 30, bounds, true);
        expect(next?.collapsed).toEqual([false, true, false]);
        expect(near(next?.sizes ?? [])).toEqual([70, 0, 30]);
    });

    it('follows the pointer under a scaled ancestor', () => {
        const { host, pointer, grows } = render(Mail);
        Object.defineProperty(host(), 'offsetWidth', { value: 1000, configurable: true });
        host().getBoundingClientRect = () => new DOMRect(0, 0, 500, 500);
        pointer(0, 'pointerdown', 125);
        pointer(0, 'pointermove', 175);
        // 50 screen pixels of a 500px room is 10%.
        expect(grows()[0]).toBe(35);
        pointer(0, 'pointerup', 175);
    });

    it('draws no pill without a handle, from its input or the config', () => {
        const own = render(Handleless);
        expect(own.host().classList).toContain('duc-splitter--handleless');
        expect(own.host().querySelector('.duc-splitter__handle')).toBeNull();
        document.body.replaceChildren();
        const configured = render(Mail, [provideSplitterConfig({ handle: 'none' })]);
        expect(configured.host().querySelector('.duc-splitter__handle')).toBeNull();
        document.body.replaceChildren();
        const plain = render(Mail);
        expect(plain.host().querySelectorAll('.duc-splitter__handle').length).toBe(2);
        expect(plain.host().classList).not.toContain('duc-splitter--dotted');
    });

    it('draws an ellipsis of dots for a grip, from its input or the config', () => {
        const own = render(Dotted);
        expect(own.host().classList).toContain('duc-splitter--dotted');
        expect(own.host().querySelectorAll('.duc-splitter__handle').length).toBe(1);
        document.body.replaceChildren();
        const configured = render(Mail, [provideSplitterConfig({ handle: 'dots' })]);
        expect(configured.host().classList).toContain('duc-splitter--dotted');
    });

    it('draws the dots only in a gap, and the line alone with its band on a line', () => {
        const { host, gutters, update } = render(Dotted);
        const gutter = required(gutters()[0]);
        const dots = required(gutter.querySelector<HTMLElement>('.duc-splitter__handle'));
        const widths = (across: number) => {
            Object.defineProperty(gutter, 'offsetWidth', { value: across, configurable: true });
            Object.defineProperty(dots, 'offsetWidth', { value: 4, configurable: true });
            resize(gutter);
            update();
        };
        widths(1);
        expect(host().classList).not.toContain('duc-splitter--gapped');
        expect(host().classList).toContain('duc-splitter--handleless');
        widths(12);
        expect(host().classList).toContain('duc-splitter--gapped');
        expect(host().classList).not.toContain('duc-splitter--handleless');
        widths(3);
        expect(host().classList).not.toContain('duc-splitter--gapped');
        // Keeps the previous value while not laid out.
        widths(12);
        widths(0);
        expect(host().classList).toContain('duc-splitter--gapped');
        const css = compile(here('./splitter.scss'), options).css;
        expect(css).toMatch(
            /\.duc-splitter--dotted:not\(\.duc-splitter--gapped\) > \.duc-splitter__gutter > \.duc-splitter__handle \{\s*visibility: hidden/
        );
    });

    it('paints the dots in the handle colour, three along the line, across when stacked', () => {
        const css = compile(here('./splitter.scss'), options).css;
        const dotted = css.slice(
            css.indexOf('.duc-splitter--dotted > .duc-splitter__gutter > .duc-splitter__handle {')
        );
        expect(dotted.match(/radial-gradient\(circle closest-side, currentColor/g)?.length).toBe(3);
        expect(dotted).toContain('calc(3 * var(--duc-splitter-dot-size');
        expect(css).toContain(
            '.duc-splitter--vertical.duc-splitter--dotted > .duc-splitter__gutter > .duc-splitter__handle'
        );
        // States change the handle's color, which paints both pill and dots.
        expect(css).toMatch(/__handle \{[^}]*color: var\(--duc-splitter-hover-handle-color/);
    });

    it('marks the gutter being dragged, and only while it is', () => {
        const { gutters, pointer } = render(Mail);
        pointer(1, 'pointerdown', 600);
        expect(gutters()[1]?.classList).toContain('duc-splitter__gutter--active');
        expect(gutters()[0]?.classList).not.toContain('duc-splitter__gutter--active');
        pointer(1, 'pointerup', 600);
        expect(gutters()[1]?.classList).not.toContain('duc-splitter__gutter--active');
    });

    describe('where nested gutters meet', () => {
        const frame = () => new Promise<void>(done => requestAnimationFrame(() => done()));
        const rect = (
            element: Element | undefined,
            left: number,
            top: number,
            width: number,
            height: number
        ) => {
            if (element)
                element.getBoundingClientRect = () => new DOMRect(left, top, width, height);
        };

        /** Outer gutter at x 300, 400px tall; inner gutter at y 200, starting at x 301. */
        async function workbench(innerDisabled = false) {
            const view = render(Workbench);
            view.app.innerDisabled.set(innerDisabled);
            view.update();
            const outer = view.host();
            const inner = outer.querySelector<HTMLElement>('durusu-splitter');
            Object.defineProperty(inner, 'clientHeight', { value: 400, configurable: true });
            Object.defineProperty(inner, 'clientWidth', { value: 700, configurable: true });
            resize(required(inner));
            rect(outer, 0, 0, 1000, 400);
            rect(view.gutters()[0], 300, 0, 1, 400);
            rect(inner?.querySelector('.duc-splitter__gutter') ?? undefined, 301, 200, 699, 1);
            view.splitter().setSizes([30, 70]);
            view.update();
            await frame();
            view.update();
            const corner = () => outer.querySelector<HTMLElement>('.duc-splitter__corner');
            const innerSizes = () =>
                Array.from(
                    required(inner).querySelectorAll<HTMLElement>(':scope > .duc-splitter__pane')
                ).map(pane => Math.round(Number(pane.style.flexGrow)));
            return { ...view, inner: required(inner), corner, innerSizes };
        }

        it('draws a corner on the outer gutter where an inner gutter ends on it', async () => {
            const { corner } = await workbench();
            // Center of the inner gutter, along the outer one.
            expect(corner()?.style.top).toBe('200.5px');
            expect(corner()?.getAttribute('aria-hidden')).toBe('true');
        });

        it('draws none for an inner splitter held still', async () => {
            const { corner } = await workbench(true);
            expect(corner()).toBeNull();
        });

        it('moves both gutters from the corner, each on its own axis, and says so', async () => {
            const { corner, grows, innerSizes, update, app } = await workbench();
            const at = (type: string, clientX: number, clientY: number) => {
                corner()?.dispatchEvent(
                    createPointerEvent(type, clientX, clientY, { pointerId: 1, button: 0 })
                );
                update();
            };
            at('pointerdown', 300, 200);
            at('pointermove', 400, 240);
            expect(grows()).toEqual([40, 60]);
            expect(innerSizes()).toEqual([60, 40]);
            at('pointerup', 400, 240);
            expect(app.outer.map(([kind]) => kind)).toEqual(['start', 'resize', 'end']);
            expect(app.inner.map(([kind]) => kind)).toEqual(['start', 'resize', 'end']);
        });

        it('puts both back with Escape', async () => {
            const { corner, grows, innerSizes, update, gutters } = await workbench();
            corner()?.dispatchEvent(createPointerEvent('pointerdown', 300, 200, { pointerId: 1 }));
            corner()?.dispatchEvent(createPointerEvent('pointermove', 400, 240, { pointerId: 1 }));
            update();
            gutters()[0]?.dispatchEvent(
                new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
            );
            update();
            expect(grows()).toEqual([30, 70]);
            expect(innerSizes()).toEqual([50, 50]);
        });

        it('lights the inner gutter while the corner is under the pointer', async () => {
            const { corner, inner, update } = await workbench();
            const innerGutter = inner.querySelector('.duc-splitter__gutter');
            corner()?.dispatchEvent(new PointerEvent('pointerenter'));
            update();
            expect(innerGutter?.classList).toContain('duc-splitter__gutter--hot');
            corner()?.dispatchEvent(new PointerEvent('pointerleave'));
            update();
            expect(innerGutter?.classList).not.toContain('duc-splitter__gutter--hot');
        });

        it('toggles no pane on a double click at the corner', async () => {
            const { corner, grows, update } = await workbench();
            corner()?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
            update();
            expect(grows()).toEqual([30, 70]);
        });

        it('draws none where a padded pane keeps the gutters apart', async () => {
            const { corner, inner, gutters, update } = await workbench();
            rect(inner.querySelector('.duc-splitter__gutter') ?? undefined, 317, 200, 683, 1);
            rect(gutters()[0], 300, 0, 1, 400);
            // Any move re-reads the corners.
            inner.dispatchEvent(new Event('noop'));
            resize(inner);
            update();
            await frame();
            update();
            expect(corner()).toBeNull();
        });
    });

    describe('a pane that scrolls', () => {
        const frame = () => new Promise<void>(done => requestAnimationFrame(() => done()));
        const overflow = (element: HTMLElement, by: number) => {
            Object.defineProperty(element, 'clientHeight', { value: 100, configurable: true });
            Object.defineProperty(element, 'scrollHeight', { value: 100 + by, configurable: true });
        };

        it('takes focus itself, as a named region, when nothing inside takes Tab', async () => {
            const { panes, update } = render(Mail);
            const scroller = required(
                panes()[1]?.querySelector<HTMLElement>('.duc-splitter__pane-content')
            );
            overflow(scroller, 200);
            resize(scroller);
            await frame();
            update();
            expect(scroller.getAttribute('tabindex')).toBe('0');
            // The List has no label, so it's focusable but not a region.
            expect(scroller.getAttribute('role')).toBeNull();
            overflow(scroller, 0);
            resize(scroller);
            await frame();
            update();
            expect(scroller.getAttribute('tabindex')).toBeNull();
        });

        it('leaves the focus to what inside takes Tab', async () => {
            const { panes, update } = render(Mail);
            const scroller = required(
                panes()[0]?.querySelector<HTMLElement>('.duc-splitter__pane-content')
            );
            overflow(scroller, 200);
            resize(scroller);
            await frame();
            update();
            expect(scroller.getAttribute('tabindex')).toBeNull();
        });

        it('names the region for its pane', async () => {
            const { panes, update } = render(Mail);
            const scroller = required(
                panes()[2]?.querySelector<HTMLElement>('.duc-splitter__pane-content')
            );
            overflow(scroller, 50);
            resize(scroller);
            await frame();
            update();
            expect(scroller.getAttribute('role')).toBe('region');
            expect(scroller.getAttribute('aria-label')).toBe('Reading');
        });
    });
});

describe('the splitter, beside scrollbars', () => {
    const frame = () => new Promise<void>(done => requestAnimationFrame(() => done()));
    const rect = (
        element: Element | undefined,
        left: number,
        top: number,
        width: number,
        height: number
    ) => {
        if (element) element.getBoundingClientRect = () => new DOMRect(left, top, width, height);
    };

    /** The List's scroller overflows, with its scrollbar against the second gutter at x 600. */
    async function scrolling(direction: 'ltr' | 'rtl' = 'ltr') {
        const view = render(Mail);
        const scroller = required(
            view.panes()[1]?.querySelector<HTMLElement>('.duc-splitter__pane-content')
        );
        scroller.style.overflowY = 'auto';
        scroller.style.direction = direction;
        Object.defineProperty(scroller, 'clientHeight', { value: 100, configurable: true });
        Object.defineProperty(scroller, 'scrollHeight', { value: 400, configurable: true });
        const gutter = required(view.gutters()[1]);
        rect(gutter, 600, 0, 1, 400);
        rect(scroller, direction === 'ltr' ? 250 : 601, 0, 350, 400);
        const original = document.elementsFromPoint;
        document.elementsFromPoint = (x: number) =>
            direction === 'ltr'
                ? x < 600
                    ? [gutter, scroller]
                    : [gutter]
                : x > 601
                  ? [gutter, scroller]
                  : [gutter];
        const hover = async (x: number) => {
            gutter.dispatchEvent(createPointerEvent('pointermove', x, 100, { pointerId: 1 }));
            await frame();
            view.update();
        };
        return { ...view, gutter, hover, restore: () => (document.elementsFromPoint = original) };
    }

    it('moves the grab band off a scrollbar that meets the line', async () => {
        const { gutter, hover, restore } = await scrolling();
        await hover(595);
        expect(gutter.classList).toContain('duc-splitter__gutter--clear-low');
        expect(gutter.classList).not.toContain('duc-splitter__gutter--clear-high');
        restore();
    });

    it('finds the bar on the left of a right to left scroller', async () => {
        const { gutter, hover, restore } = await scrolling('rtl');
        await hover(605);
        expect(gutter.classList).toContain('duc-splitter__gutter--clear-high');
        expect(gutter.classList).not.toContain('duc-splitter__gutter--clear-low');
        restore();
    });

    it('leaves a press on the scrollbar to it, and drags from the line', async () => {
        const { gutter, host, pointer, restore, grows } = await scrolling();
        gutter.dispatchEvent(
            createPointerEvent('pointerdown', 595, 100, { pointerId: 1, button: 0 })
        );
        expect(host().classList).not.toContain('duc-splitter--dragging');
        pointer(1, 'pointerdown', 600);
        pointer(1, 'pointermove', 650);
        expect(grows()[1]).toBeGreaterThan(36.5);
        pointer(1, 'pointerup', 650);
        restore();
    });

    it('keeps the band for a pane that does not scroll', async () => {
        const { gutter, hover, restore, panes } = await scrolling();
        const scroller = required(
            panes()[1]?.querySelector<HTMLElement>('.duc-splitter__pane-content')
        );
        Object.defineProperty(scroller, 'scrollHeight', { value: 100, configurable: true });
        await hover(595);
        expect(gutter.classList).not.toContain('duc-splitter__gutter--clear-low');
        restore();
    });

    it('draws the cleared bands, one sided and narrowed', () => {
        const css = compile(here('./splitter.scss'), options).css;
        expect(css).toContain('.duc-splitter__gutter--clear-low::after');
        expect(css).toContain('.duc-splitter__gutter--clear-high::after');
        expect(css).toMatch(/clear-low\.duc-splitter__gutter--clear-high::after/);
    });
});

describe('the splitter, as the design system draws it', () => {
    @Component({
        imports: [SplitterModule],
        template: `<durusu-splitter [bordered]="bordered()" [stateKey]="key()">
            <durusu-splitter-pane><p class="a">a</p></durusu-splitter-pane>
            <durusu-splitter-pane>b</durusu-splitter-pane>
        </durusu-splitter>`
    })
    class Framed {
        readonly bordered = signal<boolean | undefined>(undefined);
        readonly key = signal<string | undefined>(undefined);
    }

    it('draws a rounded edge when bordered, by input or by config', () => {
        const plain = render(Framed);
        expect(plain.host().classList).not.toContain('duc-splitter--bordered');
        plain.app.bordered.set(true);
        plain.update();
        expect(plain.host().classList).toContain('duc-splitter--bordered');
        document.body.replaceChildren();

        const configured = render(Framed, [provideSplitterConfig({ bordered: true })]);
        expect(configured.host().classList).toContain('duc-splitter--bordered');
        configured.app.bordered.set(false);
        configured.update();
        expect(configured.host().classList).not.toContain('duc-splitter--bordered');
    });

    it('draws each pane’s content in a padded scroller of its own', () => {
        const { panes } = render(Framed);
        const content = panes()[0]?.firstElementChild;
        expect(content?.classList).toContain('duc-splitter__pane-content');
        expect(content?.querySelector('.a')).not.toBeNull();
    });

    it('takes a flush pane’s content to its edges', () => {
        @Component({
            imports: [SplitterModule],
            template: `<durusu-splitter>
                <durusu-splitter-pane flush>a</durusu-splitter-pane>
                <durusu-splitter-pane>b</durusu-splitter-pane>
            </durusu-splitter>`
        })
        class Flush {}
        const { panes } = render(Flush);
        expect(panes().map(pane => pane.classList.contains('duc-splitter__pane--flush'))).toEqual([
            true,
            false
        ]);
    });

    it('keeps a gutter’s handle inside the edge its collapsed panes leave it at', () => {
        @Component({
            imports: [SplitterModule],
            template: `<durusu-splitter>
                <durusu-splitter-pane collapsible [(collapsed)]="first">a</durusu-splitter-pane>
                <durusu-splitter-pane>b</durusu-splitter-pane>
                <durusu-splitter-pane collapsible [(collapsed)]="last">c</durusu-splitter-pane>
            </durusu-splitter>`
        })
        class Edges {
            readonly first = signal(false);
            readonly last = signal(false);
        }
        const { app, update, gutters } = render(Edges);
        const edges = () =>
            gutters().map(gutter =>
                gutter.classList.contains('duc-splitter__gutter--start')
                    ? 'start'
                    : gutter.classList.contains('duc-splitter__gutter--end')
                      ? 'end'
                      : null
            );
        expect(edges()).toEqual([null, null]);
        app.first.set(true);
        app.last.set(true);
        update();
        expect(edges()).toEqual(['start', 'end']);
    });

    it('keeps nothing under a blank key', () => {
        const { app, update, key } = render(Framed);
        app.key.set('  ');
        update();
        key(0, 'ArrowRight');
        expect(localStorage.length).toBe(0);
    });

    it('falls back to the default steps for a step under 0', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const { key, grows } = render(Framed, [provideSplitterConfig({ keyboardStep: -1 })]);
        key(0, 'ArrowRight');
        expect(grows()).toEqual([51, 49]);
        expect(warn).toHaveBeenCalled();
        warn.mockRestore();
    });
});

// ── Stylesheets ──────────────────────────────────────────────────────────

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the splitter stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        const logger = { warn: (message: string) => warnings.push(message) };
        css = compile(here('./splitter.scss'), { ...options, logger }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('reads every token through its hook', () => {
        for (const token of [
            'gutter-width',
            'hit-area-size',
            'coarse-hit-area-size',
            'handle-width',
            'handle-length',
            'handle-border-radius',
            'pane-padding',
            'border-width',
            'border-radius',
            'gutter-color',
            'handle-color',
            'hover-gutter-color',
            'hover-handle-color',
            'drag-gutter-color',
            'drag-handle-color',
            'border-color',
            'transition-duration',
            'transition-easing',
            'collapse-duration',
            'collapse-easing'
        ]) {
            expect(css).toContain(`var(--duc-splitter-${token}`);
        }
    });

    it('turns the gutter and its pill primary under the pointer, and rings the pill', () => {
        const rule = (selector: string) =>
            css.slice(css.indexOf(`${selector} {`), css.indexOf('}', css.indexOf(`${selector} {`)));
        expect(rule('.duc-splitter__gutter::before')).toContain(
            'background-color: var(--duc-splitter-hover-gutter-color'
        );
        expect(css).toMatch(
            /\.duc-splitter__gutter:is\(:hover, \.duc-splitter__gutter--hot\)::before/
        );
        expect(rule('.duc-splitter__gutter:focus-visible > .duc-splitter__handle')).toContain(
            'outline: var(--duc-focus-ring-width'
        );
    });

    it('widens the grab area under a coarse pointer, and keeps lines in forced colours', () => {
        expect(css).toMatch(/pointer: coarse/);
        expect(css).toMatch(/forced-colors: active/);
    });
});

describe('splitter overrides', () => {
    const themeOnly = (body: string) =>
        compileString(`@use 'splitter/splitter-theme' as splitter;\n${body}`, options).css;

    it('writes a known token as its hook', () => {
        expect(themeOnly(`.t { @include splitter.overrides((gutter-width: 2px)); }`)).toContain(
            '--duc-splitter-gutter-width: 2px'
        );
    });

    it('fails the build on a token it does not have', () => {
        for (const unknown of ['gutter-size', 'handle-thickness', 'pane-gap', 'active-color']) {
            expect(() =>
                themeOnly(`.t { @include splitter.overrides((${unknown}: red)); }`)
            ).toThrow();
        }
    });

    it('is in the index, as splitter-overrides', () => {
        const themed = compileString(
            `@use 'index' as durusu;\n.t { @include durusu.splitter-overrides((handle-length: 4px)); }`,
            options
        ).css;
        expect(themed).toContain('--duc-splitter-handle-length: 4px');
    });
});
