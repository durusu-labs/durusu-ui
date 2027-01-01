import {
    afterNextRender,
    Directive,
    DOCUMENT,
    effect,
    ElementRef,
    inject,
    input,
    PLATFORM_ID,
    signal,
    untracked
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { clamp, StylesRegistry } from '@durusu/base/utils';
import { _ScrollAnimationStylesLoader } from './scroll-animation-styles-loader';
import { ScrollAnimationContainer } from './scroll-animation-types';
import {
    _axisOf,
    _isRtl,
    _ScrollAxis,
    _scrollerOf,
    _ScrollWatcher,
    _visibleBox
} from './scroll-watcher';

/** Element a progress follows, or `null` for the whole scroll. */
export type ScrollProgressTarget = Element | ElementRef<Element> | null;

/** Directive that tracks scroll progress from `0` to `1`. As an element, it draws a reading bar. */
@Directive({
    selector: 'durusu-scroll-progress, [scrollProgress]',
    exportAs: 'durusuScrollProgress',
    host: {
        class: 'duc-scroll-progress'
    }
})
export class ScrollProgress {
    private readonly _document = inject(DOCUMENT);
    private readonly _watcher = inject(_ScrollWatcher);
    private readonly _browser = isPlatformBrowser(inject(PLATFORM_ID));
    private readonly _host: HTMLElement = inject(ElementRef).nativeElement;

    /** Scroller: an element, a `durusu-scroll-area`, or `null` for the page. */
    readonly container = input<ScrollAnimationContainer>(null);

    /** Element whose reading it follows, from its top at the top to its bottom at the bottom. */
    readonly target = input<ScrollProgressTarget>(null);

    /** Scroll progress, from `0` to `1`. */
    readonly progress = signal(0);

    constructor() {
        inject(StylesRegistry).register(_ScrollAnimationStylesLoader);
        if (this._host.localName === 'durusu-scroll-progress') {
            this._host.classList.add('duc-scroll-progress--bar');
            this._host.setAttribute('aria-hidden', 'true');
        }
        this._write(0);
        if (!this._browser || !this._watcher.supported) return;

        const rendered = signal(false);
        afterNextRender({ read: () => rendered.set(true) });
        effect(onCleanup => {
            if (!rendered()) return;
            const scroller = _scrollerOf(this.container());
            const target = this.target();
            const element = target instanceof ElementRef ? target.nativeElement : target;
            const axis = _axisOf(scroller);
            onCleanup(
                untracked(() =>
                    this._watcher.onScroll(scroller, () => this._measure(scroller, axis, element))
                )
            );
        });
    }

    /** Measures the progress, and writes it where it changed. */
    private _measure(
        scroller: HTMLElement | null,
        axis: _ScrollAxis,
        target: Element | null
    ): void {
        let value: number;
        if (target) {
            const visible = _visibleBox(scroller, this._document);
            const box = target.getBoundingClientRect();
            if (axis === 'block') {
                const room = box.height - visible.height;
                value =
                    room > 0
                        ? (visible.top - box.top) / room
                        : box.bottom <= visible.bottom
                          ? 1
                          : 0;
            } else {
                const rtl = _isRtl(target);
                const room = box.width - visible.width;
                const read = rtl ? box.right - visible.right : visible.left - box.left;
                const done = rtl ? box.left >= visible.left : box.right <= visible.right;
                value = room > 0 ? read / room : done ? 1 : 0;
            }
        } else {
            const element =
                scroller ?? this._document.scrollingElement ?? this._document.documentElement;
            const room =
                axis === 'block'
                    ? element.scrollHeight - element.clientHeight
                    : element.scrollWidth - element.clientWidth;
            // In RTL, a row scrolls to negative positions.
            const position = axis === 'block' ? element.scrollTop : Math.abs(element.scrollLeft);
            value = room > 0 ? position / room : 0;
        }
        // Ten-thousandths: under a pixel per step on long tracks, without waking readers.
        value = Math.round(clamp(value, 0, 1) * 10_000) / 10_000;
        if (value !== this.progress()) this._write(value);
    }

    private _write(value: number): void {
        this.progress.set(value);
        this._host.style.setProperty('--duc-scroll-progress', String(value));
    }
}
