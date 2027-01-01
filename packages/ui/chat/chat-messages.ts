import {
    afterNextRender,
    afterRenderEffect,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    ElementRef,
    inject,
    input,
    output,
    signal,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { observeContent, SharedResizeObserver } from '@durusu/base/observers';
import { rootNodeOf } from '@durusu/base/platform';
import { drawnScale, optionalBooleanAttribute } from '@durusu/base/utils';
import { IconButton } from '@durusu/ui/button';
import { injectChatConfig, injectChatLabels } from './chat-config';

/** Distance from an edge, in pixels, within which the list counts as being at that edge. */
const EDGE_SLACK = 4;

/**
 * Scrolling list of a conversation. It opens at the newest message and keeps it in view while the
 * reader is there; once the reader scrolls back it holds the row they are reading,
 * also when older messages are added above.
 */
@Component({
    selector: 'durusu-chat-messages',
    exportAs: 'durusuChatMessages',
    imports: [IconButton],
    templateUrl: './chat-messages.html',
    styleUrl: './chat-messages.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { class: 'duc-chat-messages' }
})
export class ChatMessages {
    private readonly _config = injectChatConfig();
    protected readonly _labels = injectChatLabels();
    private readonly _resizeObserver = inject(SharedResizeObserver);

    private readonly _viewport = viewChild.required<ElementRef<HTMLElement>>('viewport');
    private readonly _content = viewChild.required<ElementRef<HTMLElement>>('content');

    /** Accessible name of the list. Defaults to the labels' `messages`. */
    readonly label = input<string>();

    /** Whether the list keeps the newest message in view. Defaults to the config's value. */
    readonly autoScroll = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        {
            transform: optionalBooleanAttribute
        }
    );

    /** Whether a button that goes to the newest message shows once the reader scrolls back. */
    readonly showScrollButton = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        {
            transform: optionalBooleanAttribute
        }
    );

    /**
     * Whether a message is still being written. Screen readers then wait,
     * and read the message once this is `false` again.
     */
    readonly busy = input(false, { transform: booleanAttribute });

    /**
     * Emits when the reader reaches the oldest message shown, which is the time to load more.
     * It emits too when the list opens, or gets older messages, and is still too short to scroll.
     */
    readonly startReached = output<void>();

    private readonly _atEnd = signal(true);
    private readonly _atStart = signal(true);

    /** Whether the newest message is in view. */
    readonly atEnd = this._atEnd.asReadonly();

    /** Whether the oldest message shown is in view. */
    readonly atStart = this._atStart.asReadonly();

    /** Whether the list follows the newest message. */
    private readonly _autoScroll = computed(() => this.autoScroll() ?? this._config.autoScroll);

    /** Whether the button that goes to the newest message is part of the list. */
    protected readonly _showScrollButton = computed(
        () => this.showScrollButton() ?? this._config.showScrollButton
    );

    /** Whether the reader is at the newest message, where `autoScroll` keeps them. */
    private _following = true;

    /** The scroll offset at the last scroll event, which tells a move back from growth. */
    private _lastScrollTop = 0;

    /** The first row in view, and where its top edge was in the viewport. */
    private _anchor: { element: HTMLElement; offset: number } | null = null;

    /** The oldest message shown, which tells older messages that arrive from newer ones. */
    private _firstRow: Element | null = null;

    constructor() {
        const destroyRef = inject(DestroyRef);
        afterNextRender(() => {
            const viewport = this._viewport().nativeElement;
            const content = this._content().nativeElement;
            // Both callbacks run before the frame is painted, so the reader never sees the jump.
            const stops = [
                this._resizeObserver.observe(content, () => this._contentChanged()),
                this._resizeObserver.observe(viewport, () => this._contentChanged()),
                // A list with room to spare keeps its size as rows come.
                observeContent(content, () => this._contentChanged())
            ];
            destroyRef.onDestroy(() => stops.forEach(stop => stop()));
            this._contentChanged();
        });

        // Following ends or starts again where the reader is.
        afterRenderEffect({
            read: () => {
                this._autoScroll();
                this._holdRow();
            }
        });
    }

    /** Scrolls to the newest message, and follows it again when `autoScroll` is on. */
    scrollToEnd(behavior: ScrollBehavior = 'auto'): void {
        const viewport = this._viewport().nativeElement;
        this._following = true;
        this._anchor = null;
        viewport.scrollTo({ top: viewport.scrollHeight, behavior });
    }

    /** Scrolls to the oldest message shown. */
    scrollToStart(behavior: ScrollBehavior = 'auto'): void {
        this._following = false;
        this._viewport().nativeElement.scrollTo({ top: 0, behavior });
    }

    /**
     * Scrolls a row of the list into view, by its element or its `id`.
     * @returns Whether the row is in the list.
     */
    scrollToMessage(message: HTMLElement | string, behavior: ScrollBehavior = 'auto'): boolean {
        const content = this._content().nativeElement;
        const element =
            typeof message === 'string'
                ? (rootNodeOf(content) as Document | ShadowRoot).getElementById(message)
                : message;
        if (!element || !content.contains(element)) return false;

        const viewport = this._viewport().nativeElement;
        const top = viewport.scrollTop + this._offsetOf(viewport, element);
        this._following = top >= viewport.scrollHeight - viewport.clientHeight - EDGE_SLACK;
        viewport.scrollTo({ top, behavior });
        return true;
    }

    /** Reads where the reader is after a scroll, by hand or by code. */
    protected _onScroll(): void {
        const viewport = this._viewport().nativeElement;
        if (!isShown(viewport)) return;
        const top = viewport.scrollTop;
        const atEnd = this._isAtEnd(viewport);

        if (atEnd) {
            // Back at the newest message, which is where following starts again.
            this._following = true;
        } else if (top < this._lastScrollTop - 1) {
            // Growth never moves the offset back, so this is the reader.
            this._following = false;
        }
        this._lastScrollTop = top;
        this._setEdges(viewport, atEnd);
        this._holdRow();
    }

    /** Goes to the newest message from the button, which then hides with nothing to focus. */
    protected _onJumpClick(): void {
        this._viewport().nativeElement.focus({ preventScroll: true });
        this.scrollToEnd('smooth');
    }

    /** Holds the view after the rows or the viewport changed size. */
    private _contentChanged(): void {
        const viewport = this._viewport().nativeElement;
        // Hidden, as in a closed tab, the list has no sizes. It keeps its place until it shows.
        if (!isShown(viewport)) return;

        if (this._following && this._autoScroll()) {
            viewport.scrollTop = viewport.scrollHeight;
        } else if (this._anchor && isShown(this._anchor.element)) {
            // The row the reader was on moved, as when older messages arrive above it.
            const shift = this._offsetOf(viewport, this._anchor.element) - this._anchor.offset;
            if (Math.abs(shift) >= 1) viewport.scrollTop += shift;
        } else {
            this._holdRow();
        }
        this._lastScrollTop = viewport.scrollTop;
        this._setEdges(viewport, this._isAtEnd(viewport));
    }

    /** Publishes which edges are in view. */
    private _setEdges(viewport: HTMLElement, atEnd: boolean): void {
        const atStart = viewport.scrollTop <= EDGE_SLACK;
        const firstRow = this._content().nativeElement.firstElementChild;
        // There is nothing to scroll to, so only the older messages themselves ask for more.
        const stillShort = atStart && atEnd && !!firstRow && firstRow !== this._firstRow;
        const reachedStart = atStart && (!this._atStart() || stillShort);
        this._firstRow = firstRow;
        this._atEnd.set(atEnd);
        this._atStart.set(atStart);
        if (reachedStart) this.startReached.emit();
    }

    /** Whether the viewport is scrolled to its end. */
    private _isAtEnd(viewport: HTMLElement): boolean {
        return viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight <= EDGE_SLACK;
    }

    /** Distance from the viewport's top edge to an element's top edge. */
    private _offsetOf(viewport: HTMLElement, element: HTMLElement): number {
        const frame = viewport.getBoundingClientRect();
        return (
            (element.getBoundingClientRect().top - frame.top) / drawnScale(viewport, true, frame)
        );
    }

    /** Remembers the row being read, unless the list follows the newest message. */
    private _holdRow(): void {
        const viewport = this._viewport().nativeElement;
        if (!isShown(viewport)) return;
        const follows = this._following && this._autoScroll();
        this._anchor = follows ? null : this._findAnchor(viewport);
    }

    /** Finds the first row whose foot is in view. The rows are in order, so it halves the list. */
    private _findAnchor(viewport: HTMLElement): { element: HTMLElement; offset: number } | null {
        const rows = this._content().nativeElement.children;
        const viewportTop = viewport.getBoundingClientRect().top;
        let low = 0;
        let high = rows.length - 1;
        let found = -1;

        while (low <= high) {
            const middle = (low + high) >> 1;
            // A hidden row has no place, so the next one that shows speaks for it.
            let shown = middle;
            while (shown <= high && !isShown(rows[shown])) shown++;
            if (shown > high) {
                high = middle - 1;
            } else if (rows[shown].getBoundingClientRect().bottom > viewportTop) {
                found = shown;
                high = middle - 1;
            } else {
                low = shown + 1;
            }
        }
        if (found < 0) return null;
        const element = rows[found] as HTMLElement;
        return { element, offset: this._offsetOf(viewport, element) };
    }
}

/** Whether an element is laid out. One that is hidden or gone has no place to read. */
function isShown(element: Element): boolean {
    return element.getClientRects().length > 0;
}
