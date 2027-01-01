import {
    afterNextRender,
    booleanAttribute,
    ChangeDetectionStrategy,
    ChangeDetectorRef,
    Component,
    computed,
    contentChildren,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    Injector,
    input,
    isDevMode,
    linkedSignal,
    output,
    PLATFORM_ID,
    Signal,
    signal,
    untracked,
    ViewEncapsulation
} from '@angular/core';
import { isPlatformBrowser, NgTemplateOutlet } from '@angular/common';
import {
    cancelFrame,
    clamp,
    coalescedSignal,
    devWarning,
    drawnScale,
    ManagedTimeout,
    optionalBooleanAttribute,
    optionalStringAttribute,
    requestFrame
} from '@durusu/base/utils';
import { isHeldPress } from '@durusu/base/a11y';
import { SharedResizeObserver } from '@durusu/base/observers';
import { getDirection } from '@durusu/base/bidi';
import { Orientation, classMap, orientationAttribute } from '@durusu/ui/common';
import { injectSplitterConfig, injectSplitterLabels } from './splitter-config';
import {
    collapsePane,
    expandPane,
    initialSizes,
    LayoutState,
    normalize,
    normalizePreferring,
    PaneBounds,
    resizeAcross
} from './splitter-layout';
import { impossibleMinimumsWarning, sizeCountWarning } from './splitter-errors';
import { SplitterPane } from './splitter-pane';
import { SplitterPaneScroller } from './splitter-pane-scroller';
import {
    ParsedSplitterSize,
    SplitterHandle,
    SplitterResize,
    SplitterStorage
} from './splitter-types';

/** Layout state for a specific set of panes. */
interface Layout extends LayoutState {
    /** The sizes as last placed or moved, before the bounds of a narrow room squeezed them. */
    readonly placed: LayoutState;
    readonly panes: readonly SplitterPane[];
    /** Whether every pixel size could be resolved when the layout was made. */
    readonly measured: boolean;
    /** Room the layout was made for, or 0 when no pane is sized in pixels. */
    readonly room: number;
    /** Intended width of each pixel-sized pane, or `null` for the others. */
    readonly pixels: readonly (number | null)[];
    /** Size each pane requested, in percent, when it was placed. */
    readonly requested: readonly (number | null)[];
    /** Whether each pane has been placed but not moved since. */
    readonly fresh: readonly boolean[];
}

/** Inputs from which the layout is derived. */
interface LayoutSource {
    readonly panes: readonly SplitterPane[];
    readonly bounds: readonly PaneBounds[];
    /** Each pane's `collapsed` value, where it is `collapsible`. */
    readonly wantsCollapsed: readonly boolean[];
    readonly measured: boolean;
    readonly room: number;
    readonly requested: readonly (number | null)[];
}

/** A drag in progress. */
interface Drag {
    readonly gutter: number;
    readonly startPosition: number;
    readonly startLayout: Layout;
    readonly isRtl: boolean;
    /** Room at the start of the drag, in screen pixels. */
    readonly room: number;
    readonly pointerId: number;
    readonly element: HTMLElement;
    /** Nested splitters dragged along from a corner. */
    readonly linkedSplitters: readonly Splitter[];
    moved: boolean;
}

/** Physical sides of a gutter that have a scrollbar next to them. */
interface ScrollbarSides {
    readonly low: boolean;
    readonly high: boolean;
}

/** A nested splitter's gutter that ends on one of this splitter's gutters. */
interface CornerLink {
    readonly splitter: Splitter;
    readonly gutter: number;
}

/** Point where nested gutters meet one of this splitter's gutters. */
interface Corner {
    /** Index of this splitter's gutter. */
    readonly gutter: number;
    /** Distance from the gutter's start, in pixels. */
    readonly offset: number;
    readonly links: readonly CornerLink[];
}

/** Lays out panes side by side or stacked, with resizable gutters between them. */
@Component({
    selector: 'durusu-splitter',
    exportAs: 'durusuSplitter',
    templateUrl: './splitter.html',
    styleUrl: './splitter.scss',
    imports: [NgTemplateOutlet, SplitterPaneScroller],
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        '[class]': '_hostClasses()',
        role: 'group',
        '(transitionend)': '_onTransitionEnd($event)'
    }
})
export class Splitter {
    /** Classes applied to the host. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-splitter',
            modifiers: [
                this._vertical() ? 'vertical' : 'horizontal',
                ['disabled', this.disabled()],
                ['bordered', this._bordered()],
                [
                    'handleless',
                    this._handle() === 'none' || (this._handle() === 'dots' && !this._gapped())
                ],
                ['dotted', this._handle() === 'dots'],
                ['gapped', this._gapped()],
                ['dragging', this._dragging()],
                ['moving', this._moving()],
                ['easing', this._easing()]
            ]
        })
    );

    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _injector = inject(Injector);
    private readonly _isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
    private readonly _config = injectSplitterConfig();
    protected readonly _labels = injectSplitterLabels();

    /** Whether the panes are side by side or stacked. Defaults to the config's value. */
    readonly orientation = input<Orientation | undefined, Orientation | null | undefined>(
        undefined,
        { transform: orientationAttribute }
    );

    /** Whether the gutters are locked in place. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /** Whether to draw a rounded border around the panes. Defaults to the config's value. */
    readonly bordered = input<boolean | undefined, boolean | string | null | undefined>(undefined, {
        transform: optionalBooleanAttribute
    });

    /** Grip drawn on each gutter. Defaults to the config's value. */
    readonly handle = input<SplitterHandle | undefined>(undefined);

    /** Key under which the sizes are stored. Sizes aren't stored when unset. */
    readonly stateKey = input<string | undefined, string | null | undefined>(undefined, {
        transform: optionalStringAttribute
    });

    /** Storage in which the sizes are kept. Defaults to the config's value. */
    readonly stateStorage = input<SplitterStorage | undefined>(undefined);

    /** Emits when a drag starts. */
    readonly resizeStart = output<SplitterResize>();

    /** Emits when a drag or a key changes the sizes. */
    readonly resizeMove = output<SplitterResize>();

    /** Emits when a drag, key or toggle has finished changing the sizes. */
    readonly resizeEnd = output<SplitterResize>();

    protected readonly _panes = contentChildren(SplitterPane);

    protected readonly _vertical = computed(
        () => (this.orientation() ?? this._config.orientation) === 'vertical'
    );

    protected readonly _bordered = coalescedSignal(
        [() => this.bordered()],
        () => this._config.bordered
    );

    protected readonly _handle = coalescedSignal([() => this.handle()], () => this._config.handle);

    /** Whether the gutters are wide enough to show the dots. */
    protected readonly _gapped = signal(false);

    /** Room shared by the panes, in pixels. */
    private readonly _room = signal(0);

    /** Whether any pane size or bound is in pixels. */
    private readonly _usesPixels = computed(() =>
        this._panes().some(pane =>
            [pane.size(), pane.minSize(), pane.maxSize(), pane.collapsedSize()].some(
                size => size?.unit === 'px'
            )
        )
    );

    private readonly _bounds = computed<PaneBounds[]>(() =>
        this._panes().map(pane => {
            const min = clamp(this._percent(pane.minSize()) ?? 0, 0, 100);
            const max = Math.max(min, clamp(this._percent(pane.maxSize()) ?? 100, 0, 100));
            return {
                min,
                max,
                collapsedSize: clamp(this._percent(pane.collapsedSize()) ?? 0, 0, max),
                collapsible: pane.collapsible()
            };
        })
    );

    /** Current layout. Rebuilt when the panes change and set directly by drags and keys. */
    protected readonly _layout = linkedSignal<LayoutSource, Layout>({
        source: () => {
            const panes = this._panes();
            return {
                panes,
                bounds: this._bounds(),
                wantsCollapsed: panes.map(pane => pane.collapsible() && pane.collapsed()),
                measured: !this._usesPixels() || this._room() > 0,
                room: this._usesPixels() ? this._room() : 0,
                requested: this._requestedSizes(panes)
            };
        },
        computation: (source, previous) => untracked(() => this._arrange(source, previous?.value))
    });

    protected readonly _dragging = signal(false);
    private _drag: Drag | null = null;

    /** Index of the gutter being dragged. */
    protected readonly _activeGutter = signal<number | null>(null);

    /** Whether a corner is being dragged. */
    protected readonly _moving = signal(false);

    /** Sides of each gutter that the grab area should leave to a scrollbar. */
    protected readonly _clearSides = signal<readonly ScrollbarSides[]>([]);
    private _probeFrame = 0;

    /** Gutter highlighted from a corner on the parent splitter. */
    protected readonly _hotGutter = signal<number | null>(null);

    /** Splitter that this one is nested in. */
    private readonly _parent = inject(Splitter, { optional: true, skipSelf: true });

    /** Splitters nested inside this one. */
    private readonly _children = new Set<Splitter>();

    /** Corners where nested gutters meet this splitter's gutters. */
    protected readonly _corners = signal<readonly Corner[]>([]);

    /** Corners grouped by gutter index. */
    protected readonly _cornersByGutter = computed(() => {
        const cornersByGutter = new Map<number, Corner[]>();
        for (const corner of this._corners()) {
            const corners = cornersByGutter.get(corner.gutter) ?? [];
            corners.push(corner);
            cornersByGutter.set(corner.gutter, corners);
        }
        return cornersByGutter;
    });

    private _cornerFrame = 0;
    private _destroyed = false;

    /** Whether sizes are animating, which only happens on collapse and expand. */
    protected readonly _easing = signal(false);
    private readonly _easingTimer = new ManagedTimeout();

    /** Gutter moved by a key whose `resizeEnd` is waiting for keyup. */
    private _keyboardGutter: number | null = null;

    /** Each pane's share of the room, in percent. */
    readonly sizes: Signal<readonly number[]> = computed(() => this._layout().sizes);

    constructor() {
        // Update in the observer callback, rather than a frame later,
        // so pixel-sized panes don't wobble while the window is resized.
        const changeDetector = inject(ChangeDetectorRef);
        const destroyRef = inject(DestroyRef);
        const resizeObserver = inject(SharedResizeObserver);
        const stopObservingHost = resizeObserver.observe(this._host, () => {
            if (this._destroyed) return;
            if (this._measure() && this._usesPixels()) changeDetector.detectChanges();
            this._cornersMoved();
        });
        destroyRef.onDestroy(() => (this._destroyed = true));
        destroyRef.onDestroy(stopObservingHost);

        const parent = this._parent;
        if (parent && this._isBrowser) {
            parent._children.add(this);
            destroyRef.onDestroy(() => {
                parent._children.delete(this);
                parent._scheduleCorners();
            });
        }

        effect(() => {
            this._layout();
            this._vertical();
            this.disabled();
            untracked(() => this._cornersMoved());
        });

        // Gutter widths can change through tokens without the host resizing, so watch each one.
        let stopObservingGutters: (() => void)[] = [];
        effect(() => {
            this._panes();
            this._vertical();
            this._handle();
            afterNextRender(
                () => {
                    stopObservingGutters.forEach(stop => stop());
                    stopObservingGutters = this._gutterElements().map(gutter =>
                        resizeObserver.observe(gutter, () => {
                            if (!this._destroyed && this._measure()) {
                                changeDetector.detectChanges();
                            }
                        })
                    );
                    this._measure();
                },
                { injector: this._injector }
            );
        });
        destroyRef.onDestroy(() => stopObservingGutters.forEach(stop => stop()));

        afterNextRender(() => this._measure());

        let lastWarning = '';
        effect(() => {
            const minimumTotal = this._bounds().reduce((total, bound) => total + bound.min, 0);
            const warning = minimumTotal > 100.5 ? impossibleMinimumsWarning(minimumTotal) : '';
            if (warning && warning !== lastWarning && isDevMode()) {
                devWarning(warning);
            }
            lastWarning = warning;
        });

        // Animate collapse changes and move focus out of panes that were collapsed to nothing.
        let lastLayout: Layout | null = null;
        effect(() => {
            const layout = this._layout();
            const dragging = this._dragging();
            const previousLayout = lastLayout;
            lastLayout = layout;
            if (!previousLayout || previousLayout.panes !== layout.panes) return;
            const collapseChanged = layout.collapsed.some(
                (collapsed, index) => collapsed !== previousLayout.collapsed[index]
            );
            if (!collapseChanged) return;
            untracked(() => {
                if (!dragging) this._ease();
                afterNextRender(() => this._rescueFocus(), { injector: this._injector });
            });
        });

        // Reset `collapsed` on panes that were asked to collapse but couldn't.
        effect(() => {
            const layout = this._layout();
            untracked(() =>
                layout.panes.forEach((pane, index) => {
                    if (pane.collapsible() && pane.collapsed() && !layout.collapsed[index]) {
                        pane.collapsed.set(false);
                    }
                })
            );
        });

        effect(() => {
            if (this.disabled()) untracked(() => this._finishDrag());
        });

        destroyRef.onDestroy(() => {
            const view = this._host.ownerDocument.defaultView;
            this._easingTimer.cancel();
            cancelFrame(view, this._cornerFrame);
            cancelFrame(view, this._probeFrame);
            // A parent's corner drag may still reference this splitter.
            this._drag = null;
        });

        // Only store settled sizes, never mid-drag. Another key brings its own kept sizes first.
        let lastKey = untracked(() => this.stateKey());
        let started = false;
        effect(() => {
            const key = this.stateKey();
            const layout = this._layout();
            if (!key || this._dragging() || !layout.measured) return;
            const keyChanged = started && key !== lastKey;
            lastKey = key;
            started = true;
            untracked(() => {
                const kept = keyChanged && this._readSizes(layout.panes.length, this._bounds());
                if (kept) this.setSizes(kept);
                else this._saveSizes(layout);
            });
        });
    }

    /** Sets each pane's share, in percent. Collapsed panes keep their size. */
    setSizes(sizes: readonly number[]): void {
        const layout = this._layout();
        if (sizes.length !== layout.panes.length) {
            devWarning(sizeCountWarning(layout.panes.length, sizes.length));
            return;
        }
        if (!sizes.every(size => Number.isFinite(size) && size >= 0)) return;
        const nextSizes = sizes.map((size, index) =>
            layout.collapsed[index] ? (layout.sizes[index] ?? 0) : size
        );
        const settled = {
            ...layout,
            sizes: normalize(nextSizes, this._bounds(), layout.collapsed)
        };
        this._layout.set({
            ...settled,
            placed: settled,
            pixels: this._pixelWidths(settled),
            fresh: settled.panes.map(() => false)
        });
    }

    /** Restores every pane to its initial size and expands it. */
    reset(): void {
        const layout = this._layout();
        const sizes = initialSizes(this._requestedSizes(layout.panes), this._bounds());
        const state: LayoutState = { sizes, restore: sizes, collapsed: sizes.map(() => false) };
        this._layout.set({
            ...layout,
            ...state,
            placed: state,
            pixels: this._requestedPixels(layout.panes),
            fresh: sizes.map(() => true)
        });
        for (const pane of layout.panes) pane.collapsed.set(false);
    }

    /** Collapses a collapsible pane, giving its room to its neighbour. */
    collapse(index: number): void {
        const layout = this._layout();
        const pane = layout.panes[index];
        if (!pane?.collapsible() || layout.collapsed[index]) return;
        if (collapsePane(layout, index, this._bounds()) === layout) return;
        pane.collapsed.set(true);
    }

    /** Expands a collapsed pane to its previous size. */
    expand(index: number): void {
        this._layout().panes[index]?.collapsed.set(false);
    }

    /** Toggles a collapsible pane. */
    toggle(index: number): void {
        const layout = this._layout();
        if (layout.collapsed[index]) this.expand(index);
        else this.collapse(index);
    }

    /** Clears the sizes stored under `stateKey`. */
    clearState(): void {
        const key = this.stateKey();
        const storage = this._storage();
        if (!key || !storage) return;
        try {
            storage.removeItem(key);
        } catch {
            // Storage may be unavailable.
        }
    }

    protected _round(value: number | undefined): number {
        return Math.round(value ?? 0);
    }

    /** Lowest value of a gutter, for `aria-valuemin`. */
    protected _lowest(index: number): number {
        const bound = this._bounds()[index];
        if (!bound) return 0;
        return bound.collapsible ? Math.min(bound.min, bound.collapsedSize) : bound.min;
    }

    /** Highest value of a gutter, for `aria-valuemax`. */
    protected _highest(index: number): number {
        return this._bounds()[index]?.max ?? 100;
    }

    /** Whether a pane is collapsed to nothing. */
    protected _hidden(index: number): boolean {
        const layout = this._layout();
        return layout.collapsed[index] === true && (layout.sizes[index] ?? 0) < 0.01;
    }

    /** Edge of the splitter that a gutter has been pushed to, if any. */
    protected _edge(gutter: number): 'start' | 'end' | null {
        const paneCount = this._layout().panes.length;
        const allHidden = (from: number, to: number) => {
            for (let index = from; index < to; index++) {
                if (!this._hidden(index)) return false;
            }
            return true;
        };
        if (allHidden(0, gutter + 1)) return 'start';
        if (allHidden(gutter + 1, paneCount)) return 'end';
        return null;
    }

    protected _onPointerDown(event: PointerEvent, gutter: number): void {
        if (this.disabled() || this._drag || !event.isPrimary || event.button !== 0) return;
        const element = event.currentTarget as HTMLElement;
        // Let presses on a nearby scrollbar through.
        if (this._isOnScrollbar(event, element, this._probeScrollbars(event, element, gutter))) {
            return;
        }
        this._startDrag(event, gutter, element, []);
        // Focus for keyboard use, but without showing the ring.
        element.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
        event.preventDefault();
    }

    /** Starts dragging this gutter and the nested gutters that meet it at a corner. */
    protected _onCornerDown(event: PointerEvent, corner: Corner): void {
        // Keep the gutter underneath from starting its own drag.
        event.stopPropagation();
        if (this.disabled() || this._drag || !event.isPrimary || event.button !== 0) return;
        const element = event.currentTarget as HTMLElement;
        const links = corner.links.filter(
            link => !link.splitter.disabled() && !link.splitter._drag
        );
        this._startDrag(
            event,
            corner.gutter,
            element,
            links.map(link => link.splitter)
        );
        for (const link of links) link.splitter._startDrag(event, link.gutter, element, []);
        this._moving.set(true);
        for (const link of links) link.splitter._moving.set(true);
        element.parentElement?.focus({ preventScroll: true, focusVisible: false } as FocusOptions);
        event.preventDefault();
    }

    /** Highlights the nested gutters that meet at a corner. */
    protected _onCornerHover(corner: Corner, isHovered: boolean): void {
        for (const link of corner.links) {
            link.splitter._hotGutter.set(isHovered ? link.gutter : null);
        }
    }

    protected _onDoubleClick(event: MouseEvent, gutter: number): void {
        const target = event.target as Element | null;
        if (target?.classList.contains('duc-splitter__corner')) return;
        this._toggleAt(gutter);
    }

    /** Starts dragging a gutter, with `element` capturing the pointer. */
    private _startDrag(
        event: PointerEvent,
        gutter: number,
        element: HTMLElement,
        linkedSplitters: readonly Splitter[]
    ): void {
        try {
            element.setPointerCapture?.(event.pointerId);
        } catch {
            // Synthetic pointers can't be captured.
        }
        this._flushKeyboardResize();
        this._drag = {
            gutter,
            startPosition: this._pointerPosition(event),
            startLayout: this._layout(),
            isRtl: this._isRtl(),
            // Scaled to screen pixels, like the pointer, in case an ancestor is transformed.
            room: this._currentRoom() * drawnScale(this._host, this._vertical()),
            pointerId: event.pointerId,
            element,
            linkedSplitters,
            moved: false
        };
        this._dragging.set(true);
        this._activeGutter.set(gutter);
    }

    /** Moves the grab area off any scrollbar next to the hovered gutter. */
    protected _onGutterHover(event: PointerEvent, gutter: number): void {
        if (this._drag || this._probeFrame || event.pointerType === 'touch') return;
        const element = event.currentTarget as HTMLElement;
        const view = this._host.ownerDocument.defaultView;
        this._probeFrame = requestFrame(view, () => {
            this._probeFrame = 0;
            if (!this._drag) this._probeScrollbars(event, element, gutter);
        });
    }

    protected _onPointerMove(event: PointerEvent): void {
        const drag = this._drag;
        if (!drag || event.pointerId !== drag.pointerId) return;
        for (const splitter of drag.linkedSplitters) {
            if (!splitter._destroyed) splitter._onPointerMove(event);
        }
        // The panes changed mid-drag so the starting layout is stale.
        if (this._layout().panes !== drag.startLayout.panes) {
            this._finishDrag();
            return;
        }
        const distance =
            (this._pointerPosition(event) - drag.startPosition) * (drag.isRtl ? -1 : 1);
        const next = resizeAcross(
            drag.startLayout,
            drag.gutter,
            (distance / drag.room) * 100,
            this._bounds(),
            true
        );
        if (!next || sameSizes(next, this._layout())) return;
        // Only count as a drag once something moves, so clicks don't emit.
        if (!drag.moved) {
            drag.moved = true;
            this.resizeStart.emit(this._resizeEvent(drag.gutter));
        }
        this._applyState(next);
        this.resizeMove.emit(this._resizeEvent(drag.gutter));
    }

    protected _onPointerUp(event: PointerEvent): void {
        const drag = this._drag;
        if (!drag || event.pointerId !== drag.pointerId) return;
        this._finishDrag();
    }

    protected _onKeydown(event: KeyboardEvent, gutter: number): void {
        if (this.disabled()) return;
        if (event.key === 'Escape' && this._drag) {
            this._cancelDrag();
            event.preventDefault();
            return;
        }
        // Leave Alt, Ctrl and Meta shortcuts to the browser.
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key === 'Enter') {
            // Held, the key repeats, which would collapse and restore in turn.
            if (isHeldPress(event) || this._toggleAt(gutter)) event.preventDefault();
            return;
        }

        const layout = this._layout();
        const delta = this._keyboardDelta(event, gutter, layout);
        if (delta == null) return;
        event.preventDefault();
        if (this._keyboardGutter !== null && this._keyboardGutter !== gutter) {
            this._flushKeyboardResize();
        }
        const next = resizeAcross(layout, gutter, delta, this._bounds(), false);
        if (!next || sameSizes(next, layout)) return;
        this._applyState(next);
        this._keyboardGutter = gutter;
        this.resizeMove.emit(this._resizeEvent(gutter));
    }

    /** Emits `resizeEnd` once a held key is released. */
    protected _onKeyup(): void {
        this._flushKeyboardResize();
    }

    protected _onBlur(): void {
        this._flushKeyboardResize();
    }

    protected _onTransitionEnd(event: TransitionEvent): void {
        const target = event.target as Element | null;
        if (event.propertyName !== 'flex-grow' || target?.parentElement !== this._host) return;
        this._stopEasing();
    }

    /** Toggles the pane before a gutter, or the one after it if the former can't collapse. */
    protected _toggleAt(gutter: number): boolean {
        if (this.disabled()) return false;
        const panes = this._layout().panes;
        const index = panes[gutter]?.collapsible()
            ? gutter
            : panes[gutter + 1]?.collapsible()
              ? gutter + 1
              : -1;
        if (index < 0) return false;
        const before = this._layout();
        this.toggle(index);
        if (this._layout().sizes !== before.sizes) this.resizeEnd.emit(this._resizeEvent(gutter));
        return true;
    }

    /** Distance, in percent, that a key moves a gutter. */
    private _keyboardDelta(event: KeyboardEvent, gutter: number, layout: Layout): number | null {
        const vertical = this._vertical();
        const largeStep = this._config.largeKeyboardStep;
        const step = event.shiftKey ? largeStep : this._config.keyboardStep;
        // Arrow that grows the pane before the gutter on screen.
        const growKey = !vertical && this._isRtl() ? 'ArrowLeft' : 'ArrowRight';
        const shrinkKey = growKey === 'ArrowRight' ? 'ArrowLeft' : 'ArrowRight';
        const size = layout.sizes[gutter] ?? 0;
        switch (event.key) {
            case vertical ? 'ArrowDown' : growKey:
                return step;
            case vertical ? 'ArrowUp' : shrinkKey:
                return -step;
            case 'PageDown':
                return largeStep;
            case 'PageUp':
                return -largeStep;
            case 'Home':
                return this._lowest(gutter) - size;
            case 'End':
                return this._highest(gutter) - size;
            default:
                return null;
        }
    }

    /** Applies a state from a drag or key and syncs each pane's `collapsed`. */
    private _applyState(state: LayoutState): void {
        const layout = this._layout();
        const next = { ...layout, ...state };
        this._layout.set({
            ...next,
            placed: state,
            pixels: this._pixelWidths(next),
            fresh: layout.panes.map(() => false)
        });
        layout.panes.forEach((pane, index) => {
            const collapsed = state.collapsed[index] === true;
            if (pane.collapsible() && pane.collapsed() !== collapsed) {
                pane.collapsed.set(collapsed);
            }
        });
    }

    /** Ends the current drag, emitting `resizeEnd` if anything moved. */
    private _finishDrag(): void {
        const drag = this._drag;
        if (!drag) return;
        try {
            drag.element.releasePointerCapture?.(drag.pointerId);
        } catch {
            // Capture may already be released.
        }
        this._drag = null;
        this._dragging.set(false);
        this._activeGutter.set(null);
        this._moving.set(false);
        for (const splitter of drag.linkedSplitters) {
            if (!splitter._destroyed) splitter._finishDrag();
        }
        if (drag.moved) this.resizeEnd.emit(this._resizeEvent(drag.gutter));
    }

    /** Reverts the current drag to where it started. */
    private _cancelDrag(): void {
        const drag = this._drag;
        if (!drag) return;
        for (const splitter of drag.linkedSplitters) {
            if (!splitter._destroyed) splitter._cancelDrag();
        }
        if (drag.moved && this._layout().panes === drag.startLayout.panes) {
            this._applyState(drag.startLayout);
            this.resizeMove.emit(this._resizeEvent(drag.gutter));
        }
        this._finishDrag();
    }

    private _flushKeyboardResize(): void {
        const gutter = this._keyboardGutter;
        if (gutter === null) return;
        this._keyboardGutter = null;
        this.resizeEnd.emit(this._resizeEvent(gutter));
    }

    private _ease(): void {
        this._easing.set(true);
        this._easingTimer.cancel();
        // Fallback for reduced motion, where no `transitionend` fires.
        this._easingTimer.schedule(() => this._stopEasing(), 1000);
    }

    private _stopEasing(): void {
        this._easingTimer.cancel();
        this._easing.set(false);
    }

    /** Moves focus out of a pane collapsed to nothing and onto the gutter next to it. */
    private _rescueFocus(): void {
        const activeElement = this._host.ownerDocument.activeElement;
        if (!activeElement) return;
        const paneElements = Array.from(
            this._host.querySelectorAll<HTMLElement>(':scope > .duc-splitter__pane')
        );
        const index = paneElements.findIndex(
            pane =>
                pane.classList.contains('duc-splitter__pane--hidden') &&
                pane.contains(activeElement)
        );
        if (index < 0) return;
        const gutters = this._gutterElements();
        const gutter = gutters[Math.min(index, gutters.length - 1)];
        gutter?.focus({ preventScroll: true });
    }

    /** Creates the layout for new panes, or carries the previous one over. */
    private _arrange(source: LayoutSource, previous: Layout | undefined): Layout {
        const { panes, bounds, wantsCollapsed, measured } = source;
        // A hidden splitter measures 0, so fall back to the last known room.
        const room = source.room > 0 ? source.room : (previous?.room ?? 0);

        // Panes nobody has moved are placed afresh in a new room, as if opened there.
        const unmoved =
            previous?.panes === panes && room !== previous.room && previous.fresh.every(Boolean);
        if (
            !previous ||
            previous.panes.length === 0 ||
            (!previous.measured && measured) ||
            unmoved
        ) {
            const storedSizes = unmoved ? null : this._readSizes(panes.length, bounds);
            const sizes = storedSizes ?? initialSizes(source.requested, bounds);
            let state: LayoutState = {
                sizes,
                restore: sizes,
                collapsed: sizes.map(() => false)
            };
            const pixels = storedSizes
                ? this._pixelWidths({ panes, room, ...state })
                : this._requestedPixels(panes);
            wantsCollapsed.forEach((wantsCollapse, index) => {
                if (wantsCollapse) state = collapsePane(state, index, bounds);
            });
            const fresh = panes.map(() => !storedSizes);
            const requested = source.requested;
            return { panes, measured, room, pixels, requested, fresh, placed: state, ...state };
        }

        // Existing panes keep their state, new ones get their requested size.
        const equalShare = 100 / Math.max(1, panes.length);
        const requested = source.requested;
        const isNew = panes.map((pane, index) => {
            const previousIndex = previous.panes.indexOf(pane);
            if (previousIndex < 0) return true;
            const previousRequest = previous.requested[previousIndex] ?? null;
            const currentRequest = requested[index] ?? null;
            const requestChanged =
                previousRequest === null
                    ? currentRequest !== null
                    : currentRequest === null || Math.abs(previousRequest - currentRequest) > 1e-9;
            return previous.fresh[previousIndex] === true && requestChanged;
        });
        const panesChanged = isNew.some(Boolean) || panes.length !== previous.panes.length;
        const sizes: number[] = [];
        const restore: number[] = [];
        const collapsed: boolean[] = [];
        const requestedPixels = this._requestedPixels(panes);
        const pixels = panes.map((pane, index) => {
            const previousIndex = previous.panes.indexOf(pane);
            return isNew[index] || previousIndex < 0
                ? (requestedPixels[index] ?? null)
                : (previous.pixels[previousIndex] ?? null);
        });
        panes.forEach((pane, index) => {
            const previousIndex = previous.panes.indexOf(pane);
            const size = isNew[index]
                ? (requested[index] ?? equalShare)
                : (previous.placed.sizes[previousIndex] ?? equalShare);
            sizes.push(size);
            restore.push(isNew[index] ? size : (previous.placed.restore[previousIndex] ?? size));
            collapsed.push(
                isNew[index] || previousIndex < 0
                    ? false
                    : previous.collapsed[previousIndex] === true
            );
        });
        // Pixel-sized panes keep their width when the room changes; the others absorb it.
        const roomChanged = previous.room > 0 && room > 0 && room !== previous.room;
        const pinned = pixels.map((width, index) => roomChanged && !isNew[index] && width != null);
        pinned.forEach((isPinned, index) => {
            const width = pixels[index];
            if (!isPinned || width == null) return;
            const share = (width / room) * 100;
            if (collapsed[index]) restore[index] = share;
            else sizes[index] = share;
        });
        // The collapsed size may be in pixels, so re-resolve it for the new room.
        collapsed.forEach((isCollapsed, index) => {
            if (isCollapsed) sizes[index] = bounds[index]?.collapsedSize ?? 0;
        });
        // When panes or the room change, scale the remaining open panes proportionally.
        if (panesChanged || roomChanged) {
            const scalable = sizes.map(
                (_, index) => !isNew[index] && !collapsed[index] && !pinned[index]
            );
            const fixedTotal = sizes.reduce(
                (total, size, index) => (scalable[index] ? total : total + size),
                0
            );
            const scalableTotal = sizes.reduce(
                (total, size, index) => (scalable[index] ? total + size : total),
                0
            );
            if (scalableTotal > 0) {
                const scale = Math.max(0, 100 - fixedTotal) / scalableTotal;
                sizes.forEach((size, index) => {
                    if (scalable[index]) sizes[index] = size * scale;
                });
            }
        }
        const preferred = isNew.map((paneIsNew, index) => paneIsNew || pinned[index] === true);
        let state: LayoutState = {
            sizes: preferred.some(Boolean)
                ? normalizePreferring(sizes, bounds, collapsed, preferred)
                : normalize(sizes, bounds, collapsed),
            restore,
            collapsed
        };
        const settled = state;
        wantsCollapsed.forEach((wantsCollapse, index) => {
            if (wantsCollapse && !state.collapsed[index]) {
                state = collapsePane(state, index, bounds);
            } else if (!wantsCollapse && state.collapsed[index]) {
                state = expandPane(state, index, bounds);
            }
        });
        // At least one pane has to stay open.
        if (state.collapsed.length > 0 && state.collapsed.every(Boolean)) {
            state = expandPane(state, 0, bounds);
        }
        const placed = state === settled ? { sizes, restore, collapsed } : state;
        return { panes, measured, room, pixels, requested, fresh: isNew, placed, ...state };
    }

    /** Each pane's `size` in pixels, where it is given in pixels. */
    private _requestedPixels(panes: readonly SplitterPane[]): (number | null)[] {
        return panes.map(pane => {
            const size = pane.size();
            return size?.unit === 'px' ? size.value : null;
        });
    }

    /** Current width of each pixel-sized pane. */
    private _pixelWidths(
        layout: LayoutState & { panes: readonly SplitterPane[]; room: number }
    ): (number | null)[] {
        const room = untracked(() => this._room());
        return layout.panes.map((pane, index) => {
            if (pane.size()?.unit !== 'px' || room <= 0) return null;
            const share = layout.collapsed[index] ? layout.restore[index] : layout.sizes[index];
            return ((share ?? 0) * room) / 100;
        });
    }

    /** Each pane's `size` in percent, or `null`. */
    private _requestedSizes(panes: readonly SplitterPane[]): (number | null)[] {
        return panes.map(pane => {
            const size = this._percent(pane.size());
            return size == null ? null : clamp(size, 0, 100);
        });
    }

    /** Converts a size to percent of the room, or `null` if it can't be resolved yet. */
    private _percent(size: ParsedSplitterSize | null): number | null {
        if (!size) return null;
        if (size.unit === '%') return size.value;
        const room = this._room();
        return room > 0 ? (size.value / room) * 100 : null;
    }

    /** Measures the room. Returns whether anything changed. */
    private _measure(): boolean {
        const vertical = this._vertical();
        let room = vertical ? this._host.clientHeight : this._host.clientWidth;
        for (const gutter of this._gutterElements()) {
            room -= vertical ? gutter.offsetHeight : gutter.offsetWidth;
        }
        // Keep the last room while hidden (e.g. in an inactive tab) so pixel sizes hold.
        const previousRoom = untracked(() => this._room());
        if (room > 0 || previousRoom === 0) this._room.set(Math.max(0, room));
        const previousGapped = untracked(() => this._gapped());
        this._gapped.set(this._readGapped(vertical));
        return (
            untracked(() => this._room()) !== previousRoom ||
            untracked(() => this._gapped()) !== previousGapped
        );
    }

    /** Whether the first gutter is at least as wide as its dots. */
    private _readGapped(vertical: boolean): boolean {
        const gutter = this._gutterElements()[0];
        const dots = gutter?.querySelector<HTMLElement>(':scope > .duc-splitter__handle');
        if (!gutter || !dots || untracked(() => this._handle()) !== 'dots') return false;
        const gutterWidth = vertical ? gutter.offsetHeight : gutter.offsetWidth;
        const dotsWidth = vertical ? dots.offsetHeight : dots.offsetWidth;
        // Not laid out, so keep the previous value.
        if (gutterWidth === 0 || dotsWidth === 0) return untracked(() => this._gapped());
        return gutterWidth >= dotsWidth;
    }

    /** Freshly measured room, never 0. */
    private _currentRoom(): number {
        this._measure();
        return Math.max(
            1,
            untracked(() => this._room())
        );
    }

    /** Finds which sides of a gutter have a scrollbar next to them at the pointer. */
    private _probeScrollbars(
        event: PointerEvent,
        element: HTMLElement,
        gutter: number
    ): ScrollbarSides {
        const ownerDocument = this._host.ownerDocument;
        const vertical = this._vertical();
        const lineRect = element.getBoundingClientRect();
        const lineCenter = vertical
            ? lineRect.top + lineRect.height / 2
            : lineRect.left + lineRect.width / 2;
        const grabAreaSize =
            parseFloat(
                ownerDocument.defaultView
                    ?.getComputedStyle(element, '::after')
                    .getPropertyValue(vertical ? 'height' : 'width') ?? ''
            ) || 24;
        const reach = grabAreaSize / 2 + (vertical ? lineRect.height : lineRect.width) / 2;
        const hasScrollbar = (low: boolean): boolean => {
            const pointX = vertical ? event.clientX : low ? lineRect.left - 1 : lineRect.right + 1;
            const pointY = vertical
                ? low
                    ? lineRect.top - 1
                    : lineRect.bottom + 1
                : event.clientY;
            const hits =
                typeof ownerDocument.elementsFromPoint === 'function'
                    ? ownerDocument.elementsFromPoint(pointX, pointY)
                    : [];
            const target = hits.find(hit => !hit.closest('.duc-splitter__gutter'));
            for (
                let current: Element | null = target ?? null;
                current && current !== this._host;
                current = current.parentElement
            ) {
                if (facesLine(current, vertical, lineCenter, reach, low)) return true;
            }
            return false;
        };
        const sides = { low: hasScrollbar(true), high: hasScrollbar(false) };
        const allSides = untracked(() => this._clearSides());
        const previousSides = allSides[gutter];
        if (previousSides?.low !== sides.low || previousSides?.high !== sides.high) {
            const nextSides = [...allSides];
            nextSides[gutter] = sides;
            this._clearSides.set(nextSides);
        }
        return sides;
    }

    /** Whether a press landed on a scrollbar next to the gutter. */
    private _isOnScrollbar(
        event: PointerEvent,
        element: HTMLElement,
        sides: ScrollbarSides
    ): boolean {
        if (sides.low && sides.high) return false;
        const lineRect = element.getBoundingClientRect();
        const position = this._vertical() ? event.clientY : event.clientX;
        const [lowEdge, highEdge] = this._vertical()
            ? [lineRect.top, lineRect.bottom]
            : [lineRect.left, lineRect.right];
        return (sides.low && position < lowEdge) || (sides.high && position > highEdge);
    }

    /** Schedules a corner update here and in the parent. */
    private _cornersMoved(): void {
        this._scheduleCorners();
        this._parent?._scheduleCorners();
    }

    /** Reads the corners on the next frame. */
    private _scheduleCorners(): void {
        if (!this._isBrowser || this._cornerFrame) return;
        this._cornerFrame = requestFrame(this._host.ownerDocument.defaultView, () => {
            this._cornerFrame = 0;
            this._readCorners();
        });
    }

    /** Finds where perpendicular nested gutters end on this splitter's gutters. */
    private _readCorners(): void {
        const corners: Corner[] = [];
        const vertical = this._vertical();
        const children = Array.from(this._children).filter(
            child => child._vertical() !== vertical && !child.disabled()
        );
        if (!this.disabled() && children.length > 0) {
            const scale = drawnScale(this._host, this._vertical());
            this._gutterElements().forEach((element, gutter) => {
                const lineRect = element.getBoundingClientRect();
                if (lineRect.width === 0 && lineRect.height === 0) return;
                const lineCenter = vertical
                    ? lineRect.top + lineRect.height / 2
                    : lineRect.left + lineRect.width / 2;
                const reach = (vertical ? lineRect.height : lineRect.width) / 2 + 2;
                const links: { link: CornerLink; offset: number }[] = [];
                for (const child of children) {
                    child._gutterElements().forEach((childElement, childGutter) => {
                        const childRect = childElement.getBoundingClientRect();
                        if (childRect.width === 0 || childRect.height === 0) return;
                        const [childStart, childEnd] = vertical
                            ? [childRect.top, childRect.bottom]
                            : [childRect.left, childRect.right];
                        const distance = Math.min(
                            Math.abs(childStart - lineCenter),
                            Math.abs(childEnd - lineCenter)
                        );
                        if (distance > reach) return;
                        const childCenter = vertical
                            ? childRect.left + childRect.width / 2
                            : childRect.top + childRect.height / 2;
                        const [lineStart, lineEnd] = vertical
                            ? [lineRect.left, lineRect.right]
                            : [lineRect.top, lineRect.bottom];
                        if (childCenter < lineStart || childCenter > lineEnd) return;
                        links.push({
                            link: { splitter: child, gutter: childGutter },
                            offset: (childCenter - lineStart) / scale
                        });
                    });
                }
                // Gutters from either side that meet at the same point share a corner.
                links.sort((first, second) => first.offset - second.offset);
                for (const { link, offset } of links) {
                    const lastCorner = corners[corners.length - 1];
                    if (
                        lastCorner &&
                        lastCorner.gutter === gutter &&
                        Math.abs(lastCorner.offset - offset) < 2
                    ) {
                        corners[corners.length - 1] = {
                            ...lastCorner,
                            links: [...lastCorner.links, link]
                        };
                    } else {
                        corners.push({
                            gutter,
                            offset: Math.round(offset * 10) / 10,
                            links: [link]
                        });
                    }
                }
            });
        }
        if (
            sameCorners(
                corners,
                untracked(() => this._corners())
            )
        )
            return;
        // A removed corner never fires `pointerleave`, so clear the highlights.
        for (const child of this._children) child._hotGutter.set(null);
        this._corners.set(corners);
    }

    /** This splitter's own gutter elements, in order. */
    private _gutterElements(): HTMLElement[] {
        return Array.from(
            this._host.querySelectorAll<HTMLElement>(':scope > .duc-splitter__gutter')
        );
    }

    private _pointerPosition(event: PointerEvent): number {
        return this._vertical() ? event.clientY : event.clientX;
    }

    private _isRtl(): boolean {
        return !this._vertical() && getDirection(this._host) === 'rtl';
    }

    private _resizeEvent(gutter: number): SplitterResize {
        return { sizes: [...this._layout().sizes], gutter };
    }

    private _storage(): Storage | null {
        if (!this._isBrowser) return null;
        try {
            const storageType = this.stateStorage() ?? this._config.stateStorage;
            return storageType === 'session' ? window.sessionStorage : window.localStorage;
        } catch {
            return null;
        }
    }

    /** Reads the stored sizes, which have every pane expanded. */
    private _readSizes(paneCount: number, bounds: readonly PaneBounds[]): number[] | null {
        const key = this.stateKey();
        const storage = this._storage();
        if (!key || !storage) return null;
        try {
            const stored: unknown = JSON.parse(storage.getItem(key) ?? 'null');
            if (
                !Array.isArray(stored) ||
                stored.length !== paneCount ||
                !stored.every(size => typeof size === 'number' && Number.isFinite(size))
            ) {
                return null;
            }
            return normalize(
                stored as number[],
                bounds,
                stored.map(() => false)
            );
        } catch {
            return null;
        }
    }

    /** Stores the sizes with every pane expanded, so collapsed panes reopen where they were. */
    private _saveSizes(layout: Layout): void {
        const key = this.stateKey();
        const storage = this._storage();
        if (!key || !storage) return;
        const bounds = this._bounds();
        let state: LayoutState = layout;
        layout.collapsed.forEach((collapsed, index) => {
            if (collapsed) state = expandPane(state, index, bounds);
        });
        try {
            storage.setItem(key, JSON.stringify(state.sizes.map(size => Number(size.toFixed(3)))));
        } catch {
            // Storage may be full or unavailable.
        }
    }
}

/** Whether an element scrolls with its scrollbar facing the gutter line, within `reach`. */
function facesLine(
    element: Element,
    vertical: boolean,
    lineCenter: number,
    reach: number,
    low: boolean
): boolean {
    const view = element.ownerDocument.defaultView;
    if (!view) return false;
    const style = view.getComputedStyle(element);
    const overflow = vertical ? style.overflowX : style.overflowY;
    if (overflow !== 'auto' && overflow !== 'scroll' && overflow !== 'overlay') return false;
    const scrolls = vertical
        ? element.scrollWidth > element.clientWidth + 1
        : element.scrollHeight > element.clientHeight + 1;
    if (overflow !== 'scroll' && !scrolls) return false;
    const rect = element.getBoundingClientRect();
    if (vertical) {
        // Horizontal scrollbars are always at the bottom.
        return low && Math.abs(rect.bottom - lineCenter) <= reach;
    }
    const scrollbarOnLeft = style.direction === 'rtl';
    if (low) return !scrollbarOnLeft && Math.abs(rect.right - lineCenter) <= reach;
    return scrollbarOnLeft && Math.abs(rect.left - lineCenter) <= reach;
}

function sameCorners(corners: readonly Corner[], others: readonly Corner[]): boolean {
    return (
        corners.length === others.length &&
        corners.every((corner, index) => {
            const other = others[index];
            return (
                other !== undefined &&
                corner.gutter === other.gutter &&
                Math.abs(corner.offset - other.offset) < 0.05 &&
                corner.links.length === other.links.length &&
                corner.links.every(
                    (link, linkIndex) =>
                        link.splitter === other.links[linkIndex]?.splitter &&
                        link.gutter === other.links[linkIndex]?.gutter
                )
            );
        })
    );
}

function sameSizes(state: LayoutState, other: LayoutState): boolean {
    return (
        state.sizes.length === other.sizes.length &&
        state.sizes.every((size, index) => Math.abs(size - (other.sizes[index] ?? 0)) < 1e-9) &&
        state.collapsed.every((collapsed, index) => collapsed === other.collapsed[index])
    );
}
