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
import { getDirection } from '@durusu/base/bidi';
import { FitText } from '@durusu/base/observers';
import { Size, classMap, sizeAttribute } from '@durusu/ui/common';
import { MeterGroupBase, MeterGroupPart } from '@durusu/ui/meter-group';
import { CircularMeterLabelPosition } from '@durusu/ui/circular-meter';
import { Tooltip, TooltipPosition } from '@durusu/ui/tooltip';
import { injectCircularMeterGroupConfig } from './circular-meter-group-config';
import { CircularMeterGroupIcon } from './circular-meter-group-slots';

/** A part as the ring draws it. */
interface CircularMeterGroupArc extends MeterGroupPart {
    /** Start of its arc, in hundredths of the ring from the top. */
    from: number;
    /** Length of its arc, in hundredths of the ring. */
    length: number;
    /** Middle of its arc as a share of a turn, where its tooltip points. */
    middle: number;
    /** Side of the ring its tooltip stands on. */
    side: TooltipPosition;
}

/** Component that shows several parts of one whole as arcs around a ring, with a legend. */
@Component({
    selector: 'durusu-circular-meter-group',
    exportAs: 'durusuCircularMeterGroup',
    templateUrl: './circular-meter-group.html',
    styleUrl: './circular-meter-group.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    imports: [FitText, NgTemplateOutlet, Tooltip],
    host: {
        '[class]': '_hostClasses()',
        '[style.--_taken]': '_taken()',
        '(mouseenter)': '_readDirection()'
    }
})
export class CircularMeterGroup extends MeterGroupBase {
    protected readonly _config = injectCircularMeterGroupConfig();
    protected readonly _selector = 'durusu-circular-meter-group';

    /** Size of the ring. A small ring writes its label beside it. */
    readonly size = input<Size | undefined, Size | null | undefined>(undefined, {
        transform: sizeAttribute
    });

    /** Place of the label at the medium and large sizes. Defaults to the config's. */
    readonly labelPosition = input<CircularMeterLabelPosition | undefined>(undefined);

    /** Whether the ring has been drawn once, so its parts grow from zero. */
    private readonly _appeared = signal(false);

    /** Whether the group is right to left, which turns `end` to the left. */
    private readonly _rtl = signal(false);

    protected readonly _size = computed(() => this.size() ?? this._config.size);

    /** Icon the page draws in the middle of the ring, in place of the total. */
    protected readonly _iconTemplate = contentChild(CircularMeterGroupIcon);

    /** Whether the label is written inside the ring: not in a small one, nor with an icon. */
    protected readonly _labelInside = computed(
        () =>
            !this._iconTemplate() &&
            this._size() !== 'small' &&
            (this.labelPosition() ?? this._config.labelPosition) === 'inside'
    );

    /** Whether the label is written under the total: inside the ring, or outside with an icon. */
    protected readonly _labelWithTotal = computed(
        () => this._labelInside() || !!this._iconTemplate()
    );

    /** Whether the total, or the label with it, is written. */
    protected readonly _hasText = computed(
        () => this._showValue() || (this._labelWithTotal() && !!this.label())
    );

    /** Parts as the ring draws them, nothing until it first appears. */
    protected readonly _arcs = computed<CircularMeterGroupArc[]>(() => {
        const appeared = this._appeared();
        const rtl = this._rtl();
        return this._parts().map(part => {
            const middle = part.start + part.share / 2;
            return {
                ...part,
                from: appeared ? round(part.start * 100) : 0,
                length: appeared ? round(part.share * 100) : 0,
                middle,
                side: sideAt(middle, rtl)
            };
        });
    });

    /** Share of the ring the parts cover as drawn, nothing until it first appears. */
    protected readonly _taken = computed(() => (this._appeared() ? round(1 - this._rest()) : 0));

    /** Items whose colours the two round ends take, or none when the parts close the ring. */
    protected readonly _ends = computed(() => {
        const drawn = this._parts().filter(part => part.share > 0);
        const first = drawn[0];
        const last = drawn[drawn.length - 1];
        if (!first || !last || !this._rest() || !this._appeared()) return null;
        return { first: first.item, last: last.item };
    });

    /** ID of the mask that rounds the two ends. */
    protected readonly _maskId = `${inject(IdGenerator).nextId('duc-circular-meter-group')}-ends`;

    /** Joins between parts as shares of a turn, drawn only in forced colours. */
    protected readonly _joins = computed(() => {
        const drawn = this._parts().filter(part => part.share > 0);
        const joins = drawn.slice(1).map(part => part.start);
        if (!this._rest() && drawn.length > 1) joins.push(0);
        return joins;
    });

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-circular-meter-group',
            modifiers: [
                this._size(),
                this._legend() === 'start' && 'legend-start',
                this._labelInside() && 'label-inside',
                !!this._iconTemplate() && 'with-icon',
                !!this._hovered() && 'hovering'
            ]
        })
    );

    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    constructor() {
        super();
        afterNextRender(() => {
            this._readDirection();
            // Reading layout settles the empty style first, so the parts grow from zero.
            this._host.getBoundingClientRect();
            this._appeared.set(true);
        });
    }

    /** Reads the direction, which may have changed since the tooltips were last placed. */
    protected _readDirection(): void {
        this._rtl.set(getDirection(this._host) === 'rtl');
    }
}

/** Returns the tooltip side of a point. The ring doesn't mirror, so right is `start` in RTL. */
function sideAt(turn: number, rtl: boolean): TooltipPosition {
    const at = turn - Math.floor(turn);
    if (at < 0.125 || at >= 0.875) return 'top';
    if (at < 0.375) return rtl ? 'start' : 'end';
    if (at < 0.625) return 'bottom';
    return rtl ? 'end' : 'start';
}

/** Rounds a share, so float error doesn't reach the markup. */
function round(share: number): number {
    return Math.round(share * 1e6) / 1e6;
}
