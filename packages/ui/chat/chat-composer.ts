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
    model,
    output,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { isComposingEvent, isHeldPress } from '@durusu/base/a11y';
import { SharedResizeObserver } from '@durusu/base/observers';
import { optionalBooleanAttribute, optionalIntegerAttribute } from '@durusu/base/utils';
import { IconButton } from '@durusu/ui/button';
import { classMap } from '@durusu/ui/common';
import { injectChatConfig, injectChatLabels } from './chat-config';

/**
 * Box a message is written in: a text box that grows with its lines, and a send button.
 * Enter sends and Shift+Enter breaks the line.
 */
@Component({
    selector: 'durusu-chat-composer',
    exportAs: 'durusuChatComposer',
    imports: [IconButton],
    templateUrl: './chat-composer.html',
    styleUrl: './chat-composer.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        '[class]': '_hostClasses()',
        '[style.--_max-rows]': '_maxRows()',
        '(click)': '_onHostClick($event)'
    }
})
export class ChatComposer {
    private readonly _config = injectChatConfig();
    protected readonly _labels = injectChatLabels();

    private readonly _input = viewChild.required<ElementRef<HTMLTextAreaElement>>('input');

    /** Text in the box. */
    readonly value = model('');

    /** Text drawn. A model has no transform, so null is taken as none here. */
    protected readonly _text = computed((): string => this.value() ?? '');

    /** Hint shown while the box is empty. */
    readonly placeholder = input<string>();

    /** Accessible name of the text box. Defaults to the labels' `message`. */
    readonly label = input<string>();

    /** Whether the composer takes no typing and sends nothing. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /**
     * Whether a message with no text can be sent, as when attachments alone make a message.
     */
    readonly allowEmpty = input(false, { transform: booleanAttribute });

    /** Whether Enter sends and Shift+Enter breaks the line. Defaults to the config's value. */
    readonly sendOnEnter = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        {
            transform: optionalBooleanAttribute
        }
    );

    /** Most lines the box grows to before it scrolls. Defaults to the config's value. */
    readonly maxRows = input<number | undefined, number | string | null | undefined>(undefined, {
        transform: optionalIntegerAttribute
    });

    /** Whether the send button shows. Defaults to the config's value. */
    readonly showSendButton = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        {
            transform: optionalBooleanAttribute
        }
    );

    /** Emits the message, without the spaces around it, when it is sent. The box is then emptied. */
    readonly send = output<string>();

    /** Most lines the box grows to, at least one. */
    protected readonly _maxRows = computed(() =>
        Math.max(1, this.maxRows() ?? this._config.maxRows)
    );

    /** Whether the send button is part of the composer. */
    protected readonly _showSendButton = computed(
        () => this.showSendButton() ?? this._config.showSendButton
    );

    /** Whether there is something to send. */
    protected readonly _canSend = computed(
        () => !this.disabled() && (this.allowEmpty() || this._text().trim() !== '')
    );

    /** Classes applied to the host. */
    protected readonly _hostClasses = computed(() =>
        classMap({ block: 'duc-chat-composer', modifiers: [this.disabled() && 'disabled'] })
    );

    constructor() {
        const resizes = inject(SharedResizeObserver);
        const destroyRef = inject(DestroyRef);
        afterNextRender(() => {
            const input = this._input().nativeElement;
            // The text wraps into other lines at another width.
            if (!supportsFieldSizing(input)) {
                destroyRef.onDestroy(resizes.observe(input, () => this._fit()));
            }
        });

        afterRenderEffect(() => {
            this._text();
            this._maxRows();
            this._fit();
        });
    }

    /** Makes the box as tall as its text, in browsers without `field-sizing`. */
    private _fit(): void {
        const input = this._input().nativeElement;
        if (supportsFieldSizing(input)) return;
        input.style.blockSize = 'auto';
        input.style.blockSize = `${input.scrollHeight}px`;
    }

    /** Moves focus to the text box. */
    focus(options?: FocusOptions): void {
        this._input().nativeElement.focus(options);
    }

    /** Sends the message, when there is one, and empties the box. */
    submit(): void {
        if (!this._canSend()) return;
        const text = this._text().trim();
        this.value.set('');
        this.send.emit(text);
    }

    /** Sends from the button, and gives the text box the focus back for the next message. */
    protected _onSendClick(): void {
        this.submit();
        this.focus();
    }

    protected _onInput(): void {
        this.value.set(this._input().nativeElement.value);
    }

    /** Sends on Enter. Shift+Enter, and Enter that ends an IME composition, keep typing. */
    protected _onKeydown(event: KeyboardEvent): void {
        if (event.key !== 'Enter' || isComposingEvent(event)) return;
        if (event.shiftKey || event.altKey || event.ctrlKey || event.metaKey) return;
        if (!(this.sendOnEnter() ?? this._config.sendOnEnter)) return;
        event.preventDefault();
        if (!isHeldPress(event)) this.submit();
    }

    /** A press on the box's own padding lands in the text box, as it would in one field. */
    protected _onHostClick(event: MouseEvent): void {
        if (event.target === event.currentTarget && !this.disabled()) this.focus();
    }
}

/** Whether the browser sizes a text box to its content. */
function supportsFieldSizing(element: HTMLElement): boolean {
    const css = element.ownerDocument.defaultView?.CSS;
    return !!css && typeof css.supports === 'function' && css.supports('field-sizing', 'content');
}
