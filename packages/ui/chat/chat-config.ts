import { defineConfig } from '@durusu/base/config';

/** Object that can be used to configure the default options for the chat pieces. */
export interface ChatConfig {
    /** Whether the message list keeps the newest message in view. Defaults to `true`. */
    autoScroll: boolean;

    /** Whether the message list shows a button that goes to the newest message. Defaults to `true`. */
    showScrollButton: boolean;

    /** Whether Enter sends the composer's message, and Shift+Enter breaks the line. Defaults to `true`. */
    sendOnEnter: boolean;

    /** Most lines the composer grows to before it scrolls. Defaults to `6`. */
    maxRows: number;

    /** Whether the composer shows its send button. Defaults to `true`. */
    showSendButton: boolean;
}

/** Config definition for the chat pieces. */
const chatConfig = defineConfig<ChatConfig>('ChatConfig', {
    autoScroll: true,
    showScrollButton: true,
    sendOnEnter: true,
    maxRows: 6,
    showSendButton: true
});

/** Provides the default options for the chat pieces. Nested providers merge with their parents. */
export const provideChatConfig = chatConfig.provide;

/**
 * Injects the current chat config.
 * @docs-private
 */
export const injectChatConfig = chatConfig.inject;

/** Text used by the chat pieces, provided separately for localization. */
export interface ChatLabels {
    /** Accessible name of the message list. Defaults to `'Messages'`. */
    messages: string;

    /** Accessible name of the button that goes to the newest message. Defaults to `'Jump to latest'`. */
    scrollToEnd: string;

    /** Accessible name of the composer's text box. Defaults to `'Message'`. */
    message: string;

    /** Accessible name of the composer's send button. Defaults to `'Send'`. */
    send: string;

    /** Accessible name of the typing indicator. Defaults to `'Typing'`. */
    typing: string;
}

/** Label definition for the chat pieces. */
const chatLabels = defineConfig<ChatLabels>('ChatLabels', {
    messages: 'Messages',
    scrollToEnd: 'Jump to latest',
    message: 'Message',
    send: 'Send',
    typing: 'Typing'
});

/** Provides the chat labels. Nested providers merge with their parents. */
export const provideChatLabels = chatLabels.provide;

/**
 * Injects the current chat labels.
 * @docs-private
 */
export const injectChatLabels = chatLabels.inject;
