import {
    afterEveryRender,
    afterNextRender,
    AnimationCallbackEvent,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    HostAttributeToken,
    inject,
    Injector,
    input,
    isDevMode,
    model,
    output,
    PLATFORM_ID,
    signal,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { IdGenerator, LiveAnnouncer } from '@durusu/base/a11y';
import { MotionService, sampleTransition } from '@durusu/base/motion';
import { coalescedSignal, optionalBooleanAttribute, devWarning } from '@durusu/base/utils';
import { Color, classMap } from '@durusu/ui/common';
import { injectChipsConfig, injectChipsLabels } from './chips-config';
import { actionChipInContainerWarning, unremovableChipWarning } from './chips-errors';
import { ChipAppearance, DURUSU_CHIP_CONTAINER } from './chips-types';

/** Extra time a leaving chip waits for its exit to end before it is removed. */
const LEAVE_FALLBACK = 100;

/** Component for a compact element such as a tag, filter, person or entry. */
@Component({
    // Attribute selectors so native <button> and <a> hosts keep their semantics.
    selector: 'durusu-chip, button[durusuChip], a[durusuChip]',
    exportAs: 'durusuChip',
    templateUrl: './chip.html',
    styleUrl: './chip.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        '[class]': '_hostClasses()',
        '[attr.role]': '_role()',
        '[attr.tabindex]': '_tabIndex()',
        // Defaults to a button that submits no form.
        '[attr.type]': '_isButton ? (_type ?? "button") : null',
        '[attr.disabled]': '_isButton && _disabled() ? "" : null',
        '[attr.aria-selected]': '_inListbox ? selected() : null',
        '[attr.aria-pressed]': '_isToggle() ? selected() : null',
        '[attr.aria-disabled]': '_disabled() && !_isButton ? true : null',
        'animate.enter': 'duc-chip--entering',
        '(animate.leave)': '_onLeave($event)',
        '(click)': '_onClick()',
        '(dblclick)': '_onDoubleClick($event)',
        '(keydown)': '_onKeydown($event)',
        '(focusin)': '_container?._chipFocused(this)'
    }
})
export class Chip {
    private readonly _config = injectChipsConfig();
    private readonly _labels = injectChipsLabels();
    private readonly _announcer = inject(LiveAnnouncer);
    private readonly _injector = inject(Injector);
    private readonly _animation = inject(MotionService);

    /** @docs-private */
    readonly _host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** Set, listbox or grid that contains the chip, if any. */
    protected readonly _container = inject(DURUSU_CHIP_CONTAINER, { optional: true });

    /** Value of the chip, used by listboxes, grids and `removed`. Defaults to the chip's text. */
    readonly value = input<unknown>();

    /** Whether the chip shows a remove button. Ignored in listboxes and on button or link chips. */
    readonly removable = input(false, { transform: booleanAttribute });

    /** Whether the chip is disabled. Arrow keys skip it. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /** Whether the chip's text can be edited in a grid. Defaults to the grid's `editable`. */
    readonly editable = input<boolean | undefined, boolean | string | null | undefined>(undefined, {
        transform: optionalBooleanAttribute
    });

    /** Appearance of the chip. Defaults to the container's, then the config's value. */
    readonly appearance = input<ChipAppearance>();

    /** Colour role of the chip. Defaults to the container's, then the config's value. */
    readonly color = input<Color>();

    /** Whether the chip is selected. Binding it on a button chip makes a toggle. */
    readonly selectedInput = model<boolean | undefined>(undefined, { alias: 'selected' });

    /** Emits the chip's value when it is removed. */
    readonly removed = output<unknown>();

    /**
     * Whether the chip is on a `<button>` or `<a>`.
     * @docs-private
     */
    readonly _isAction = this._host.tagName === 'BUTTON' || this._host.tagName === 'A';
    protected readonly _isButton = this._host.tagName === 'BUTTON';
    protected readonly _isLink = this._host.tagName === 'A';

    /** `type` attribute of a button chip. Defaults to `button`. */
    protected readonly _type = inject(new HostAttributeToken('type'), { optional: true });

    private readonly _label = viewChild.required<ElementRef<HTMLElement>>('label');
    private readonly _action = viewChild.required<ElementRef<HTMLElement>>('action');
    private readonly _editor = viewChild<ElementRef<HTMLInputElement>>('editor');

    /**
     * Whether the chip's text is being edited.
     * @docs-private
     */
    readonly _editing = signal(false);

    /** Whether the last edit was rejected, so the text stays to be fixed. */
    protected readonly _editRefused = signal(false);

    /**
     * Side of this chip where a dragged chip would land.
     * @docs-private
     */
    readonly _dropSide = signal<'before' | 'after' | null>(null);

    /**
     * Whether the chip is being dragged in its grid.
     * @docs-private
     */
    readonly _dragging = signal(false);

    /** ID of the entry error text, for the cell's `aria-describedby`. */
    protected readonly _errorId = inject(IdGenerator).nextId('duc-chip-error');

    /** Whether the chip is on its way out, when its keys and button remove nothing more. */
    private _leaving = false;

    /**
     * Text of the chip, read after each render.
     * @docs-private
     */
    readonly _text = signal('');

    /**
     * Value of the chip, or its text.
     * @docs-private
     */
    readonly _value = computed(() => {
        const value = this.value();
        return value === undefined ? this._text() : value;
    });

    protected readonly _inGrid = this._container?.type === 'grid';
    protected readonly _inListbox = this._container?.type === 'listbox';

    /** Whether the chip is a button chip bound to `selected`. */
    protected readonly _isToggle = computed(
        () => this._isButton && !this._inListbox && this.selectedInput() !== undefined
    );

    /** Whether the chip is selected, by its listbox or its own binding. */
    readonly selected = computed(() =>
        this._inListbox
            ? !!this._container?._isSelected(this)
            : this._isToggle() && !!this.selectedInput()
    );

    /** Whether the chip shows a remove button. */
    protected readonly _removable = computed(
        () => this.removable() && !this._inListbox && !this._isAction
    );

    /**
     * Whether the chip is disabled, by itself, its container or a limit.
     * @docs-private
     */
    readonly _disabled = computed(
        () =>
            this.disabled() ||
            !!this._container?.disabled() ||
            !!this._container?._isChipDisabled(this)
    );

    /** Whether the chip's text can be edited. */
    protected readonly _editable = computed(
        () =>
            this._inGrid &&
            !this._disabled() &&
            (this.editable() ?? !!this._container?._isEditable?.(this))
    );

    /**
     * Error of the chip's entry from the grid's `entryError`, or `null`.
     * @docs-private
     */
    readonly _error = computed(() => this._container?._entryError?.(this) ?? null);

    protected readonly _editLabel = computed(() => this._labels.edit(this._text()));
    protected readonly _removeLabel = computed(() => this._labels.remove(this._text()));
    protected readonly _role = computed(() => this._container?._chipRole(this) ?? null);

    protected readonly _tabIndex = computed(() => {
        // A disabled link leaves the tab order; a disabled button does so natively.
        if (this._isLink && this._disabled()) return -1;
        if (this._container) return this._container._tabIndex(this);
        // Buttons and links take focus natively.
        return this._removable() ? 0 : null;
    });

    /** Whether the chip draws a checkmark. */
    protected readonly _checkmark = computed(() =>
        this._inListbox
            ? !!this._container?._showsCheckmark()
            : this._isToggle() && this._config.showCheckmark
    );

    private readonly _appearance = coalescedSignal(
        [this.appearance, () => this._container?.appearance()],
        () => this._config.appearance
    );

    private readonly _color = coalescedSignal(
        [this.color, () => this._container?.color()],
        () => this._config.color
    );

    protected readonly _hostClasses = computed(() => {
        const appearance = this._appearance();
        const color = this._color();
        const drop = this._dropSide();
        return classMap({
            block: 'duc-chip',
            modifiers: [
                appearance,
                color,
                // Grid chips are as tall as the field's line.
                this._inGrid && 'in-field',
                // The chip does something when pressed.
                (this._inListbox || this._isAction) && 'interactive',
                this._checkmark() && 'checkmark',
                this.selected() && 'selected',
                this._removable() && 'removable',
                this._disabled() && 'disabled',
                this._error() !== null && 'invalid',
                this._editing() && 'editing',
                this._dragging() && 'dragging',
                drop && `drop-${drop}`
            ]
        });
    });

    constructor() {
        // The label is hidden while editing but keeps its text.
        const readText = (): void =>
            this._text.set((this._label().nativeElement.textContent ?? '').trim());
        afterEveryRender({ read: readText });
        // No render hook runs on the server, where the remove button is named all the same.
        if (!isPlatformBrowser(inject(PLATFORM_ID))) effect(readText);

        // Captures clicks before any `(click)` handler so a disabled link does nothing.
        const swallow = (event: Event): void => {
            if (this._isLink && this._disabled()) {
                event.preventDefault();
                event.stopImmediatePropagation();
            }
        };
        this._host.addEventListener('click', swallow, { capture: true });
        inject(DestroyRef).onDestroy(() =>
            this._host.removeEventListener('click', swallow, { capture: true })
        );

        if (isDevMode()) {
            effect(() => {
                if (this.removable() && (this._inListbox || this._isAction)) {
                    devWarning(unremovableChipWarning(), this._host);
                }
                if (this._isAction && this._container && this._container.type !== 'set') {
                    devWarning(actionChipInContainerWarning(), this._host);
                }
            });
        }
    }

    /** Focuses the chip, or its cell in a grid. */
    focus(options?: FocusOptions): void {
        this._focusTarget().focus(options);
    }

    /** Removes the chip if removable and enabled. */
    remove(): void {
        this._remove(null);
    }

    /** Starts editing the chip's text. */
    edit(): void {
        if (!this._editable() || this._editing()) return;
        this._editRefused.set(false);
        this._editing.set(true);
        afterNextRender(
            () => {
                const editor = this._editor()?.nativeElement;
                if (!editor) return;
                editor.value = this._text();
                editor.focus();
                editor.select();
            },
            { injector: this._injector }
        );
    }

    /** Commits the edit on Enter or blur. A rejected edit stays on Enter and reverts on blur. */
    protected _commitEdit(blurred: boolean): void {
        if (!this._editing()) return;
        const text = (this._editor()?.nativeElement.value ?? '').trim();
        if (text === this._text()) {
            this._endEdit(!blurred);
            return;
        }
        if (this._container?._chipEdited?.(this, text)) {
            this._editing.set(false);
            return;
        }
        if (blurred) {
            this._endEdit(false);
            return;
        }
        this._editRefused.set(true);
    }

    protected _onEditorKeydown(event: KeyboardEvent): void {
        if (event.key === 'Enter') {
            event.preventDefault();
            this._commitEdit(false);
        } else if (event.key === 'Escape') {
            // Keeps Escape from reaching a dialog or panel.
            event.preventDefault();
            event.stopPropagation();
            this._endEdit(true);
        }
    }

    private _endEdit(refocus: boolean): void {
        this._editing.set(false);
        this._editRefused.set(false);
        if (refocus) afterNextRender(() => this.focus(), { injector: this._injector });
    }

    protected _onDoubleClick(event: MouseEvent): void {
        if (!this._editable() || this._editing()) return;
        // Ignores presses on the remove button.
        if (event.target instanceof Element && event.target.closest('.duc-chip__remove')) return;
        this.edit();
    }

    protected _onClick(): void {
        if (this._disabled()) return;
        if (this._isToggle()) this.selectedInput.set(!this.selectedInput());
        this._container?._chipClicked(this);
    }

    protected _onRemoveClick(event: MouseEvent): void {
        // Keeps the press from reaching the chip, which a listbox would select.
        event.stopPropagation();
        this._remove(null);
    }

    protected _onKeydown(event: KeyboardEvent): void {
        if (event.target !== this._focusTarget()) return;
        const key = event.key;
        if ((key === 'Enter' || key === 'F2') && this._editable()) {
            event.preventDefault();
            this.edit();
            return;
        }
        if ((key === 'Delete' || key === 'Backspace') && this._removable()) {
            event.preventDefault();
            // Removes one chip per key press, not a run while held.
            if (!event.repeat) this._remove(key);
            return;
        }
        this._container?._chipKeydown(this, event);
    }

    /** Runs the exit animation, or removes the chip at once with motion off. */
    protected _onLeave(event: AnimationCallbackEvent): void {
        const host = this._host;
        this._leaving = true;
        if (!this._animation.animate()) {
            event.animationComplete();
            return;
        }
        // Room given back: the width and the gap after it.
        host.style.setProperty('--_duc-chip-leave-size', `${String(host.offsetWidth)}px`);
        host.classList.add('duc-chip--leaving');
        const longest = sampleTransition(host).duration ?? 0;
        if (longest === 0) {
            event.animationComplete();
            return;
        }
        let done = false;
        const finish = (): void => {
            if (done) return;
            done = true;
            clearTimeout(timer);
            host.removeEventListener('transitionend', onEnd);
            event.animationComplete();
        };
        const onEnd = (ended: TransitionEvent): void => {
            if (ended.target === host && ended.propertyName === 'margin-inline-end') finish();
        };
        const timer = setTimeout(finish, longest + LEAVE_FALLBACK);
        host.addEventListener('transitionend', onEnd);
    }

    private _remove(key: 'Delete' | 'Backspace' | null): void {
        if (!this._removable() || this._disabled() || this._leaving) return;
        const text = this._text();
        this._container?._chipRemoving(this, key);
        this.removed.emit(this._value());
        if (text) void this._announcer.announce(this._labels.removed(text), 'polite');
    }

    private _focusTarget(): HTMLElement {
        return this._inGrid ? this._action().nativeElement : this._host;
    }
}
