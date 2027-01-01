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
    isDevMode,
    output,
    OutputEmitterRef,
    signal,
    Signal,
    untracked
} from '@angular/core';
import {
    _A11yStylesLoader,
    FocusOrigin,
    focusVia,
    isEscapeDismissal,
    isFocusStranded
} from '@durusu/base/a11y';
import {
    devWarning,
    StylesRegistry,
    ManagedTimeout,
    normalizeClasses,
    dataContext,
    optionalNumberAttribute
} from '@durusu/base/utils';
import { getDirection } from '@durusu/base/bidi';
import {
    bindOpen,
    ConnectedPanel,
    connectedFlipChain,
    ConnectedPosition,
    OverlayOrigin,
    PanelRef
} from '@durusu/base/overlay';
import { Platform } from '@durusu/base/platform';
import { Menu, MenuBase } from './menu';
import { injectMenuConfig } from './menu-config';
import { MenuItem } from './menu-item';
import { MenuPanel } from './menu-panel';
import { DURUSU_MENU, MenuCloseReason, MenuWidth } from './menu-types';

/** The deepest submenu the design system allows: a menu, and two levels below it. */
const MAX_SUBMENU_DEPTH = 2;

/** Returns the warning for a submenu nested deeper than the design system allows. */
function getSubmenuDepthWarning(depth: number): string {
    return (
        `[durusu-menu] A submenu ${depth} levels deep was opened. The design system allows ` +
        `at most ${MAX_SUBMENU_DEPTH} levels of submenu; move the deeper choices into a dialog.`
    );
}

/**
 * Bar of menus, which a menu open from it hands the arrow keys that leave the menu.
 * @docs-private
 */
export interface MenuBarRef {
    /** Moves from `trigger` to the bar's next or previous item, and opens its menu. */
    _step(trigger: MenuTriggerBase, delta: 1 | -1): void;
}

/**
 * Base of the triggers: the menu's, and the context menu's.
 * @docs-private
 */
@Directive()
export abstract class MenuTriggerBase {
    protected readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    protected readonly _config = injectMenuConfig();
    protected readonly _platform = inject(Platform);
    private readonly _document = inject(DOCUMENT);
    private readonly _injector = inject(Injector);

    /** The menu the trigger sits in, when it is an item that opens a submenu. */
    protected readonly _parent = inject(DURUSU_MENU, { optional: true });

    /** The item the trigger is on, when it opens a submenu. */
    private readonly _item = inject(MenuItem, { optional: true, self: true });

    /** The menu the trigger opens. */
    abstract readonly menu: Signal<MenuBase>;

    /** Context of the menu's lazy content, from the trigger's own input. */
    protected abstract readonly _data: Signal<unknown>;

    /** Whether the trigger is disabled, from its own input. */
    protected abstract readonly _disabled: Signal<boolean>;

    /** The trigger's own outputs, for the menu having entered and left. */
    protected abstract readonly _opened: OutputEmitterRef<void>;
    protected abstract readonly _closed: OutputEmitterRef<MenuCloseReason>;

    /**
     * The bar the trigger is an item of, which takes the keys that leave its menu.
     * @docs-private
     */
    _bar: MenuBarRef | null = null;

    /** Whether the menu is open or opening. It turns false as soon as a close starts. */
    protected readonly _expanded = signal(false);

    /** How the menu was opened, which decides whether focus shows. */
    protected _openedBy: FocusOrigin = null;

    /** The menu as it was opened. The input may since have moved on. */
    private _openMenu: MenuBase | null = null;

    /** Why the current close started. */
    private _closeReason: MenuCloseReason = undefined;

    /** Classes of ours on the pane, which a change replaces. */
    private _paneClasses: string[] = [];

    /** Whether `menuOpened` has fired this cycle, so that `menuClosed` answers it. */
    private _announced = false;

    /** Whether focus was moved into the menu since it opened. */
    private _tookFocus = false;

    /** Whether the directive is destroyed, after which nothing is emitted. */
    private _destroyed = false;

    /** Watches the trigger's width while the menu is open, so that the menu keeps up with it. */
    private _widthObserver: ResizeObserver | null = null;

    /** Gets where the menu anchors. */
    protected abstract _origin(): OverlayOrigin;

    /** Gets where the menu may go, preferred first. */
    protected abstract _positions(): ConnectedPosition[];

    /** What the menu does as the page scrolls. A point anchor closes. */
    protected abstract readonly _scroll: 'reposition' | 'close';

    /** Whether the menu keeps the `offset` gap from its anchor. */
    protected _hasGap(): boolean {
        return false;
    }

    /** Width of the trigger in pixels, which the menu is never narrower than, or `null`. */
    protected _triggerWidth(): number | null {
        return null;
    }

    /** How wide the menu is. */
    protected _width(): MenuWidth {
        return 'fixed';
    }

    /** Reads the inputs that place the menu, so that a change places it again. */
    protected _placement(): unknown {
        return null;
    }

    /** Everything the open menu reflects. A change applies while it is open. */
    private readonly _panelState = computed(() => {
        const menu = this.menu();
        const data = this._data();
        const lazy = menu._template();
        return {
            content: lazy,
            context: dataContext(data),
            id: menu.id,
            ariaLabel: menu.ariaLabel() ?? null,
            ariaLabelledby: menu.ariaLabelledby() ?? null,
            paneClasses: [
                ...normalizeClasses(this._config.panelClass),
                ...normalizeClasses(menu.panelClass())
            ],
            // Read so that a change places the menu again.
            placement: this._placement(),
            width: this._width(),
            direction: getDirection(this._host)
        };
    });

    protected readonly _panel: ConnectedPanel;

    constructor() {
        inject(StylesRegistry).register(_A11yStylesLoader);
        this._panel = new ConnectedPanel({
            injector: this._injector,
            // Reduced motion keeps the fade, which the engine shortens, and drops the rise.
            panelSelector: '.duc-menu',
            content: { component: () => MenuPanel, injector: this._injector },
            phaseInput: 'phase',
            buildConfig: () => ({
                positioning: {
                    connectedTo: this._origin(),
                    positions: this._positions(),
                    viewportMargin: this._config.viewportMargin,
                    // Too tall for either side, the menu shrinks beside its anchor and scrolls.
                    shrinkToFit: true
                },
                scroll: this._scroll,
                closeWhenAnchorHidden: this._scroll === 'reposition'
            }),
            lightDismiss: {
                outsidePointer: true,
                // Its own gesture toggles, and its submenus are part of the menu.
                exclude: () => [this._host, ...(this._openMenu?._submenu?._panes() ?? [])],
                onDismiss: () => this.close()
            },
            onAttach: ref => this._onAttach(ref as ComponentRef<MenuPanel> | null),
            onCreate: (panelRef, onStop) => this._onCreate(panelRef, onStop),
            onOpened: () => this._onOpened(),
            onClosed: () => this._onClosed()
        });

        if (this._isSubmenu()) this._item?._submenu.set(this);

        effect(() => {
            const state = this._panelState();
            untracked(() => {
                if (this._panel.isOpen) this._applyPanelState(state);
            });
        });

        effect(() => {
            if (this._disabled()) untracked(() => this.close());
        });

        // Another menu bound while this one is open has no trigger to answer to, so it closes.
        effect(() => {
            const menu = this.menu();
            untracked(() => {
                if (this._openMenu && this._openMenu !== menu) this.close();
            });
        });

        inject(DestroyRef).onDestroy(() => {
            // Disposal closes at once, and a destroyed directive emits nothing.
            this._destroyed = true;
            this._unwatchWidth();
            this._panel.dispose();
            this._release();
            if (this._item?._submenu() === this) this._item._submenu.set(null);
        });
    }

    /** Whether the menu is open, or on its way in. */
    isOpen(): boolean {
        return this._expanded();
    }

    /** Closes the menu, and the submenus open from it. */
    close(): void {
        this._close(undefined);
    }

    /**
     * Whether the trigger is an item that opens a submenu.
     * @docs-private
     */
    _isSubmenu(): boolean {
        return !!this._item && !!this._parent;
    }

    /**
     * Gets the keys into and out of a submenu, by direction.
     * @docs-private
     */
    _submenuKeys(): { forward: string; back: string } {
        const rtl = getDirection(this._host) === 'rtl';
        return {
            forward: rtl ? 'ArrowLeft' : 'ArrowRight',
            back: rtl ? 'ArrowRight' : 'ArrowLeft'
        };
    }

    /**
     * Gets this menu's overlay pane and its open submenus' panes.
     * @docs-private
     */
    _panes(): HTMLElement[] {
        const pane = this._panel.panelElement;
        return pane && this._panel.isOpen
            ? [pane, ...(this._openMenu?._submenu?._panes() ?? [])]
            : [];
    }

    /**
     * Opens a submenu on hover, without moving focus.
     * @docs-private
     */
    _openFromHover(): void {
        this._openVia('mouse', false);
    }

    /**
     * Opens the menu as `origin` did, with focus on its first item or left where it is.
     * @docs-private
     */
    _openVia(origin: FocusOrigin, focus: 'first' | false): void {
        this._openedBy = origin;
        this._open(focus);
    }

    /** Gets the trigger the whole chain of menus is open from: this one, unless it is a submenu's. */
    _root(): MenuTriggerBase {
        return (this._isSubmenu() && this._parent?._trigger?._root()) || this;
    }

    /** Closes the menu and its submenus with a reason. Choices and Tab close the whole chain. */
    _close(reason: MenuCloseReason): void {
        if (!this._expanded()) return;
        this._expanded.set(false);
        this._closeReason = reason;
        this._openMenu?._submenu?._close(undefined);

        // Back to the trigger after a key or a choice, or when focus would be stranded.
        const active = this._document.activeElement;
        if (
            this._config.restoreFocus &&
            (reason !== undefined || this._panes().some(pane => pane.contains(active)))
        ) {
            const origin = reason === 'click' || reason === undefined ? this._openedBy : 'keyboard';
            focusVia(this._host, origin ?? 'program');
        }

        if ((reason === 'click' || reason === 'tab') && this._isSubmenu()) {
            this._parent?._trigger?._close(reason);
        }
        this._panel.close();
    }

    /** Opens the menu, moving focus to its first or last item, or leaving it where it is. */
    protected _open(focus: 'first' | 'last' | false): void {
        if (this._disabled() || !this._platform.isBrowser || this._expanded()) return;
        // Not from a menu on its way out, which would leave nothing to close this one.
        if (this._isSubmenu() && !this._parent?._trigger?.isOpen()) return;
        const menu = this.menu();
        // A menu is open from one trigger at a time.
        if (menu._trigger && menu._trigger !== this) menu._trigger._close(undefined);
        // The menu that is on its way out may be another one, which the input has moved on from.
        if (this._openMenu !== menu) this._release();
        menu._trigger = this;
        this._openMenu = menu;
        this._closeReason = undefined;
        this._tookFocus = false;
        this._expanded.set(true);
        if (this._isSubmenu() && this._parent) {
            this._parent._submenu = this;
            this._warnIfTooDeep();
        }
        const origin = this._openedBy ?? 'program';
        const leaving = this._panel.isOpen;
        this._panel.open({ afterRender: () => this._focusRenderedMenu(focus, origin) });
        // A menu on its way out is rewound as it stands and renders nothing,
        // so it is brought up to date and focused here.
        if (leaving && this._panel.isOpen) {
            this._applyPanelState(this._panelState());
            this._focusRenderedMenu(focus, origin);
        }
    }

    /** Hands the rendered menu its focus. */
    protected _focusRenderedMenu(focus: 'first' | 'last' | false, origin: FocusOrigin): void {
        const ref = this._panel.componentRef as ComponentRef<MenuPanel> | null;
        if (!ref) return;
        this._tookFocus ||= focus !== false;
        this._openMenu?._entered(focus, origin, ref.instance._surface().nativeElement);
    }

    /** Hook for a subclass's listeners on its overlay pane. */
    protected _onPaneCreated?(pane: HTMLElement, onStop: (stop: () => void) => void): void;

    /** Fills the panel as it attaches, so that it is measured at its final size. */
    private _onAttach(ref: ComponentRef<MenuPanel> | null): void {
        if (!ref) return;
        this._applyPanelState(this._panelState());
        this._watchWidth();
    }

    /** Follows the trigger's width while the menu is open. */
    private _watchWidth(): void {
        const origin = this._origin();
        if (
            this._widthObserver ||
            typeof ResizeObserver === 'undefined' ||
            !(origin instanceof Element) ||
            this._triggerWidth() === null
        ) {
            return;
        }
        let last = this._triggerWidth();
        this._widthObserver = new ResizeObserver(() => {
            const width = this._triggerWidth();
            const ref = this._panel.componentRef as ComponentRef<MenuPanel> | null;
            const panelRef = this._panel.panelRef;
            if (width === last || !ref || !panelRef) return;
            last = width;
            ref.setInput('triggerWidth', width);
            ref.changeDetectorRef.detectChanges();
            panelRef.reposition();
        });
        this._widthObserver.observe(origin);
    }

    /** Stops following the trigger's width. */
    private _unwatchWidth(): void {
        this._widthObserver?.disconnect();
        this._widthObserver = null;
    }

    /** Pushes `state` into the open menu, and places it again. */
    private _applyPanelState(state: ReturnType<typeof this._panelState>): void {
        const ref = this._panel.componentRef as ComponentRef<MenuPanel> | null;
        const panelRef = this._panel.panelRef;
        if (!ref || !panelRef) return;

        const lazy = untracked(this.menu)._template();
        ref.setInput('content', state.content);
        // Only lazy content takes a context. Projected content is the page's, bound there.
        ref.setInput('context', lazy === state.content ? state.context : null);
        ref.setInput('id', state.id);
        ref.setInput('ariaLabel', state.ariaLabel);
        ref.setInput('ariaLabelledby', state.ariaLabelledby);
        ref.setInput('gap', this._hasGap());
        ref.setInput('triggerWidth', this._triggerWidth());
        ref.setInput('width', state.width);
        // We render now, so that the placement measures the final size.
        ref.changeDetectorRef.detectChanges();

        const pane = panelRef.panelElement;
        pane.classList.remove(...this._paneClasses);
        pane.classList.add(...state.paneClasses);
        this._paneClasses = state.paneClasses;
        // Inline after each attach, which clears it. Only the menu takes the pointer.
        pane.style.pointerEvents = 'none';

        // The anchor and positions follow the inputs, which may have changed.
        panelRef.updateAnchor(this._origin());
        panelRef.updatePositions(this._positions());
        panelRef.reposition();
    }

    /** Wires a newly created pane: the side the menu lands on, and the keys. */
    private _onCreate(panelRef: PanelRef, onStop: (stop: () => void) => void): void {
        onStop(
            panelRef.positionChanges.listen(position => {
                const ref = this._panel.componentRef as ComponentRef<MenuPanel> | null;
                // A menu is pinned by its top edge below its anchor, and by its bottom edge above.
                ref?.setInput('placement', position.overlayY === 'bottom' ? 'top' : 'bottom');
            })
        );
        // The top-most overlay's keydowns, in the menu or on a trigger that kept focus.
        onStop(panelRef.keydowns.listen(event => this._onPanelKeydown(event)));
        this._onPaneCreated?.(panelRef.panelElement, onStop);
    }

    /**
     * Hands a keydown of the top-most menu to the menu that holds focus.
     * With focus elsewhere on the page, as beside a menu that opened on hover,
     * only Escape is the menus'.
     */
    private _onPanelKeydown(event: KeyboardEvent): void {
        const target = event.target as Node | null;
        if (isEscapeDismissal(event)) {
            this._openMenu?._handleKeydown(event);
            return;
        }
        for (let trigger = this as MenuTriggerBase | null; trigger; trigger = trigger._above()) {
            if (trigger._panel.panelElement?.contains(target)) {
                trigger._openMenu?._handleKeydown(event);
                return;
            }
        }
        // On the trigger that kept focus, or nowhere, as after the focused item was removed.
        if (this._root()._host.contains(target) || target === this._document.body) {
            this._openMenu?._handleKeydown(event);
        }
    }

    /** Gets the trigger of the menu this submenu is open from, or `null` for the first menu. */
    private _above(): MenuTriggerBase | null {
        return (this._isSubmenu() && this._parent?._trigger) || null;
    }

    /** Announces the menu once its entry has finished. */
    private _onOpened(): void {
        if (!this._expanded() || this._destroyed) return;
        this._announced = true;
        this._opened.emit();
        this._openMenu?.opened.emit();
    }

    /** Cleans up once the menu has left. */
    private _onClosed(): void {
        const menu = this._openMenu;
        // Closed from outside, as by a scroll, the menu took the focus it held with it.
        if (
            this._expanded() &&
            this._tookFocus &&
            this._config.restoreFocus &&
            !this._destroyed &&
            isFocusStranded(this._document)
        ) {
            focusVia(this._host, this._openedBy ?? 'program', { preventScroll: true });
        }
        this._expanded.set(false);
        this._unwatchWidth();
        // Unless another trigger took the menu, and the submenu is open from there.
        if (menu?._trigger === this) menu._submenu?._close(undefined);
        this._openMenu = null;
        this._release(menu);
        const announced = this._announced;
        this._announced = false;
        if (this._destroyed || !announced) return;
        this._closed.emit(this._closeReason);
        menu?.closed.emit(this._closeReason);
    }

    /** Releases the menu and the parent's submenu slot, unless another trigger took them. */
    private _release(menu = this._openMenu): void {
        if (menu?._trigger === this) menu._trigger = null;
        if (this._parent?._submenu === this) this._parent._submenu = null;
    }

    /** Warns in development when a submenu opens deeper than the design system allows. */
    private _warnIfTooDeep(): void {
        if (!isDevMode()) return;
        // This submenu, and each one above it.
        let depth = 1;
        let trigger = this._parent?._trigger ?? null;
        while (trigger?._isSubmenu()) {
            depth++;
            trigger = trigger._parent?._trigger ?? null;
        }
        if (depth > MAX_SUBMENU_DEPTH) devWarning(getSubmenuDepthWarning(depth));
    }
}

/** Directive that opens a menu on click, from the keyboard, or on hover. */
@Directive({
    selector: '[menuTriggerFor]',
    exportAs: 'menuTrigger',
    host: {
        class: 'duc-menu__trigger',
        'aria-haspopup': 'menu',
        '[attr.aria-expanded]': '_expanded()',
        '[attr.aria-controls]': '_expanded() ? menu().id : null',
        '(click)': '_onClick($event)',
        '(keydown)': '_onKeydown($event)',
        '(mouseenter)': '_onHover(true)',
        '(mouseleave)': '_onHover(false, $event)'
    }
})
export class MenuTrigger extends MenuTriggerBase {
    /** The menu the trigger opens. */
    readonly menu = input.required<Menu>({ alias: 'menuTriggerFor' });

    /** Context of the menu's lazy content. */
    readonly menuData = input<unknown>(undefined);

    /** Whether the trigger is disabled. An open menu closes. */
    readonly menuDisabled = input(false, { transform: booleanAttribute });

    /** Whether the menu is open. Two-way. An open it refuses, as while disabled, sets this back to `false`. */
    readonly menuOpen = model(false);

    /** Emits once the menu has entered. */
    readonly menuOpened = output<void>();

    /** Emits once the menu has left, with the reason. */
    readonly menuClosed = output<MenuCloseReason>();

    protected override readonly _data = this.menuData;
    protected override readonly _disabled = this.menuDisabled;
    protected override readonly _opened = this.menuOpened;
    protected override readonly _closed = this.menuClosed;

    /** Whether the menu opens on hover, after `menuOpenDelay`. */
    readonly menuOpenOnHover = input(false, { transform: booleanAttribute });

    /** Delay in milliseconds before a hover menu opens. Defaults to the config's. */
    readonly menuOpenDelay = input(undefined, { transform: optionalNumberAttribute });

    /** Delay in milliseconds before a hover menu closes. Defaults to the config's. */
    readonly menuCloseDelay = input(undefined, { transform: optionalNumberAttribute });

    /** Element the menu lines up with and is never narrower than. Defaults to the trigger. */
    readonly menuOrigin = input<HTMLElement | undefined>(undefined);

    protected override readonly _scroll = 'reposition';

    private readonly _hoverTimer = new ManagedTimeout(inject(DestroyRef));

    /** Whether the open menu came from a hover, which left focus where it was. */
    private _openedOnHover = false;

    constructor() {
        super();
        bindOpen({
            open: this.menuOpen,
            shown: this._expanded,
            show: () => this.open(),
            hide: () => this.close()
        });
    }

    /** Opens the menu, and focuses its first item. */
    open(): void {
        untracked(() => this._open('first'));
    }

    /** Closes the menu when it is open, and opens it otherwise. */
    toggle(): void {
        if (this._expanded()) this.close();
        else this.open();
    }

    protected override _origin(): OverlayOrigin {
        return this._isSubmenu() ? this._host : (this.menuOrigin() ?? this._host);
    }

    protected override _width(): MenuWidth {
        return this.menu().width() ?? this._config.width;
    }

    protected override _placement(): unknown {
        const menu = this.menu();
        return [menu.position(), menu.align(), menu.overlapTrigger()];
    }

    protected override _hasGap(): boolean {
        return !this._isSubmenu() && !this._overlaps();
    }

    protected override _triggerWidth(): number | null {
        return this._isSubmenu()
            ? null
            : (this.menuOrigin() ?? this._host).getBoundingClientRect().width;
    }

    protected override _positions(): ConnectedPosition[] {
        if (this._isSubmenu()) {
            // Beside its item, lifted by the parent's top inset so the first rows line up.
            return connectedFlipChain({
                originX: 'end',
                originY: 'top',
                overlayX: 'start',
                overlayY: 'top',
                offsetY: -this._parentInset()
            });
        }
        const menu = this.menu();
        const below = (menu.position() ?? this._config.position) === 'bottom';
        const align = menu.align() ?? this._config.align;
        const overlap = this._overlaps();
        return connectedFlipChain({
            originX: align,
            overlayX: align,
            // Beside the trigger, opposite edges meet. Over it, like edges do.
            originY: below === overlap ? 'top' : 'bottom',
            overlayY: below ? 'top' : 'bottom'
        });
    }

    protected override _open(focus: 'first' | 'last' | false): void {
        // Not from a disabled button or link, whatever asks for it.
        if (this._host.matches(DISABLED_SELECTOR)) return;
        if (!this._expanded()) this._openedOnHover = focus === false && this._openedBy === 'mouse';
        super._open(focus);
    }

    protected override _onPaneCreated(pane: HTMLElement, onStop: (stop: () => void) => void): void {
        // A submenu's pane counts for the trigger the whole chain hovers open from.
        const root = this._root();
        if (!(root instanceof MenuTrigger)) return;
        const enter = () => root._onHover(true);
        const leave = (event: MouseEvent) => root._onHover(false, event);
        pane.addEventListener('mouseenter', enter);
        pane.addEventListener('mouseleave', leave);
        onStop(() => {
            pane.removeEventListener('mouseenter', enter);
            pane.removeEventListener('mouseleave', leave);
        });
    }

    protected _onClick(event: Event): void {
        this._hoverTimer.cancel();
        // A click with no pointer behind it came from a key or a screen reader.
        this._openedBy = (event as MouseEvent).detail === 0 ? 'keyboard' : 'mouse';
        if (this._isSubmenu()) {
            this._open('first');
        } else if (this._expanded() && this._openedOnHover) {
            // Open already, from the hover on the way to this click: the click takes focus in.
            this._openedOnHover = false;
            this._focusRenderedMenu('first', this._openedBy);
        } else {
            this.toggle();
        }
    }

    protected _onKeydown(event: Event): void {
        const { key } = event as KeyboardEvent;
        if (this._isSubmenu() ? key !== this._submenuKeys().forward : !OPEN_KEYS.has(key)) return;
        const focus = key === 'ArrowUp' ? 'last' : 'first';
        // Handled, so the menu opening now doesn't take this key as its own.
        event.preventDefault();
        // A key held down opens or closes once.
        if ((event as KeyboardEvent).repeat && !key.startsWith('Arrow')) return;
        this._openedBy = 'keyboard';
        this._openedOnHover = false;
        if (!this._expanded()) this._open(focus);
        else if (key === 'Enter' || key === ' ') this.close();
        // Open already, from hover: the key moves focus in.
        else this._focusRenderedMenu(focus, 'keyboard');
    }

    /** Arms the open on pointer enter and the close on leave, counting submenus as inside. */
    protected _onHover(entered: boolean, event?: Event): void {
        if (!this.menuOpenOnHover() || this._isSubmenu()) return;
        if (entered) {
            this._hoverTimer.cancel();
            if (!this._expanded()) {
                this._hoverTimer.schedule(
                    () => this._openFromHover(),
                    this.menuOpenDelay() ?? this._config.openDelay
                );
            }
            return;
        }
        const next = (event as MouseEvent | undefined)?.relatedTarget as Node | null | undefined;
        if (
            next &&
            (this._host.contains(next) || this._panes().some(pane => pane.contains(next)))
        ) {
            return;
        }
        this._hoverTimer.schedule(
            () => this.close(),
            this.menuCloseDelay() ?? this._config.closeDelay
        );
    }

    /** Whether the menu lies over its trigger. */
    private _overlaps(): boolean {
        return this.menu().overlapTrigger() ?? this._config.overlapTrigger;
    }

    /** Gets the parent menu's top inset, which levels a submenu's first item with its own. */
    private _parentInset(): number {
        const surface = this._host.closest<HTMLElement>('.duc-menu__surface');
        const content = surface?.querySelector<HTMLElement>('.duc-menu__content');
        if (!surface || !content) return 0;
        const edge = content.getBoundingClientRect().top - surface.getBoundingClientRect().top;
        return edge + parseFloat(getComputedStyle(content).paddingTop || '0');
    }
}

/** Elements that are disabled, natively or to assistive technology. */
const DISABLED_SELECTOR = ':disabled, [aria-disabled="true"]';

/** Keys that open a menu from its trigger. */
const OPEN_KEYS = new Set(['Enter', ' ', 'ArrowDown', 'ArrowUp']);
