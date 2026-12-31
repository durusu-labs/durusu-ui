import { InjectionToken, Signal } from '@angular/core';
import { ListOption } from './option';

/** An option of any value type. `any`, since `ListOption<string>` isn't a `ListOption<unknown>`. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyOption = ListOption<any>;

/**
 * What a container, such as a select, is to its options.
 * It owns the value and keyboard; options ask and tell through hooks that must read signals only.
 */
export interface OptionParent {
    /** Whether several options may be chosen. Rows then show a box rather than a check. */
    readonly multiple: Signal<boolean>;

    /** Whether rows show a box. Defaults to `multiple`. */
    readonly checkbox?: Signal<boolean>;

    /** Whether focus stays outside the rows, as in a combobox, while the keys move. */
    readonly useActiveDescendant: boolean;

    /** The row the keys are on. Without it, the parent marks rows with `_setActive`. */
    readonly activeOption?: Signal<AnyOption | null>;

    /**
     * Whether the option is chosen.
     * @docs-private
     */
    _isSelected(option: AnyOption): boolean;

    /**
     * Whether the parent disables the option, as at a limit.
     * @docs-private
     */
    _isOptionDisabled?(option: AnyOption): boolean;

    /**
     * Whether the parent hides the option, as a filter does.
     * @docs-private
     */
    _isOptionHidden?(option: AnyOption): boolean;

    /**
     * Tells the parent the user picked the option.
     * @docs-private
     */
    _optionPicked(option: AnyOption): void;

    /**
     * Tells the parent the pointer moved onto the option.
     * @docs-private
     */
    _optionHovered?(option: AnyOption): void;
}

/** Injection token that provides an option's parent, with `useExisting`, to its options. */
export const DURUSU_OPTION_PARENT: InjectionToken<OptionParent> = new InjectionToken<OptionParent>(
    'DURUSU_OPTION_PARENT'
);
