import { DestroyRef, Directive, inject } from '@angular/core';
import { GridTile } from './grid-tile';

/** Registers a part with the tile it is in, for as long as the part lives. */
function registerWithTile(part: 'media' | 'link'): void {
    const tile = inject(GridTile, { optional: true });
    if (!tile) return;
    inject(DestroyRef).onDestroy(tile._register(part));
}

/** Directive for a tile's media, first in the tile, at the list's ratio. */
@Directive({
    selector: '[gridTileMedia]',
    host: { class: 'duc-grid-tile__media-content' }
})
export class GridTileMedia {
    constructor() {
        registerWithTile('media');
    }
}

/** Directive for a caption's title, on one line. */
@Directive({
    selector: '[gridTileTitle]',
    host: { class: 'duc-grid-tile__title' }
})
export class GridTileTitle {}

/** Directive for the supporting text under a caption's title, on one line. */
@Directive({
    selector: '[gridTileSubtitle]',
    host: { class: 'duc-grid-tile__subtitle' }
})
export class GridTileSubtitle {}

/** Directive for the link a tile stands for, whose target stretches over the whole tile. */
@Directive({
    selector: 'a[gridTileLink], button[gridTileLink]',
    host: { class: 'duc-grid-tile__link' }
})
export class GridTileLink {
    constructor() {
        registerWithTile('link');
    }
}
