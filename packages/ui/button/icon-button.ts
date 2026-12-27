import {
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
    ViewEncapsulation
} from '@angular/core';
import { Pressable } from '@durusu/base/interaction';
import { ButtonBase } from './button-base';
import { injectIconButtonConfig } from './button-config';
import { appearanceAttribute, ButtonAppearance, ButtonAppearanceAttribute } from './button-types';

/** Styles a native `<button>` or `<a>` as a square icon-only button. Needs an `aria-label`. */
@Component({
    // Attribute selector so native hosts keep their semantics.
    // eslint-disable-next-line @angular-eslint/component-selector
    selector: 'button[durusuIconButton], a[durusuIconButton]',
    exportAs: 'durusuIconButton',
    template: '<ng-content />',
    styleUrl: './button.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    hostDirectives: [Pressable]
})
export class IconButton extends ButtonBase {
    protected readonly _selector = 'durusuIconButton';
    protected readonly _config = injectIconButtonConfig();

    /** Appearance of the button, from the attribute's value. Defaults to the config's value. */
    readonly appearance = input<ButtonAppearance | undefined, ButtonAppearanceAttribute>(
        undefined,
        { alias: 'durusuIconButton', transform: appearanceAttribute }
    );

    protected readonly _modifiers = computed(() => [
        'icon',
        this._resolveAppearance(this.appearance(), this._config.appearance)
    ]);
}
