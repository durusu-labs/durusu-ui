import { computed, Directive, inject, TemplateRef } from '@angular/core';
import { classMap } from '@durusu/ui/common';
import { CarouselIndicatorContext, DURUSU_CAROUSEL, DURUSU_CAROUSEL_SLIDE } from './carousel-types';

/** Directive that marks a slide's content to render lazily, once it is near the view. */
@Directive({ selector: 'ng-template[carouselSlideContent]' })
export class CarouselSlideContent {
    /** @docs-private */
    readonly template = inject<TemplateRef<unknown>>(TemplateRef);

    /**
     * Slide that contains the content.
     * @docs-private
     */
    readonly _slide = inject(DURUSU_CAROUSEL_SLIDE, { optional: true });
}

/** Directive that replaces each page's dot with a custom indicator, such as a thumbnail. */
@Directive({ selector: 'ng-template[carouselIndicator]' })
export class CarouselIndicator {
    /** @docs-private */
    readonly template = inject<TemplateRef<CarouselIndicatorContext>>(TemplateRef);

    /**
     * Carousel that contains the indicator.
     * @docs-private
     */
    readonly _carousel = inject(DURUSU_CAROUSEL, { optional: true });

    /** Narrows the template context for strict templates. */
    static ngTemplateContextGuard(
        _directive: CarouselIndicator,
        _context: unknown
    ): _context is CarouselIndicatorContext {
        return true;
    }
}

/** Directive that marks a part of a slide to enter on its own in the `fade` effect. */
@Directive({
    selector: '[carouselStagger]',
    host: {
        '[class]': '_hostClasses()',
        '[style.--_stagger-index]': '_index()'
    }
})
export class CarouselStagger {
    /** Classes on the host. Its own slide's state, so a carousel around that one doesn't reach it. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-carousel-stagger',
            modifiers: [
                ['in', this._slide?._fade() === 'in'],
                ['out', this._slide?._fade() === 'out']
            ]
        })
    );

    /**
     * Slide that contains the part.
     * @docs-private
     */
    readonly _slide = inject(DURUSU_CAROUSEL_SLIDE, { optional: true });

    /** Position among the slide's staggered parts, from 0. */
    protected readonly _index = computed(() => {
        const index = this._slide?._staggers().indexOf(this) ?? -1;
        return Math.max(0, index);
    });
}
