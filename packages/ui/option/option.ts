import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    ElementRef,
    inject,
    input,
    InputSignal,
    InputSignalWithTransform,
    output,
    OutputEmitterRef,
    signal,
    Signal,
    ViewEncapsulation
} from '@angular/core';
import { textOr } from '@durusu/base/utils';
import { IdGenerator } from '@durusu/base/a11y';
import { PseudoCheckbox } from '@durusu/ui/checkbox';
import { classMap } from '@durusu/ui/common';
import { injectRippleMode } from '@durusu/ui/ripple';
import { OptionGroup } from './option-group';
import { DURUSU_OPTION_PARENT } from './option-parent';

// `ListOption`, since `Option` is a browser global. The lint aliases it to `option`.

/** Component for one choice in a select, an autocomplete, a combobox or a listbox. */
@Component({
    selector: 'durusu-option',
    exportAs: 'durusuOption',
    templateUrl: './option.html',
    styleUrl: './option.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    imports: [PseudoCheckbox],
    host: {
        '[class]': '_hostClasses()',
        role: 'option',
        '[id]': 'id()',
        '[attr.aria-selected]': '_ariaSelected()',
        '[attr.aria-disabled]': 'disabled() || null',
        '[attr.hidden]': '_hidden() ? "" : null',
        '[attr.tabindex]': '_tabIndex()',
        '[attr.data-duc-ripple]': '_rippleMode()',
        '(click)': '_pick()',
        '(mouseenter)': '_onPointerEnter()'
    }
})
export class ListOption<T = unknown> {
    /** The ripple, while the app's ripples are on. */
    protected readonly _rippleMode = injectRippleMode();

    /** The host's classes. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-option',
            modifiers: [
                ['selected', this.selected()],
                ['disabled', this.disabled()],
                ['active', this.active()],
                ['activedescendant', this._usesActiveDescendant],
                ['multiple', this._multiple()],
                ['checkbox', this._checkbox()]
            ]
        })
    );

    private readonly _host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _parent = inject(DURUSU_OPTION_PARENT, { optional: true });
    private readonly _group = inject(OptionGroup, { optional: true });

    /** The element that holds the label, found once and kept. */
    private _labelElement: Element | null = null;

    /** Whether the row's `title` is the one the option set for a cut-off label. */
    private _titled = false;

    /** ID the row has when none is given. */
    private readonly _generatedId = inject(IdGenerator).nextId('duc-option');

    /** ID of the row, for the parent's `aria-activedescendant`. Generated when not given. */
    readonly id: InputSignalWithTransform<string, string | null | undefined> = input(
        this._generatedId,
        { transform: textOr(this._generatedId) }
    );

    /** Value the option chooses. An option with no value, or `null`, clears the choice. */
    // Not `input.required`, since the parent's query reads it before its bindings land.
    readonly value: InputSignal<T | null | undefined> = input<T | null | undefined>(undefined);

    /** Whether the option itself is disabled. Read `disabled` for its effective state. */
    readonly disabledInput: InputSignalWithTransform<boolean, unknown> = input(false, {
        // eslint-disable-next-line @angular-eslint/no-input-rename
        alias: 'disabled',
        transform: booleanAttribute
    });

    /** Whether the option is disabled: by itself, its group or its parent. */
    readonly disabled: Signal<boolean> = computed(
        () =>
            this.disabledInput() ||
            (this._group?.disabled() ?? false) ||
            (this._parent?._isOptionDisabled?.(this) ?? false)
    );

    /** Whether the parent has the option chosen. */
    readonly selected: Signal<boolean> = computed(() => this._parent?._isSelected(this) ?? false);

    /** Whether the row is the one the keyboard is on. */
    readonly active: Signal<boolean> = computed(() => {
        const active = this._parent?.activeOption;
        return active ? active() === this : this._marked();
    });

    /** Emits when the user picks the option, after the parent acted. */
    readonly picked: OutputEmitterRef<ListOption<T>> = output<ListOption<T>>();

    /**
     * Whether the parent hides the row, as a filter does.
     * @docs-private
     */
    readonly _hidden: Signal<boolean> = computed(
        () => this._parent?._isOptionHidden?.(this) ?? false
    );

    /** Whether the row is active, for a parent with no `activeOption`. */
    private readonly _marked = signal(false);

    /** Whether focus stays outside the rows, read once from the parent. */
    protected readonly _usesActiveDescendant: boolean = this._parent?.useActiveDescendant ?? false;

    /** Whether the parent takes several values. */
    protected readonly _multiple: Signal<boolean> = computed(
        () => this._parent?.multiple() ?? false
    );

    /** Whether the row shows a box at its start. */
    protected readonly _checkbox: Signal<boolean> = computed(
        () => this._parent?.checkbox?.() ?? this._multiple()
    );

    /** Whether the row shows a check at its end: chosen, with no box. */
    protected readonly _showCheckmark: Signal<boolean> = computed(
        () => this.selected() && !this._checkbox()
    );

    /** Tab index of the row, so a list is one tab stop. The parent decides which row is active. */
    protected readonly _tabIndex: Signal<number> = computed(() =>
        !this._usesActiveDescendant && this.active() ? 0 : -1
    );

    /** Value of `aria-selected`: the active row in a single combobox, else the chosen rows. */
    protected readonly _ariaSelected: Signal<boolean> = computed(() =>
        this._usesActiveDescendant && !this._multiple() ? this.active() : this.selected()
    );

    /** Text of the label, which the trigger shows and typeahead matches. */
    // Read from the element, once found, with white space collapsed as the browser draws it.
    get viewValue(): string {
        this._labelElement ??= this._host.querySelector('.duc-option__label');
        const text = (this._labelElement ?? this._host).textContent ?? '';
        return text.replace(/\s+/g, ' ').trim();
    }

    /** Focuses the row. */
    focus(options?: FocusOptions): void {
        this._host.focus(options);
    }

    /** Scrolls the row into view in its panel, with its group's heading when it is the first. */
    scrollIntoView(): void {
        // The keys never land on a heading, so nothing else would bring it back into view.
        const group = this._group ? this._host.closest('.duc-optgroup') : null;
        if (group?.querySelector('.duc-option:not([hidden])') === this._host) {
            group.firstElementChild?.scrollIntoView({ block: 'nearest' });
        }
        this._host.scrollIntoView({ block: 'nearest' });
    }

    /**
     * Marks the row as active, for a parent with no `activeOption`.
     * @docs-private
     */
    _setActive(active: boolean): void {
        this._marked.set(active);
    }

    /**
     * Picks the row: the parent acts, then `picked` emits.
     * @docs-private
     */
    _pick(): void {
        if (this.disabled() || this._hidden()) return;
        this._parent?._optionPicked(this);
        this.picked.emit(this);
    }

    /** Titles a cut-off label, and waits for the pointer to move before telling the parent. */
    protected _onPointerEnter(): void {
        this._titleIfTruncated();
        // A list that scrolls under a resting pointer enters the row too, and the keys keep theirs.
        if (this._parent?._optionHovered) {
            this._host.addEventListener('mousemove', this._onPointerMove);
        }
    }

    /** Tells the parent the pointer came onto the row, at its first move there. */
    private readonly _onPointerMove = (event: MouseEvent): void => {
        // Some browsers send a move of no distance when the page moved and the pointer did not.
        if (event.movementX === 0 && event.movementY === 0) return;
        this._host.removeEventListener('mousemove', this._onPointerMove);
        if (!this.disabled()) this._parent?._optionHovered?.(this);
    };

    /** Titles the row with its label while the ellipsis cuts it off. A consumer's title stays. */
    private _titleIfTruncated(): void {
        if (this._host.hasAttribute('title') && !this._titled) return;
        this._labelElement ??= this._host.querySelector('.duc-option__label');
        const label = this._labelElement;
        const truncated = !!label && label.scrollWidth > label.clientWidth;
        if (truncated) {
            this._host.title = this.viewValue;
            this._titled = true;
        } else if (this._titled) {
            this._host.removeAttribute('title');
            this._titled = false;
        }
    }
}
