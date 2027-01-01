import { NgModule } from '@angular/core';
import { ChatAttachment, ChatAttachmentGroup } from './chat-attachment';
import { ChatBubble } from './chat-bubble';
import { ChatComposer } from './chat-composer';
import { ChatMarker } from './chat-marker';
import { ChatMessage } from './chat-message';
import { ChatMessages } from './chat-messages';
import {
    ChatAttachmentActions,
    ChatAttachmentDescription,
    ChatAttachmentMedia,
    ChatAttachmentTitle,
    ChatAttachmentTrigger,
    ChatBubbleReactions,
    ChatComposerEnd,
    ChatComposerHeader,
    ChatComposerStart,
    ChatMarkerIcon,
    ChatMessageAvatar,
    ChatMessageFooter,
    ChatMessageHeader
} from './chat-slots';
import { ChatTyping } from './chat-typing';

/** Module that exports every chat piece and its parts. */
@NgModule({
    imports: [
        ChatMessages,
        ChatMessage,
        ChatMessageAvatar,
        ChatMessageHeader,
        ChatMessageFooter,
        ChatBubble,
        ChatBubbleReactions,
        ChatMarker,
        ChatMarkerIcon,
        ChatTyping,
        ChatAttachment,
        ChatAttachmentGroup,
        ChatAttachmentMedia,
        ChatAttachmentTitle,
        ChatAttachmentDescription,
        ChatAttachmentActions,
        ChatAttachmentTrigger,
        ChatComposer,
        ChatComposerHeader,
        ChatComposerStart,
        ChatComposerEnd
    ],
    exports: [
        ChatMessages,
        ChatMessage,
        ChatMessageAvatar,
        ChatMessageHeader,
        ChatMessageFooter,
        ChatBubble,
        ChatBubbleReactions,
        ChatMarker,
        ChatMarkerIcon,
        ChatTyping,
        ChatAttachment,
        ChatAttachmentGroup,
        ChatAttachmentMedia,
        ChatAttachmentTitle,
        ChatAttachmentDescription,
        ChatAttachmentActions,
        ChatAttachmentTrigger,
        ChatComposer,
        ChatComposerHeader,
        ChatComposerStart,
        ChatComposerEnd
    ]
})
export class ChatModule {}
