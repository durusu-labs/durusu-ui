import { oneOfAttribute } from '@durusu/base/utils';

/** Side of the conversation a message sits on: `end` is the reader's own side. */
export type ChatAlign = 'start' | 'end';

/** Possible looks of a chat bubble. */
export type ChatBubbleAppearance = 'filled' | 'tonal' | 'outlined' | 'text';

/** Possible looks of a chat marker: a plain line of text, or a label between two rules. */
export type ChatMarkerAppearance = 'plain' | 'separator';

/** Possible states of a chat attachment. */
export type ChatAttachmentStatus = 'uploading' | 'error' | 'done';

/** Input value types every transform accepts as unset. */
type Unset = null | undefined;

/** The sides, for `chatAlignAttribute`. */
const ALIGNMENTS: Readonly<Record<ChatAlign, true>> = { start: true, end: true };

/** The looks of a bubble, for `bubbleAppearanceAttribute`. */
const BUBBLE_APPEARANCES: Readonly<Record<ChatBubbleAppearance, true>> = {
    filled: true,
    tonal: true,
    outlined: true,
    text: true
};

/** The looks of a marker, for `markerAppearanceAttribute`. */
const MARKER_APPEARANCES: Readonly<Record<ChatMarkerAppearance, true>> = {
    plain: true,
    separator: true
};

/** The states of an attachment, for `attachmentStatusAttribute`. */
const ATTACHMENT_STATUSES: Readonly<Record<ChatAttachmentStatus, true>> = {
    uploading: true,
    error: true,
    done: true
};

/**
 * Transforms an input value to a `ChatAlign`, or to `undefined`.
 * @docs-private
 */
export function chatAlignAttribute(value: ChatAlign | Unset): ChatAlign | undefined {
    return oneOfAttribute(ALIGNMENTS, value, 'align');
}

/**
 * Transforms an input value to a `ChatBubbleAppearance`, or to `undefined`.
 * @docs-private
 */
export function bubbleAppearanceAttribute(
    value: ChatBubbleAppearance | Unset
): ChatBubbleAppearance | undefined {
    return oneOfAttribute(BUBBLE_APPEARANCES, value, 'appearance');
}

/**
 * Transforms an input value to a `ChatMarkerAppearance`, `plain` when unset.
 * @docs-private
 */
export function markerAppearanceAttribute(
    value: ChatMarkerAppearance | Unset
): ChatMarkerAppearance {
    return oneOfAttribute(MARKER_APPEARANCES, value, 'appearance') ?? 'plain';
}

/**
 * Transforms an input value to a `ChatAttachmentStatus`, `done` when unset.
 * @docs-private
 */
export function attachmentStatusAttribute(
    value: ChatAttachmentStatus | Unset
): ChatAttachmentStatus {
    return oneOfAttribute(ATTACHMENT_STATUSES, value, 'status') ?? 'done';
}
