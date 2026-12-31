import { defineConfig } from '@durusu/base/config';
import { Size } from '@durusu/ui/common';
import { InputGroupFloatLabel, InputGroupLabelPosition } from './input-group-types';

/** Object that can be used to configure the default options for input groups. */
export interface InputGroupConfig {
    /** Size of a group's box, which matches a button of the same size. Defaults to `'medium'`. */
    size: Size;

    /** Where a label written in a group floats. Defaults to `'edge'`. */
    labelPosition: InputGroupLabelPosition;

    /** Behaviour of a label in a group. Defaults to `'auto'`. */
    floatLabel: InputGroupFloatLabel;
}

/** Config definition for input groups. */
const inputGroupConfig = defineConfig<InputGroupConfig>('InputGroupConfig', {
    size: 'medium',
    labelPosition: 'edge',
    floatLabel: 'auto'
});

/** Provides the default options for input groups. Nested providers merge with their parents. */
export const provideInputGroupConfig = inputGroupConfig.provide;

/**
 * Injects the current input group config.
 * @docs-private
 */
export const injectInputGroupConfig = inputGroupConfig.inject;
