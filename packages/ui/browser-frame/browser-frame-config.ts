import { defineConfig } from '@durusu/base/config';
import { BrowserFrameRatio } from './browser-frame-types';

/** Object that can be used to configure the default options for browser frames. */
export interface BrowserFrameConfig {
    /** Shape of the screen, width to height, or `'auto'`. Defaults to `'16 / 10'`. */
    ratio: BrowserFrameRatio;
    /** Whether the toolbar draws a browser's icons: sidebar, back, forward, shield, reload, share, new tab and tabs. Defaults to `true`. */
    showNavigation: boolean;
}

/** Text used by the browser frame, provided separately for localization. */
export interface BrowserFrameLabels {
    /** Name of the button that stops a recording. */
    pause: string;
    /** Name of the button that plays a recording. */
    play: string;
    /** Name of a screen that scrolls, with the frame's address when it has one. */
    screen: (address: string) => string;
}

/** Config definition for the browser frame. */
const browserFrameConfig = defineConfig<BrowserFrameConfig>('BrowserFrameConfig', {
    ratio: '16 / 10',
    showNavigation: true
});

/** Label definition for the browser frame. */
const browserFrameLabels = defineConfig<BrowserFrameLabels>('BrowserFrameLabels', {
    pause: 'Pause recording',
    play: 'Play recording',
    screen: address => (address ? `Preview of ${address}` : 'Page preview')
});

/** Provides the default options for browser frames. Nested providers merge with their parents. */
export const provideBrowserFrameConfig = browserFrameConfig.provide;

/** Provides the browser frame's labels. Nested providers merge with their parents. */
export const provideBrowserFrameLabels = browserFrameLabels.provide;

/**
 * Injects the current browser frame config.
 * @docs-private
 */
export const injectBrowserFrameConfig = browserFrameConfig.inject;

/**
 * Injects the current browser frame labels.
 * @docs-private
 */
export const injectBrowserFrameLabels = browserFrameLabels.inject;
