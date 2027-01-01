import {
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    contentChildren,
    Directive,
    effect,
    ElementRef,
    inject,
    input,
    isDevMode,
    untracked,
    ViewEncapsulation
} from '@angular/core';
import { IdGenerator } from '@durusu/base/a11y';
import {
    optionalBooleanAttribute,
    optionalStringAttribute,
    devWarning,
    textOr
} from '@durusu/base/utils';
import { Orientation, classMap, orientationAttribute } from '@durusu/ui/common';
import { injectDividerConfig } from './divider-config';
import {
    namedContentWarning,
    unprojectedPartWarning,
    verticalContentWarning
} from './divider-errors';
import { DividerPosition } from './divider-types';

/** What a boolean input takes: a binding, or a static attribute's string. */
type BooleanInput = boolean | string | null | undefined;

/** Directive that puts a label in a horizontal divider's line, which names the divider. */
@Directive({
    selector: '[dividerLabel]',
    host: {
        '[class]': '_hostClasses()',
        '[id]': 'id()'
    }
})
export class DividerLabel {
    /** The host's classes. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-divider',
            element: 'label',
            modifiers: [this._position()]
        })
    );

    private readonly _generatedId = inject(IdGenerator).nextId('duc-divider-label');

    /** ID of the label, which names its divider. */
    readonly id = input(this._generatedId, { transform: textOr(this._generatedId) });

    /** @docs-private */
    readonly _element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /**
     * Divider that the label belongs to.
     * @docs-private
     */
    readonly _divider = inject(Divider, { optional: true });

    protected readonly _position = computed(() => this._divider?._labelPosition() ?? 'center');
}

/** Directive that puts other content in a horizontal divider's line, at start, centre or end. */
@Directive({
    selector: '[dividerContent]',
    host: {
        '[class]': '_hostClasses()'
    }
})
export class DividerContent {
    /** The host's classes. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-divider',
            element: 'content',
            modifiers: [this.position()]
        })
    );

    /** @docs-private */
    readonly _element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /**
     * Divider that the content belongs to.
     * @docs-private
     */
    readonly _divider = inject(Divider, { optional: true });

    /** Where the content sits along the line. A bare attribute is the centre. */
    readonly position = input<DividerPosition, DividerPosition | '' | null | undefined>('center', {
        alias: 'dividerContent',
        transform: (value: DividerPosition | '' | null | undefined) => value || 'center'
    });
}

/** Component that draws a hairline between content, horizontally or vertically. */
@Component({
    selector: 'durusu-divider',
    exportAs: 'durusuDivider',
    template: '<ng-content select="[dividerLabel], [dividerContent]" />',
    styleUrl: './divider.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        '[class]': '_hostClasses()',
        '[attr.role]': '_role()',
        // Horizontal is a separator's own orientation: said only when vertical.
        '[attr.aria-orientation]': '_role() === "separator" && _vertical() ? "vertical" : null',
        '[attr.aria-label]': '_role() === "separator" ? (ariaLabel() ?? null) : null',
        // A separator's content is not read, so its label names it instead.
        '[attr.aria-labelledby]':
            '_role() === "separator" && !ariaLabel() ? (_label()?.id() ?? null) : null'
    }
})
export class Divider {
    private readonly _config = injectDividerConfig();

    /** Orientation of the divider: across its block, or upright between inline items. */
    readonly orientation = input<Orientation | undefined, Orientation | null | undefined>(
        undefined,
        { transform: orientationAttribute }
    );

    /** Whether a horizontal divider starts at a list's text, past a leading avatar or icon. */
    readonly inset = input<boolean | undefined, BooleanInput>(undefined, {
        transform: optionalBooleanAttribute
    });

    /** Where the label sits along the line: `start`, `center` or `end`. */
    readonly labelAlign = input<DividerPosition | undefined>();

    /** Name of a divider with no label, which makes it a separator. Blank text is no name. */
    readonly ariaLabel = input<string | undefined, string | null | undefined>(undefined, {
        alias: 'aria-label',
        transform: optionalStringAttribute
    });

    // Its own children only, as its projection: a slot nested deeper is not shown.
    protected readonly _label = contentChild(DividerLabel, { descendants: false });
    private readonly _content = contentChildren(DividerContent);
    // Every slot, however deep, so that a slot that is not shown is warned about.
    private readonly _allLabels = contentChildren(DividerLabel, { descendants: true });
    private readonly _allContent = contentChildren(DividerContent, { descendants: true });

    /**
     * Where the label sits.
     * @docs-private
     */
    readonly _labelPosition = computed(() => this.labelAlign() ?? this._config.labelAlign);

    protected readonly _vertical = computed(() => this.orientation() === 'vertical');

    /** Whether a label or content is laid out in the line: on a horizontal divider only. */
    private readonly _occupied = computed(
        () => !this._vertical() && (!!this._label() || this._content().length > 0)
    );

    /** The host's role: none with content, a separator when named, else decoration. */
    protected readonly _role = computed(() => {
        if (!this._vertical() && this._content().length > 0) return null;
        return this.ariaLabel() || this._label() ? 'separator' : 'presentation';
    });

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-divider',
            modifiers: [
                this.orientation() ?? 'horizontal',
                !this._vertical() && (this.inset() ?? this._config.inset) && 'inset',
                this._occupied() && 'with-content'
            ]
        })
    );

    constructor() {
        if (isDevMode()) {
            const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
            effect(() => {
                const label = this._label();
                const content = this._content();
                const slots = [...this._allLabels(), ...this._allContent()];
                const vertical = this._vertical();
                const named = !!this.ariaLabel();
                untracked(() => {
                    if (vertical && (label || content.length > 0)) {
                        devWarning(verticalContentWarning(), host);
                    }
                    if (!vertical && content.length > 0 && named) {
                        devWarning(namedContentWarning(), host);
                    }
                    if (
                        slots.some(
                            // Skips the slots of a divider nested in the content.
                            slot => slot._divider === this && slot._element.parentElement !== host
                        )
                    ) {
                        devWarning(unprojectedPartWarning(), host);
                    }
                });
            });
        }
    }
}
