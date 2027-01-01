import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChildren,
    effect,
    ElementRef,
    forwardRef,
    inject,
    input,
    signal,
    untracked,
    ViewEncapsulation
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { IdGenerator } from '@durusu/base/a11y';
import { valueOr } from '@durusu/base/utils';
import { classMap } from '@durusu/ui/common';
import { CarouselSlideContent, CarouselStagger } from './carousel-slots';
import { DURUSU_CAROUSEL, DURUSU_CAROUSEL_SLIDE, spanAttribute } from './carousel-types';

/** Component for a single slide of a carousel. */
@Component({
    selector: 'durusu-carousel-slide',
    exportAs: 'durusuCarouselSlide',
    imports: [NgTemplateOutlet],
    template: `<ng-content />
        @if (_lazyTemplate(); as template) {
            <ng-container [ngTemplateOutlet]="template" />
        }`,
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    providers: [{ provide: DURUSU_CAROUSEL_SLIDE, useExisting: forwardRef(() => CarouselSlide) }],
    host: {
        '[class]': '_hostClasses()',
        role: 'group',
        '[id]': 'id',
        '[attr.aria-roledescription]': '_carousel._slideRole',
        '[attr.aria-label]': '_name()',
        '[style.--_span]': 'span() === 1 ? null : span()',
        '[attr.inert]': '_fade() === "out" ? "" : null'
    }
})
export class CarouselSlide {
    /** Classes on the host. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-carousel-slide',
            modifiers: [
                ['current', this._current()],
                ['in-view', this._inView()],
                ['flush', this.flush()],
                ['staggered', this._staggers().length > 0]
            ]
        })
    );

    protected readonly _carousel = inject(DURUSU_CAROUSEL);

    /** Unique ID of the slide. */
    readonly id: string = inject(IdGenerator).nextId('duc-carousel-slide');

    /** @docs-private */
    readonly _element: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** Label of the slide, announced before its position. */
    readonly label = input('', { transform: valueOr('') });

    /** Number of slide widths the slide spans. */
    readonly span = input(1, { transform: spanAttribute });

    /** Whether the slide has no padding. */
    readonly flush = input(false, { transform: booleanAttribute });

    // Filtered below so that slides of nested carousels keep their own.
    private readonly _contents = contentChildren(CarouselSlideContent, { descendants: true });
    private readonly _allStaggers = contentChildren(CarouselStagger, { descendants: true });

    /**
     * Staggered parts of this slide, in order.
     * @docs-private
     */
    readonly _staggers = computed(() =>
        this._allStaggers().filter(stagger => stagger._slide === this)
    );
    private readonly _content = computed(() =>
        this._contents().find(content => content._slide === this)
    );

    protected readonly _index = computed(() => {
        this._carousel._count();
        return this._carousel._indexOf(this);
    });

    protected readonly _current = computed(() => this._carousel._current() === this._index());

    protected readonly _inView = computed(() => this._carousel._inView(this._index()));

    /**
     * State of the slide in the `fade` effect: the one shown, or one faded out. `null` in others.
     * @docs-private
     */
    readonly _fade = computed(() =>
        this._carousel._effect() !== 'fade' ? null : this._current() ? 'in' : 'out'
    );

    protected readonly _name = computed(() =>
        this._carousel._slideLabel(this._index(), this.label())
    );

    /** Whether the lazy content has rendered. It stays once rendered. */
    private readonly _loaded = signal(false);

    /** Template of the lazy content, once loaded. */
    protected readonly _lazyTemplate = computed(() =>
        this._loaded() ? this._content()?.template : null
    );

    constructor() {
        effect(() => {
            if (this._loaded()) return;
            const index = this._index();
            if (index >= 0 && this._carousel._near(index)) untracked(() => this._loaded.set(true));
        });
    }
}
