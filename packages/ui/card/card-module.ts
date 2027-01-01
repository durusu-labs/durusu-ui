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

/** Module that exports the card and its slots. */
@NgModule({
    imports: [
        Card,
        CardHeader,
        CardAvatar,
        CardTitle,
        CardSubtitle,
        CardImage,
        CardContent,
        CardActions,
        CardFooter
    ],
    exports: [
        Card,
        CardHeader,
        CardAvatar,
        CardTitle,
        CardSubtitle,
        CardImage,
        CardContent,
        CardActions,
        CardFooter
    ]
})
export class CardModule {}
