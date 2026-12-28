import { Directive, inject, TemplateRef } from '@angular/core';
import { SliderThumbKey } from './slider-types';

/** Data a thumb's template is given. */
export interface SliderThumbContext {
    /** Value of the thumb. */
    readonly $implicit: number;
    /** Which thumb it is: `single`, or a range's `start` or `end`. */
    readonly key: SliderThumbKey;
    /** Whether the thumb is pressed. */
    readonly pressed: boolean;
}

/**
 * Template that draws the thumb in place of the disc, such as an emoji or a picture. It is drawn
 * once per thumb, centred on the thumb's place.
 */
@Directive({ selector: 'ng-template[sliderThumb]' })
export class SliderThumb {
    /** @docs-private */
    readonly template = inject<TemplateRef<SliderThumbContext>>(TemplateRef);

    /** Types the template's context. */
    static ngTemplateContextGuard(
        _directive: SliderThumb,
        _context: unknown
    ): _context is SliderThumbContext {
        return true;
    }
}

/** Template that draws an icon on the thumb's disc. It is drawn once per thumb. */
@Directive({ selector: 'ng-template[sliderThumbIcon]' })
export class SliderThumbIcon {
    /** @docs-private */
    readonly template = inject<TemplateRef<SliderThumbContext>>(TemplateRef);

    /** Types the template's context. */
    static ngTemplateContextGuard(
        _directive: SliderThumbIcon,
        _context: unknown
    ): _context is SliderThumbContext {
        return true;
    }
}

/** What a slider's track template draws from. */
export interface SliderTrackState {
    /** Start of the fill along the track, from 0 to 100. */
    readonly start: number;
    /** End of the fill along the track, from 0 to 100. */
    readonly end: number;
    /** Whether the slider stands upright, filling from the bottom. */
    readonly vertical: boolean;
    /** Whether the slider is disabled. */
    readonly disabled: boolean;
    /** Whether the slider shows as invalid. */
    readonly invalid: boolean;
}

/** Data the track's template is given. */
export interface SliderTrackContext {
    readonly $implicit: SliderTrackState;
}

/** Template that draws the whole track, in place of the track and its fill. */
@Directive({ selector: 'ng-template[sliderTrack]' })
export class SliderTrack {
    /** @docs-private */
    readonly template = inject<TemplateRef<SliderTrackContext>>(TemplateRef);

    /** Types the template's context. */
    static ngTemplateContextGuard(
        _directive: SliderTrack,
        _context: unknown
    ): _context is SliderTrackContext {
        return true;
    }
}
