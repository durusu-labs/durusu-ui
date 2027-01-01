import {
    afterNextRender,
    computed,
    DestroyRef,
    Directive,
    DOCUMENT,
    effect,
    ElementRef,
    inject,
    input,
    isDevMode,
    output,
    signal,
    untracked
} from '@angular/core';
import {
    cancelFrame,
    devWarning,
    optionalStringAttribute,
    percentAttribute,
    requestFrame
} from '@durusu/base/utils';
import {
    ProgressAnimationEnd,
    ProgressDefaults,
    ProgressIndicator,
    ProgressMode
} from './progress-types';

/** Transforms an input value to a mode. Anything else is unset, so the value decides. */
function modeAttribute(value: ProgressMode | null | undefined): ProgressMode | undefined {
    return value === 'determinate' || value === 'indeterminate' ? value : undefined;
}

/**
 * Base of every progress indicator: its value and mode, what it says to assistive technology,
 * and when its move to a new value is over. A progress indicator draws over it.
 * @docs-private
 */
@Directive({
    host: {
        role: 'progressbar',
        '[attr.aria-valuenow]': '_ariaValueNow()',
        '[attr.aria-valuetext]': '_ariaValueText()',
        '(transitionrun)': '_onTransition($event)',
        '(transitionend)': '_onTransition($event)',
        '(transitioncancel)': '_onTransition($event)'
    }
})
export abstract class ProgressBase {
    /** The indicator's package defaults. A subclass sets it late, so it is read only in computeds. */
    protected abstract readonly _config: ProgressDefaults;

    /** The part that moves to a value, whose transition is the move. */
    protected abstract readonly _indicator: ProgressIndicator;

    private readonly _view = inject(DOCUMENT).defaultView;

    /** Progress from 0 to 100, clamped. Unset, the indicator is indeterminate. */
    readonly value = input<number | undefined, number | string | null | undefined>(undefined, {
        transform: percentAttribute
    });

    /** Mode of the indicator. Defaults to determinate with a `value` and indeterminate without. */
    readonly mode = input<ProgressMode | undefined, ProgressMode | null | undefined>(undefined, {
        transform: modeAttribute
    });

    /** Text spoken for the value in place of the percentage, such as "12 of 30 files". */
    readonly valueText = input<string | undefined, string | null | undefined>(undefined, {
        transform: optionalStringAttribute
    });

    /** Accessible name of the indicator: what is loading. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** ID of the element that names the indicator. */
    readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });

    /** Emits when the determinate indicator settles on a new value. */
    readonly animationEnd = output<ProgressAnimationEnd>();

    /** Mode drawn: the one set, or the value's. */
    protected readonly _mode = computed<ProgressMode>(
        () => this.mode() ?? (this.value() === undefined ? 'indeterminate' : 'determinate')
    );

    protected readonly _indeterminate = computed(() => this._mode() === 'indeterminate');

    /** Value the indicator moves to, held while indeterminate. */
    protected readonly _value = computed(() => this.value() ?? 0);

    /** Whether the determinate indicator is on its way to a new value. */
    protected readonly _moving = signal(false);

    /** Value text from the input or the config. Unset, the percentage is spoken. */
    protected readonly _valueText = computed(() => {
        const text = this.valueText();
        if (text !== undefined) return text;
        const valueText = this._config.valueText;
        // An empty one would be spoken in place of the percentage.
        return valueText && !this._indeterminate()
            ? valueText(this._value()) || undefined
            : undefined;
    });

    protected readonly _ariaValueNow = computed(() =>
        this._indeterminate() ? null : this._value()
    );

    protected readonly _ariaValueText = computed(() => this._valueText() ?? null);

    /** Transitions of the indicator under way. */
    private _transitions = 0;

    /** Frame after which a move with no transition is over. */
    private _frame = 0;

    constructor() {
        this._watchMoves();
        inject(DestroyRef).onDestroy(() => {
            cancelFrame(this._view, this._frame);
        });
        if (isDevMode()) this._warnUnnamed();
    }

    /** Gets the development warning for an indicator with no accessible name. */
    protected abstract _unnamedWarning(): string;

    /** Follows the indicator's transition, which ends a move. */
    protected _onTransition(event: TransitionEvent): void {
        if (event.propertyName !== this._indicator.property) return;
        if (!(event.target instanceof Element)) return;
        if (!event.target.classList.contains(this._indicator.className)) return;
        if (event.type === 'transitionrun') {
            this._transitions++;
            return;
        }
        this._transitions = Math.max(0, this._transitions - 1);
        if (!this._moving()) return;
        if (event.type === 'transitionend') {
            if (this._transitions === 0) this._settle();
        } else {
            // Cut short: a newer transition takes over, or none does, as when hidden.
            this._awaitTransition();
        }
    }

    /** Starts a move at each new determinate value, and drops it on turning indeterminate. */
    private _watchMoves(): void {
        let previousValue: number | undefined;
        let wasIndeterminate = false;
        effect(() => {
            const value = this._value();
            const indeterminate = this._indeterminate();
            const changed = previousValue !== undefined && value !== previousValue;
            const leftIndeterminate = wasIndeterminate && !indeterminate;
            previousValue = value;
            wasIndeterminate = indeterminate;
            untracked(() => {
                if (indeterminate) {
                    this._rest();
                } else if (changed || leftIndeterminate) {
                    this._moving.set(true);
                    this._awaitTransition();
                }
            });
        });
    }

    /**
     * Settles the move if no transition comes to end it: animations off, a zero duration,
     * or an indicator that is not rendered. One frame restyles, and the next has heard `transitionrun`.
     */
    private _awaitTransition(): void {
        cancelFrame(this._view, this._frame);
        this._frame = requestFrame(this._view, () => {
            this._frame = requestFrame(this._view, () => {
                this._frame = 0;
                if (this._transitions === 0) this._settle();
            });
        });
        // No frames, as on the server.
        if (!this._frame) this._settle();
    }

    /** Ends the move and reports the value it reached. */
    private _settle(): void {
        this._rest();
        this.animationEnd.emit({ value: this._value() });
    }

    /** Ends the move with nothing to report. */
    private _rest(): void {
        cancelFrame(this._view, this._frame);
        this._frame = 0;
        this._moving.set(false);
    }

    /** Warns of an indicator with no accessible name, unless it is hidden from assistive technology. */
    private _warnUnnamed(): void {
        const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
        // After render, once the name bindings have landed.
        afterNextRender(() => {
            if (
                !element.hasAttribute('aria-label') &&
                !element.hasAttribute('aria-labelledby') &&
                element.getAttribute('aria-hidden') !== 'true'
            ) {
                devWarning(this._unnamedWarning());
            }
        });
    }
}
