import { InjectionToken, Signal } from '@angular/core';
import { ColorWithNeutral, Size } from '@durusu/ui/common';
import { ButtonAppearance } from './button-types';

/** What a group decides for the buttons inside it. */
export interface ButtonGroupContext {
    /** Appearance of every button, which wins over a button's own. */
    readonly appearance: Signal<ButtonAppearance>;

    /** Colour of a button that sets none. */
    readonly color: Signal<ColorWithNeutral | undefined>;

    /** Size of every button, which wins over a button's own. */
    readonly size: Signal<Size>;

    /** Whether every button is disabled. */
    readonly disabled: Signal<boolean>;
}

/** Injection token a group of buttons provides to the buttons inside it. */
export const DURUSU_BUTTON_GROUP = new InjectionToken<ButtonGroupContext>('ButtonGroup');
