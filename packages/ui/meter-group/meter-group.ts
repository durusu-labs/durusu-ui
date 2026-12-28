import {
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
    ViewEncapsulation
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { classMap, orientationAttribute } from '@durusu/ui/common';
import { Tooltip } from '@durusu/ui/tooltip';
import { injectMeterGroupConfig } from './meter-group-config';
import { MeterGroupBase } from './meter-group-base';

/** Component that shows several parts of one whole on one bar, with a legend. */
@Component({
    selector: 'durusu-meter-group',
    exportAs: 'durusuMeterGroup',
    templateUrl: './meter-group.html',
    styleUrl: './meter-group.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    imports: [NgTemplateOutlet, Tooltip],
    host: { '[class]': '_hostClasses()' }
})
export class MeterGroup extends MeterGroupBase {
    protected readonly _config = injectMeterGroupConfig();
    protected readonly _selector = 'durusu-meter-group';

    /** Direction of the bar. A vertical bar fills from the bottom. Defaults to the config's. */
    readonly orientation = input(undefined, { transform: orientationAttribute });

    /** Whether legend entries wrap in a row or stack. Defaults to the config's. */
    readonly legendOrientation = input(undefined, { transform: orientationAttribute });

    protected readonly _hasHeader = computed(() => !!this.label() || this._showValue());

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-meter-group',
            modifiers: [
                this.orientation() ?? this._config.orientation,
                this._legend() === 'start' && 'legend-start',
                (this.legendOrientation() ?? this._config.legendOrientation) === 'vertical' &&
                    'legend-vertical',
                !!this._hovered() && 'hovering'
            ]
        })
    );
}
