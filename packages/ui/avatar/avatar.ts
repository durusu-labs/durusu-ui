import {
    afterNextRender,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    ElementRef,
    inject,
    input,
    isDevMode,
    linkedSignal,
    output,
    signal,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { devWarning, optionalStringAttribute, valueOr } from '@durusu/base/utils';
import { observeContent } from '@durusu/base/observers';
import {
    ColorWithNeutral,
    Size,
    classMap,
    colorWithNeutralAttribute,
    sizeAttribute
} from '@durusu/ui/common';
import { injectAvatarConfig } from './avatar-config';
import { unnamedControlWarning } from './avatar-errors';
import {
    AvatarShape,
    AvatarStatus,
    AvatarStatusPosition,
    DURUSU_AVATAR_GROUP,
    shapeAttribute,
    statusAttribute,
    statusPositionAttribute
} from './avatar-types';

/** Possible loading states of the image. */
type ImageState = 'none' | 'loading' | 'loaded' | 'failed';

/** Selector for elements whose accessible name comes from their content. */
const NAMED_BY_CONTENT = 'button, a[href], [role="button"], [role="link"], [role="menuitem"]';

/** Image, initials or icon representing a person or thing. Decorative unless labelled. */
@Component({
    selector: 'durusu-avatar',
    exportAs: 'durusuAvatar',
    templateUrl: './avatar.html',
    styleUrl: './avatar.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        '[class]': '_hostClasses()',
        // The label and role go on the inner drawing, not the host.
        '[attr.aria-label]': 'null',
        '[style.display]': "_hiddenInGroup() ? 'none' : null"
    }
})
export class Avatar {
    private readonly _config = injectAvatarConfig();
    private readonly _group = inject(DURUSU_AVATAR_GROUP, { optional: true });
    private readonly _element: HTMLElement =
        inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** URL of the image. The content shows while it loads and if it fails. */
    readonly imageUrl = input<string | undefined, string | null | undefined>(undefined, {
        transform: optionalStringAttribute
    });

    /** Value of the image's `loading` attribute. Defaults to `'lazy'`. */
    readonly imageLoading = input('lazy', { transform: valueOr<'lazy' | 'eager'>('lazy') });

    /** Color of the avatar. Defaults to the config's value. */
    readonly color = input<ColorWithNeutral | undefined, ColorWithNeutral | null | undefined>(
        undefined,
        {
            transform: colorWithNeutralAttribute
        }
    );

    /** Size of the avatar. Defaults to the group's value, then the config's. */
    readonly size = input<Size | undefined, Size | null | undefined>(undefined, {
        transform: sizeAttribute
    });

    /** Shape of the avatar. Defaults to the config's value. */
    readonly shape = input<AvatarShape | undefined, AvatarShape | null | undefined>(undefined, {
        transform: shapeAttribute
    });

    /** Whether to draw a decorative ring around the avatar. */
    readonly ring = input(false, { transform: booleanAttribute });

    /** Presence status, shown as a dot on a corner. */
    readonly status = input<AvatarStatus | undefined, AvatarStatus | null | undefined>(undefined, {
        transform: statusAttribute
    });

    /** Corner that the status sits on. Defaults to the config's value. */
    readonly statusPosition = input<
        AvatarStatusPosition | undefined,
        AvatarStatusPosition | null | undefined
    >(undefined, { transform: statusPositionAttribute });

    /** Accessible label for a standalone avatar. Unlabelled avatars are hidden. */
    readonly ariaLabel = input<string | undefined, string | null | undefined>(undefined, {
        alias: 'aria-label',
        transform: optionalStringAttribute
    });

    /** Emits when the image fails to load. */
    readonly imageError = output<Event>();

    /** Size in effect. */
    readonly resolvedSize = computed<Size>(
        () => this.size() ?? this._group?.size() ?? this._config.size
    );

    /** Shape in effect. */
    readonly resolvedShape = computed<AvatarShape>(() => this.shape() ?? this._config.shape);

    /** Loading state of the image. Resets when `imageUrl` changes. */
    protected readonly _image = linkedSignal<string | undefined, ImageState>({
        source: this.imageUrl,
        computation: url => (url ? 'loading' : 'none')
    });

    /** Whether to render the image element. Removed once it fails. */
    protected readonly _showImage = computed(
        () => this._image() === 'loading' || this._image() === 'loaded'
    );

    protected readonly _hiddenInGroup = computed(() => this._group?._isHidden(this) ?? false);

    protected readonly _hostClasses = computed(() => {
        const color = this.color() ?? this._config.color;
        return classMap({
            block: 'duc-avatar',
            modifiers: [
                color,
                this.resolvedSize(),
                this.resolvedShape() === 'square' && 'square',
                // Moves the status and badges out to the ring's edge.
                this.ring() && 'ring'
            ]
        });
    });

    protected readonly _statusClasses = computed(() =>
        classMap({
            block: 'duc-avatar',
            element: 'status',
            modifiers: [
                this.status(),
                (this.statusPosition() ?? this._config.statusPosition).replace(' ', '-')
            ]
        })
    );

    /** Whether the avatar has no content. Unlike `:empty`, ignores whitespace-only text. */
    protected readonly _empty = signal(false);

    private readonly _fallback = viewChild.required<ElementRef<HTMLElement>>('fallback');

    constructor() {
        this._watchContent();
        if (isDevMode()) this._warnInDevMode();
    }

    protected _onImageLoad(): void {
        this._image.set('loaded');
    }

    protected _onImageError(event: Event): void {
        this._image.set('failed');
        this.imageError.emit(event);
    }

    /** Keeps `_empty` in sync with the projected content. */
    private _watchContent(): void {
        const destroyRef = inject(DestroyRef);
        afterNextRender(() => {
            const fallback = this._fallback().nativeElement;
            const check = () =>
                this._empty.set(fallback.childElementCount === 0 && !fallback.textContent?.trim());
            check();
            destroyRef.onDestroy(observeContent(fallback, check));
        });
    }

    /** Warns about an unlabelled avatar that is a control's only content. */
    private _warnInDevMode(): void {
        // An unlabelled avatar is hidden, so the control would have no name.
        afterNextRender({
            read: () => {
                if (this.ariaLabel()) return;
                const control = this._element.parentElement?.closest(NAMED_BY_CONTENT);
                if (control && !hasName(control, this._element)) {
                    devWarning(unnamedControlWarning(), this._element);
                }
            }
        });
    }
}

/** Whether a control has an accessible name besides the avatar. */
function hasName(control: Element, avatar: HTMLElement): boolean {
    const isSet = (element: Element, attribute: string) =>
        !!element.getAttribute(attribute)?.trim();
    const labels = (control as Partial<HTMLButtonElement>).labels;
    if (
        labels?.length ||
        ['aria-label', 'aria-labelledby', 'title'].some(attribute => isSet(control, attribute))
    ) {
        return true;
    }
    const isRead = (element: Element | null) =>
        !!element && !avatar.contains(element) && !element.closest('[aria-hidden="true"]');
    for (const element of control.querySelectorAll('[aria-label], img[alt]')) {
        if ((isSet(element, 'aria-label') || isSet(element, 'alt')) && isRead(element)) return true;
    }
    const walker = control.ownerDocument.createTreeWalker(control, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (node.textContent?.trim() && isRead(node.parentElement)) return true;
    }
    return false;
}
