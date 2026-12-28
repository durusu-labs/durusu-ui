import { defineConfig } from '@durusu/base/config';
import { CardAppearance } from './card-types';

/** Object that can be used to configure the default options for cards. */
export interface CardConfig {
    /** Appearance of a card. */
    appearance: CardAppearance;
}

/** Card configuration. */
const cardConfig = defineConfig<CardConfig>('CardConfig', {
    appearance: 'raised'
});

/** Provides the default options for cards. Nested providers merge with their parents. */
export const provideCardConfig = cardConfig.provide;

/**
 * Injects the current card config.
 * @docs-private
 */
export const injectCardConfig = cardConfig.inject;
