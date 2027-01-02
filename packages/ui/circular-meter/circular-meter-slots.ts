import { Directive, inject, TemplateRef } from '@angular/core';
import { MeterState } from '@durusu/base/meter';

/** What a circular meter's track template draws from. */
export interface CircularMeterTrackState {
    /** Filled share of the ring, from 0 to 100. */
    readonly fill: number;
    /** Value of the meter, held within its range. */
    readonly value: number;
    /** How good the value is. */
    readonly state: MeterState;
}

/** Data the track's template is given. */
export interface CircularMeterTrackContext {
    readonly $implicit: CircularMeterTrackState;
}

/** Template that draws the whole track, in place of the track and its fill. */
@Directive({ selector: 'ng-template[circularMeterTrack]' })
export class CircularMeterTrack {
    /** @docs-private */
    readonly template = inject<TemplateRef<CircularMeterTrackContext>>(TemplateRef);

    /** Types the template's context. */
    static ngTemplateContextGuard(
        _directive: CircularMeterTrack,
        _context: unknown
    ): _context is CircularMeterTrackContext {
        return true;
    }
}

/** Data the icon's template is given. */
export interface CircularMeterIconContext {
    /** Value of the meter, held within its range. */
    readonly $implicit: number;
    /** How good the value is. */
    readonly state: MeterState;
}

/** Template that draws an icon in the middle of the ring. The value is then written with the label. */
@Directive({ selector: 'ng-template[circularMeterIcon]' })
export class CircularMeterIcon {
    /** @docs-private */
    readonly template = inject<TemplateRef<CircularMeterIconContext>>(TemplateRef);

    /** Types the template's context. */
    static ngTemplateContextGuard(
        _directive: CircularMeterIcon,
        _context: unknown
    ): _context is CircularMeterIconContext {
        return true;
    }
}
