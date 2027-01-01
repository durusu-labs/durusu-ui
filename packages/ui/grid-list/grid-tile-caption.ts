import { ChangeDetectionStrategy, Component, ViewEncapsulation } from '@angular/core';

/** Component for a tile's caption, under its media. */
@Component({
    selector: 'durusu-grid-tile-caption',
    template: `
        <div class="duc-grid-tile__text">
            <ng-content select="[gridTileTitle]" />
            <ng-content select="[gridTileSubtitle]" />
        </div>
        <ng-content />
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: { class: 'duc-grid-tile__caption' }
})
export class GridTileCaption {}
