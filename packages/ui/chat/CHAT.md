# Durusu UI — Chat

The pieces of a conversation: a list that keeps the newest message in view, messages with their bubbles, markers between them, attachments, typing dots, and a composer. Each piece works alone, and none of them owns the messages, the transport or the storage: the app keeps those and renders the pieces from them.

```html
<durusu-chat-messages>
  <durusu-chat-marker appearance="separator">Today</durusu-chat-marker>
  @for (message of messages(); track message.id) {
  <durusu-chat-message [align]="message.mine ? 'end' : 'start'">
    <durusu-avatar chatMessageAvatar size="small">{{ message.initials }}</durusu-avatar>
    <durusu-chat-bubble>{{ message.text }}</durusu-chat-bubble>
    <span chatMessageFooter>{{ message.time }}</span>
  </durusu-chat-message>
  }
</durusu-chat-messages>
<durusu-chat-composer placeholder="Write a message" (send)="send($event)" />
```

```ts
import { ChatBubble, ChatComposer, ChatMessage, ChatMessages } from '@durusu/ui/chat';
```

Or, for an NgModule or to take everything at once, `ChatModule`.

| Piece                                   | Is                                                   |
| --------------------------------------- | ---------------------------------------------------- |
| [`durusu-chat-messages`](#message-list) | The scrolling list of the conversation.              |
| [`durusu-chat-message`](#message)       | One sender's row: avatar, header, bubbles, footer.   |
| [`durusu-chat-bubble`](#bubble)         | The surface of one message.                          |
| [`durusu-chat-marker`](#marker)         | A line that is nobody's message, such as a date.     |
| [`durusu-chat-typing`](#typing)         | Three dots that say someone is writing.              |
| [`durusu-chat-attachment`](#attachment) | A file or picture, alone or in a group.              |
| [`durusu-chat-composer`](#composer)     | The box a message is written in, with a send button. |

## Message list

`durusu-chat-messages` (`exportAs: 'durusuChatMessages'`) is the frame and the scrolling viewport. Give it a height, usually as the growing part of a column, and it scrolls inside.

| Input              | Type      | Default             | Notes                                                              |
| ------------------ | --------- | ------------------- | ------------------------------------------------------------------ |
| `label`            | `string`  | labels → `Messages` | Accessible name of the list.                                       |
| `autoScroll`       | `boolean` | config → `true`     | Keeps the newest message in view while the reader is at the end.   |
| `showScrollButton` | `boolean` | config → `true`     | A button that goes to the newest message, once the reader is away. |
| `busy`             | `boolean` | `false`             | A message is still being written: screen readers wait for it.      |

| Output         | Emits                                                                                        |
| -------------- | -------------------------------------------------------------------------------------------- |
| `startReached` | When the reader reaches the oldest message shown, and while the list is too short to scroll. |

| Member                                | Is                                                                     |
| ------------------------------------- | ---------------------------------------------------------------------- |
| `atEnd`, `atStart`                    | Signals: whether the newest and the oldest message shown are in view.  |
| `scrollToEnd(behavior?)`              | Goes to the newest message and follows it again.                       |
| `scrollToStart(behavior?)`            | Goes to the oldest message shown.                                      |
| `scrollToMessage(message, behavior?)` | Goes to a row, by element or `id`. `false` when it is not in the list. |

How it scrolls:

- **It opens at the newest message.** A conversation shorter than the list sits at its foot.
- **It follows while the reader is at the end.** New rows, a bubble that grows as text arrives, and a picture that loads all keep the end in view.
- **It lets go when the reader scrolls back,** by wheel, touch, keys or the scrollbar, and after `scrollToMessage()`. New messages then leave the view where it is.
- **It follows again at the end:** when the reader scrolls there, presses the button or the app calls `scrollToEnd()`.
- **It keeps its place while hidden,** as in a closed tab.
- **It holds the row being read.** When older messages are added above, or content above changes height, the first row in view stays where it is. The list does this itself, in every browser.

`startReached` is the time to load older messages. The reader can't scroll a list that does not fill its height, so it emits too when such a list opens, and again when older messages arrive and it is still short. Load nothing while a load is under way, or when there is nothing older.

Every direct child of the list is a row: a message, a marker, or an element of your own.

```html
<durusu-chat-messages (startReached)="loadOlder()">…</durusu-chat-messages>
```

## Message

`durusu-chat-message` (`exportAs: 'durusuChatMessage'`) lays out one sender's turn.

| Input   | Type               | Default | Notes                                                |
| ------- | ------------------ | ------- | ---------------------------------------------------- |
| `align` | `'start' \| 'end'` | `start` | Side of the conversation. `end` is the reader's own. |

| Content               | Is                                                                    |
| --------------------- | --------------------------------------------------------------------- |
| default               | The bubbles. Several read as one run, close together.                 |
| `[chatMessageAvatar]` | The sender's avatar, at the foot of the bubbles, beside the last one. |
| `[chatMessageHeader]` | A line above the bubbles, such as the sender's name.                  |
| `[chatMessageFooter]` | A line under the bubbles: the time, "Read", or actions.               |

The avatar slot keeps its width when it is empty, so messages without a picture line up with those that have one: `<span chatMessageAvatar></span>`.

## Bubble

`durusu-chat-bubble` (`exportAs: 'durusuChatBubble'`) is the surface. It is as wide as its text, up to `bubble-max-width` and `bubble-max-share` of the row.

| Input        | Type                                          | Default                               | Notes                              |
| ------------ | --------------------------------------------- | ------------------------------------- | ---------------------------------- |
| `appearance` | `'filled' \| 'tonal' \| 'outlined' \| 'text'` | `filled` at the end, `tonal` at start | The look.                          |
| `align`      | `'start' \| 'end'`                            | its message's, else `start`           | The side, for a bubble on its own. |

- **Tonal** is a quiet grey surface, **filled** is the primary colour, **outlined** is an edge with no fill.
- **Text** has no surface, no padding and no width cap: for an attachment, a picture or a card.
- The last bubble of a run has one small corner, which points at its sender.
- Lines break inside long words and links, so a bubble never widens the row.
- Plain text keeps the line breaks it was typed with. Text in blocks, such as `<p>`, lays itself out.

An element with `chatBubbleReactions` hangs on the bubble's lower edge, and the bubble makes room under itself for it.

```html
<durusu-chat-bubble>
  We passed the audit!
  <span chatBubbleReactions role="img" aria-label="Reactions: party popper 3">🎉 3</span>
</durusu-chat-bubble>
```

## Marker

`durusu-chat-marker` (`exportAs: 'durusuChatMarker'`) is a centred line between messages.

| Input        | Type                     | Default | Notes                                              |
| ------------ | ------------------------ | ------- | -------------------------------------------------- |
| `appearance` | `'plain' \| 'separator'` | `plain` | `separator` draws a rule on each side of the text. |

`[chatMarkerIcon]` is a decorative icon before the text.

## Typing

`durusu-chat-typing` (`exportAs: 'durusuChatTyping'`) is three dots as tall as a line of text, in the colour of the text around them. Put it in a bubble, in place of the message to come.

| Input   | Type     | Default           | Notes                                       |
| ------- | -------- | ----------------- | ------------------------------------------- |
| `label` | `string` | labels → `Typing` | Accessible name, such as "Amina is typing". |

## Attachment

`durusu-chat-attachment` (`exportAs: 'durusuChatAttachment'`) is a card for a file or a picture. `durusu-chat-attachment-group` is a row of them that scrolls sideways.

| Input         | Type                               | Default      | Notes                                          |
| ------------- | ---------------------------------- | ------------ | ---------------------------------------------- |
| `status`      | `'uploading' \| 'error' \| 'done'` | `done`       | Where an upload stands.                        |
| `orientation` | `Orientation`                      | `horizontal` | `vertical` puts the media above, as a picture. |

| Content                       | Is                                                                |
| ----------------------------- | ----------------------------------------------------------------- |
| `[chatAttachmentMedia]`       | An icon in a small box, or an `<img>`.                            |
| `[chatAttachmentTitle]`       | The name. One line, cut with an ellipsis.                         |
| `[chatAttachmentDescription]` | The type, the size, the progress, or why it failed.               |
| `[chatAttachmentActions]`     | Buttons at the end, such as download or remove.                   |
| `[chatAttachmentTrigger]`     | On an `<a>` or `<button>`: its press area becomes the whole card. |

The trigger is usually the title itself. The actions sit above its press area, so each is still pressed on its own.

```html
<durusu-chat-attachment>
  <span chatAttachmentMedia><durusu-icon name="file" /></span>
  <a chatAttachmentTrigger chatAttachmentTitle href="/files/scores.pdf">scores.pdf</a>
  <span chatAttachmentDescription>PDF · 240 KB</span>
</durusu-chat-attachment>
```

## Composer

`durusu-chat-composer` (`exportAs: 'durusuChatComposer'`) is one box around a text box that grows with its lines and a send button.

| Input            | Type      | Default            | Notes                                                     |
| ---------------- | --------- | ------------------ | --------------------------------------------------------- |
| `value`          | `string`  | `''`               | The text. Two-way: `[(value)]`.                           |
| `placeholder`    | `string`  | none               | Hint shown while the box is empty.                        |
| `label`          | `string`  | labels → `Message` | Accessible name of the text box.                          |
| `disabled`       | `boolean` | `false`            | Takes no typing and sends nothing.                        |
| `allowEmpty`     | `boolean` | `false`            | Lets a message with no text be sent, as with files alone. |
| `sendOnEnter`    | `boolean` | config → `true`    | Enter sends and Shift+Enter breaks the line.              |
| `maxRows`        | `number`  | config → `6`       | Most lines the box grows to before it scrolls.            |
| `showSendButton` | `boolean` | config → `true`    | Whether the send button shows.                            |

| Output | Emits                                                                          |
| ------ | ------------------------------------------------------------------------------ |
| `send` | The message, without the spaces around it. The box is emptied before it emits. |

| Content                | Is                                                            |
| ---------------------- | ------------------------------------------------------------- |
| `[chatComposerHeader]` | Above the text: attachments, or the message being replied to. |
| `[chatComposerStart]`  | Controls before the text, such as an attach button.           |
| `[chatComposerEnd]`    | Controls after the text, before the send button.              |

`submit()` sends from code, and `focus()` moves focus to the text box.

- **Enter sends,** once however long it is held. Shift+Enter breaks the line, and Enter with any other modifier is left to the browser. Enter that ends an IME composition never sends.
- **Nothing but spaces is nothing to send:** the button is disabled, and Enter does nothing.
- **After the button sends,** focus goes back to the text box for the next message.
- **With `sendOnEnter` off,** Enter breaks the line and the button sends, which suits long messages and touch keyboards.
- A press on the composer's own padding lands in the text box.

## Config

`provideChatConfig()` sets the defaults for every piece under it, and `provideChatLabels()` the text the pieces give themselves. Nested providers merge with their parents.

| `ChatConfig`       | Default |
| ------------------ | ------- |
| `autoScroll`       | `true`  |
| `showScrollButton` | `true`  |
| `sendOnEnter`      | `true`  |
| `maxRows`          | `6`     |
| `showSendButton`   | `true`  |

| `ChatLabels`  | Default          |
| ------------- | ---------------- |
| `messages`    | `Messages`       |
| `scrollToEnd` | `Jump to latest` |
| `message`     | `Message`        |
| `send`        | `Send`           |
| `typing`      | `Typing`         |

## Accessibility

- The list's viewport is a `region` named by `label`, and it takes focus, so the keyboard scrolls it. Its content is a `log`: screen readers announce messages as they are added.
- Set `busy` while a message is still arriving, so that it is read once, whole.
- A message and a bubble are layout only. What they mean comes from their content, so say who wrote a message in its header, or in text only screen readers get.
- A marker has no role. Give one that reports progress `role="status"`. Do not give a labelled separator `role="separator"`: its text would not be read.
- The typing dots are one image named by `label`. Beside visible text that says the same, hide them with `aria-hidden="true"`.
- Reactions that are only read are one image: `role="img"` with an `aria-label` that lists them. Reactions that are pressed are buttons, each with a name.
- Name each icon button in an attachment or the composer for what it does and to what, such as "Remove scores.pdf".
- A failed attachment keeps its reason in the description, so colour is not the only sign.
- The jump button is inert while the newest message is in view. Pressing it moves focus to the list.
- A row of attachments is a `group`, and a tab stop while it scrolls and its cards hold no links or buttons. Name it with `aria-label`, such as "Files".
- Reduced motion stills the typing dots and an upload's pulse. Forced colours draw every surface's edge.

## Theming

`chat-overrides()` sets the tokens for the pieces under the selector it is in. See [TOKENS.md](./TOKENS.md).

```scss
@use '@durusu/ui' as durusu;

.support-chat {
    @include durusu.chat-overrides(
        (
            bubble-border-radius: 6px,
            bubble-filled-background-color: durusu.token(tertiary),
            bubble-filled-text-color: durusu.token(on-tertiary)
        )
    );
}
```
