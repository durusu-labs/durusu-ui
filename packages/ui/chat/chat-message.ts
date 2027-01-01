import {
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
    ViewEncapsulation
} from '@angular/core';
import { classMap } from '@durusu/ui/common';
import { ChatAlign, chatAlignAttribute } from './chat-types';

/**
 * Row of a conversation: one sender's bubbles, with an avatar beside them,
 * a header above and a footer under them. Layout only, so what it means comes from its content.
 */
@Component({
    selector: 'durusu-chat-message',
    exportAs: 'durusuChatMessage',
    templateUrl: './chat-message.html',
    styleUrl: './chat-message.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        '[class]': '_hostClasses()',
        // `align` is also a legacy HTML attribute.
        '[attr.align]': 'null'
    }
})
export class ChatMessage {
    /** Side of the conversation the message sits on. `end` is the reader's own side. */
    readonly align = input<ChatAlign | undefined, ChatAlign | null | undefined>(undefined, {
        transform: chatAlignAttribute
    });

    /** Classes applied to the host. */
    protected readonly _hostClasses = computed(() =>
        classMap({ block: 'duc-chat-message', modifiers: [this.align() === 'end' && 'end'] })
    );
}
