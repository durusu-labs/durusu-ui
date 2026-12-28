import {
    afterNextRender,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    contentChildren,
    Directive,
    effect,
    ElementRef,
    forwardRef,
    inject,
    input,
    isDevMode,
    numberAttribute,
    untracked,
    ViewEncapsulation
} from '@angular/core';
import { _A11yStylesLoader, focusWithIndicator } from '@durusu/base/a11y';
import {
    devWarning,
    StylesRegistry,
    oneOfAttribute,
    optionalBooleanAttribute,
    optionalStringAttribute
} from '@durusu/base/utils';
import { Avatar, AvatarGroupParent, DURUSU_AVATAR_GROUP } from '@durusu/ui/avatar';
import { classMap, Size, sizeAttribute } from '@durusu/ui/common';
import { injectAvatarGroupConfig, wholeCount } from './avatar-group-config';
import { countOnlyNameWarning, misplacedOverflowWarning } from './avatar-group-errors';
import { AvatarGroupLayout } from './avatar-group-types';

/** Matches text that is only a count, such as "+3". */
const COUNT_ONLY = /^\+?\s*[\p{Nd}.,\s]*$/u;

/** Layouts a group takes. */
const LAYOUTS: Readonly<Record<AvatarGroupLayout, true>> = { stack: true, grid: true, pair: true };

/** Custom "+N" button or link, placed directly inside `<durusu-avatar-group>`. */
@Directive({
    selector: 'button[avatarGroupOverflow], a[avatarGroupOverflow]',
    exportAs: 'avatarGroupOverflow',
    host: {
        class: 'duc-avatar-group__overflow',
        '[style.display]': "_shown() ? null : 'none'"
    }
})
export class AvatarGroupOverflow {
    private readonly _element: HTMLElement =
        inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** Optional so that a misplaced "+N" hides instead of throwing. */
    private readonly _group = inject(AvatarGroup, { optional: true });

    /** Number of hidden avatars. */
    readonly count = computed(() => this._group?.overflowCount() ?? 0);

    /** Whether this is the group's direct child and so acts as its "+N". */
    private readonly _placed = computed(() => this._group?._owns(this) ?? false);

    protected readonly _shown = computed(
        () => this._placed() && (this._group?._overflowShown() ?? false)
    );

    constructor() {
        // Nothing else here loads the a11y stylesheet that `focusWithIndicator` relies on.
        inject(StylesRegistry).register(_A11yStylesLoader);
        if (isDevMode()) {
            // After render, once the group's query has its children.
            afterNextRender(() => this._warnInDevMode());
        }
        this._keepFocusWhenHidden();
    }

    /** Warns about a misplaced "+N" or one labelled only by its count. */
    private _warnInDevMode(): void {
        if (!this._placed()) {
            devWarning(misplacedOverflowWarning(), this._element);
            return;
        }
        const named =
            this._element.hasAttribute('aria-label') ||
            this._element.hasAttribute('aria-labelledby');
        if (!named && COUNT_ONLY.test(this._element.textContent?.trim() ?? '')) {
            devWarning(countOnlyNameWarning(), this._element);
        }
    }

    /** Moves focus to the group before "+N" hides, so it isn't lost to the page. */
    private _keepFocusWhenHidden(): void {
        effect(() => {
            if (this._shown()) return;
            untracked(() => {
                const group = this._group?._element;
                const focused = this._element.ownerDocument.activeElement;
                if (!group || !focused || !this._element.contains(focused)) return;
                // Only focusable while it holds focus, so it isn't a tab stop.
                group.setAttribute('tabindex', '-1');
                group.addEventListener('blur', () => group.removeAttribute('tabindex'), {
                    once: true
                });
                // Focus moved programmatically, so force the indicator.
                focusWithIndicator(group);
            });
        });
    }
}

/** Avatars laid out overlapping, on a grid or as a pair, with "+N" for the hidden ones. */
@Component({
    selector: 'durusu-avatar-group',
    exportAs: 'durusuAvatarGroup',
    templateUrl: './avatar-group.html',
    styleUrl: './avatar-group.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        '[class]': '_hostClasses()',
        '[attr.role]': 'ariaLabel() ? "group" : null',
        '[attr.aria-label]': 'ariaLabel()'
    },
    providers: [{ provide: DURUSU_AVATAR_GROUP, useExisting: forwardRef(() => AvatarGroup) }]
})
export class AvatarGroup implements AvatarGroupParent {
    /**
     * Host element.
     * @docs-private
     */
    readonly _element: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    private readonly _config = injectAvatarGroupConfig();

    /** Direct child avatars. Wrapped avatars aren't counted. */
    private readonly _avatars = contentChildren(Avatar);

    /** Custom "+N" that replaces the decorative one. */
    protected readonly _customOverflow = contentChild(AvatarGroupOverflow, { descendants: false });

    /** Layout of the avatars. Defaults to the config's value. */
    readonly layout = input<AvatarGroupLayout | undefined, AvatarGroupLayout | null | undefined>(
        undefined,
        { transform: value => oneOfAttribute(LAYOUTS, value, 'layout') }
    );

    /** Maximum number of visible avatars. Defaults to the config's value. Pairs always show two. */
    readonly maxVisible = input<number | undefined, number | string | null | undefined>(undefined, {
        transform: value =>
            value == null || value === ''
                ? undefined
                : wholeCount(numberAttribute(value, Number.NaN))
    });

    /** Size of avatars that don't set one. Defaults to the avatar config's value. */
    readonly size = input<Size | undefined, Size | null | undefined>(undefined, {
        transform: sizeAttribute
    });

    /** Whether to show "+N" when avatars are hidden. Defaults to the config's value. */
    readonly showOverflow = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        {
            transform: optionalBooleanAttribute
        }
    );

    /** Accessible label of the group. When set, the group has the `group` role. */
    readonly ariaLabel = input<string | undefined, string | null | undefined>(undefined, {
        alias: 'aria-label',
        transform: optionalStringAttribute
    });

    /** Layout in effect. */
    protected readonly _layout = computed(() => this.layout() ?? this._config.layout);

    /** Number of visible avatars. */
    private readonly _visible = computed(() =>
        this._layout() === 'pair' ? 2 : (this.maxVisible() ?? this._config.maxVisible)
    );

    /** Avatars outside the visible window. */
    private readonly _hidden = computed(
        () => new Set<unknown>(this._avatars().slice(this._visible()))
    );

    /** Number of hidden avatars. */
    readonly overflowCount = computed(() => this._hidden().size);

    /**
     * Whether to show "+N".
     * @docs-private
     */
    readonly _overflowShown = computed(
        () =>
            this._layout() !== 'pair' &&
            (this.showOverflow() ?? this._config.showOverflow) &&
            this.overflowCount() > 0
    );

    /** Classes that make "+N" and the pair box match the first avatar. */
    protected readonly _hostClasses = computed(() => {
        // Nothing to match without avatars.
        const avatars = this._avatars();
        const first = avatars[0];
        // One avatar has no other to share the box with, so it fills the box.
        const alone = this._layout() === 'pair' && avatars.length < 2;
        return classMap({
            block: 'duc-avatar-group',
            modifiers: [
                alone ? 'stack' : this._layout(),
                first?.resolvedSize(),
                first?.resolvedShape() === 'square' && 'square'
            ]
        });
    });

    /**
     * Whether `overflow` is a direct child of the group.
     * @docs-private
     */
    _owns(overflow: AvatarGroupOverflow): boolean {
        return this._customOverflow() === overflow;
    }

    /**
     * Whether an avatar is outside the visible window.
     * @docs-private
     */
    _isHidden(avatar: unknown): boolean {
        return this._hidden().has(avatar);
    }
}
