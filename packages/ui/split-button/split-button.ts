import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    contentChildren,
    effect,
    ElementRef,
    forwardRef,
    inject,
    input,
    isDevMode,
    model,
    output,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { FocusOrigin } from '@durusu/base/a11y';
import { optionalBooleanAttribute, devWarning, valueOr } from '@durusu/base/utils';
import { Button, IconButton } from '@durusu/ui/button';
import { ButtonGroup } from '@durusu/ui/button-group';
import { ColorWithNeutral, Size, classMap } from '@durusu/ui/common';
import { Menu, MenuTrigger, provideMenuConfig } from '@durusu/ui/menu';
import { injectSplitButtonConfig, injectSplitButtonLabels } from './split-button-config';
import {
    unmatchedSplitButtonValueWarning,
    unsupportedAppearanceWarning
} from './split-button-errors';
import { SplitButtonOption } from './split-button-option';
import {
    DURUSU_SPLIT_BUTTON,
    SplitButtonAppearance,
    SplitButtonOptionHost,
    SplitButtonType
} from './split-button-types';

/** Button group of an action and a menu button that opens a menu of related actions. */
@Component({
    selector: 'durusu-split-button',
    exportAs: 'durusuSplitButton',
    imports: [MenuTrigger, Button, IconButton, ButtonGroup],
    templateUrl: './split-button.html',
    styleUrl: './split-button.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    // The menu hangs from the whole split button, lined up with its end edge.
    viewProviders: [provideMenuConfig({ align: 'end', width: 'origin' })],
    providers: [{ provide: DURUSU_SPLIT_BUTTON, useExisting: forwardRef(() => SplitButton) }],
    host: {
        '[class]': '_hostClasses()'
    }
})
export class SplitButton<T = unknown> implements SplitButtonOptionHost {
    private readonly _config = injectSplitButtonConfig();
    private readonly _labels = injectSplitButtonLabels();

    /** Host element, which the menu hangs from. */
    protected readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** Appearance of both halves. Defaults to the config's. */
    readonly appearance = input<SplitButtonAppearance | undefined>(undefined);

    /** Colour of the split button. Defaults to the config's. */
    readonly color = input<ColorWithNeutral | undefined>(undefined);

    /** Size of the split button. Defaults to the config's. */
    readonly size = input<Size | undefined>(undefined);

    /** Type of the action button. Defaults to `'button'`. */
    readonly type = input('button', { transform: valueOr<SplitButtonType>('button') });

    /** Whether the split button is disabled. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /** Whether only the menu is disabled. */
    readonly menuDisabled = input(false, { transform: booleanAttribute });

    /** Whether the action is busy, which blocks both halves. */
    readonly loading = input(false, { transform: booleanAttribute });

    /** Whether a disabled split button stays focusable and hoverable. Defaults to the config's. */
    readonly disabledInteractive = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** Accessible name of the menu button. Defaults to the config's. */
    readonly menuLabel = input<string | undefined>(undefined);

    /**
     * Value of the option the action button takes, where the menu holds `[splitButtonOption]`
     * items. Supports two-way binding.
     */
    readonly value = model<T | undefined>(undefined);

    /** Emits when the action button is pressed. */
    readonly action = output<MouseEvent>();

    /** Menu the chevron opens. */
    protected readonly _menu = contentChild.required(Menu);

    private readonly _actionButton = viewChild.required('actionButton', { read: Button });
    private readonly _trigger = viewChild.required(MenuTrigger);

    /** Menu items that can become the action. */
    private readonly _options = contentChildren(SplitButtonOption, { descendants: true });

    /** The option whose value is the split button's. */
    private readonly _matched = computed(() => {
        const value = this.value();
        return this._options().find(option => option.splitButtonOption() === value);
    });

    /** The option the action takes: the matched one, else the first that can be chosen. */
    readonly _chosen = computed(
        () => this._matched() ?? this._options().find(option => !option._disabled())
    );

    /** Label of the chosen option, which the action button shows. */
    protected readonly _chosenLabel = computed(() => this._chosen()?._label() ?? '');

    /** Resolved appearance. Unsupported ones fall back with a warning. */
    protected readonly _appearance = computed(() => {
        const given = this.appearance() ?? this._config.appearance;
        if (isSplitButtonAppearance(given)) return given;
        const fallback = isSplitButtonAppearance(this._config.appearance)
            ? this._config.appearance
            : 'filled';
        devWarning(unsupportedAppearanceWarning(String(given), fallback, Object.keys(APPEARANCES)));
        return fallback;
    });
    protected readonly _color = computed(() => this.color() ?? this._config.color);
    protected readonly _size = computed(() => this.size() ?? this._config.size);
    protected readonly _disabledInteractive = computed(
        () => this.disabledInteractive() ?? this._config.disabledInteractive
    );
    protected readonly _menuLabel = computed(() => this.menuLabel() ?? this._labels.menu);

    /** Whether the menu cannot be opened. */
    protected readonly _menuBlocked = computed(
        () => this.disabled() || this.menuDisabled() || this.loading()
    );

    protected readonly _hostClasses = computed(() => {
        return classMap({
            block: 'duc-split-button',
            modifiers: [this._size(), this.loading() && 'loading']
        });
    });

    constructor() {
        if (isDevMode()) {
            effect(() => {
                if (this._options().length > 0 && !this._matched()) {
                    devWarning(unmatchedSplitButtonValueWarning());
                }
            });
        }
    }

    /**
     * Makes an option the action.
     * @docs-private
     */
    _choose(option: unknown): void {
        if (!(option instanceof SplitButtonOption) || option === this._matched()) return;
        if (option._disabled()) return;
        this.value.set(option.splitButtonOption() as T);
    }

    /** Focuses the action button. */
    focus(options?: FocusOptions, origin?: FocusOrigin): void {
        this._actionButton().focus(options, origin);
    }

    /** Opens the menu, unless it is blocked. */
    openMenu(): void {
        if (!this._menuBlocked()) this._trigger().open();
    }

    /** Closes the menu. */
    closeMenu(): void {
        this._trigger().close();
    }

    /** Whether the menu is open. */
    isMenuOpen(): boolean {
        return this._trigger().isOpen();
    }
}

/** Appearances a split button takes. */
const APPEARANCES: Readonly<Record<SplitButtonAppearance, true>> = {
    filled: true,
    tonal: true,
    raised: true,
    outlined: true
};

/** Whether a value is a split button appearance. */
function isSplitButtonAppearance(value: unknown): value is SplitButtonAppearance {
    return typeof value === 'string' && Object.prototype.hasOwnProperty.call(APPEARANCES, value);
}
