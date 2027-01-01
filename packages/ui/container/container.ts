import {
    ChangeDetectionStrategy,
    Component,
    computed,
    effect,
    ElementRef,
    inject,
    input,
    isDevMode,
    untracked,
    ViewEncapsulation
} from '@angular/core';
import { devWarning, oneOfAttribute, optionalBooleanAttribute } from '@durusu/base/utils';
import { Size, classMap, sizeAttribute } from '@durusu/ui/common';
import { injectContainerConfig } from './container-config';
import { fluidSizeWarning } from './container-errors';
import { ContainerPadding, ContainerSizeAttribute } from './container-types';

/** Values a boolean input accepts. */
type BooleanInput = boolean | string | null | undefined;

/** Paddings a container accepts, keyed by type so none can be missed. */
const PADDINGS: Readonly<Record<ContainerPadding, true>> = {
    none: true,
    small: true,
    medium: true,
    large: true,
    auto: true
};

/** Values a padding input accepts. */
type PaddingInput = ContainerPadding | '' | null | undefined;

/** Component that centres content and caps its width, with padding to the edges of its room. */
@Component({
    // Element or attribute, such as on `<main>`.
    selector: 'durusu-container, [durusuContainer]',
    exportAs: 'durusuContainer',
    template: '<ng-content />',
    styleUrl: './container.scss',
    host: { '[class]': '_hostClasses()' },
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class Container {
    private readonly _config = injectContainerConfig();
    private readonly _parent = inject(Container, { optional: true, skipSelf: true });

    /** Maximum content width. Defaults to the attribute's value, then the config's. */
    readonly size = input<Size | undefined, Size | null | undefined>(undefined, {
        transform: sizeAttribute
    });

    /** Size from the `durusuContainer` attribute; empty is unset. */
    readonly sizeAttribute = input<Size | undefined, ContainerSizeAttribute>(undefined, {
        alias: 'durusuContainer',
        transform: (value: ContainerSizeAttribute) => sizeAttribute(value || undefined)
    });

    /** Whether the container spans all its room, with no maximum width. */
    readonly fluid = input<boolean | undefined, BooleanInput>(undefined, {
        transform: optionalBooleanAttribute
    });

    /** Inline padding. Defaults to the config's value; nested containers take `none`. */
    readonly paddingInline = input<ContainerPadding | undefined, PaddingInput>(undefined, {
        transform: value => oneOfAttribute(PADDINGS, value, 'paddingInline')
    });

    /** Block padding. Defaults to the config's value. */
    readonly paddingBlock = input<ContainerPadding | undefined, PaddingInput>(undefined, {
        transform: value => oneOfAttribute(PADDINGS, value, 'paddingBlock')
    });

    /** Size given to the container itself. */
    private readonly _ownSize = computed(() => this.size() ?? this.sizeAttribute());

    /** Whether the container spans all its room. A size of its own wins over the config's fluid. */
    protected readonly _fluid = computed(
        () => this.fluid() ?? (this._ownSize() === undefined && this._config.fluid)
    );

    /** Resolved size. */
    protected readonly _size = computed(() => this._ownSize() ?? this._config.size);

    /** Resolved inline padding. */
    protected readonly _paddingInline = computed(
        () => this.paddingInline() ?? (this._parent ? 'none' : this._config.paddingInline)
    );

    /** Resolved block padding. */
    protected readonly _paddingBlock = computed(
        () => this.paddingBlock() ?? this._config.paddingBlock
    );

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-container',
            modifiers: [
                this._fluid() ? 'fluid' : this._size(),
                `padding-inline-${this._paddingInline()}`,
                `padding-block-${this._paddingBlock()}`
            ]
        })
    );

    constructor() {
        if (isDevMode()) {
            const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
            effect(() => {
                const fluid = this.fluid();
                const sized = this._ownSize() !== undefined;
                untracked(() => {
                    if (fluid && sized) devWarning(fluidSizeWarning(), host);
                });
            });
        }
    }
}
