import { ChangeDetectionStrategy, Component, input, ViewEncapsulation } from '@angular/core';
import { injectChatLabels } from './chat-config';

/** Three dots that say someone is writing. Put it in a bubble, in place of the text to come. */
@Component({
    selector: 'durusu-chat-typing',
    exportAs: 'durusuChatTyping',
    template: `
        <span class="duc-chat-typing__dot"></span>
        <span class="duc-chat-typing__dot"></span>
        <span class="duc-chat-typing__dot"></span>
    `,
    styleUrl: './chat-typing.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        class: 'duc-chat-typing',
        role: 'img',
        '[attr.aria-label]': 'label() ?? _labels.typing'
    }
})
export class ChatTyping {
    protected readonly _labels = injectChatLabels();

    /** Accessible name, such as "Amina is typing". Defaults to the labels' `typing`. */
    readonly label = input<string>();
}
