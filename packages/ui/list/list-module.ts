import { NgModule } from '@angular/core';
import { List } from './list';
import { ListItem } from './list-item';
import {
    ListItemAction,
    ListItemDescription,
    ListItemEnd,
    ListItemStart,
    ListItemTitle
} from './list-slots';

/** Module that provides the list, its items and their parts. */
@NgModule({
    imports: [
        List,
        ListItem,
        ListItemStart,
        ListItemTitle,
        ListItemDescription,
        ListItemEnd,
        ListItemAction
    ],
    exports: [
        List,
        ListItem,
        ListItemStart,
        ListItemTitle,
        ListItemDescription,
        ListItemEnd,
        ListItemAction
    ]
})
export class ListModule {}
