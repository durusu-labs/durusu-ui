import { NgModule } from '@angular/core';
import {
    Card,
    CardActions,
    CardAvatar,
    CardContent,
    CardFooter,
    CardHeader,
    CardImage,
    CardSubtitle,
    CardTitle
} from './card';

/** The card and its slots, as a single import. */
const CARD_DECLARATIONS = [
    Card,
    CardHeader,
    CardAvatar,
    CardTitle,
    CardSubtitle,
    CardImage,
    CardContent,
    CardActions,
    CardFooter
];

/** Module that exports the card and its slots. */
@NgModule({ 
    imports: CARD_DECLARATIONS, 
    exports: CARD_DECLARATIONS 
})
export class CardModule {}
