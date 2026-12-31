import {
    afterNextRender,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    input,
    isDevMode,
    model,
    Signal,
    ViewEncapsulation
} from '@angular/core';
import { FocusOrigin, focusVia } from '@durusu/base/a11y';
import { Size, classMap } from '@durusu/ui/common';
import { optionalBooleanAttribute, optionalNumberAttribute, devWarning } from '@durusu/base/utils';
import { injectToggleButtonConfig } from './toggle-button-config';
import { groupedCheckedWarning, unnamedToggleButtonWarning } from './toggle-button-errors';
import { DURUSU_TOGGLE_GROUP } from './toggle-button-types';
import { injectRippleMode } from '@durusu/ui/ripple';

/** Native button that stays pressed, alone or as a segment of a group. */
@Component({
    // Attribute selector, to keep the native button's keyboard, focus and name.
    // eslint-disable-next-line @angular-eslint/component-selector
    selector: 'button[durusuToggleButton]',
    exportAs: 'durusuToggleButton',
    templateUrl: './toggle-button.html',
    styleUrl: './toggle-button.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        type: 'button',
        '[class]': '_hostClasses()',
        '[attr.role]': '_isRadio() ? "radio" : null',
        '[attr.aria-checked]': '_isRadio() ? _checked() : null',
        '[attr.aria-pressed]': '_isRadio() ? null : _checked()',
        '[attr.disabled]': '_nativeDisabled() ? "" : null',
        '[attr.aria-disabled]': '_ariaDisabled()',
        '[attr.tabindex]': '_tabIndex()',
        '[attr.data-duc-ripple]': '_rippleMode()',
        '(click)': '_onClick()'
    }
})
export class ToggleButton {
    /** Ripple mode of the app. */
    protected readonly _rippleMode = injectRippleMode();

    private readonly _config = injectToggleButtonConfig();

    /** @docs-private */
    readonly _host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** Group that the toggle belongs to, if any. */
    readonly group = inject(DURUSU_TOGGLE_GROUP, { optional: true });

    /** Value of the toggle, used by its group. */
    readonly value = input<unknown>();

    /** Whether the toggle is pressed. Standalone only. */
    readonly checked = model(false);

    /** Size of the toggle. Standalone only. Defaults to the config's. */
    readonly size = input<Size>();

    /** Whether the toggle is disabled. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /** Whether the toggle stays focusable and hoverable when disabled. Defaults to the config's. */
    readonly disabledInteractive = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** Consumer's own `aria-disabled`. */
    readonly ariaDisabled = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { alias: 'aria-disabled', transform: optionalBooleanAttribute }
    );

    /** Tab index of the toggle. */
    readonly tabIndex = input<number | undefined, number | string | null | undefined>(undefined, {
        transform: optionalNumberAttribute
    });

    /** @docs-private */
    readonly _tabindexAttribute = input<number | undefined, number | string | null | undefined>(
        undefined,
        // eslint-disable-next-line @angular-eslint/no-input-rename
        { alias: 'tabindex', transform: optionalNumberAttribute }
    );

    /**
     * Whether the toggle is selected.
     * @docs-private
     */
    readonly _checked = computed(() =>
        this.group ? this.group._isSelected(this) : this.checked()
    );

    /**
     * Whether the toggle is disabled.
     * @docs-private
     */
    readonly _disabled = computed(() => this.disabled() || (this.group?._disabled() ?? false));

    /**
     * Whether the toggle is natively disabled.
     * @docs-private
     */
    readonly _nativeDisabled = computed(
        () =>
            this._disabled() &&
            !(
                this.disabledInteractive() ??
                this.group?.disabledInteractive() ??
                this._config.disabledInteractive
            )
    );

    /** Whether the toggle is disabled but stays interactive. */
    protected readonly _ariaDisabled = computed(() => {
        const own = this.ariaDisabled();
        if (own !== undefined) return String(own);
        return this._disabled() && !this._nativeDisabled() ? 'true' : null;
    });

    /** Whether the toggle is a radio of a radio group. */
    protected readonly _isRadio = computed(() => this.group?._isRadioGroup() ?? false);

    /** Whether the toggle shows a checkmark when selected. */
    protected readonly _checkmark = computed(
        () => !!this.group && (this.group.showCheckmark() ?? this._config.showCheckmark)
    );

    /** Tab index, which in a group leaves one toggle for Tab to reach. */
    protected readonly _tabIndex: Signal<number | null> = computed(() => {
        const own = this.tabIndex() ?? this._tabindexAttribute() ?? null;
        if (!this.group) return own;
        return this.group._tabStop() === this ? own : -1;
    });

    /** Position of the toggle in its group. */
    private readonly _positionInGroup = computed(() => {
        const toggles = this.group?._toggles() ?? [];
        const index = toggles.indexOf(this);
        return { first: index === 0, last: index >= 0 && index === toggles.length - 1 };
    });

    protected readonly _hostClasses = computed(() => {
        const group = this.group;
        // Toggles that stand apart are drawn as standalone ones.
        const joined = !!group && !group.separated();
        const size = group
            ? (group.size() ?? this._config.size)
            : (this.size() ?? this._config.size);
        return classMap({
            block: 'duc-toggle-button',
            modifiers: [
                size,
                joined && 'grouped',
                joined && this._positionInGroup().first && 'first',
                joined && this._positionInGroup().last && 'last',
                this._checked() && 'checked',
                this._disabled() && 'disabled'
            ]
        });
    });

    constructor() {
        // Captured, so the consumer's click handlers don't run while disabled.
        const swallow = (event: Event) => {
            if (this._disabled()) event.stopImmediatePropagation();
        };
        this._host.addEventListener('click', swallow, { capture: true });
        inject(DestroyRef).onDestroy(() => {
            this._host.removeEventListener('click', swallow, { capture: true });
        });

        if (isDevMode()) {
            // After render, so a bound name is in place.
            afterNextRender(() => {
                const host = this._host;
                const named =
                    !!host.textContent?.trim() ||
                    !!host.getAttribute('aria-label') ||
                    !!host.getAttribute('aria-labelledby');
                if (!named) devWarning(unnamedToggleButtonWarning(), host);
            });
            effect(() => {
                if (this.group && this.checked()) devWarning(groupedCheckedWarning(), this._host);
            });
        }
    }

    /** Focuses the toggle. */
    focus(options?: FocusOptions, origin?: FocusOrigin): void {
        if (origin) focusVia(this._host, origin, options);
        else this._host.focus(options);
    }

    protected _onClick(): void {
        if (this.group) this.group._press(this);
        else this.checked.set(!this.checked());
    }
}
