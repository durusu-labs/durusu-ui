import {
    afterNextRender,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    ElementRef,
    inject,
    input,
    isDevMode,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { devWarning } from '@durusu/base/utils';
import { classMap } from '@durusu/ui/common';
import { unnamedSegmentWarning } from './segment-group-errors';
import { DURUSU_SEGMENT_GROUP } from './segment-group-types';

/** One choice of a `<durusu-segment-group>`, drawn over a native radio. */
@Component({
    selector: 'durusu-segment',
    exportAs: 'durusuSegment',
    templateUrl: './segment.html',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        '[class]': '_hostClasses()',
        // The input carries the name; on the host it would name nothing.
        '[attr.aria-label]': 'null'
    }
})
export class Segment {
    /** Group the segment belongs to. */
    readonly group = inject(DURUSU_SEGMENT_GROUP);

    /** @docs-private */
    readonly _host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    private readonly _input = viewChild.required<ElementRef<HTMLInputElement>>('input');

    /** Value the group takes when this segment is chosen. */
    readonly value = input<unknown>();

    /** Whether the segment is disabled. A disabled group disables it too. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /** Name of a segment that shows an icon alone. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /**
     * Whether the segment is the chosen one.
     * @docs-private
     */
    readonly _checked = computed(() => this.group._chosen() === this);

    /**
     * Whether the segment is disabled by its input or its group.
     * @docs-private
     */
    readonly _disabled = computed(() => this.disabled() || this.group._disabled());

    /** Native `value` attribute for a form post: strings and numbers only. */
    protected readonly _nativeValue = computed(() => {
        const value = this.value();
        return typeof value === 'string' || typeof value === 'number' ? String(value) : null;
    });

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-segment',
            modifiers: [this._checked() && 'checked', this._disabled() && 'disabled']
        })
    );

    constructor() {
        if (isDevMode()) {
            // After render, so a bound name and the content are in place.
            afterNextRender(() => {
                if (!this._host.textContent.trim() && !this.ariaLabel()) {
                    devWarning(unnamedSegmentWarning(), this._host);
                }
            });
        }
    }

    /** Focuses the segment. */
    focus(options?: FocusOptions): void {
        this._input().nativeElement.focus(options);
    }

    /**
     * Shows the segment's state where the browser has flipped the input.
     * @docs-private
     */
    _syncInput(): void {
        this._input().nativeElement.checked = this._checked();
    }

    /**
     * Handles a click or Space on a segment the browser already shows as checked,
     * which fires no `change`: one shown as chosen because the value matches none.
     * The press makes it the value.
     */
    protected _onPress(): void {
        if (this._checked()) this.group._choose(this);
    }

    /** Handles a click, Space or arrow key. Stops the native `change` so `(change)` hears ours. */
    protected _onChange(event: Event): void {
        event.stopPropagation();
        this.group._choose(this);
    }
}
