import {
    afterNextRender,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    ElementRef,
    forwardRef,
    inject,
    input,
    InputSignalWithTransform,
    Signal,
    signal,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { observeContent } from '@durusu/base/observers';
import { classMap } from '@durusu/ui/common';
import { Tooltip } from '@durusu/ui/tooltip';
import { injectRippleMode } from '@durusu/ui/ripple';
import {
    DURUSU_SIDEBAR,
    DURUSU_SIDEBAR_ACTIVATABLE,
    DURUSU_SIDEBAR_SUBMENU
} from './sidebar-context';
import { BooleanInput } from './sidebar-types';

/** Link or button for one destination in a sidebar. */
@Component({
    // The item is the link or button itself, so it keeps its native behaviour.
    // eslint-disable-next-line @angular-eslint/component-selector
    selector: 'a[sidebarItem], button[sidebarItem]',
    exportAs: 'sidebarItem',
    imports: [Tooltip],
    template: `
        <ng-content select="[sidebarItemIcon]" />
        <span class="duc-sidebar-item__label" #label><ng-content /></span>
        <ng-content select="[sidebarItemMeta]" />
        <!-- Shows the label in a tooltip in the rail. Hidden, as the label already names it. -->
        <span
            class="duc-sidebar-item__hit"
            aria-hidden="true"
            [durusuTooltip]="_label()"
            [tooltipDisabled]="!_tooltip()"
            [tooltipPosition]="_tooltipPosition()"
            [tooltipPositionTarget]="_host"
        ></span>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    providers: [
        { provide: DURUSU_SIDEBAR_ACTIVATABLE, useExisting: forwardRef(() => SidebarItem) }
    ],
    host: {
        '[class]': '_hostClasses()',
        '[style.--_level]': '_level',
        '[attr.type]': '_isButton ? "button" : null',
        '[attr.aria-current]': 'current() ? (_isButton ? "true" : "page") : null',
        '[attr.aria-disabled]': 'disabled() ? "true" : null',
        '[attr.tabindex]': 'disabled() ? -1 : null',
        '[attr.data-duc-ripple]': '_rippleMode()',
        '(focus)': '_onFocus()',
        '(blur)': '_onBlur()'
    }
})
export class SidebarItem {
    /** Ripple mode of the app. */
    protected readonly _rippleMode = injectRippleMode();

    /** @docs-private */
    protected readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _sidebar = inject(DURUSU_SIDEBAR, { optional: true });

    /** Whether the host is a button. */
    protected readonly _isButton = this._host.tagName === 'BUTTON';

    /** Nesting level of the item. 0 at the top. */
    protected readonly _level =
        inject(DURUSU_SIDEBAR_SUBMENU, { optional: true })?._childLevel ?? 0;

    /** Whether the item is the current page. */
    readonly current: InputSignalWithTransform<boolean, BooleanInput> = input<
        boolean,
        BooleanInput
    >(false, { transform: booleanAttribute });

    /** Whether the item is disabled. */
    readonly disabled: InputSignalWithTransform<boolean, BooleanInput> = input<
        boolean,
        BooleanInput
    >(false, { transform: booleanAttribute });

    private readonly _labelElement = viewChild.required<ElementRef<HTMLElement>>('label');
    private readonly _tooltipRef = viewChild.required(Tooltip);
    private readonly _labelText = signal('');

    /** Text of the label, for the rail's tooltip. */
    protected readonly _label: Signal<string> = this._labelText.asReadonly();

    /** Whether the sidebar is a rail. */
    protected readonly _rail = computed(() => this._sidebar?._rail() ?? false);

    /** Whether the rail's tooltip is enabled. */
    protected readonly _tooltip = computed(
        () => this._rail() && !this.disabled() && (this._sidebar?._railTooltips ?? false)
    );

    /** Side the tooltip opens on, away from the sidebar's edge. */
    protected readonly _tooltipPosition = computed(() =>
        this._sidebar?._position() === 'end' ? 'start' : 'end'
    );

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-sidebar-item',
            modifiers: [
                ['current', this.current()],
                ['disabled', this.disabled()],
                ['nested', this._level > 0]
            ]
        })
    );

    constructor() {
        const destroyRef = inject(DestroyRef);
        // Captured, so a disabled item stops the router's and the consumer's clicks.
        const onClick = (event: Event): void => this._onClick(event);
        this._host.addEventListener('click', onClick, { capture: true });
        destroyRef.onDestroy(() => this._host.removeEventListener('click', onClick, true));
        // The label is projected, so its text is read from the DOM and observed.
        afterNextRender(() => {
            const label = this._labelElement().nativeElement;
            const read = (): void =>
                this._labelText.set((label.textContent ?? '').replace(/\s+/g, ' ').trim());
            read();
            destroyRef.onDestroy(observeContent(label, read));
        });
    }

    /** Moves focus to the item. */
    focus(options?: FocusOptions): void {
        this._host.focus(options);
    }

    /** Handles clicks on the item. */
    private _onClick(event: Event): void {
        if (this.disabled()) {
            event.preventDefault();
            event.stopImmediatePropagation();
            return;
        }
        this._sidebar?._itemChosen(event);
    }

    /** Shows the rail's tooltip at once on keyboard focus. */
    protected _onFocus(): void {
        if (this._tooltip() && matchesFocusVisible(this._host)) this._tooltipRef().show(0);
    }

    protected _onBlur(): void {
        this._tooltipRef().hide(0);
    }
}

/**
 * Whether the element has keyboard focus. True where the browser can't say.
 * @docs-private
 */
export function matchesFocusVisible(element: HTMLElement): boolean {
    try {
        return element.matches(':focus-visible');
    } catch {
        return true;
    }
}
