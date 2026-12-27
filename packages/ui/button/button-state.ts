/**
 * Inputs from which a button's state is derived.
 * @docs-private
 */
export interface ButtonStateInput {
    readonly disabled: boolean;
    readonly loading: boolean;
    readonly disabledInteractive: boolean;
    /** Whether the host is an `<a>`, which has no native `disabled`. */
    readonly isAnchor: boolean;
    /** Custom `aria-disabled`, if set. */
    readonly ariaDisabled: boolean | undefined;
    /** Custom tab index, if set. */
    readonly tabIndex: number | undefined;
}

/**
 * Attributes of a button, derived in one place so looks, behavior and ARIA never disagree.
 * @docs-private
 */
export interface ButtonState {
    /** Whether the host is natively disabled. */
    readonly nativeDisabled: boolean;
    readonly ariaDisabled: 'true' | 'false' | null;
    readonly ariaBusy: 'true' | null;
    readonly tabIndex: number | null;
}

/**
 * Derives a button's attributes from its inputs.
 * @docs-private
 */
export function resolveButtonState(input: ButtonStateInput): ButtonState {
    const { disabled, loading, disabledInteractive, isAnchor } = input;
    const inertDisabled = disabled && !disabledInteractive;
    const nativeDisabled = !isAnchor && inertDisabled;

    let ariaDisabled: ButtonState['ariaDisabled'] = null;
    if (input.ariaDisabled !== undefined) {
        ariaDisabled = input.ariaDisabled ? 'true' : 'false';
    } else if ((disabled || loading) && !nativeDisabled) {
        // Focusable but unusable: interactive disabled, a disabled link, or busy.
        ariaDisabled = 'true';
    }

    return {
        nativeDisabled,
        ariaDisabled,
        ariaBusy: loading ? 'true' : null,
        // Disabled links leave the tab order. Disabled buttons already do through `disabled`.
        tabIndex: isAnchor && inertDisabled ? -1 : (input.tabIndex ?? null)
    };
}
