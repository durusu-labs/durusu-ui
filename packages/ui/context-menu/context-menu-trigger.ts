import { booleanAttribute, Directive, input, output } from '@angular/core';
import {
    connectedFlipChain,
    ConnectedPosition,
    OverlayOrigin,
    OverlayPoint
} from '@durusu/base/overlay';
import { MenuBase, MenuCloseReason, MenuTriggerBase } from '@durusu/ui/menu';

/** Directive that opens a context menu at the pointer in place of the browser's own. */
@Directive({
    selector: '[contextMenuTriggerFor]',
    exportAs: 'contextMenuTrigger',
    host: {
        class: 'duc-context-menu__trigger',
        '(contextmenu)': '_onContextMenu($event)'
    }
})
export class ContextMenuTrigger extends MenuTriggerBase {
    /** The menu the trigger opens: a context menu, or a menu that a button opens too. */
    readonly menu = input.required<MenuBase>({ alias: 'contextMenuTriggerFor' });

    /** Context of the menu's lazy content. */
    readonly contextMenuData = input<unknown>(undefined);

    /** Whether the trigger is disabled, which leaves the browser's own menu. An open menu closes. */
    readonly contextMenuDisabled = input(false, { transform: booleanAttribute });

    /** Emits once the menu has entered. */
    readonly contextMenuOpened = output<void>();

    /** Emits once the menu has left, with the reason. */
    readonly contextMenuClosed = output<MenuCloseReason>();

    protected override readonly _data = this.contextMenuData;
    protected override readonly _disabled = this.contextMenuDisabled;
    protected override readonly _opened = this.contextMenuOpened;
    protected override readonly _closed = this.contextMenuClosed;

    // A menu pinned to a point would drift as the page scrolls, so it closes instead.
    protected override readonly _scroll = 'close';

    /** The point the menu opens at. */
    private _point: OverlayPoint = { x: 0, y: 0 };

    protected override _origin(): OverlayOrigin {
        return this._point;
    }

    /** Below and after the point, flipping where it doesn't fit. */
    protected override _positions(): ConnectedPosition[] {
        return connectedFlipChain({
            originX: 'start',
            originY: 'top',
            overlayX: 'start',
            overlayY: 'top'
        });
    }

    protected _onContextMenu(event: Event): void {
        if (this.contextMenuDisabled()) return;
        event.preventDefault();
        const { clientX, clientY, button } = event as MouseEvent;
        this._point = { x: clientX, y: clientY };
        // The context-menu key reports no button.
        this._openedBy = button === 2 ? 'mouse' : 'keyboard';
        if (!this.isOpen()) {
            this._open('first');
            return;
        }
        // Open already: a second right click moves it.
        this._panel.panelRef?.updateAnchor(this._point);
        this._panel.panelRef?.reposition();
        this._focusRenderedMenu('first', this._openedBy);
    }
}
