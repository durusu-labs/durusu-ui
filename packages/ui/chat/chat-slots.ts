import { Directive } from '@angular/core';

/** Avatar of a message's sender, held at the foot of the message's bubbles. */
@Directive({
    selector: '[chatMessageAvatar]',
    host: { class: 'duc-chat-message__avatar' }
})
export class ChatMessageAvatar {}

/** Line above a message's bubbles, such as the sender's name. */
@Directive({
    selector: '[chatMessageHeader]',
    host: { class: 'duc-chat-message__header' }
})
export class ChatMessageHeader {}

/** Line under a message's bubbles, such as the time, the delivery state or actions. */
@Directive({
    selector: '[chatMessageFooter]',
    host: { class: 'duc-chat-message__footer' }
})
export class ChatMessageFooter {}

/** Row of reactions that sits on a bubble's lower edge. */
@Directive({
    selector: '[chatBubbleReactions]',
    host: { class: 'duc-chat-bubble__reactions' }
})
export class ChatBubbleReactions {}

/** Decorative icon before a marker's text. */
@Directive({
    selector: '[chatMarkerIcon]',
    host: {
        class: 'duc-chat-marker__icon',
        'aria-hidden': 'true'
    }
})
export class ChatMarkerIcon {}

/** Picture or icon of an attachment. */
@Directive({
    selector: '[chatAttachmentMedia]',
    host: { class: 'duc-chat-attachment__media' }
})
export class ChatAttachmentMedia {}

/** Name of an attachment. */
@Directive({
    selector: '[chatAttachmentTitle]',
    host: { class: 'duc-chat-attachment__title' }
})
export class ChatAttachmentTitle {}

/** Line under an attachment's name, such as its type, its size or why it failed. */
@Directive({
    selector: '[chatAttachmentDescription]',
    host: { class: 'duc-chat-attachment__description' }
})
export class ChatAttachmentDescription {}

/** Buttons at the end of an attachment, such as download or remove. */
@Directive({
    selector: '[chatAttachmentActions]',
    host: { class: 'duc-chat-attachment__actions' }
})
export class ChatAttachmentActions {}

/**
 * Link or button whose press area is the whole attachment.
 * The attachment's actions stay above it, so each is still pressed on its own.
 */
@Directive({
    selector: 'a[chatAttachmentTrigger], button[chatAttachmentTrigger]',
    host: { class: 'duc-chat-attachment__trigger' }
})
export class ChatAttachmentTrigger {}

/** Content above the composer's text box, such as attachments or the message replied to. */
@Directive({
    selector: '[chatComposerHeader]',
    host: { class: 'duc-chat-composer__header' }
})
export class ChatComposerHeader {}

/** Controls before the composer's text box, such as an attach button. */
@Directive({
    selector: '[chatComposerStart]',
    host: { class: 'duc-chat-composer__start' }
})
export class ChatComposerStart {}

/** Controls after the composer's text box, before the send button. */
@Directive({
    selector: '[chatComposerEnd]',
    host: { class: 'duc-chat-composer__end' }
})
export class ChatComposerEnd {}
