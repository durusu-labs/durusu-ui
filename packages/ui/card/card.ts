import {
    ChangeDetectionStrategy,
    Component,
    computed,
    Directive,
    effect,
    ElementRef,
    inject,
    input,
    isDevMode,
    ViewEncapsulation
} from '@angular/core';
import { devWarning } from '@durusu/base/utils';
import { classMap, Size, sizeAttribute } from '@durusu/ui/common';
import { injectCardConfig } from './card-config';
import { nestedRaisedCardWarning } from './card-errors';
import {
    alignAttribute,
    appearanceAttribute,
    CardActionsAlign,
    CardAppearance,
    CardAppearanceAttribute
} from './card-types';

/** Static surface grouping content about one subject. Takes a link's states when wrapped in one. */
@Component({
    // Element or attribute, so the host can keep its semantics.
    selector: 'durusu-card, [durusuCard]',
    exportAs: 'durusuCard',
    template: '<ng-content />',
    styleUrl: './card.scss',
    host: { '[class]': '_hostClasses()' },
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class Card {
    private readonly _config = injectCardConfig();
    private readonly _element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _parent = inject(Card, { optional: true, skipSelf: true });

    /** Appearance of the card. Defaults to the attribute's value, then the config's. */
    readonly appearance = input<CardAppearance | undefined, CardAppearanceAttribute>(undefined, {
        transform: appearanceAttribute
    });

    /** Appearance from the `durusuCard` attribute's value. Empty is unset. */
    readonly appearanceAttribute = input<CardAppearance | undefined, CardAppearanceAttribute>(
        undefined,
        { alias: 'durusuCard', transform: appearanceAttribute }
    );

    /** Appearance in effect. */
    protected readonly _appearance = computed(
        () => this.appearance() ?? this.appearanceAttribute() ?? this._config.appearance
    );

    protected readonly _hostClasses = computed(() =>
        classMap({ block: 'duc-card', modifiers: [this._appearance()] })
    );

    constructor() {
        if (isDevMode()) this._warnOfNestedRaisedCards();
    }

    /** Warns once when a raised card is nested inside another raised card. */
    private _warnOfNestedRaisedCards(): void {
        const parent = this._parent;
        if (!parent) return;
        let warned = false;
        effect(() => {
            const nested = this._appearance() === 'raised' && parent._appearance() === 'raised';
            if (nested && !warned) {
                warned = true;
                devWarning(nestedRaisedCardWarning(), this._element);
            }
        });
    }
}

/** Title of a card. Use the heading level the page needs. */
@Directive({
    selector: '[cardTitle]',
    host: { class: 'duc-card__title' }
})
export class CardTitle {}

/** Line that goes with the title, below it or above it as an eyebrow. */
@Directive({
    selector: '[cardSubtitle]',
    host: { class: 'duc-card__subtitle' }
})
export class CardSubtitle {}

/** Leading image, initials or icon in the header. Not needed for `<durusu-avatar>`. */
@Directive({
    selector: '[cardAvatar]',
    host: { class: 'duc-card__avatar' }
})
export class CardAvatar {}

/** Header row of a card: avatar, title and subtitle, then trailing content. */
@Component({
    // Attribute selector so the slot can go on the element the page needs.
    // eslint-disable-next-line @angular-eslint/component-selector
    selector: '[cardHeader]',
    template: `
        <ng-content select="durusu-avatar, [cardAvatar]" />
        <div class="duc-card__header-text">
            <ng-content select="[cardTitle], [cardSubtitle]" />
        </div>
        <ng-content />
    `,
    host: { class: 'duc-card__header' },
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class CardHeader {}

/** Image in a card: a full-bleed band, or a square thumbnail in the header. */
@Directive({
    selector: '[cardImage]',
    host: { '[class]': '_hostClasses()' }
})
export class CardImage {
    /** Height of the image. Defaults to `'medium'`. */
    readonly size = input<Size, Size | null | undefined>('medium', {
        transform: value => sizeAttribute(value) ?? 'medium'
    });

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-card',
            element: 'image',
            modifiers: [this.size()]
        })
    );
}

/** Body of a card. */
@Directive({
    selector: '[cardContent]',
    host: { class: 'duc-card__content' }
})
export class CardContent {}

/** Secondary text at the bottom of a card, such as a date or a source. */
@Directive({
    selector: '[cardFooter]',
    host: {
        class: 'duc-card__footer'
    }
})
export class CardFooter {}

/** Row of buttons and links, pushed to the bottom of the card. */
@Directive({
    selector: '[cardActions]',
    host: {
        '[class]': '_hostClasses()',
        // `align` is also a legacy HTML attribute.
        '[attr.align]': 'null'
    }
})
export class CardActions {
    /** Alignment of the actions along the row. Defaults to `'start'`. */
    readonly align = input<CardActionsAlign, CardActionsAlign | null | undefined>('start', {
        transform: alignAttribute
    });

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-card',
            element: 'actions',
            modifiers: [`align-${this.align()}`]
        })
    );
}
