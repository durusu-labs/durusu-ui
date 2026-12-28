import { Directive, inject, TemplateRef } from '@angular/core';

/** What a progress bar's track template draws from. */
export interface ProgressBarTrackState {
    /** Filled share of the track, from 0 to 100. */
    readonly fill: number;
    /** Loaded share ahead of the fill, from 0 to 100, if there is one. */
    readonly buffer: number | undefined;
    /** Whether progress is unknown, which the template draws in its own way. */
    readonly indeterminate: boolean;
    /** Whether the bar is disabled. */
    readonly disabled: boolean;
}

/** Data the track's template is given. */
export interface ProgressBarTrackContext {
    readonly $implicit: ProgressBarTrackState;
}

/** Template that draws the whole track, in place of the track and its fill. */
@Directive({ selector: 'ng-template[progressBarTrack]' })
export class ProgressBarTrack {
    /** @docs-private */
    readonly template = inject<TemplateRef<ProgressBarTrackContext>>(TemplateRef);

    /** Types the template's context. */
    static ngTemplateContextGuard(
        _directive: ProgressBarTrack,
        _context: unknown
    ): _context is ProgressBarTrackContext {
        return true;
    }
}
