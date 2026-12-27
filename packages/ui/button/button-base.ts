import {
    booleanAttribute,
    computed,
    Directive,
    effect,
    ElementRef,
    inject,
    input,
    isDevMode,
    Signal
} from '@angular/core';
import { FocusOrigin } from '@durusu/base/a11y';
import { Pressable } from '@durusu/base/interaction';
import { devWarning, optionalBooleanAttribute, optionalNumberAttribute } from '@durusu/base/utils';
import { ColorWithNeutral, Size, classMap, ClassModifier } from '@durusu/ui/common';
import { injectRippleMode } from '@durusu/ui/ripple';
import { ButtonBaseConfig } from './button-config';
import { DURUSU_BUTTON_GROUP } from './button-group-context';
import { contradictoryAriaDisabledWarning } from './button-errors';
import { ButtonState, resolveButtonState } from './button-state';
import { ButtonAppearance } from './button-types';

/**
 * Shared base of the button, icon button and FAB, which derives their state from the inputs.
 * @docs-private
 */
@Directive({
    host: {
        '[class]': '_hostClasses()',
        '[attr.disabled]': '_state().nativeDisabled ? "" : null',
        '[attr.aria-disabled]': '_state().ariaDisabled',
        '[attr.aria-busy]': '_state().ariaBusy',
        '[attr.tabindex]': '_state().tabIndex',
        '[attr.data-duc-ripple]': '_rippleMode()'
    }
})
export abstract class ButtonBase {
    /**
     * Host element.
     * @docs-private
     */
    readonly _host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _pressable = inject(Pressable, { self: true });

    /** Attribute selector of the button kind, used in warnings. */
    protected abstract readonly _selector: string;

    /** Config of the button kind. */
    protected abstract readonly _config: Readonly<ButtonBaseConfig>;

    /** Modifiers of the button kind. */
    protected abstract readonly _modifiers: Signal<readonly ClassModifier[]>;

    /** Group the button is written in, which decides its appearance, size and disabled state. */
    private readonly _group = inject(DURUSU_BUTTON_GROUP, { optional: true });

    /** Whether the host is an `<a>`, which has no native `disabled`. */
    private readonly _isAnchor = this._host.tagName === 'A';

    /** Color of the button. Defaults to the config's value. */
    readonly color = input<ColorWithNeutral | undefined>(undefined);

    /** Size of the button. Defaults to the config's value. */
    readonly size = input<Size | undefined>(undefined);

    /** Whether the button is disabled. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /** Whether the button is busy. A spinner replaces the icon or covers the label. */
    readonly loading = input(false, { transform: booleanAttribute });

    /** Whether a disabled button stays focusable with `aria-disabled`. Defaults to the config. */
    readonly disabledInteractive = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** Custom `aria-disabled`, which takes precedence. */
    readonly ariaDisabled = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { alias: 'aria-disabled', transform: optionalBooleanAttribute }
    );

    /**
     * Tab index of the button, taken as an input so the host binding doesn't overwrite it.
     * @docs-private
     */
    readonly _tabindexAttribute = input<number | undefined, number | string | null | undefined>(
        undefined,
        // eslint-disable-next-line @angular-eslint/no-input-rename
        { alias: 'tabindex', transform: optionalNumberAttribute }
    );

    /** Whether the button or its group is disabled. */
    private readonly _disabled = computed(
        () => this.disabled() || (this._group?.disabled() ?? false)
    );

    protected readonly _state = computed<ButtonState>(() =>
        resolveButtonState({
            disabled: this._disabled(),
            loading: this.loading(),
            disabledInteractive: this._disabledInteractive(),
            isAnchor: this._isAnchor,
            ariaDisabled: this.ariaDisabled(),
            tabIndex: this._tabindexAttribute()
        })
    );

    private readonly _disabledInteractive = computed(
        () => this.disabledInteractive() ?? this._config.disabledInteractive
    );

    /** Ripple mode. Icon-only buttons ripple from the center. */
    protected readonly _rippleMode = injectRippleMode({
        centered: computed(() => this._modifiers().includes('icon'))
    });

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-button',
            modifiers: [
                ...this._modifiers(),
                this.color() ?? this._group?.color() ?? this._config.color,
                this._group?.size() ?? this.size() ?? this._config.size,
                this._disabled() && 'disabled',
                this.loading() && 'loading'
            ]
        })
    );

    constructor() {
        if (isDevMode()) {
            effect(() => {
                const { ariaDisabled, nativeDisabled } = this._state();
                const blocked = this._disabled() || this.loading();
                if (ariaDisabled === 'false' && blocked && !nativeDisabled) {
                    devWarning(contradictoryAriaDisabledWarning(this._selector), this._host);
                }
            });
        }
    }

    /** Returns the appearance to draw: the group's, then the button's own, then the config's. */
    protected _resolveAppearance(
        own: ButtonAppearance | undefined,
        fallback: ButtonAppearance
    ): ButtonAppearance {
        return this._group?.appearance() ?? own ?? fallback;
    }

    /** Focuses the button, optionally with a specific focus origin. */
    focus(options?: FocusOptions, origin?: FocusOrigin): void {
        this._pressable.focus(options, origin);
    }
}
