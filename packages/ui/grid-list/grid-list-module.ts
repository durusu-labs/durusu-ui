import { NgModule } from '@angular/core';
import { GridList } from './grid-list';
import { GridTile } from './grid-tile';
import { GridTileLink, GridTileMedia, GridTileSubtitle, GridTileTitle } from './grid-tile-slots';
import { GridTileCaption } from './grid-tile-caption';

/** Module that provides the grid list, its tiles and their parts. */
@NgModule({
    imports: [
        GridList,
        GridTile,
        GridTileMedia,
        GridTileCaption,
        GridTileTitle,
        GridTileSubtitle,
        GridTileLink
    ],
    exports: [
        GridList,
        GridTile,
        GridTileMedia,
        GridTileCaption,
        GridTileTitle,
        GridTileSubtitle,
        GridTileLink
    ]
})
export class GridListModule {}
