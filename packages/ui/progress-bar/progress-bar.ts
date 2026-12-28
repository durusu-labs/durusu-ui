import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    inject,
    input,
    LOCALE_ID,
    ViewEncapsulation
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { IdGenerator } from '@durusu/base/a11y';
import { ProgressBase, ProgressIndicator } from '@durusu/base/progress';
import { optionalStringAttribute, percentAttribute } from '@durusu/base/utils';
import { Color, classMap, colorAttribute } from '@durusu/ui/common';
import { injectProgressBarConfig } from './progress-bar-config';
import { unnamedProgressBarWarning } from './progress-bar-errors';
import { ProgressBarTrack, ProgressBarTrackContext } from './progress-bar-slots';

/** Returns the transform that slides a track-wide part in from its start to `value`. */
function slideTo(value: number): string {
    return `translateX(${String(value - 100)}%)`;
}

/** Component that shows a task's progress as a filling track, or activity as a moving segment. */
@Component({
    selector: 'durusu-progress-bar',
    imports: [NgTemplateOutlet],
    exportAs: 'durusuProgressBar',
    templateUrl: './progress-bar.html',
    styleUrl: './progress-bar.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        '[class]': '_hostClasses()',
        '[attr.aria-label]': 'ariaLabel() || null',
        '[attr.aria-labelledby]': '_ariaLabelledby()'
    }
})
export class ProgressBar extends ProgressBase {
    protected readonly _config = injectProgressBarConfig();
    protected get _indicator(): ProgressIndicator {
        return this._trackTemplate()
            ? { className: 'duc-progress-bar__custom-track', property: '--duc-progress-bar-fill' }
            : { className: 'duc-progress-bar__fill', property: 'transform' };
    }
    private readonly _percent = new Intl.NumberFormat(inject(LOCALE_ID), {
        style: 'percent',
        maximumFractionDigits: 0
    });

    /** ID of the label that names the bar. */
    protected readonly _labelId = `${inject(IdGenerator).nextId('duc-progress-bar')}-label`;

    /** Loaded amount ahead of `value`, from 0 to 100, filled beneath it. Determinate only. */
    readonly bufferValue = input<number | undefined, number | string | null | undefined>(
        undefined,
        { transform: percentAttribute }
    );

    /** Colour role of the fill. Defaults to the config's. */
    readonly color = input<Color | undefined, Color | null | undefined>(undefined, {
        transform: colorAttribute
    });

    /** Label shown above the track, which names the bar. */
    readonly label = input<string | undefined, string | null | undefined>(undefined, {
        transform: optionalStringAttribute
    });

    /** Whether a determinate bar shows its value above the track. */
    readonly showValue = input(false, { transform: booleanAttribute });

    /** Whether the bar is greyed and still. There is no ARIA state for it. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /** Track drawn by the page, in place of the track and its fill. */
    protected readonly _trackTemplate = contentChild(ProgressBarTrack);

    /** What the track's template is given. */
    protected readonly _trackContext = computed<ProgressBarTrackContext>(() => ({
        $implicit: {
            fill: this._value(),
            buffer: this._indeterminate() ? undefined : this.bufferValue(),
            indeterminate: this._indeterminate(),
            disabled: this.disabled()
        }
    }));

    protected readonly _fillTransform = computed(() => slideTo(this._value()));

    /** Transform that holds the fill's image still on the track while the fill slides. */
    protected readonly _imageTransform = computed(
        () => `translateX(${String(100 - this._value())}%)`
    );

    /** Whether a buffer fills in beneath the value. */
    protected readonly _buffered = computed(
        () => this.bufferValue() !== undefined && !this._indeterminate()
    );

    protected readonly _bufferTransform = computed(() => slideTo(this.bufferValue() ?? 0));

    /** Value shown in the row above, if any. */
    protected readonly _shownValue = computed(() => {
        if (this.valueText() !== undefined) return this.valueText();
        if (!this.showValue() || this._indeterminate()) return undefined;
        return this._valueText() ?? this._percent.format(this._value() / 100);
    });

    protected readonly _hasHeader = computed(
        () => this.label() !== undefined || this._shownValue() !== undefined
    );

    /** Your `aria-labelledby`, else the label's, unless `aria-label` names the bar. */
    protected readonly _ariaLabelledby = computed(() => {
        const labelledby = this.ariaLabelledby();
        if (labelledby) return labelledby;
        return this.label() !== undefined && !this.ariaLabel() ? this._labelId : null;
    });

    protected readonly _hostClasses = computed(() => {
        const color = this.color() ?? this._config.color;
        return classMap({
            block: 'duc-progress-bar',
            modifiers: [
                color,
                this._indeterminate() && 'indeterminate',
                this.disabled() && 'disabled'
            ]
        });
    });

    protected _unnamedWarning(): string {
        return unnamedProgressBarWarning();
    }
}
