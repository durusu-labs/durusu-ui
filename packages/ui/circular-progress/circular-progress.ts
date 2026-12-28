import {
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    inject,
    input,
    ViewEncapsulation
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { IdGenerator } from '@durusu/base/a11y';
import { ProgressBase, ProgressIndicator } from '@durusu/base/progress';
import { Size, classMap, colorAttribute, sizeAttribute } from '@durusu/ui/common';
import { injectCircularProgressConfig } from './circular-progress-config';
import { unnamedCircularProgressWarning } from './circular-progress-errors';
import { CircularProgressColor } from './circular-progress-types';
import { CircularProgressTrack, CircularProgressTrackContext } from './circular-progress-slots';

/** Transforms an input value to a circular progress colour: `'current'` or a colour role. */
function circularProgressColorAttribute(
    value: CircularProgressColor | null | undefined
): CircularProgressColor | undefined {
    return value === 'current' ? value : colorAttribute(value);
}

/** Hundredths of the ring the track runs under each arc end, hiding the anti-aliased seam. */
const TRACK_OVERLAP = 1;

/** Component that shows loading as a turning arc, or progress as an arc filling clockwise. */
@Component({
    selector: 'durusu-circular-progress',
    imports: [NgTemplateOutlet],
    exportAs: 'durusuCircularProgress',
    templateUrl: './circular-progress.html',
    styleUrl: './circular-progress.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        '[class]': '_hostClasses()',
        '[attr.aria-label]': 'ariaLabel() || null',
        '[attr.aria-labelledby]': 'ariaLabelledby() || null'
    }
})
export class CircularProgress extends ProgressBase {
    protected readonly _config = injectCircularProgressConfig();
    protected get _indicator(): ProgressIndicator {
        return this._trackTemplate()
            ? {
                  className: 'duc-circular-progress__custom-track',
                  property: '--duc-circular-progress-fill'
              }
            : { className: 'duc-circular-progress__arc', property: 'stroke-dashoffset' };
    }

    /** IDs of the shapes that cut the track, the arc and the turning arc out of their paint. */
    private readonly _id = inject(IdGenerator).nextId('duc-circular-progress');
    protected readonly _trackMaskId = `${this._id}-track`;
    protected readonly _arcMaskId = `${this._id}-arc`;
    protected readonly _sweepMaskId = `${this._id}-sweep`;

    /** Size of the circular progress. Defaults to the config's. */
    readonly size = input<Size | undefined, Size | null | undefined>(undefined, {
        transform: sizeAttribute
    });

    /** Colour of the arc: a role, or `'current'` for the content's. Defaults to the config's. */
    readonly color = input<
        CircularProgressColor | undefined,
        CircularProgressColor | null | undefined
    >(undefined, { transform: circularProgressColorAttribute });

    /** Track drawn by the page, in place of the track and its fill. */
    protected readonly _trackTemplate = contentChild(CircularProgressTrack, {
        // Not that of a ring placed inside this one.
        descendants: false
    });

    /** What the track's template is given. */
    protected readonly _trackContext = computed<CircularProgressTrackContext>(() => ({
        $implicit: {
            fill: this._value(),
            indeterminate: this._indeterminate()
        }
    }));

    /** Whether the determinate arc has come to rest. On its way, it is drawn as it travels. */
    private readonly _atRest = computed(() => !this._indeterminate() && !this._moving());

    /** Whether the arc is hidden at rest on 0, where its end would paint a hairline. */
    protected readonly _arcOpacity = computed(() =>
        this._atRest() && this._value() === 0 ? 0 : null
    );

    /** Whether the arc is undashed at rest on 100, so the ring closes with no seam. */
    protected readonly _arcDashArray = computed(() =>
        this._atRest() && this._value() === 100 ? 'none' : null
    );

    /** Offset that draws `value` of the 100-long arc. */
    protected readonly _dashOffset = computed(() => 100 - this._value());

    /** Track dash: from `value` to the end, overlapping each arc end by `TRACK_OVERLAP`. */
    protected readonly _trackDashArray = computed(() => {
        const value = this._value();
        if (value === 100) return '0 100';
        return `${String(100 - value + 2 * TRACK_OVERLAP)} 100`;
    });

    protected readonly _trackDashOffset = computed(() => TRACK_OVERLAP - this._value());

    protected readonly _hostClasses = computed(() => {
        const color = this.color() ?? this._config.color;
        return classMap({
            block: 'duc-circular-progress',
            modifiers: [
                // Primary is the base, with no class, so overrides above still win.
                color !== 'primary' && color,
                this.size() ?? this._config.size,
                this._indeterminate() && 'indeterminate'
            ]
        });
    });

    protected _unnamedWarning(): string {
        return unnamedCircularProgressWarning();
    }
}
