import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    input,
    ViewEncapsulation
} from '@angular/core';
import { classMap } from '@durusu/ui/common';
import { ChatMessage } from './chat-message';
import {
    bubbleAppearanceAttribute,
    ChatAlign,
    chatAlignAttribute,
    ChatBubbleAppearance
} from './chat-types';

/**
 * Surface of one message. In a chat message it takes the message's side,
 * and its look follows the side: filled on the reader's own side, tonal on the other.
 */
@Component({
    selector: 'durusu-chat-bubble',
    exportAs: 'durusuChatBubble',
    template: `
        <div class="duc-chat-bubble__content"><ng-content /></div>
        <ng-content select="[chatBubbleReactions]" />
    `,
    styleUrl: './chat-bubble.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        '[class]': '_hostClasses()',
        // `align` is also a legacy HTML attribute.
        '[attr.align]': 'null'
    }
})
export class ChatBubble {
    private readonly _message = inject(ChatMessage, { optional: true });

    /** Look of the bubble. Defaults to `'filled'` at the end side and `'tonal'` at the start. */
    readonly appearance = input<
        ChatBubbleAppearance | undefined,
        ChatBubbleAppearance | null | undefined
    >(undefined, { transform: bubbleAppearanceAttribute });

    /** Side the bubble sits on. Defaults to its message's side, or `'start'` outside one. */
    readonly align = input<ChatAlign | undefined, ChatAlign | null | undefined>(undefined, {
        transform: chatAlignAttribute
    });

    /** Side the bubble sits on, with the message's side beneath the input. */
    private readonly _align = computed(() => this.align() ?? this._message?.align() ?? 'start');

    /** Classes applied to the host. */
    protected readonly _hostClasses = computed(() => {
        const end = this._align() === 'end';
        const appearance = this.appearance() ?? (end ? 'filled' : 'tonal');
        return classMap({
            block: 'duc-chat-bubble',
            modifiers: [appearance !== 'tonal' && appearance, end && 'end']
        });
    });
}
