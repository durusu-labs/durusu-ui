import {
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    input,
    ViewEncapsulation
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { MeterBase } from '@durusu/base/meter';
import { optionalBooleanAttribute, roundTo } from '@durusu/base/utils';
import { classMap } from '@durusu/ui/common';
import { injectMeterConfig } from './meter-config';
import { MeterTrack, MeterTrackContext } from './meter-slots';

/** Component that shows a measurement within a known range as a bar. */
@Component({
    selector: 'durusu-meter',
    imports: [NgTemplateOutlet],
    exportAs: 'durusuMeter',
    templateUrl: './meter.html',
    styleUrl: './meter.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        '[class]': '_hostClasses()',
        '[style.--_fraction]': '_fraction()'
    }
})
export class Meter extends MeterBase {
    protected readonly _config = injectMeterConfig();
    protected readonly _selector = 'durusu-meter';

    /** Whether the value and its band are written. Defaults to the config's value. */
    readonly showValue = input(undefined, { transform: optionalBooleanAttribute });

    /** Track drawn by the page, in place of the track and its fill. */
    protected readonly _trackTemplate = contentChild(MeterTrack);

    /** What the track's template is given. */
    protected readonly _trackContext = computed<MeterTrackContext>(() => ({
        $implicit: {
            fill: roundTo(this._fraction() * 100, 2),
            value: this.scale().value,
            state: this.state()
        }
    }));

    protected readonly _showValue = computed(() => this.showValue() ?? this._config.showValue);

    /** Whether the row above the track has anything in it. */
    protected readonly _hasHeader = computed(() => !!this.label() || this._showValue());

    protected readonly _hostClasses = computed(() => {
        const state = this.state();
        return classMap({ block: 'duc-meter', modifiers: [state !== 'none' && state] });
    });
}
