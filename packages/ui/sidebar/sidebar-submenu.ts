import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChildren,
    effect,
    ElementRef,
    forwardRef,
    inject,
    input,
    InputSignalWithTransform,
    isDevMode,
    linkedSignal,
    output,
    OutputEmitterRef,
    Signal,
    untracked,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { IdGenerator } from '@durusu/base/a11y';
import { disclosure } from '@durusu/base/disclosure';
import { devWarning, valueOr } from '@durusu/base/utils';
import { classMap } from '@durusu/ui/common';
import { Tooltip } from '@durusu/ui/tooltip';
import {
    DURUSU_SIDEBAR,
    DURUSU_SIDEBAR_ACTIVATABLE,
    DURUSU_SIDEBAR_SUBMENU,
    SidebarSubmenuContext
} from './sidebar-context';
import { missingSubmenuLabelWarning } from './sidebar-errors';
import { matchesFocusVisible } from './sidebar-item';
import { BooleanInput, SidebarState } from './sidebar-types';

/** Sidebar item that opens to the items nested under it. */
@Component({
    selector: 'durusu-sidebar-submenu',
    exportAs: 'durusuSidebarSubmenu',
    imports: [Tooltip],
    template: `
        <button
            #trigger
            type="button"
            class="duc-sidebar-item duc-sidebar-submenu__trigger"
            [class.duc-sidebar-item--current-within]="_currentWithin()"
            [class.duc-sidebar-item--disabled]="disabled()"
            [class.duc-sidebar-item--nested]="_level > 0"
            [id]="_triggerId"
            [attr.aria-expanded]="expanded()"
            [attr.aria-controls]="_regionId"
            [attr.aria-disabled]="disabled() ? 'true' : null"
            [attr.tabindex]="disabled() ? -1 : null"
            (click)="_onClick()"
            (focus)="_onFocus()"
            (blur)="_tooltipRef().hide(0)"
        >
            <ng-content select="[sidebarItemIcon]" />
            <span class="duc-sidebar-item__label">{{ label() }}</span>
            <ng-content select="[sidebarItemMeta]" />
            <svg
                class="duc-sidebar-item__chevron"
                viewBox="0 0 24 24"
                aria-hidden="true"
                focusable="false"
            >
                <path d="m6 9 6 6 6-6" />
            </svg>
            <span
                class="duc-sidebar-item__hit"
                aria-hidden="true"
                [durusuTooltip]="label()"
                [tooltipDisabled]="!_tooltip()"
                [tooltipPosition]="_tooltipPosition()"
                [tooltipPositionTarget]="_triggerElement().nativeElement"
            ></span>
        </button>
        <div class="duc-sidebar-submenu__region" #region [attr.inert]="_open() ? null : ''">
            <div
                class="duc-sidebar-submenu__body"
                role="group"
                [id]="_regionId"
                [attr.aria-labelledby]="_triggerId"
                [attr.hidden]="_hidden()"
                (beforematch)="_onBeforeMatch()"
            >
                <ng-content />
            </div>
        </div>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    providers: [
        {
            provide: DURUSU_SIDEBAR_SUBMENU,
            useFactory: (): SidebarSubmenuContext => ({
                _childLevel:
                    (inject(DURUSU_SIDEBAR_SUBMENU, { optional: true, skipSelf: true })
                        ?._childLevel ?? 0) + 1
            })
        },
        { provide: DURUSU_SIDEBAR_ACTIVATABLE, useExisting: forwardRef(() => SidebarSubmenu) }
    ],
    host: {
        '[class]': '_hostClasses()',
        '[style.--_level]': '_level',
        '[attr.data-state]': '_dataState()'
    }
})
export class SidebarSubmenu {
    private readonly _sidebar = inject(DURUSU_SIDEBAR, { optional: true });
    private readonly _ids = inject(IdGenerator);

    /** Nesting level of the submenu's button. 0 at the top. */
    protected readonly _level =
        inject(DURUSU_SIDEBAR_SUBMENU, { optional: true, skipSelf: true })?._childLevel ?? 0;

    protected readonly _triggerId = this._ids.nextId('duc-sidebar-submenu-trigger');
    protected readonly _regionId = this._ids.nextId('duc-sidebar-submenu');

    /** Text of the submenu's button. */
    readonly label: InputSignalWithTransform<string, string | null | undefined> = input('', {
        transform: valueOr('')
    });

    /** Whether the submenu is open. */
    readonly expandedInput: InputSignalWithTransform<boolean, BooleanInput> = input<
        boolean,
        BooleanInput
    >(false, {
        // `expanded` is the state read back, so the input it follows takes another name.
        // eslint-disable-next-line @angular-eslint/no-input-rename
        alias: 'expanded',
        transform: booleanAttribute
    });

    /** Whether the submenu's button is disabled. */
    readonly disabled: InputSignalWithTransform<boolean, BooleanInput> = input<
        boolean,
        BooleanInput
    >(false, { transform: booleanAttribute });

    /** Emits when the submenu opens or closes. */
    readonly expandedChange: OutputEmitterRef<boolean> = output<boolean>();

    private readonly _expanded = linkedSignal(() => this.expandedInput());

    /** Whether the submenu is open. The rail draws it closed. */
    readonly expanded: Signal<boolean> = this._expanded.asReadonly();

    /** Items inside the submenu, at any depth. */
    private readonly _descendants = contentChildren(DURUSU_SIDEBAR_ACTIVATABLE, {
        descendants: true
    });

    /** Whether the submenu holds the current page. */
    readonly current: Signal<boolean> = computed(() =>
        this._descendants().some(item => item !== this && item.current())
    );

    protected readonly _triggerElement =
        viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
    private readonly _region = viewChild.required<ElementRef<HTMLElement>>('region');
    protected readonly _tooltipRef = viewChild.required(Tooltip);

    /** Whether the sidebar is a rail. */
    protected readonly _rail = computed(() => this._sidebar?._rail() ?? false);

    /** Whether the region is drawn open. */
    protected readonly _open = computed(() => this.expanded() && !this._rail());

    private readonly _state = disclosure({
        expanded: this._open,
        region: () => this._region().nativeElement,
        // Focus inside would be lost as the region goes inert.
        focusOnClose: () => this._button().focus()
    });

    protected readonly _hidden = this._state.hidden;

    /** Whether the button is tinted for a hidden current page inside. */
    protected readonly _currentWithin = computed(() => this.current() && !this._open());

    protected readonly _tooltip = computed(
        () => this._rail() && !this.disabled() && (this._sidebar?._railTooltips ?? false)
    );

    protected readonly _tooltipPosition = computed(() =>
        this._sidebar?._position() === 'end' ? 'start' : 'end'
    );

    protected readonly _dataState = computed<SidebarState>(() =>
        this._open() ? 'expanded' : 'collapsed'
    );

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-sidebar-submenu',
            modifiers: [
                ['open', this._open()],
                ['static', !this._state.ready()]
            ]
        })
    );

    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    constructor() {
        // Opens when an item inside becomes current.
        effect(() => {
            const current = this.current();
            untracked(() => {
                if (current && this._sidebar?._expandCurrent !== false) this._set(true);
            });
        });
        if (isDevMode()) {
            effect(() => {
                const label = this.label();
                untracked(() => {
                    if (!label.trim()) devWarning(missingSubmenuLabelWarning(), this._host);
                });
            });
        }
    }

    /** Opens the submenu. */
    open(): void {
        if (!this.disabled()) this._set(true);
    }

    /** Closes the submenu. */
    close(): void {
        if (!this.disabled()) this._set(false);
    }

    /** Toggles the submenu. */
    toggle(): void {
        if (!this.disabled()) this._set(!this.expanded());
    }

    /** Focuses the submenu's button. */
    focus(options?: FocusOptions): void {
        this._button().focus(options);
    }

    private _button(): HTMLButtonElement {
        return this._triggerElement().nativeElement;
    }

    private _set(expanded: boolean): void {
        if (expanded === this._expanded()) return;
        this._expanded.set(expanded);
        this.expandedChange.emit(expanded);
    }

    /** Toggles the submenu. In the rail, expands the sidebar and opens it. */
    protected _onClick(): void {
        if (this.disabled()) return;
        if (this._rail()) {
            this._tooltipRef().hide(0);
            this._sidebar?.expand();
            this._set(true);
            return;
        }
        this._set(!this.expanded());
    }

    protected _onFocus(): void {
        if (this._tooltip() && matchesFocusVisible(this._button())) this._tooltipRef().show(0);
    }

    protected _onBeforeMatch(): void {
        this._set(true);
    }
}
