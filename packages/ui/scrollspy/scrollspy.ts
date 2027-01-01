import { DOCUMENT } from '@angular/common';
import {
    afterNextRender,
    computed,
    DestroyRef,
    Directive,
    effect,
    ElementRef,
    inject,
    Injector,
    input,
    isDevMode,
    output,
    signal,
    untracked
} from '@angular/core';
import {
    devWarning,
    ManagedTimeout,
    StylesRegistry,
    cssLengthAttribute,
    nonNegativeNumberAttribute,
    optionalBooleanAttribute
} from '@durusu/base/utils';
import { SharedResizeObserver } from '@durusu/base/observers';
import { MotionService } from '@durusu/base/motion';
import { classMap } from '@durusu/ui/common';
import { injectScrollspyConfig } from './scrollspy-config';
import { activationLineWarning, missingSectionsWarning } from './scrollspy-errors';
import { _ScrollspyStylesLoader } from './scrollspy-styles-loader';
import { ScrollspyContainer, ScrollspyScrollOptions } from './scrollspy-types';

/** Registration of a link: its element, and the ID of its section. */
interface SpyItem {
    readonly element: HTMLElement;
    readonly id: () => string;
}

/** An activation line, as a length in a measurable unit. */
interface ActivationLine {
    readonly value: number;
    readonly unit: 'px' | 'rem' | '%';
}

/** Rail and indicator positions on the list, in pixels down its padding box. */
interface Geometry {
    readonly railStart: number;
    readonly railSize: number;
    readonly indicatorStart: number;
    readonly indicatorSize: number;
    /** Whether a current link is shown for the indicator to mark. */
    readonly indicator: boolean;
}

const NO_GEOMETRY: Geometry = {
    railStart: 0,
    railSize: 0,
    indicatorStart: 0,
    indicatorSize: 0,
    indicator: false
};

/** `Node.DOCUMENT_POSITION_FOLLOWING`, without the global, for the server. */
const FOLLOWING = 4;

/** Time in milliseconds without events after which a started scroll counts as done. */
const QUIET = 150;

/** Time in milliseconds to wait for a started scroll to begin. */
const START = 400;

/** Default activation line: 4rem below the top. */
const DEFAULT_LINE: ActivationLine = { value: 4, unit: 'rem' };

/** Selector of the heading focus moves to in a section. */
const HEADING = 'h1, h2, h3, h4, h5, h6, [role="heading"]';

/** Reads an activation line in pixels, `px`, `rem` or `%`. Anything else is unset. */
function parseActivationLine(
    value: number | string | null | undefined
): ActivationLine | undefined {
    if (value == null || value === '') return undefined;
    const length = cssLengthAttribute(value);
    if (length === undefined) return undefined;
    const match = /^(\d*\.?\d+)(px|rem|%)?$/.exec(length);
    if (!match) {
        devWarning(activationLineWarning(value));
        return undefined;
    }
    const unit = (match[2] ?? 'px') as ActivationLine['unit'];
    return { value: Number(match[1]), unit };
}

/** Whether two ID lists match, so an unchanged link set measures nothing again. */
const sameIds = (first: readonly string[], second: readonly string[]) =>
    first.length === second.length && first.every((id, index) => id === second[index]);

/** Whether two geometries match, so an unchanged measurement writes nothing. */
const sameGeometry = (first: Geometry, second: Geometry) =>
    first.railStart === second.railStart &&
    first.railSize === second.railSize &&
    first.indicatorStart === second.indicatorStart &&
    first.indicatorSize === second.indicatorSize &&
    first.indicator === second.indicator;

/** Sorts elements into document order. */
const byDocumentOrder = (first: Element, second: Element) =>
    first.compareDocumentPosition(second) & FOLLOWING ? -1 : 1;

/** Directive that marks which section is being read among its `scrollspyItem` links. */
@Directive({
    selector: '[durusuScrollspy]',
    exportAs: 'durusuScrollspy',
    host: {
        '[class]': '_hostClasses()',
        '[style.--_rail-start]': '_px(_geometry().railStart)',
        '[style.--_rail-size]': '_px(_geometry().railSize)',
        '[style.--_indicator-start]': '_px(_geometry().indicatorStart)',
        '[style.--_indicator-size]': '_px(_geometry().indicatorSize)'
    }
})
export class Scrollspy {
    /** Classes of the host. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-scrollspy',
            modifiers: [
                ['indicator', this._geometry().indicator],
                ['sliding', this._sliding()]
            ]
        })
    );

    private readonly _config = injectScrollspyConfig();
    private readonly _document = inject(DOCUMENT);
    private readonly _injector = inject(Injector);
    private readonly _resizeObserver = inject(SharedResizeObserver);
    private readonly _animation = inject(MotionService);

    /**
     * List element.
     * @docs-private
     */
    readonly _host: HTMLElement = inject(ElementRef).nativeElement;

    /** Scroller of the sections: an element, a `durusu-scroll-area`, or `null` for the page. */
    readonly container = input<ScrollspyContainer>(null);

    /** Distance below `offset` at which a section becomes current. Defaults to the config's. */
    readonly activationLine = input<ActivationLine | undefined, number | string | null | undefined>(
        undefined,
        { transform: parseActivationLine }
    );

    /** Height in pixels of a sticky header over the container's top. Defaults to the config's. */
    readonly offset = input(undefined, { transform: nonNegativeNumberAttribute });

    /** Whether following a link writes `#id` to the address. Defaults to the config's. */
    readonly updateHash = input(undefined, { transform: optionalBooleanAttribute });

    /** Emits the current section's ID when it changes, or `null` above the first section. */
    readonly activeChange = output<string | null>();

    private readonly _active = signal<string | null>(null);

    /** Current section's ID, or `null` above the first section. */
    readonly activeId = this._active.asReadonly();

    private readonly _line = computed(
        () =>
            this.activationLine() ??
            parseActivationLine(this._config.activationLine) ??
            DEFAULT_LINE
    );
    private readonly _offset = computed(() => this.offset() ?? this._config.offset);
    private readonly _updateHash = computed(() => this.updateHash() ?? this._config.updateHash);

    private readonly _items = signal<readonly SpyItem[]>([]);

    /** IDs its links name, once each. */
    private readonly _ids = computed(
        () => [...new Set(this._items().map(item => item.id()))].filter(id => id !== ''),
        { equal: sameIds }
    );

    /** Element that scrolls, or `null` for the page. */
    private readonly _scroller = computed<HTMLElement | null>(() => {
        const container = this.container();
        if (container == null) return null;
        return 'viewport' in container ? container.viewport : container;
    });

    /**
     * Rail and indicator positions.
     * @docs-private
     */
    protected readonly _geometry = signal(NO_GEOMETRY, { equal: sameGeometry });

    /** Whether the indicator slides to its next place, rather than jumping. */
    protected readonly _sliding = signal(false);

    private _frame = 0;
    private readonly _timer = new ManagedTimeout();
    /** Whether the links moved, so the next frame measures them again. */
    private _dirty = false;
    /** Section it was told to go to, current until the reader scrolls on. */
    private _pinned: string | null = null;
    /** Whether a scroll it started is running. */
    private _settling = false;
    private readonly _warned = new Set<string>();

    constructor() {
        inject(StylesRegistry).register(_ScrollspyStylesLoader);
        const view = this._document.defaultView;

        afterNextRender(() => {
            if (!view) return;

            // Container scrolls or resizes move the line; list resizes move the links.
            effect(
                onCleanup => {
                    const scroller = this._scroller();
                    const target: EventTarget = scroller ?? view;
                    const onScroll = () => this._onScroll();
                    const onEnd = () => this._settle();
                    target.addEventListener('scroll', onScroll, { passive: true });
                    target.addEventListener('scrollend', onEnd, { passive: true });
                    const stops = [
                        this._resizeObserver.observe(
                            scroller ?? this._document.documentElement,
                            () => this._schedule()
                        ),
                        this._resizeObserver.observe(this._host, () => this._schedule(true))
                    ];
                    untracked(() => this._schedule(true));
                    onCleanup(() => {
                        target.removeEventListener('scroll', onScroll);
                        target.removeEventListener('scrollend', onEnd);
                        stops.forEach(stop => stop());
                    });
                },
                { injector: this._injector }
            );

            // A link added or removed moves the rail.
            effect(
                () => {
                    this._items();
                    untracked(() => this._schedule(true));
                },
                { injector: this._injector }
            );

            // A section growing, or a link added or removed, moves the rest.
            effect(
                onCleanup => {
                    const ids = this._ids();
                    const sections = untracked(() => this._sections());
                    if (isDevMode()) this._warnMissing(ids, sections);
                    const stops = sections.map(section =>
                        this._resizeObserver.observe(section, () => this._schedule())
                    );
                    untracked(() => this._schedule());
                    onCleanup(() => stops.forEach(stop => stop()));
                },
                { injector: this._injector }
            );
        });

        inject(DestroyRef).onDestroy(() => {
            if (this._frame) view?.cancelAnimationFrame(this._frame);
            this._timer.cancel();
        });
    }

    /** Scrolls a section to the top, below `offset`, and makes it current. False if not found. */
    scrollTo(id: string, options?: ScrollBehavior | ScrollspyScrollOptions): boolean {
        const view = this._document.defaultView;
        const section = this._document.getElementById(id);
        if (!view || !section) return false;

        const { behavior: asked, focus = false } =
            typeof options === 'string' ? { behavior: options } : (options ?? {});
        const behavior = this._animation.scrollBehavior(asked);
        const margin = parseFloat(view.getComputedStyle(section).scrollMarginTop) || 0;
        const above = section.getBoundingClientRect().top - this._offset() - margin;
        const scroller = this._scroller();

        if (scroller) {
            const top = scroller.scrollTop + above - this._top(scroller);
            scrollElement(scroller, Math.max(0, top), behavior);
        } else {
            view.scrollTo({ top: Math.max(0, view.scrollY + above), behavior });
        }

        // Current at once and kept while scrolling, so passed sections don't flash by.
        this._pinned = id;
        this._settling = true;
        this._wait(START);
        this._set(id);

        if (focus) focusHeading(section);
        return true;
    }

    /** Updates the current section now, rather than next frame. */
    refresh(): void {
        this._pinned = null;
        this._dirty = true;
        this._pick();
    }

    /**
     * Registers a link. Returns the function that unregisters it.
     * @docs-private
     */
    _register(item: SpyItem): () => void {
        this._items.update(items => [...items, item]);
        return () => this._items.update(items => items.filter(each => each !== item));
    }

    /**
     * Follows a link: scrolls there, focuses its heading and writes its ID to the address. Returns
     * `false` if the section isn't on the page.
     * @docs-private
     */
    _follow(id: string): boolean {
        if (!this.scrollTo(id, { focus: true })) return false;
        const history = this._document.defaultView?.history;
        if (this._updateHash() && history) {
            try {
                history.replaceState(history.state, '', `#${encodeURIComponent(id)}`);
            } catch {
                // A sandboxed frame may refuse it; the scroll stands.
            }
        }
        return true;
    }

    /**
     * Formats a length in pixels for a style binding.
     * @docs-private
     */
    protected _px(value: number): string {
        return `${String(value)}px`;
    }

    private _onScroll(): void {
        if (this._settling) {
            this._wait(QUIET);
            return;
        }
        this._pinned = null;
        this._schedule();
    }

    /** Ends a started scroll, so the reader's next one moves the line again. */
    private _settle(): void {
        if (!this._settling) return;
        this._settling = false;
        this._timer.cancel();
    }

    /** Waits for `scrollend`, or a quiet moment without it, to end its scroll. */
    private _wait(milliseconds: number): void {
        this._timer.cancel();
        this._timer.schedule(() => this._settle(), milliseconds);
    }

    /** Updates the current section next frame, measuring the links if they moved. */
    private _schedule(remeasure = false): void {
        this._dirty ||= remeasure;
        const view = this._document.defaultView;
        if (!view || this._frame) return;
        this._frame = view.requestAnimationFrame(() => {
            this._frame = 0;
            this._pick();
        });
    }

    /** Updates the current section: the last above the line, or the last at the bottom. */
    private _pick(): void {
        const view = this._document.defaultView;
        if (!view) return;
        if (this._pinned !== null) {
            if (this._dirty) this._measure(false);
            return;
        }

        const sections = this._sections();
        const last = sections.slice(-1)[0];
        let active: string | null = null;

        if (last) {
            const scroller = this._scroller();
            const top = scroller ? this._top(scroller) : 0;
            const height = scroller ? scroller.clientHeight : view.innerHeight;
            const offset = Math.min(this._offset(), height);
            const line = top + offset + this._lineDistance(height - offset);

            for (const section of sections) {
                // A pixel's slack: a section scrolled to lands on the line, give or take.
                if (section.getBoundingClientRect().top <= line + 1) active = section.id;
            }
            // Scrolled to the end, the last section is current once it shows.
            if (this._atEnd(scroller) && last.getBoundingClientRect().top < top + height) {
                active = last.id;
            }
        }

        if (!this._set(active) && this._dirty) this._measure(false);
    }

    /** Distance of the activation line below `offset`, in pixels. */
    private _lineDistance(visible: number): number {
        const { value, unit } = this._line();
        if (unit === '%') return Math.min(1, value / 100) * visible;
        if (unit === 'px') return value;
        const root = this._document.defaultView?.getComputedStyle(this._document.documentElement);
        return value * (parseFloat(root?.fontSize ?? '') || 16);
    }

    /** Sections its links name that are on the page, in document order. */
    private _sections(): HTMLElement[] {
        const found = new Set<HTMLElement>();
        for (const id of this._ids()) {
            const section = this._document.getElementById(id);
            if (section) found.add(section);
        }
        return [...found].sort(byDocumentOrder);
    }

    /** Top of the scroller's content box, on screen. */
    private _top(scroller: HTMLElement): number {
        return scroller.getBoundingClientRect().top + scroller.clientTop;
    }

    private _atEnd(scroller: HTMLElement | null): boolean {
        if (scroller) {
            const { scrollTop, scrollHeight, clientHeight } = scroller;
            return scrollHeight > clientHeight && scrollTop + clientHeight >= scrollHeight - 1;
        }
        const view = this._document.defaultView;
        const root = this._document.scrollingElement ?? this._document.documentElement;
        if (!view) return false;
        return (
            root.scrollHeight > view.innerHeight &&
            view.scrollY + view.innerHeight >= root.scrollHeight - 1
        );
    }

    /** Makes a section current and moves the indicator. Returns whether it changed. */
    private _set(id: string | null): boolean {
        const previous = this._active();
        if (id === previous) return false;
        this._active.set(id);
        this._measure(previous !== null && id !== null);
        this.activeChange.emit(id);
        return true;
    }

    /**
     * Measures the rail across the shown links, and the indicator over the current link.
     * @param slide Whether the indicator slides there.
     */
    private _measure(slide: boolean): void {
        this._dirty = false;
        const host = this._host;
        if (typeof host.getBoundingClientRect !== 'function') return;
        const origin = host.getBoundingClientRect().top + host.clientTop - host.scrollTop;
        const shown = this._items()
            .map(item => ({ item, box: item.element.getBoundingClientRect() }))
            .filter(({ box }) => box.height > 0)
            .sort((first, second) => byDocumentOrder(first.item.element, second.item.element));
        const first = shown[0];
        const last = shown.slice(-1)[0];
        if (!first || !last) {
            this._sliding.set(false);
            this._geometry.set(NO_GEOMETRY);
            return;
        }

        const active = this._active();
        const current =
            active === null ? undefined : shown.find(({ item }) => item.id() === active);
        const previous = this._geometry();
        this._sliding.set(slide && previous.indicator && current !== undefined);
        this._geometry.set({
            railStart: round(first.box.top - origin),
            railSize: round(last.box.bottom - first.box.top),
            indicatorStart: current ? round(current.box.top - origin) : previous.indicatorStart,
            indicatorSize: current ? round(current.box.height) : previous.indicatorSize,
            indicator: current !== undefined
        });
    }

    private _warnMissing(ids: readonly string[], sections: readonly HTMLElement[]): void {
        const present = new Set(sections.map(section => section.id));
        const missing = ids.filter(id => !present.has(id) && !this._warned.has(id));
        if (missing.length === 0) return;
        missing.forEach(id => this._warned.add(id));
        devWarning(missingSectionsWarning(missing));
    }
}

/** Rounds a length to a hundredth of a pixel, so sub-pixel noise writes no styles. */
function round(value: number): number {
    return Math.round(value * 100) / 100;
}

/** Scrolls an element, setting its offset where `scrollTo` is missing. */
function scrollElement(element: HTMLElement, top: number, behavior: ScrollBehavior): void {
    if (typeof element.scrollTo === 'function') {
        element.scrollTo({ top, behavior });
    } else {
        element.scrollTop = top;
    }
}

/** Moves focus to a section's heading, else the section, making it focusable if needed. */
function focusHeading(section: HTMLElement): void {
    const target = section.matches(HEADING)
        ? section
        : (section.querySelector<HTMLElement>(HEADING) ?? section);
    if (!target.hasAttribute('tabindex') && target.tabIndex < 0) {
        target.setAttribute('tabindex', '-1');
    }
    target.focus({ preventScroll: true });
}
