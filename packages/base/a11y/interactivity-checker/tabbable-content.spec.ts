import { Component, ElementRef, inject, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
    installResizeObserverMock,
    required,
    resize,
    uninstallResizeObserverMock
} from '@durusu/base/testing';
import { observeTabbing, trackScrollerTabStop, trackTabbableContent } from './tabbable-content';

@Component({
    template: `
        <span>Text</span>
        @if (link()) {
            <a href="#">Link</a>
        }
    `
})
class Scroller {
    readonly link = signal(false);
    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    readonly holdsTabbable = trackTabbableContent(() => this._host);
}

/** Waits for mutation records, and the frame they ask for. */
const settle = async () => {
    await new Promise(resolve => setTimeout(resolve));
    await new Promise(resolve => requestAnimationFrame(resolve));
};

describe('trackTabbableContent', () => {
    let fixture: ComponentFixture<Scroller>;
    const holds = () => fixture.componentInstance.holdsTabbable();
    const host = () => fixture.nativeElement as HTMLElement;

    beforeEach(() => {
        fixture = TestBed.createComponent(Scroller);
        document.body.append(host());
        fixture.detectChanges();
    });

    it('follows elements as they come and go', async () => {
        expect(holds()).toBe(false);
        fixture.componentInstance.link.set(true);
        fixture.detectChanges();
        await settle();
        expect(holds()).toBe(true);
        fixture.componentInstance.link.set(false);
        fixture.detectChanges();
        await settle();
        expect(holds()).toBe(false);
    });

    it('follows the attributes that decide tabbing', async () => {
        const button = document.createElement('button');
        host().append(button);
        await settle();
        expect(holds()).toBe(true);
        button.disabled = true;
        await settle();
        expect(holds()).toBe(false);
        button.disabled = false;
        await settle();
        expect(holds()).toBe(true);
        button.tabIndex = -1;
        await settle();
        expect(holds()).toBe(false);
        required(host().querySelector('span')).tabIndex = 0;
        await settle();
        expect(holds()).toBe(true);
    });

    it('does not count the element itself, or anything after it is destroyed', async () => {
        host().tabIndex = 0;
        await settle();
        expect(holds()).toBe(false);
        const { componentInstance } = fixture;
        host().append(document.createElement('button'));
        fixture.destroy();
        await settle();
        expect(componentInstance.holdsTabbable()).toBe(false);
    });
});

@Component({ template: `<p>Text</p>` })
class TabStopScroller {
    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    readonly tabStop = trackScrollerTabStop(() => this._host);
}

describe('trackScrollerTabStop', () => {
    beforeEach(() => installResizeObserverMock());
    afterEach(() => uninstallResizeObserverMock());

    it('is a tab stop only while it overflows and holds nothing Tab reaches', async () => {
        const fixture = TestBed.createComponent(TabStopScroller);
        const host = fixture.nativeElement as HTMLElement;
        const overflow = (height: number) =>
            Object.defineProperty(host, 'scrollHeight', { value: height, configurable: true });
        document.body.append(host);
        fixture.detectChanges();
        const { tabStop } = fixture.componentInstance;
        expect(tabStop()).toBe(false);

        // A child grows, while the scroller keeps its size.
        overflow(500);
        resize(required(host.querySelector('p')));
        await settle();
        expect(tabStop()).toBe(true);

        const link = document.createElement('a');
        host.append(link);
        await settle();
        expect(tabStop()).toBe(true);
        link.href = '#';
        await settle();
        expect(tabStop()).toBe(false);
        link.remove();
        await settle();
        expect(tabStop()).toBe(true);

        overflow(0);
        resize(host);
        await settle();
        expect(tabStop()).toBe(false);
        fixture.destroy();
    });
});

describe('observeTabbing', () => {
    it('calls back for content and for the attributes that decide tabbing, until stopped', async () => {
        const root = document.createElement('div');
        document.body.append(root);
        const callback = vi.fn();
        const stop = observeTabbing(root, callback);
        const calls = async (change: () => void) => {
            callback.mockClear();
            change();
            await settle();
            return callback.mock.calls.length;
        };
        const video = document.createElement('video');
        expect(await calls(() => root.append(video))).toBeGreaterThan(0);
        expect(await calls(() => (video.controls = true))).toBeGreaterThan(0);
        expect(await calls(() => video.setAttribute('inert', ''))).toBeGreaterThan(0);
        expect(await calls(() => video.setAttribute('title', 'A'))).toBe(0);
        stop();
        expect(await calls(() => video.remove())).toBe(0);
        root.remove();
    });
});
