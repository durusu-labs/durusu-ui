import { InjectionToken } from '@angular/core';
import { defineConfig } from '@durusu/base/config';
import { AccordionHeadingLevel, AccordionParent, AccordionTogglePosition } from './accordion-types';

/** Object that can be used to configure the default options for accordions. */
export interface AccordionConfig {
    /** Whether several items can be expanded at once. */
    multiple: boolean;
    /** Position of each item's toggle in its header. */
    togglePosition: AccordionTogglePosition;
    /** Level of the heading around each item's header. */
    headingLevel: AccordionHeadingLevel;
    /** Whether items show their toggle. */
    showToggle: boolean;
}

/** Accordion configuration. */
const accordionConfig = defineConfig<AccordionConfig>('AccordionConfig', {
    multiple: false,
    togglePosition: 'after',
    headingLevel: 3,
    showToggle: true
});

/** Provides the default options for accordions. Nested providers merge with their parents. */
export const provideAccordionConfig = accordionConfig.provide;

/**
 * Injects the current accordion config.
 * @docs-private
 */
export const injectAccordionConfig = accordionConfig.inject;

/**
 * Injection token that provides the accordion an item belongs to.
 * @docs-private
 */
export const DURUSU_ACCORDION = new InjectionToken<AccordionParent | null>('DURUSU_ACCORDION');
