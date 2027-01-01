import { NgModule } from '@angular/core';
import { Accordion } from './accordion';
import { AccordionItem } from './accordion-item';
import {
    AccordionContent,
    AccordionDescription,
    AccordionIcon,
    AccordionMeta,
    AccordionTitle,
    AccordionToggle
} from './accordion-slots';
import { AccordionActions } from './accordion-actions';

/** Module that exports the accordion, its items and their parts. */
@NgModule({
    imports: [
        Accordion,
        AccordionItem,
        AccordionTitle,
        AccordionDescription,
        AccordionIcon,
        AccordionMeta,
        AccordionContent,
        AccordionToggle,
        AccordionActions
    ],
    exports: [
        Accordion,
        AccordionItem,
        AccordionTitle,
        AccordionDescription,
        AccordionIcon,
        AccordionMeta,
        AccordionContent,
        AccordionToggle,
        AccordionActions
    ]
})
export class AccordionModule {}
