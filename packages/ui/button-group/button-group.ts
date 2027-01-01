import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    forwardRef,
    input,
    ViewEncapsulation
} from '@angular/core';
import { devWarning, valueOr } from '@durusu/base/utils';
import { ButtonGroupContext, DURUSU_BUTTON_GROUP } from '@durusu/ui/button';
import { ColorWithNeutral, Orientation, Size, classMap } from '@durusu/ui/common';
import { injectButtonGroupConfig } from './button-group-config';
import { unsupportedAppearanceWarning } from './button-group-errors';
import { ButtonGroupAppearance } from './button-group-types';

/** Joins the buttons written inside it into one row or column with one look. */
@Component({
    selector: 'durusu-button-group',
    exportAs: 'durusuButtonGroup',
    template: '<ng-content />',
    styleUrl: './button-group.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        role: 'group',
        '[class]': '_hostClasses()'
    },
    providers: [{ provide: DURUSU_BUTTON_GROUP, useExisting: forwardRef(() => ButtonGroup) }]
})
export class ButtonGroup implements ButtonGroupContext {
    private readonly _config = injectButtonGroupConfig();

    /** Appearance of every button, which wins over a button's own. Defaults to the config's. */
    readonly appearanceInput = input<ButtonGroupAppearance | undefined>(undefined, {
        // Aliased, since `appearance` is the resolved one the buttons read.
        // eslint-disable-next-line @angular-eslint/no-input-rename
        alias: 'appearance'
    });

    /** Colour of a button that sets none. */
    readonly color = input<ColorWithNeutral | undefined>(undefined);

    /** Size of every button, which wins over a button's own. Defaults to the config's. */
    readonly sizeInput = input<Size | undefined>(undefined, {
        // Aliased, since `size` is the resolved one the buttons read.
        // eslint-disable-next-line @angular-eslint/no-input-rename
        alias: 'size'
    });

    /** Orientation of the group. */
    readonly orientation = input('horizontal', { transform: valueOr<Orientation>('horizontal') });

    /** Whether every button is disabled. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /** Resolved appearance. One the group does not take falls back with a warning. */
    readonly appearance = computed<ButtonGroupAppearance>(() => {
        const given = this.appearanceInput() ?? this._config.appearance;
        if (isButtonGroupAppearance(given)) return given;
        const fallback = isButtonGroupAppearance(this._config.appearance)
            ? this._config.appearance
            : 'outlined';
        devWarning(unsupportedAppearanceWarning(String(given), fallback, Object.keys(APPEARANCES)));
        return fallback;
    });

    /** Resolved size. */
    readonly size = computed(() => this.sizeInput() ?? this._config.size);

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-button-group',
            modifiers: [this.appearance(), this.orientation(), this.disabled() && 'disabled']
        })
    );
}

/** Appearances a button group takes. */
const APPEARANCES: Readonly<Record<ButtonGroupAppearance, true>> = {
    filled: true,
    tonal: true,
    raised: true,
    outlined: true
};

/** Whether a value is a button group appearance. */
function isButtonGroupAppearance(value: unknown): value is ButtonGroupAppearance {
    return typeof value === 'string' && Object.prototype.hasOwnProperty.call(APPEARANCES, value);
}
