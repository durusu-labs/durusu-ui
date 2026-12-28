import { Directive, inject, TemplateRef } from '@angular/core';
import { MeterState } from '@durusu/base/meter';

/** What a meter's track template draws from. */
export interface MeterTrackState {
    /** Filled share of the track, from 0 to 100. */
    readonly fill: number;
    /** Value of the meter, held within its range. */
    readonly value: number;
    /** How good the value is. */
    readonly state: MeterState;
}

/** Data the track's template is given. */
export interface MeterTrackContext {
    readonly $implicit: MeterTrackState;
}

/** Template that draws the whole track, in place of the track and its fill. */
@Directive({ selector: 'ng-template[meterTrack]' })
export class MeterTrack {
    /** @docs-private */
    readonly template = inject<TemplateRef<MeterTrackContext>>(TemplateRef);

    /** Types the template's context. */
    static ngTemplateContextGuard(
        _directive: MeterTrack,
        _context: unknown
    ): _context is MeterTrackContext {
        return true;
    }
}
