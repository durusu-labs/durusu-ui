import { Directive, inject, TemplateRef } from '@angular/core';

/** What a circular progress's track template draws from. */
export interface CircularProgressTrackState {
    /** Filled share of the ring, from 0 to 100. */
    readonly fill: number;
    /** Whether progress is unknown, which the template draws in its own way. */
    readonly indeterminate: boolean;
}

/** Data the track's template is given. */
export interface CircularProgressTrackContext {
    readonly $implicit: CircularProgressTrackState;
}

/** Template that draws the whole track, in place of the track and its fill. */
@Directive({ selector: 'ng-template[circularProgressTrack]' })
export class CircularProgressTrack {
    /** @docs-private */
    readonly template = inject<TemplateRef<CircularProgressTrackContext>>(TemplateRef);

    /** Types the template's context. */
    static ngTemplateContextGuard(
        _directive: CircularProgressTrack,
        _context: unknown
    ): _context is CircularProgressTrackContext {
        return true;
    }
}
