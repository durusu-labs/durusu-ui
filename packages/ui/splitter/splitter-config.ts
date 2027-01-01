import { resetInvalidNumbers, defineConfig } from '@durusu/base/config';
import { Orientation } from '@durusu/ui/common';
import { SplitterHandle, SplitterStorage } from './splitter-types';

/** Object that can be used to configure the default options for splitters. */
export interface SplitterConfig {
    /** Whether the panes are side by side or stacked. */
    orientation: Orientation;
    /** Distance an arrow key moves a gutter, in percent. */
    keyboardStep: number;
    /** Distance Shift + arrow, Page Up and Page Down move a gutter, in percent. */
    largeKeyboardStep: number;
    /** Storage for splitters with a `stateKey`. */
    stateStorage: SplitterStorage;
    /** Whether to draw a rounded border around the panes. */
    bordered: boolean;
    /** Grip drawn on each gutter. */
    handle: SplitterHandle;
}

/** Text used by the splitter, for localization. */
export interface SplitterLabels {
    /** Label of a gutter whose preceding pane has no `label`. */
    separator: string;
}

/** Default splitter options. */
const DEFAULTS: SplitterConfig = {
    orientation: 'horizontal',
    keyboardStep: 1,
    largeKeyboardStep: 10,
    stateStorage: 'local',
    bordered: false,
    handle: 'pill'
};

/** Splitter configuration. */
const splitterConfig = defineConfig<SplitterConfig>('SplitterConfig', DEFAULTS, config =>
    resetInvalidNumbers(config, ['keyboardStep', 'largeKeyboardStep'], DEFAULTS, 'durusu-splitter')
);

/** Splitter labels. */
const splitterLabels = defineConfig<SplitterLabels>('SplitterLabels', {
    separator: 'Resize panes'
});

/** Provides the default options for splitters. Nested providers merge with their parents. */
export const provideSplitterConfig = splitterConfig.provide;

/** Provides the text used by splitters. */
export const provideSplitterLabels = splitterLabels.provide;

/**
 * Injects the current splitter config.
 * @docs-private
 */
export const injectSplitterConfig = splitterConfig.inject;

/**
 * Injects the current splitter labels.
 * @docs-private
 */
export const injectSplitterLabels = splitterLabels.inject;
