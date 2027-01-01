import {
    afterRenderEffect,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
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
    output,
    TemplateRef,
    untracked,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { AriaDescriber, IdGenerator, isEscapeDismissal, isFocusLeaving } from '@durusu/base/a11y';
import { getDirection } from '@durusu/base/bidi';
import {
    ArrowTracker,
    CONNECTED_SIDE_POSITIONS,
    ConnectedPanel,
    ConnectedPosition,
    OverlayOrigin,
    PanelRef,
    inferConnectedSide
} from '@durusu/base/overlay';
import { Platform } from '@durusu/base/platform';
import {
    devWarning,
    ManagedTimeout,
    normalizeClasses,
    dataContext,
    nonNegativeNumberAttribute,
    optionalBooleanAttribute,
    valueOr
} from '@durusu/base/utils';
import { TransitionPhase } from '@durusu/base/motion';
import { classMap } from '@durusu/ui/common';
import { injectTooltipConfig } from './tooltip-config';
import { TooltipCoordinator } from './tooltip-coordinator';
import { TooltipPosition, TooltipTrigger } from './tooltip-types';

/** Minimum time in milliseconds for the pointer to cross to or from a hoverable tooltip. */
const HOVER_GRACE = 80;

/** Distance in pixels a finger may drift during a long press before it counts as a scroll. */
const TOUCH_SLOP = 10;

/** Time in milliseconds after a touch during which `mouseenter` is emulated. */
const TOUCH_MOUSE_WINDOW = 1000;

/** Time in milliseconds after a long press during which `contextmenu` is suppressed. */
const CONTEXT_MENU_WINDOW = 800;

/** Elements that a `<label>` names. */
const FIELD_ELEMENTS = ['input', 'select', 'textarea'];

/** Host attributes that stop a tooltip from showing. */
const DISABLING_ATTRIBUTES = ['disabled', 'aria-disabled', 'aria-busy'];

/** Opposite side of each side, which a tooltip flips to. */
const OPPOSITE_SIDES: Readonly<Record<TooltipPosition, TooltipPosition>> = {
    top: 'bottom',
    bottom: 'top',
    start: 'end',
    end: 'start'
};

/** Returns the warning for a `tooltipPosition` that names no side. */
export function getInvalidPositionWarning(position: unknown): string {
    return (
        `[durusuTooltip] \`tooltipPosition\` is "${String(position)}". Use \`top\`, \`bottom\`, ` +
        '`start` or `end`. The tooltip is placed at the top.'
    );
}

/** Positions a tooltip tries: its side, then the opposite side. Never the other axis. */
function tooltipPositions(preferred: TooltipPosition): ConnectedPosition[] {
    return [preferred, OPPOSITE_SIDES[preferred]].map(side => ({
        ...CONNECTED_SIDE_POSITIONS[side]
    }));
}

/** Point in viewport coordinates. */
interface Point {
    /** Distance in pixels from the viewport's left edge. */
    x: number;
    /** Distance in pixels from the viewport's top edge. */
    y: number;
}

/**
 * Surface of a tooltip, attached to an overlay by the `Tooltip` directive.
 * @docs-private
 */
@Component({
    selector: 'durusu-tooltip-panel',
    imports: [NgTemplateOutlet],
    templateUrl: './tooltip.html',
    styleUrl: './tooltip.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { 'aria-hidden': 'true' }
})
export class TooltipPanel {
    /** Text or template that the tooltip shows. */
    readonly content = input<string | TemplateRef<unknown>>('');

    /** Context the template is rendered with. */
    readonly context = input<Record<string, unknown>>({});

    /** Id of the tooltip element. */
    readonly id = input('');

    /** Side of the trigger that the tooltip landed on. */
    readonly placement = input<TooltipPosition>('top');

    /** Whether the tooltip draws its arrow. */
    readonly arrow = input(false);

    /** Whether the tooltip takes the pointer while open. */
    readonly hoverable = input(false);

    /** Animation phase of the overlay. */
    readonly phase = input<TransitionPhase>('closed');

    /** Visible box that the arrow is drawn on. */
    readonly _surface = viewChild.required<ElementRef<HTMLElement>>('surface');

    /** Arrow, drawn by the tooltip's tracker. */
    readonly _arrowElement = viewChild.required<ElementRef<SVGSVGElement>>('arrow');

    /** Template content, or `null` for text. */
    protected readonly _template = computed(() => {
        const content = this.content();
        return content instanceof TemplateRef ? content : null;
    });

    /** Classes of the tooltip element. */
    protected readonly _classes = computed(() => {
        const phase = this.phase();
        return classMap({
            block: 'duc-tooltip',
            modifiers: [
                this.placement(),
                ['arrow', this.arrow()],
                ['hoverable', this.hoverable()],
                // Open from `opening`, so the entry can run.
                ['open', phase === 'opening' || phase === 'open'],
                // Only fades on its way out.
                ['leaving', phase === 'closing']
            ]
        });
    });
}

/** Short text label that describes its host, shown on hover, focus or long press. */
@Directive({
    selector: '[durusuTooltip]',
    exportAs: 'durusuTooltip',
    host: {
        class: 'duc-tooltip__trigger',
        '(mouseenter)': '_onMouseEnter()',
        '(mouseleave)': '_onMouseLeave()',
        '(click)': '_onClick()',
        '(touchstart)': '_onTouchStart($event)',
        '(touchend)': '_onTouchEnd()',
        '(touchcancel)': '_onTouchEnd()'
    }
})
export class Tooltip {
    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _injector = inject(Injector);
    private readonly _document = inject(DOCUMENT);
    private readonly _destroyRef = inject(DestroyRef);
    private readonly _platform = inject(Platform);
    private readonly _ariaDescriber = inject(AriaDescriber);
    private readonly _coordinator = inject(TooltipCoordinator);
    private readonly _config = injectTooltipConfig();

    /** Text or template that the tooltip shows. Blank text never shows. */
    readonly content = input.required<string | TemplateRef<unknown>>({ alias: 'durusuTooltip' });

    /** Text read by assistive technology for template content. */
    readonly tooltipAriaLabel = input<string | undefined>(undefined);

    /** Context of template content. */
    readonly tooltipData = input<unknown>(undefined);

    /** Whether the tooltip is disabled. */
    readonly tooltipDisabled = input(false, { transform: booleanAttribute });

    /** Preferred side of the trigger. Flips when there is no room. */
    readonly tooltipPosition = input('top', { transform: valueOr<TooltipPosition>('top') });

    /** Interactions that show the tooltip. Defaults to `['hover', 'focus']`. */
    readonly tooltipTrigger = input(['hover', 'focus'], {
        transform: valueOr<TooltipTrigger | readonly TooltipTrigger[]>(['hover', 'focus'])
    });

    /** Delay in milliseconds before showing on hover. Defaults to the config's. */
    readonly tooltipOpenDelay = input(undefined, {
        transform: nonNegativeNumberAttribute
    });

    /** Delay in milliseconds before hiding once the pointer leaves. Defaults to the config's. */
    readonly tooltipCloseDelay = input(undefined, {
        transform: nonNegativeNumberAttribute
    });

    /** Whether the tooltip stays shown while hovered. Defaults to the config's. */
    readonly tooltipHoverable = input(undefined, {
        transform: optionalBooleanAttribute
    });

    /** Whether the tooltip draws an arrow. Defaults to the config's. */
    readonly tooltipShowArrow = input(undefined, {
        transform: optionalBooleanAttribute
    });

    /** Whether a long press shows the tooltip on touch. Defaults to the config's. */
    readonly tooltipTouchGestures = input(undefined, {
        transform: optionalBooleanAttribute
    });

    /** Classes added to the overlay pane, after the config's. */
    readonly tooltipPanelClass = input<string | readonly string[] | undefined>(undefined);

    /** Element, or selector of one, to place the tooltip against instead of the host. */
    readonly tooltipPositionTarget = input<HTMLElement | string | undefined>(undefined);

    /** Emits when the tooltip starts to show. */
    readonly tooltipOpened = output<void>();

    /** Emits when the tooltip has hidden. */
    readonly tooltipClosed = output<void>();

    /** Preferred side, or the top for a value that names none. */
    private readonly _position = computed(() => {
        const position = this.tooltipPosition();
        if (Object.keys(OPPOSITE_SIDES).includes(position)) return position;
        devWarning(getInvalidPositionWarning(position));
        return 'top';
    });

    private readonly _showDelay = computed(() => this.tooltipOpenDelay() ?? this._config.openDelay);
    private readonly _hideDelay = computed(
        () => this.tooltipCloseDelay() ?? this._config.closeDelay
    );
    private readonly _hoverable = computed(() => this.tooltipHoverable() ?? this._config.hoverable);
    private readonly _arrowShown = computed(
        () => this.tooltipShowArrow() ?? this._config.showArrow
    );
    private readonly _touchGestures = computed(
        () => this.tooltipTouchGestures() ?? this._config.touchGestures
    );

    /** State reflected by the open tooltip. */
    private readonly _panelState = computed(() => ({
        content: this.content(),
        context: dataContext(this.tooltipData()),
        arrow: this._arrowShown(),
        hoverable: this._hoverable(),
        position: this._position(),
        // Tracked so a change mirrors the inline sides.
        direction: getDirection(this._host),
        target: this.tooltipPositionTarget(),
        paneClasses: [
            ...normalizeClasses(this._config.panelClass),
            ...normalizeClasses(this.tooltipPanelClass())
        ]
    }));

    /** Id of the tooltip element. */
    private readonly _id = inject(IdGenerator).nextId('duc-tooltip');

    /** Point where the long press that opened the tooltip landed. */
    private _touchPoint: Point | null = null;

    /** Time of the last touch, to ignore emulated mouse events. */
    private _touchedAt = -Infinity;

    /** Start of a touch that may become a long press. */
    private _pressStart: Point | null = null;

    /** Classes added to the pane. */
    private _paneClasses: string[] = [];

    /** Text the host's assistive technology should get. */
    private _a11yMessage = '';

    /** Text given to the host's assistive technology. */
    private _a11yText = '';

    /** Whether `_a11yText` is the host's `aria-label` rather than its description. */
    private _a11yTextIsLabel = false;

    /** Stops the document listeners added while shown. */
    private _stopWatching: (() => void) | null = null;

    /** Whether `shown` fired this cycle. */
    private _announced = false;

    /** Whether the directive is destroyed. */
    private _destroyed = false;

    private readonly _showTimer = new ManagedTimeout(this._destroyRef);
    private readonly _hideTimer = new ManagedTimeout(this._destroyRef);
    private readonly _contextMenuTimer = new ManagedTimeout(this._destroyRef);
    private readonly _arrowTracker = new ArrowTracker(this._document, '--duc-tooltip-arrow-offset');

    /** Overlay of the tooltip, created when it first shows. */
    private _panel: ConnectedPanel | null = null;

    constructor() {
        // Passive, so it never holds up scrolling.
        if (this._platform.isBrowser) {
            const onMove = (event: TouchEvent) => this._onTouchMove(event);
            this._host.addEventListener('touchmove', onMove, { passive: true });
            this._destroyRef.onDestroy(() => this._host.removeEventListener('touchmove', onMove));
        }

        // Keyboard focus shows at once.
        const onFocusIn = (event: FocusEvent) => {
            const target = event.target as Element;
            // The host's own text may have arrived since the last render.
            this._syncA11yText();
            if (this._opensOn('focus') && target.matches(':focus-visible')) this.show(0);
        };
        const onFocusOut = (event: FocusEvent) => {
            if (isFocusLeaving(event, this._host)) this.hide(0);
        };
        this._host.addEventListener('focusin', onFocusIn);
        this._host.addEventListener('focusout', onFocusOut);
        const stopFocus = () => {
            this._host.removeEventListener('focusin', onFocusIn);
            this._host.removeEventListener('focusout', onFocusOut);
        };

        effect(() => {
            const state = this._panelState();
            untracked(() => {
                if (this._panel?.isOpen) this._applyPanelState(state);
            });
        });

        // After render, so the host's own text is in place.
        afterRenderEffect(() => {
            const content = this.content();
            const text = typeof content === 'string' ? content : (this.tooltipAriaLabel() ?? '');
            const disabled = this.tooltipDisabled();
            untracked(() => {
                this._a11yMessage = disabled ? '' : text.trim();
                this._syncA11yText();
                if (!this._canShow()) this.hide(0);
            });
        });

        this._destroyRef.onDestroy(() => {
            stopFocus();
            this._a11yMessage = '';
            this._syncA11yText();
            this._arrowTracker.cancel();
            this._stopWatching?.();
            this._coordinator.release(this, 0, false);
            // Disposal closes at once, without `hidden`.
            this._destroyed = true;
            this._panel?.dispose();
        });
    }

    /**
     * Shows the tooltip.
     * @param delay Delay in milliseconds. Defaults to the show delay.
     */
    show(delay = this._showDelay()): void {
        this._hideTimer.cancel();
        if (!this._canShow() || this.isVisible()) return;
        // Open but not visible means fading out, which is rewound.
        if (delay > 0 && !this._panel?.isOpen) {
            this._showTimer.schedule(() => this._open(), delay);
        } else {
            this._open();
        }
    }

    /**
     * Hides the tooltip.
     * @param delay Delay in milliseconds. Defaults to the hide delay.
     */
    hide(delay = this._hideDelay()): void {
        this._showTimer.cancel();
        const panel = this._panel;
        if (!panel?.isOpen) return;
        if (delay > 0) {
            this._hideTimer.schedule(() => panel.close(), delay);
        } else {
            this._hideTimer.cancel();
            panel.close();
        }
    }

    /** Toggles the tooltip at once. */
    toggle(): void {
        if (this.isVisible()) this.hide(0);
        else this.show(0);
    }

    /** Whether the tooltip is shown or showing. */
    isVisible(): boolean {
        return !!this._panel?.isOpen && this._panel.animationState() !== 'closing';
    }

    protected _onMouseEnter(): void {
        if (!this._hovers()) return;
        this.show(this._coordinator.isWarm ? 0 : this._showDelay());
    }

    protected _onMouseLeave(): void {
        if (this._hovers()) this.hide(this._leaveDelay());
    }

    protected _onClick(): void {
        if (this._opensOn('click')) this.toggle();
    }

    protected _onTouchStart(event: TouchEvent): void {
        this._touchedAt = Date.now();
        const touch = event.touches[0];
        if (!touch || !this._touchGestures() || !this._opensOn('hover')) return;
        // A second finger makes it a pinch, not a long press.
        if (event.touches.length > 1) {
            this._pressStart = null;
            this._showTimer.cancel();
            return;
        }
        const point = { x: touch.clientX, y: touch.clientY };
        this._pressStart = point;
        this._hideTimer.cancel();
        this._showTimer.schedule(() => this._open(point), this._config.touchLongPressDelay);
    }

    /** Cancels a long press when the finger moves, or another joins it. */
    private _onTouchMove(event: TouchEvent): void {
        const start = this._pressStart;
        const touch = event.touches[0];
        if (!start || !touch) return;
        // A second finger landing elsewhere is only seen here, as the pinch moves.
        if (
            event.touches.length > 1 ||
            Math.hypot(touch.clientX - start.x, touch.clientY - start.y) > TOUCH_SLOP
        ) {
            this._pressStart = null;
            this._showTimer.cancel();
        }
    }

    protected _onTouchEnd(): void {
        // The emulated mouse events follow the release, however long the press was.
        this._touchedAt = Date.now();
        this._pressStart = null;
        this._showTimer.cancel();
        if (this._touchGestures() && this._opensOn('hover')) this.hide();
    }

    /** Opens the tooltip now. */
    private _open(touchPoint: Point | null = null): void {
        this._showTimer.cancel();
        this._hideTimer.cancel();
        // A host taken off the page while it waited has nothing to point at.
        if (!this._platform.isBrowser || !this._host.isConnected || !this._canShow()) return;
        const panel = (this._panel ??= this._createPanel());
        if (!panel.isOpen) {
            this._touchPoint = touchPoint;
            this._syncA11yText();
            this._watchWhileOpen();
        }
        if (touchPoint) this._suppressContextMenu();
        this._coordinator.claim(this);
        panel.open();
    }

    /** Creates the tooltip's overlay. */
    private _createPanel(): ConnectedPanel {
        return new ConnectedPanel({
            injector: this._injector,
            // Reduced motion keeps the fade.
            panelSelector: '.duc-tooltip',
            content: { component: () => TooltipPanel, injector: this._injector },
            phaseInput: 'phase',
            buildConfig: () => ({
                positioning: {
                    connectedTo: this._anchor(),
                    positions: tooltipPositions(this._position()),
                    viewportMargin: this._config.viewportMargin
                },
                // Closes once the trigger scrolls out of view.
                scroll: 'reposition',
                closeWhenAnchorHidden: true
            }),
            onAttach: () => this._applyPanelState(this._panelState()),
            onCreate: (panelRef, onStop) => this._wirePanel(panelRef, onStop),
            onEnter: () => {
                this._announced = true;
                this.tooltipOpened.emit();
            },
            onClosed: () => this._onClosed()
        });
    }

    /** Cleans up once hidden, emitting `hidden` if `shown` came first. */
    private _onClosed(): void {
        this._arrowTracker.cancel();
        this._stopWatching?.();
        this._stopWatching = null;
        const announced = this._announced;
        this._announced = false;
        this._coordinator.release(this, this._config.skipDelayWindow, announced);
        if (announced && !this._destroyed) this.tooltipClosed.emit();
    }

    /** Applies `state` to the open tooltip and places it again. */
    private _applyPanelState(state: ReturnType<typeof this._panelState>): void {
        const ref = this._panel?.componentRef as ComponentRef<TooltipPanel> | null | undefined;
        const panelRef = this._panel?.panelRef;
        if (!ref || !panelRef) return;

        ref.setInput('content', state.content);
        ref.setInput('context', state.context);
        ref.setInput('id', this._id);
        ref.setInput('placement', state.position);
        ref.setInput('arrow', state.arrow);
        ref.setInput('hoverable', state.hoverable);
        // Renders now, so the placement measures the final size.
        ref.changeDetectorRef.detectChanges();

        const pane = panelRef.panelElement;
        pane.classList.remove(...this._paneClasses);
        pane.classList.add(...state.paneClasses);
        this._paneClasses = state.paneClasses;
        // Set inline after each attach, to beat the overlay's unlayered pane rule.
        pane.style.pointerEvents = 'none';

        panelRef.updateAnchor(this._anchor());
        panelRef.updatePositions(tooltipPositions(state.position));
        panelRef.reposition();
    }

    /** Wires a newly created pane. */
    private _wirePanel(panelRef: PanelRef, onStop: (stop: () => void) => void): void {
        const pane = panelRef.panelElement;

        onStop(
            panelRef.positionChanges.listen(position => {
                const ref = this._panel?.componentRef as
                    ComponentRef<TooltipPanel> | null | undefined;
                if (!ref) return;
                // A tooltip only moves along its axis, so the applied position names its side.
                const placement = inferConnectedSide(position, this._position());
                ref.setInput('placement', placement);
                if (this._arrowShown()) {
                    this._arrowTracker.update(
                        placement,
                        this._anchor(),
                        pane,
                        ref.instance._surface().nativeElement,
                        ref.instance._arrowElement().nativeElement
                    );
                }
            })
        );

        // Only a hoverable tooltip is held open by the pointer.
        const onEnter = () => {
            if (this._hoverable()) this._hideTimer.cancel();
        };
        const onLeave = () => {
            if (this._hoverable()) this.hide(this._leaveDelay());
        };
        pane.addEventListener('mouseenter', onEnter);
        pane.addEventListener('mouseleave', onLeave);
        onStop(() => {
            pane.removeEventListener('mouseenter', onEnter);
            pane.removeEventListener('mouseleave', onLeave);
        });
    }

    /** Listens for what hides the tooltip while it shows, from anywhere on the page. */
    private _watchWhileOpen(): void {
        const passive = { capture: true, passive: true };
        const isOutside = (event: Event) => {
            const path = event.composedPath();
            const pane = this._panel?.panelElement;
            return !path.includes(this._host) && !(pane && path.includes(pane));
        };
        const onWheel = (event: Event) => {
            if (isOutside(event)) this.hide(0);
        };
        const onPointerDown = (event: Event) => {
            if (isOutside(event)) this.hide(0);
        };
        // Captured, so Escape hides the tooltip before a surrounding dialog sees it.
        const onKeydown = (event: KeyboardEvent) => {
            if (!isEscapeDismissal(event) || !this.isVisible()) return;
            event.preventDefault();
            event.stopPropagation();
            this.hide(0);
        };
        this._document.addEventListener('wheel', onWheel, passive);
        this._document.addEventListener('pointerdown', onPointerDown, passive);
        this._document.addEventListener('keydown', onKeydown, true);
        const removal = new MutationObserver(() => {
            if (!this._host.isConnected || !this._canShow()) this.hide(0);
        });
        removal.observe(this._document.body, { childList: true, subtree: true });
        // A host disabled while shown may never report the pointer leaving.
        removal.observe(this._host, { attributes: true, attributeFilter: DISABLING_ATTRIBUTES });
        this._stopWatching = () => {
            this._document.removeEventListener('wheel', onWheel, passive);
            this._document.removeEventListener('pointerdown', onPointerDown, passive);
            this._document.removeEventListener('keydown', onKeydown, true);
            removal.disconnect();
        };
    }

    /** Stops a long press from also opening the native context menu. */
    private _suppressContextMenu(): void {
        const prevent = (event: Event) => event.preventDefault();
        this._host.addEventListener('contextmenu', prevent, { capture: true, once: true });
        this._contextMenuTimer.schedule(
            () => this._host.removeEventListener('contextmenu', prevent, { capture: true }),
            CONTEXT_MENU_WINDOW
        );
    }

    /** Gives text to the host: as its `aria-label` when it has no name, else its description. */
    private _syncA11yText(): void {
        const message = this._a11yMessage;
        const asLabel = message !== '' && !this._hasOwnName();
        if (message === this._a11yText && asLabel === this._a11yTextIsLabel) return;

        if (this._a11yText) {
            if (this._a11yTextIsLabel) {
                // A label written over since is no longer the tooltip's to take back.
                if (this._ownsLabel()) this._host.removeAttribute('aria-label');
            } else {
                this._ariaDescriber.removeDescription(this._host, this._a11yText, 'tooltip');
            }
        }
        if (message) {
            if (asLabel) this._host.setAttribute('aria-label', message);
            else this._ariaDescriber.describe(this._host, message, 'tooltip');
        }
        this._a11yText = message;
        this._a11yTextIsLabel = asLabel;
    }

    /** Whether the host's `aria-label` is still the one the tooltip gave it. */
    private _ownsLabel(): boolean {
        return this._a11yTextIsLabel && this._host.getAttribute('aria-label') === this._a11yText;
    }

    /** Whether the host has its own accessible name. */
    private _hasOwnName(): boolean {
        const host = this._host;
        if (host.hasAttribute('aria-labelledby')) return true;
        if (!this._ownsLabel() && host.getAttribute('aria-label')?.trim()) return true;
        // An image's `alt` names it.
        if (host.getAttribute('alt')?.trim()) return true;
        if (FIELD_ELEMENTS.includes(host.localName)) {
            // Submit and reset buttons have a default name, and a plain one is named by its value.
            const input = host as HTMLInputElement;
            if (input.type === 'submit' || input.type === 'reset') return true;
            if (input.type === 'button') return input.value.trim() !== '';
            return this._hasLabelElement();
        }
        return readableText(host) !== '';
    }

    /** Whether a `<label>` names the host, by wrapping it or by its `for`. */
    private _hasLabelElement(): boolean {
        // The host's live `labels` list is left alone: every DOM change would have to update it.
        const host = this._host;
        if (host.closest('label')) return true;
        const root = host.getRootNode() as Document | ShadowRoot;
        return !!host.id && !!root.querySelector(`label[for="${CSS.escape(host.id)}"]`);
    }

    /** Anchor: the long press's point, else the position target. */
    private _anchor(): OverlayOrigin {
        return this._touchPoint ?? this._target();
    }

    /** Element that the tooltip is placed against. */
    private _target(): HTMLElement {
        const target = this.tooltipPositionTarget();
        if (!target) return this._host;
        if (typeof target !== 'string') return target;
        try {
            return (
                this._host.querySelector<HTMLElement>(target) ??
                this._document.querySelector<HTMLElement>(target) ??
                this._host
            );
        } catch {
            // An invalid selector anchors to the host.
            return this._host;
        }
    }

    /** Whether the tooltip may show. */
    private _canShow(): boolean {
        const content = this.content();
        const host = this._host;
        return (
            !this.tooltipDisabled() &&
            !host.hasAttribute('disabled') &&
            // A busy host's tooltip still names it.
            (host.getAttribute('aria-disabled') !== 'true' ||
                host.getAttribute('aria-busy') === 'true') &&
            (typeof content === 'string' ? content.trim() !== '' : !!content)
        );
    }

    /** Delay before hiding once the pointer leaves. */
    private _leaveDelay(): number {
        // Gives the pointer time to cross to a hoverable tooltip.
        const delay = this._hideDelay();
        return this._hoverable() ? Math.max(delay, HOVER_GRACE) : delay;
    }

    /** Whether `trigger` shows the tooltip. */
    private _opensOn(trigger: TooltipTrigger): boolean {
        const triggers = this.tooltipTrigger();
        // An untyped binding may be unset, which shows on nothing.
        return Array.isArray(triggers) ? triggers.includes(trigger) : triggers === trigger;
    }

    /** Whether hover shows the tooltip. Emulated mouse events from touch don't count. */
    private _hovers(): boolean {
        return this._opensOn('hover') && Date.now() - this._touchedAt > TOUCH_MOUSE_WINDOW;
    }
}

/** Text of an element, without what is hidden from assistive technology. */
function readableText(element: Element): string {
    let text = '';
    for (const node of Array.from(element.childNodes)) {
        if (node.nodeType === Node.TEXT_NODE) {
            text += node.textContent ?? '';
        } else if (
            node.nodeType === Node.ELEMENT_NODE &&
            (node as Element).getAttribute('aria-hidden') !== 'true'
        ) {
            const child = node as Element;
            // An SVG's `<title>` and an image's `alt` name them.
            text +=
                child.getAttribute('aria-label') ??
                child.getAttribute('alt') ??
                readableText(child);
        }
    }
    return text.trim();
}
