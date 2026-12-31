import {
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    DOCUMENT,
    ElementRef,
    forwardRef,
    inject,
    signal,
    ViewEncapsulation
} from '@angular/core';
import { hasModifierKey, moveFocus } from '@durusu/base/a11y';
import { classMap } from '@durusu/ui/common';
import { Toast } from './toast';
import { _ToastContent, _ToastLayout, _ToastState, _ToastStore } from './toast-store';
import { ToastPosition } from './toast-types';

/** Number of toasts shown in a closed deck. */
const DECK_DEPTH = 3;

/** Toast as placed by its stack. */
interface StackEntry {
    readonly toast: _ToastState;
    readonly index: number;
    /** Height of the newer toasts in front of it. */
    readonly before: number;
    /** Measured height of the toast. */
    readonly own: number | null;
}

/** Toasts at one position. */
interface Stack {
    readonly position: ToastPosition;
    /** Newest first. */
    readonly entries: readonly StackEntry[];
    /** Heights of the toasts. */
    readonly total: number;
    /** Height of the newest toast, which a closed deck takes. */
    readonly front: number;
    readonly open: boolean;
}

/**
 * Region holding a stack of toasts at each position in use.
 * @docs-private
 */
@Component({
    selector: 'durusu-toast-region',
    imports: [Toast],
    template: `
        @for (stack of _stacks(); track stack.position) {
            <div
                role="list"
                [class]="_stackClasses(stack)"
                [style.--_duc-toast-count]="stack.entries.length"
                [style.--_duc-toast-total.px]="stack.total"
                [style.--_duc-toast-front.px]="stack.front"
                (mouseenter)="_hover(stack.position, true)"
                (mouseleave)="_hover(stack.position, false)"
                (pointerenter)="_point(stack.position, true)"
                (pointerleave)="_point(stack.position, false)"
                (focusin)="_focusIn(stack.position, $event)"
                (focusout)="_focusOut(stack.position, $event)"
            >
                @for (entry of stack.entries; track entry.toast.id) {
                    <durusu-toast
                        [toast]="entry.toast"
                        [class.duc-toast--behind]="entry.index > 0"
                        [class.duc-toast--deep]="entry.index >= _deckDepth"
                        [style.--_duc-toast-index]="entry.index"
                        [style.--_duc-toast-before.px]="entry.before"
                        [style.--_duc-toast-own.px]="entry.own"
                    />
                }
            </div>
        }
    `,
    styleUrl: './toast.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    providers: [{ provide: _ToastLayout, useExisting: forwardRef(() => ToastRegion) }],
    host: {
        class: 'duc-toast-region',
        '[attr.aria-label]': '_store.regionLabel'
    }
})
export class ToastRegion extends _ToastLayout {
    protected readonly _store = inject(_ToastStore);
    private readonly _document = inject(DOCUMENT);
    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    protected readonly _deckDepth = DECK_DEPTH;

    private readonly _heights = signal<ReadonlyMap<string, number>>(new Map());
    private readonly _hovered = signal<ReadonlySet<ToastPosition>>(new Set());
    private readonly _focused = signal<ReadonlySet<ToastPosition>>(new Set());

    /** Stacks under a pointer, a pressed finger too, which hovers nothing. */
    private readonly _pointed = new Set<ToastPosition>();

    /** Element focused before focus moved into a toast. */
    private _returnTo: HTMLElement | null = null;

    constructor() {
        super();
        // Listened to directly, so other keys don't trigger change detection.
        const onKeydown = (event: KeyboardEvent) => this._onDocumentKeydown(event);
        this._document.addEventListener('keydown', onKeydown);
        inject(DestroyRef).onDestroy(() =>
            this._document.removeEventListener('keydown', onKeydown)
        );
    }

    protected readonly _stacks = computed<Stack[]>(() => {
        const heights = this._heights();
        const toasts = this._store.toasts();
        const hovered = this._hovered();
        const focused = this._focused();
        return this._store.positions().map(position => {
            let before = 0;
            const entries = toasts
                .filter(toast => toast.position === position)
                .reverse()
                .map((toast, index): StackEntry => {
                    const own = heights.get(toast.id) ?? null;
                    const entry = { toast, index, before, own };
                    before += own ?? 0;
                    return entry;
                });
            return {
                position,
                entries,
                total: before,
                front: entries[0]?.own ?? 0,
                open: hovered.has(position) || focused.has(position)
            };
        });
    });

    protected _stackClasses(stack: Stack): Record<string, boolean> {
        const [edge] = stack.position.split('-');
        return classMap({
            block: 'duc-toast-stack',
            modifiers: [
                stack.position,
                edge,
                !this._store.expanded() && 'deck',
                stack.open && 'open'
            ]
        });
    }

    /**
     * Implemented as part of `_ToastLayout`.
     * @docs-private
     */
    measure(id: string, height: number): void {
        if (this._heights().get(id) === height) return;
        this._heights.update(heights => new Map(heights).set(id, height));
    }

    /**
     * Implemented as part of `_ToastLayout`.
     * @docs-private
     */
    forget(id: string): void {
        if (!this._heights().has(id)) return;
        this._heights.update(heights => {
            const next = new Map(heights);
            next.delete(id);
            return next;
        });
    }

    /**
     * Moves focus out of a closing toast.
     * @docs-private
     */
    _release(id: string): void {
        const leaving = this._document.getElementById(id);
        const isLeaving = ({ toast }: StackEntry) => toast.id === id;
        const active = this._document.activeElement;
        if (!leaving || !(active instanceof HTMLElement) || !leaving.contains(active)) return;
        // From the store, since a toast that has closed stays in the page while it leaves.
        const stack = this._stacks().find(({ entries }) => entries.some(isLeaving));
        const index = stack?.entries.findIndex(isLeaving) ?? -1;
        // Only the keyboard goes on to the next toast. After a click, focus there would hold it open.
        const next =
            stack && this._focused().has(stack.position)
                ? (stack.entries[index + 1] ?? stack.entries[index - 1])
                : undefined;
        const element = next && this._document.getElementById(next.toast.id);
        if (element) {
            moveFocus(element);
            return;
        }
        const target = this._returnTo;
        this._returnTo = null;
        if (!target?.isConnected || target.closest('[inert]') || !moveFocus(target)) active.blur();
    }

    /**
     * Moves focus to the toast from a button that its new content removes.
     * @docs-private
     */
    _retain(id: string, content: _ToastContent): void {
        const toast = this._document.getElementById(id);
        const active = this._document.activeElement;
        if (!toast || !active || !toast.contains(active)) return;
        const removed =
            (!content.action && active.closest('.duc-alert__actions')) ||
            (!content.dismissible && active.closest('.duc-alert__dismiss'));
        if (removed) moveFocus(toast);
    }

    /**
     * Releases a stack whose last toast has closed.
     * @docs-private
     */
    _vacate(position: ToastPosition): void {
        this._hovered.update(set => _toggle(set, position, false));
        this._focused.update(set => _toggle(set, position, false));
        this._pointed.delete(position);
        this._report(position);
    }

    protected _point(position: ToastPosition, pointed: boolean): void {
        if (pointed) this._pointed.add(position);
        else this._pointed.delete(position);
        this._report(position);
    }

    protected _hover(position: ToastPosition, hovered: boolean): void {
        this._hovered.update(set => _toggle(set, position, hovered));
        this._report(position);
    }

    protected _focusIn(position: ToastPosition, event: FocusEvent): void {
        const from = event.relatedTarget;
        // Remembers where focus came from.
        if (from instanceof HTMLElement && !this._host.contains(from)) this._returnTo = from;
        // A click focuses a button too, but only the keyboard stays to read.
        if (!(event.target instanceof Element && event.target.matches(':focus-visible'))) return;
        this._focused.update(set => _toggle(set, position, true));
        this._report(position);
    }

    protected _focusOut(position: ToastPosition, event: FocusEvent): void {
        const to = event.relatedTarget;
        const stack = event.currentTarget;
        // Forgets it once focus has moved on, but not while only the window lost focus.
        const stays = to instanceof Node && this._host.contains(to);
        if (!stays && this._document.activeElement !== event.target) this._returnTo = null;
        if (to instanceof Node && stack instanceof Node && stack.contains(to)) return;
        this._focused.update(set => _toggle(set, position, false));
        this._report(position);
    }

    /** Moves focus to the newest toast. */
    private _onDocumentKeydown(event: KeyboardEvent): void {
        const hotkey = this._store.hotkey;
        if (!hotkey || event.key !== hotkey || event.defaultPrevented) return;
        if (hasModifierKey(event)) return;
        const newest = this._store.toasts().slice(-1)[0];
        const element = newest && this._document.getElementById(newest.id);
        if (!element) return;
        event.preventDefault();
        const active = this._document.activeElement;
        if (active instanceof HTMLElement && !this._host.contains(active)) this._returnTo = active;
        moveFocus(element);
    }

    private _report(position: ToastPosition): void {
        this._store.hold(
            position,
            this._hovered().has(position) ||
                this._focused().has(position) ||
                this._pointed.has(position)
        );
    }
}

/** Returns the set with the value added or removed, or the same set when unchanged. */
function _toggle<T>(set: ReadonlySet<T>, value: T, on: boolean): ReadonlySet<T> {
    if (set.has(value) === on) return set;
    const next = new Set(set);
    if (on) next.add(value);
    else next.delete(value);
    return next;
}
