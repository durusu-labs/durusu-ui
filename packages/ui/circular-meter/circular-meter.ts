import {
    afterNextRender,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    ElementRef,
    inject,
    input,
    signal,
    ViewEncapsulation
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { IdGenerator } from '@durusu/base/a11y';
import { FitText } from '@durusu/base/observers';
import { MeterBase } from '@durusu/base/meter';
import { roundTo } from '@durusu/base/utils';
import { Size, classMap, sizeAttribute } from '@durusu/ui/common';
import { injectCircularMeterConfig } from './circular-meter-config';
import { CircularMeterLabelPosition } from './circular-meter-types';
import {
    CircularMeterIcon,
    CircularMeterIconContext,
    CircularMeterTrack,
    CircularMeterTrackContext
} from './circular-meter-slots';

/** Component that shows a measurement within a known range as a ring, judged like the meter. */
@Component({
    selector: 'durusu-circular-meter',
    imports: [FitText, NgTemplateOutlet],
    exportAs: 'durusuCircularMeter',
    templateUrl: './circular-meter.html',
    styleUrl: './circular-meter.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        '[class]': '_hostClasses()',
        '[style.--_fraction]': '_drawnFraction()'
    }
})
export class CircularMeter extends MeterBase {
    protected readonly _config = injectCircularMeterConfig();
    protected readonly _selector = 'durusu-circular-meter';

    private readonly _id = inject(IdGenerator).nextId('duc-circular-meter-shape');
    protected readonly _trackMaskId = `${this._id}-track`;
    protected readonly _fillMaskId = `${this._id}-fill`;

    /** Size of the ring. A small ring writes its label beside it. */
    readonly size = input<Size | undefined, Size | null | undefined>(undefined, {
        transform: sizeAttribute
    });

    /** Place of the label at the medium and large sizes. Defaults to the config's. */
    readonly labelPosition = input<CircularMeterLabelPosition | undefined>(undefined);

    /** Whether the ring has been drawn once, so its fill grows from zero. */
    private readonly _appeared = signal(false);

    protected readonly _size = computed(() => this.size() ?? this._config.size);

    /** Icon the page draws in the middle of the ring, in place of the value. */
    protected readonly _iconTemplate = contentChild(CircularMeterIcon);

    /** What the icon's template is given. */
    protected readonly _iconContext = computed<CircularMeterIconContext>(() => ({
        $implicit: this.scale().value,
        state: this.state()
    }));

    /** Whether the label is written inside the ring: not in a small one, nor with an icon. */
    protected readonly _labelInside = computed(
        () =>
            !this._iconTemplate() &&
            this._size() !== 'small' &&
            (this.labelPosition() ?? this._config.labelPosition) === 'inside'
    );

    /** Share of the ring the fill covers, nothing until it first appears. */
    protected readonly _drawnFraction = computed(() => (this._appeared() ? this._fraction() : 0));

    /** Whether the fill is empty, so its round ends draw no dot. */
    protected readonly _empty = computed(() => this._drawnFraction() <= 0);

    /** Track drawn by the page, in place of the track and its fill. */
    protected readonly _trackTemplate = contentChild(CircularMeterTrack);

    /** What the track's template is given. */
    protected readonly _trackContext = computed<CircularMeterTrackContext>(() => ({
        $implicit: {
            fill: roundTo(this._drawnFraction() * 100, 2),
            value: this.scale().value,
            state: this.state()
        }
    }));

    protected readonly _hostClasses = computed(() => {
        const size = this._size();
        const state = this.state();
        return classMap({
            block: 'duc-circular-meter',
            modifiers: [
                size,
                state !== 'none' && state,
                this._labelInside() && 'label-inside',
                !!this._iconTemplate() && 'with-icon'
            ]
        });
    });

    constructor() {
        super();
        const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
        afterNextRender(() => {
            // Reading layout settles the empty style first, so the fill grows from zero.
            host.getBoundingClientRect();
            this._appeared.set(true);
        });
    }
}
