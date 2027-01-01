import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    DOCUMENT,
    ElementRef,
    effect,
    forwardRef,
    inject,
    input,
    InputSignal,
    InputSignalWithTransform,
    linkedSignal,
    output,
    OutputEmitterRef,
    Signal,
    signal,
    untracked,
    ViewEncapsulation
} from '@angular/core';
import {
    hasModifierKey,
    IdGenerator,
    isEscapeDismissal,
    isFocusLeaving,
    moveFocus
} from '@durusu/base/a11y';
import { ManagedTimeout, oneOfAttribute, optionalBooleanAttribute } from '@durusu/base/utils';
import { classMap } from '@durusu/ui/common';
import { DrawerRef } from '@durusu/ui/drawer';
import { injectSidebarConfig, injectSidebarLabels } from './sidebar-config';
import { DURUSU_SIDEBAR, SidebarContext } from './sidebar-context';
import { matchesFocusVisible } from './sidebar-item';
import { SidebarShortcuts } from './sidebar-shortcuts';
import {
    BooleanInput,
    SidebarCollapsible,
    SidebarPosition,
    SidebarState,
    SidebarVariant
} from './sidebar-types';

/** Sides a sidebar can sit on, keyed by type so none can be missed. */
const POSITIONS: Readonly<Record<SidebarPosition, true>> = { start: true, end: true };

/** Ways a sidebar can collapse. */
const COLLAPSIBLES: Readonly<Record<SidebarCollapsible, true>> = {
    icon: true,
    offcanvas: true,
    none: true
};

/** Looks a sidebar can have. */
const VARIANTS: Readonly<Record<SidebarVariant, true>> = {
    sidebar: true,
    floating: true,
    inset: true
};

/** Selector of the rows the arrow keys move between. */
const ROW_SELECTOR = '.duc-sidebar-item, .duc-sidebar-group__toggle';

/** Selector of what holds a row and the actions beside it. */
const ROW_HOLDER_SELECTOR = '.duc-sidebar__row, .duc-sidebar-group__header';

/** Side navigation for an app, beside the content or inside a drawer. */
@Component({
    selector: 'durusu-sidebar',
    exportAs: 'durusuSidebar',
    template: `
        <div class="duc-sidebar__panel">
            <ng-content select="[sidebarHeader]" />
            <!-- Keys from the focusable items inside bubble here. -->
            <!-- eslint-disable-next-line @angular-eslint/template/interactive-supports-focus -->
            <nav
                class="duc-sidebar__nav"
                [id]="navId"
                [attr.aria-label]="_label()"
                (keydown)="_onKeydown($event)"
            >
                <div class="duc-sidebar__items">
                    <ng-content />
                </div>
            </nav>
            <ng-content select="[sidebarFooter]" />
            <ng-content select="[sidebarRail]" />
        </div>
    `,
    styleUrl: './sidebar.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    providers: [{ provide: DURUSU_SIDEBAR, useExisting: forwardRef(() => Sidebar) }],
    host: {
        '[class]': '_hostClasses()',
        // The name goes to the navigation, as the host has no role.
        '[attr.aria-label]': 'null',
        '[attr.data-state]': '_dataState()',
        '[attr.data-collapsible]': '_collapsible()',
        '[attr.data-variant]': '_variantInEffect()',
        '[style.--duc-sidebar-width]': 'width() || null',
        // Nothing inside an offcanvas sidebar can be reached.
        '[attr.inert]': '_offcanvas() ? "" : null',
        '(pointerenter)': '_onPointerEnter($event)',
        '(pointerleave)': '_onPointerLeave()',
        '(focusin)': '_onFocusIn()',
        '(focusout)': '_onFocusOut($event)'
    }
})
export class Sidebar implements SidebarContext {
    private readonly _config = injectSidebarConfig();
    private readonly _labels = injectSidebarLabels();
    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _drawerRef = inject(DrawerRef, { optional: true });

    /** Whether the sidebar is inside a drawer. */
    protected readonly _contained = this._drawerRef !== null;

    /** ID of the navigation. */
    readonly navId: string = inject(IdGenerator).nextId('duc-sidebar-nav');

    /** Side of the layout the sidebar sits on. Defaults to the config's. */
    readonly position: InputSignalWithTransform<
        SidebarPosition | undefined,
        SidebarPosition | '' | null | undefined
    > = input<SidebarPosition | undefined, SidebarPosition | '' | null | undefined>(undefined, {
        transform: value => oneOfAttribute(POSITIONS, value, 'position')
    });

    /** Whether the sidebar is collapsed. */
    readonly collapsedInput: InputSignalWithTransform<boolean, BooleanInput> = input<
        boolean,
        BooleanInput
    >(false, {
        // `collapsed` is the state read back, so the input it follows takes another name.
        // eslint-disable-next-line @angular-eslint/no-input-rename
        alias: 'collapsed',
        transform: booleanAttribute
    });

    /** How the sidebar collapses. Defaults to the config's. */
    readonly collapsible: InputSignalWithTransform<
        SidebarCollapsible | undefined,
        SidebarCollapsible | '' | null | undefined
    > = input<SidebarCollapsible | undefined, SidebarCollapsible | '' | null | undefined>(
        undefined,
        { transform: value => oneOfAttribute(COLLAPSIBLES, value, 'collapsible') }
    );

    /** Look of the sidebar. Defaults to the config's. */
    readonly variant: InputSignalWithTransform<
        SidebarVariant | undefined,
        SidebarVariant | '' | null | undefined
    > = input<SidebarVariant | undefined, SidebarVariant | '' | null | undefined>(undefined, {
        transform: value => oneOfAttribute(VARIANTS, value, 'variant')
    });

    /** Expanded width, as a CSS length. Defaults to the `width` token. */
    readonly width: InputSignal<string | undefined> = input<string>();

    /** Whether hover or keyboard focus opens the rail over the page. Defaults to the config's. */
    readonly openOnHover: InputSignalWithTransform<boolean | undefined, BooleanInput> = input<
        boolean | undefined,
        BooleanInput
    >(undefined, { transform: optionalBooleanAttribute });

    /** Accessible name of the navigation. Defaults to the config's. */
    readonly ariaLabel: InputSignal<string | undefined> = input<string | undefined>(undefined, {
        alias: 'aria-label'
    });

    /** Emits when the sidebar collapses or expands. */
    readonly collapsedChange: OutputEmitterRef<boolean> = output<boolean>();

    private readonly _collapsed = linkedSignal(() => this.collapsedInput());

    /** Whether the sidebar is collapsed. */
    readonly collapsed: Signal<boolean> = this._collapsed.asReadonly();

    /** Resolved collapse mode. */
    protected readonly _collapsible = computed<SidebarCollapsible>(() =>
        this._contained ? 'none' : (this.collapsible() ?? this._config.collapsible)
    );

    /**
     * Resolved look.
     * @docs-private
     */
    readonly _variantInEffect: Signal<SidebarVariant> = computed(
        () => this.variant() ?? this._config.variant
    );

    /** Whether hover or focus has opened the rail. */
    private readonly _peeking = signal(false);

    /** Whether the sidebar is collapsed to a rail, open over the page or not. */
    private readonly _railed = computed(() => this.collapsed() && this._collapsible() === 'icon');

    /** Whether the rail is open over the page. */
    readonly peeking: Signal<boolean> = computed(() => this._railed() && this._peeking());

    /**
     * Implemented as part of `SidebarContext`.
     * @docs-private
     */
    readonly _rail: Signal<boolean> = computed(() => this._railed() && !this._peeking());

    /** Whether the sidebar is collapsed out of the layout. */
    protected readonly _offcanvas = computed(
        () => this.collapsed() && this._collapsible() === 'offcanvas'
    );

    /** Whether the sidebar is in full view. */
    readonly expanded: Signal<boolean> = computed(
        () => !(this.collapsed() && this._collapsible() !== 'none')
    );

    /**
     * Implemented as part of `SidebarContext`.
     * @docs-private
     */
    readonly _position: Signal<SidebarPosition> = computed(
        () => this.position() ?? this._config.position
    );

    /**
     * Implemented as part of `SidebarContext`.
     * @docs-private
     */
    readonly _railTooltips = this._config.railTooltips;

    /**
     * Implemented as part of `SidebarContext`.
     * @docs-private
     */
    readonly _expandCurrent = this._config.expandCurrent;

    protected readonly _label = computed(() => this.ariaLabel() || this._labels.navigation);

    protected readonly _dataState = computed<SidebarState>(() =>
        this._rail() || this._offcanvas() ? 'collapsed' : 'expanded'
    );

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-sidebar',
            modifiers: [
                this._position(),
                this._variantInEffect(),
                ['rail', this._rail()],
                ['peek', this.peeking()],
                ['offcanvas', this._offcanvas()],
                ['contained', this._contained]
            ]
        })
    );

    /** Whether the rail opens on hover and focus. */
    private readonly _hoverable = computed(
        () => this._railed() && (this.openOnHover() ?? this._config.openOnHover)
    );

    /** Timer of a pending peek or its end. */
    private readonly _hoverTimer = new ManagedTimeout();

    /** Whether Escape ended the peek. It opens again once the pointer or focus comes back. */
    private _dismissed = false;

    /** Triggers of the sidebar, where focus goes as it leaves the layout. */
    private readonly _triggers = new Set<HTMLElement>();

    constructor() {
        const destroyRef = inject(DestroyRef);
        const document = inject(DOCUMENT);
        destroyRef.onDestroy(() => this._hoverTimer.cancel());
        // Expanding ends a peek, and so does turning it off.
        effect(() => {
            if (!this._hoverable()) untracked(() => this._endPeek());
        });
        // Focus may be anywhere while the pointer holds the peek open.
        effect(onCleanup => {
            if (!this.peeking()) return;
            const onKeydown = (event: KeyboardEvent): void => {
                if (!isEscapeDismissal(event)) return;
                event.preventDefault();
                this._dismissed = true;
                this._endPeek();
            };
            document.addEventListener('keydown', onKeydown);
            onCleanup(() => document.removeEventListener('keydown', onKeydown));
        });
        // What is focused can go out of reach as the sidebar collapses.
        effect(() => {
            const offcanvas = this._offcanvas();
            const rail = this._rail();
            untracked(() => {
                if (offcanvas) this._focusTrigger();
                else if (rail) this._focusRowOfAction();
            });
        });
        const shortcut = this._config.shortcut;
        if (shortcut) {
            const stop = inject(SidebarShortcuts).add({
                key: shortcut,
                enabled: () => this._collapsible() !== 'none',
                toggle: () => this.toggle()
            });
            destroyRef.onDestroy(stop);
        }
    }

    protected _onPointerEnter(event: PointerEvent): void {
        // A touch doesn't hover: it would open the rail over the page it just went to.
        if (event.pointerType === 'touch' || !this._hoverable()) return;
        this._dismissed = false;
        this._hoverTimer.cancel();
        this._hoverTimer.schedule(() => this._peeking.set(true), this._config.openDelay);
    }

    protected _onPointerLeave(): void {
        this._hoverTimer.cancel();
        if (!this._peeking()) return;
        // Keyboard focus inside keeps it open.
        if (this._holdsKeyboardFocus()) return;
        this._hoverTimer.schedule(() => this._endPeek(), this._config.closeDelay);
    }

    protected _onFocusIn(): void {
        if (this._dismissed || !this._hoverable() || !this._holdsKeyboardFocus()) return;
        this._hoverTimer.cancel();
        this._peeking.set(true);
    }

    protected _onFocusOut(event: FocusEvent): void {
        if (!isFocusLeaving(event, this._host)) return;
        this._dismissed = false;
        if (this._peeking() && !this._host.matches(':hover')) this._endPeek();
    }

    /** Whether the keyboard has moved focus inside. */
    private _holdsKeyboardFocus(): boolean {
        const active = this._focusedInside();
        return active !== null && matchesFocusVisible(active);
    }

    /** Element inside that has focus. */
    private _focusedInside(): HTMLElement | null {
        const active = this._host.ownerDocument.activeElement as HTMLElement | null;
        return active && this._host.contains(active) ? active : null;
    }

    private _endPeek(): void {
        this._hoverTimer.cancel();
        if (this._peeking()) this._peeking.set(false);
    }

    /**
     * Adds a trigger of the sidebar. Returns a function that removes it.
     * @docs-private
     */
    _addTrigger(trigger: HTMLElement): () => void {
        this._triggers.add(trigger);
        return () => this._triggers.delete(trigger);
    }

    /** Moves focus from inside to a trigger outside, which can bring the sidebar back. */
    private _focusTrigger(): void {
        if (!this._focusedInside()) return;
        Array.from(this._triggers).some(
            trigger => !this._host.contains(trigger) && moveFocus(trigger)
        );
    }

    /** Moves focus from an action, which the rail hides, to the row it acts on. */
    private _focusRowOfAction(): void {
        const action = this._focusedInside()?.closest('.duc-sidebar-action');
        const row = action?.closest(ROW_HOLDER_SELECTOR)?.querySelector<HTMLElement>(ROW_SELECTOR);
        if (row) moveFocus(row);
    }

    /** Collapses the sidebar. */
    collapse(): void {
        this._setCollapsed(true);
    }

    /** Expands the sidebar. */
    expand(): void {
        this._setCollapsed(false);
    }

    /** Toggles the sidebar, unless it is not collapsible. */
    toggle(): void {
        if (this._collapsible() === 'none') return;
        this._endPeek();
        this._setCollapsed(!this.collapsed());
    }

    /**
     * Implemented as part of `SidebarContext`.
     * @docs-private
     */
    _itemChosen(event: Event): void {
        const drawerRef = this._drawerRef;
        if (!drawerRef || !this._config.closeOnNavigation || opensElsewhere(event)) return;
        // After the click's own handlers, such as the router's.
        setTimeout(() => drawerRef.close());
    }

    private _setCollapsed(collapsed: boolean): void {
        if (collapsed === this._collapsed()) return;
        this._collapsed.set(collapsed);
        this.collapsedChange.emit(collapsed);
    }

    /** Moves focus between rows with the arrows, Home and End. */
    protected _onKeydown(event: KeyboardEvent): void {
        if (event.defaultPrevented || hasModifierKey(event)) return;
        const key = event.key;
        if (key !== 'ArrowDown' && key !== 'ArrowUp' && key !== 'Home' && key !== 'End') return;
        // Anything but a link or a button, such as a search box, has these keys for itself.
        const control = (event.target as Element).closest('a, button, input, select, textarea');
        if (!control?.matches('a, button')) return;
        const nav = event.currentTarget as HTMLElement;
        const rows = Array.from(nav.querySelectorAll<HTMLElement>(ROW_SELECTOR)).filter(
            row =>
                !row.closest('[inert]') &&
                row.getAttribute('aria-disabled') !== 'true' &&
                row.getAttribute('tabindex') !== '-1'
        );
        // An action counts as its row.
        const from =
            (!control.matches(ROW_SELECTOR) &&
                control.closest(ROW_HOLDER_SELECTOR)?.querySelector(ROW_SELECTOR)) ||
            control;
        const before = rows.filter(row => isBefore(row, from));
        const after = rows.filter(row => isBefore(from, row));
        const next =
            key === 'Home'
                ? rows[0]
                : key === 'End'
                  ? rows[rows.length - 1]
                  : key === 'ArrowUp'
                    ? (before[before.length - 1] ?? rows[0])
                    : (after[0] ?? rows[rows.length - 1]);
        if (!next) return;
        event.preventDefault();
        next.focus();
    }
}

/** Whether a node comes before another in the document. */
function isBefore(node: Node, other: Node): boolean {
    return !!(node.compareDocumentPosition(other) & node.DOCUMENT_POSITION_FOLLOWING);
}

/** Whether a click opens its link in another tab or window, and leaves this page as it is. */
function opensElsewhere(event: Event): boolean {
    const { ctrlKey, metaKey, shiftKey } = event as MouseEvent;
    const link = event.currentTarget as HTMLElement | null;
    return link?.tagName === 'A' && (ctrlKey || metaKey || shiftKey);
}
