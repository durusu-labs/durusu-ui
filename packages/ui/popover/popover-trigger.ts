import {
    booleanAttribute,
    ComponentRef,
    computed,
    DestroyRef,
    Directive,
    DOCUMENT,
    effect,
    ElementRef,
    inject,
    Injector,
    input,
    model,
    output,
    signal,
    untracked
} from '@angular/core';
import {
    FocusTrap,
    FocusTrapFactory,
    isEscapeDismissal,
    isFocusStranded,
    moveFocus
} from '@durusu/base/a11y';
import { getDirection } from '@durusu/base/bidi';
import {
    ArrowTracker,
    bindOpen,
    CONNECTED_SIDE_POSITIONS,
    ConnectedPanel,
    ConnectedPosition,
    inferConnectedSide,
    isInModelessLayer,
    PanelRef
} from '@durusu/base/overlay';
import { Platform } from '@durusu/base/platform';
import { normalizeClasses } from '@durusu/base/utils';
import { Popover } from './popover';
import { injectPopoverConfig } from './popover-config';
import { CoordinatedPopover, PopoverCoordinator } from './popover-coordinator';
import { PopoverPanel } from './popover-panel';
import { PopoverPosition } from './popover-types';

/** Side across the trigger from each side, which a popover flips to. */
const OPPOSITE_SIDES: Readonly<Record<PopoverPosition, PopoverPosition>> = {
    top: 'bottom',
    bottom: 'top',
    start: 'end',
    end: 'start'
};

/** Returns the positions a popover tries: its side, then the opposite side. */
function popoverPositions(preferred: PopoverPosition): ConnectedPosition[] {
    return [preferred, OPPOSITE_SIDES[preferred]].map(side => ({
        ...CONNECTED_SIDE_POSITIONS[side]
    }));
}

/** Overlay pane every popover panel is a child of. */
const OVERLAY_PANE = '.dub-overlay__panel';

/** Opens a `<durusu-popover>` against its host on click, and owns its placement and focus. */
@Directive({
    selector: '[popoverTriggerFor]',
    exportAs: 'popoverTrigger',
    host: {
        class: 'duc-popover__trigger',
        'aria-haspopup': 'dialog',
        '[attr.aria-expanded]': '_expanded()',
        '[attr.aria-controls]': '_expanded() ? popover().id : null',
        '(click)': '_onClick()'
    }
})
export class PopoverTrigger implements CoordinatedPopover {
    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _injector = inject(Injector);
    private readonly _document = inject(DOCUMENT);
    private readonly _platform = inject(Platform);
    private readonly _focusTrapFactory = inject(FocusTrapFactory);
    private readonly _coordinator = inject(PopoverCoordinator);
    private readonly _config = injectPopoverConfig();

    /** Popover this trigger sits in, when nested. */
    private readonly _parent = inject(Popover, { optional: true });

    /** Popover the trigger opens. */
    readonly popover = input.required<Popover>({ alias: 'popoverTriggerFor' });

    /** Whether the trigger is disabled. An open popover closes. */
    readonly popoverDisabled = input(false, { transform: booleanAttribute });

    /** Whether the popover is open. Two-way. An open it refuses, as while disabled, sets this back to `false`. */
    readonly popoverOpen = model(false);

    /** Emits once the popover has entered. */
    readonly popoverOpened = output<void>();

    /** Emits once the popover has left. A popover closed before it entered emits neither. */
    readonly popoverClosed = output<void>();

    /** Whether the popover is open or opening. False as soon as a close starts. */
    protected readonly _expanded = signal(false);

    /** Whether the popover draws its arrow. Defaults to the config's. */
    private readonly _arrowShown = computed(
        () => this.popover().showArrow() ?? this._config.showArrow
    );

    /** State the open popover reflects. Changes apply while it is open. */
    private readonly _panelState = computed(() => {
        const popover = this.popover();
        return {
            arrow: this._arrowShown(),
            content: popover._template(),
            position: popover.position(),
            // Tracked so a direction change mirrors the inline sides.
            direction: getDirection(this._host),
            ariaLabel: popover.ariaLabel() ?? null,
            ariaLabelledby: popover.ariaLabelledby() ?? popover._titleId(),
            paneClasses: [
                ...normalizeClasses(this._config.panelClass),
                ...normalizeClasses(popover.panelClass())
            ]
        };
    });

    /** Our classes on the pane, replaced on change. */
    private _paneClasses: string[] = [];

    /** Focus trap of a modal popover. */
    private _focusTrap: FocusTrap | null = null;

    /** Whether focus goes back to the trigger once the current close ends. */
    private _restoreFocus = true;

    /** Whether `opened` has fired this cycle, so `closed` answers it. */
    private _announced = false;

    /** Whether the directive is destroyed, after which nothing is emitted. */
    private _destroyed = false;

    /** Keeps the arrow pointed at the trigger's centre. */
    private readonly _arrowTracker = new ArrowTracker(this._document, '--duc-popover-arrow-offset');

    private readonly _panel: ConnectedPanel;

    constructor() {
        const config = this._config;
        this._panel = new ConnectedPanel({
            injector: this._injector,
            // Reduced motion keeps the fade, which the engine shortens.
            panelSelector: '.duc-popover',
            content: { component: () => PopoverPanel, injector: this._injector },
            phaseInput: 'phase',
            buildConfig: () => ({
                positioning: {
                    connectedTo: this._host,
                    positions: popoverPositions(untracked(this._panelState).position),
                    viewportMargin: config.viewportMargin,
                    // Too tall for either side, it shrinks and scrolls beside the trigger.
                    shrinkToFit: true
                },
                scroll: config.scrollBehavior,
                // Closes once the trigger scrolls out of view.
                closeWhenAnchorHidden: config.scrollBehavior === 'reposition',
                backdrop: config.modal ? 'transparent' : 'none',
                backdropClass: config.backdropClass,
                modal: config.modal
            }),
            lightDismiss: {
                backdrop: config.closeOnOutsideClick,
                outsidePointer: config.closeOnOutsideClick && !config.modal,
                // The trigger's own click toggles.
                exclude: () => [this._host],
                onDismiss: () => this.close(false)
            },
            onAttach: ref => this._onAttach(ref as ComponentRef<PopoverPanel> | null),
            onCreate: (panelRef, onStop) => this._wirePanel(panelRef, onStop),
            onEnter: () => this._onEnter(),
            onOpened: () => this._onOpened(),
            onClosed: () => this._onClosed()
        });

        effect(() => {
            const state = this._panelState();
            untracked(() => {
                if (this._panel.isOpen) this._apply(state);
            });
        });

        effect(() => {
            if (this.popoverDisabled()) untracked(() => this.close(false));
        });

        // A nested trigger's content outlives its panel, so it closes with its parent popover.
        effect(() => {
            if (this._expanded() && this._parent && !this._parent.isOpen()) {
                untracked(() => this.close(false));
            }
        });

        inject(DestroyRef).onDestroy(() => {
            // Disposal closes at once, and a destroyed directive emits nothing.
            this._destroyed = true;
            this._focusTrap?.destroy();
            this._arrowTracker.cancel();
            this._coordinator.release(this);
            this._panel.dispose();
            this._release();
        });
        bindOpen({
            open: this.popoverOpen,
            shown: this._expanded,
            show: () => this.open(),
            hide: () => this.close()
        });
    }

    /** Opens the popover, or rewinds a closing one. Another open popover closes. */
    open(): void {
        untracked(() => {
            if (this.popoverDisabled() || !this._platform.isBrowser || this._expanded()) return;
            // Not from a parent on its way out, which would close this one at once.
            if (this._parent && !this._parent.isOpen()) return;
            const popover = this.popover();
            // A popover shows at one trigger at a time.
            const current = untracked(popover._trigger);
            if (current && current !== this) current.close(false);
            popover._trigger.set(this);
            this._coordinator.claim(this);
            this._expanded.set(true);
            this._restoreFocus = true;
            this._panel.open();
        });
    }

    /**
     * Closes the popover.
     * @param restoreFocus Whether focus returns to the trigger. `false` when focus already moved.
     */
    close(restoreFocus = true): void {
        if (!this._expanded()) return;
        this._expanded.set(false);
        this._restoreFocus = restoreFocus && this._config.restoreFocus;
        this._panel.close();
    }

    /** Toggles the popover. */
    toggle(): void {
        if (this._expanded()) this.close();
        else this.open();
    }

    /** Whether the popover is open or opening. */
    isOpen(): boolean {
        return this._expanded();
    }

    /**
     * Whether this trigger is inside the popover `other` has open, at any depth.
     * @docs-private
     */
    _isNestedIn(other: CoordinatedPopover): boolean {
        let parent = this._parent;
        while (parent) {
            const trigger = untracked(parent._trigger);
            if (!trigger) return false;
            if (trigger === other) return true;
            parent = trigger._parent;
        }
        return false;
    }

    protected _onClick(): void {
        if (!this.popoverDisabled()) this.toggle();
    }

    /** Fills the panel as it attaches, so it is measured at its final size. */
    private _onAttach(ref: ComponentRef<PopoverPanel> | null): void {
        if (!ref) return;
        this._apply(this._panelState());
        if (this._config.modal) {
            this._focusTrap = this._focusTrapFactory.create(ref.instance._surface().nativeElement);
        }
    }

    /** Pushes `state` into the open popover and repositions it. */
    private _apply(state: ReturnType<typeof this._panelState>): void {
        const ref = this._panel.componentRef as ComponentRef<PopoverPanel> | null;
        const panelRef = this._panel.panelRef;
        if (!ref || !panelRef) return;

        ref.setInput('content', state.content);
        ref.setInput('id', untracked(this.popover).id);
        ref.setInput('placement', state.position);
        ref.setInput('arrow', state.arrow);
        ref.setInput('ariaLabel', state.ariaLabel);
        ref.setInput('ariaLabelledby', state.ariaLabelledby);
        ref.setInput('modal', this._config.modal);
        // Render now so the placement measures the final size.
        ref.changeDetectorRef.detectChanges();

        const pane = panelRef.panelElement;
        pane.classList.remove(...this._paneClasses);
        pane.classList.add(...state.paneClasses);
        this._paneClasses = state.paneClasses;
        // Inline, because attach clears it and the overlay's unlayered pane rule would win.
        // Only the surface takes the pointer.
        pane.style.pointerEvents = 'none';

        panelRef.updatePositions(popoverPositions(state.position));
        panelRef.reposition();
    }

    /** Wires a new pane: its side, arrow, Escape and Tab out. */
    private _wirePanel(panelRef: PanelRef, onStop: (stop: () => void) => void): void {
        const pane = panelRef.panelElement;

        onStop(
            panelRef.positionChanges.listen(position => {
                const ref = this._panel.componentRef as ComponentRef<PopoverPanel> | null;
                if (!ref) return;
                // Flips stay on one axis, so the applied position names the side. Measuring would
                // misread a popover pushed along an edge.
                const placement = inferConnectedSide(position, this.popover().position());
                ref.setInput('placement', placement);
                // Every move, pushes included, re-aims the arrow.
                if (this._arrowShown()) {
                    this._arrowTracker.update(
                        placement,
                        this._host,
                        pane,
                        ref.instance._surface().nativeElement,
                        ref.instance._arrowElement().nativeElement
                    );
                }
            })
        );

        // Overlay keydowns reach the top-most overlay from anywhere, the trigger included.
        if (this._config.closeOnEscape) {
            onStop(
                panelRef.keydowns.listen(event => {
                    if (!isEscapeDismissal(event) || !this._expanded()) return;
                    event.preventDefault();
                    this.close();
                })
            );
        }

        // Tab out closes a non-modal popover, leaving focus where Tab took it.
        if (!this._config.modal) {
            const onFocusOut = (event: FocusEvent) => {
                const next = event.relatedTarget as Node | null;
                // No next target means a click or blur, which outside click handles.
                if (!next || this._host.contains(next) || holds(pane, next)) return;
                if (!isInModelessLayer(next)) this.close(false);
            };
            pane.addEventListener('focusout', onFocusOut);
            onStop(() => pane.removeEventListener('focusout', onFocusOut));
        }
    }

    /** Moves focus into the popover as its entry starts. */
    private _onEnter(): void {
        if (!this._expanded()) return;
        const ref = this._panel.componentRef as ComponentRef<PopoverPanel> | null;
        // Only from where the open left it; focus that moved on stays.
        const active = this._document.activeElement;
        if (active === this._host || isFocusStranded(this._document, this._panel.panelElement)) {
            ref?.instance.focusInitial(this._config.autoFocus);
        }
    }

    /** Announces the popover once its entry has finished. */
    private _onOpened(): void {
        if (!this._expanded() || this._destroyed) return;
        this._announced = true;
        this.popover().opened.emit();
        this.popoverOpened.emit();
    }

    /** Cleans up once the popover has left, and restores stranded focus. */
    private _onClosed(): void {
        // Focus left in the departing overlay would be stranded.
        const stranded = isFocusStranded(this._document, this._panel.panelElement);

        this._focusTrap?.destroy();
        this._focusTrap = null;
        this._arrowTracker.cancel();
        // Closed from outside, as by a scroll.
        this._expanded.set(false);
        this._coordinator.release(this);
        this._release();
        if (this._destroyed) return;

        const announced = this._announced;
        this._announced = false;
        if (announced) {
            this.popover().closed.emit();
            this.popoverClosed.emit();
        }
        if (this._restoreFocus && stranded) moveFocus(this._host);
        this._restoreFocus = true;
    }

    /** Releases the popover, unless another trigger has taken it. */
    private _release(): void {
        const popover = untracked(this.popover);
        if (untracked(popover._trigger) === this) popover._trigger.set(null);
    }
}

/** Whether `node` is in `pane`, or in a popover opened from inside it, at any depth. */
function holds(pane: HTMLElement, node: Node): boolean {
    if (pane.contains(node)) return true;
    const document = pane.ownerDocument;
    const openTriggers = pane.querySelectorAll('[aria-expanded="true"][aria-controls]');
    for (const trigger of Array.from(openTriggers)) {
        const panel = document.getElementById(trigger.getAttribute('aria-controls') ?? '');
        const childPane = panel?.closest<HTMLElement>(OVERLAY_PANE);
        if (childPane && childPane !== pane && holds(childPane, node)) return true;
    }
    return false;
}
