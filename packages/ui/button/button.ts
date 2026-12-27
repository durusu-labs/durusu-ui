import {
    afterNextRender,
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
    isDevMode,
    ViewEncapsulation
} from '@angular/core';
import { Pressable } from '@durusu/base/interaction';
import { devWarning } from '@durusu/base/utils';
import { ButtonBase } from './button-base';
import { injectButtonConfig } from './button-config';
import { iconOnlyButtonWarning } from './button-errors';
import { appearanceAttribute, ButtonAppearance, ButtonAppearanceAttribute } from './button-types';
import { showsIconOnly } from './icon-only';

/** Styles a native `<button>` or `<a>` as a button. The attribute's value is the appearance. */
@Component({
    // Attribute selector so native hosts keep their semantics.
    // eslint-disable-next-line @angular-eslint/component-selector
    selector: 'button[durusuButton], a[durusuButton]',
    exportAs: 'durusuButton',
    template: '<ng-content />',
    styleUrl: './button.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    hostDirectives: [Pressable]
})
export class Button extends ButtonBase {
    protected readonly _selector = 'durusuButton';
    protected readonly _config = injectButtonConfig();

    /** Appearance of the button, from the attribute's value. Defaults to the config's value. */
    readonly appearance = input<ButtonAppearance | undefined, ButtonAppearanceAttribute>(
        undefined,
        { alias: 'durusuButton', transform: appearanceAttribute }
    );

    protected readonly _modifiers = computed(() => [
        this._resolveAppearance(this.appearance(), this._config.appearance)
    ]);

    constructor() {
        super();
        if (isDevMode()) {
            // After render, once the content is in place.
            afterNextRender({
                read: () => {
                    if (showsIconOnly(this._host, '[buttonLoadingIndicator], [buttonEffect]')) {
                        devWarning(iconOnlyButtonWarning(), this._host);
                    }
                }
            });
        }
    }
}
