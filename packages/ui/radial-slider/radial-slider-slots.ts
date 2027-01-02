import { Directive, inject, TemplateRef } from '@angular/core';

/** Data the thumb's template is given. */
export interface RadialSliderThumbContext {
    /** Value of the radial slider. */
    readonly $implicit: number;
    /** Whether the thumb is pressed. */
    readonly pressed: boolean;
}

/**
 * Template that draws the thumb in place of the disc, such as an emoji or a picture,
 * centred on the thumb's place on the arc.
 */
@Directive({ selector: 'ng-template[radialSliderThumb]' })
export class RadialSliderThumb {
    /** @docs-private */
    readonly template = inject<TemplateRef<RadialSliderThumbContext>>(TemplateRef);

    /** Types the template's context. */
    static ngTemplateContextGuard(
        _directive: RadialSliderThumb,
        _context: unknown
    ): _context is RadialSliderThumbContext {
        return true;
    }
}

/** Template that draws an icon on the thumb's disc. */
@Directive({ selector: 'ng-template[radialSliderThumbIcon]' })
export class RadialSliderThumbIcon {
    /** @docs-private */
    readonly template = inject<TemplateRef<RadialSliderThumbContext>>(TemplateRef);

    /** Types the template's context. */
    static ngTemplateContextGuard(
        _directive: RadialSliderThumbIcon,
        _context: unknown
    ): _context is RadialSliderThumbContext {
        return true;
    }
}

/** What a radial slider's track template draws from. */
export interface RadialSliderTrackState {
    /** Start of the fill along the track, from 0 to 100. */
    readonly start: number;
    /** End of the fill along the track, from 0 to 100. */
    readonly end: number;
    /** Whether the radial slider is disabled. */
    readonly disabled: boolean;
    /** Whether the radial slider shows as invalid. */
    readonly invalid: boolean;
}

/** Data the track's template is given. */
export interface RadialSliderTrackContext {
    readonly $implicit: RadialSliderTrackState;
}

/** Template that draws the whole track, in place of the track and its fill. */
@Directive({ selector: 'ng-template[radialSliderTrack]' })
export class RadialSliderTrack {
    /** @docs-private */
    readonly template = inject<TemplateRef<RadialSliderTrackContext>>(TemplateRef);

    /** Types the template's context. */
    static ngTemplateContextGuard(
        _directive: RadialSliderTrack,
        _context: unknown
    ): _context is RadialSliderTrackContext {
        return true;
    }
}

/** Data the icon's template is given. */
export interface RadialSliderIconContext {
    /** Value of the radial slider. */
    readonly $implicit: number;
}

/** Template that draws an icon in the middle of the dial. The value is then written under the dial. */
@Directive({ selector: 'ng-template[radialSliderIcon]' })
export class RadialSliderIcon {
    /** @docs-private */
    readonly template = inject<TemplateRef<RadialSliderIconContext>>(TemplateRef);

    /** Types the template's context. */
    static ngTemplateContextGuard(
        _directive: RadialSliderIcon,
        _context: unknown
    ): _context is RadialSliderIconContext {
        return true;
    }
}
