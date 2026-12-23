import { cancelFrame, requestFrame } from '@durusu/base/utils';
import { anchorCenter } from '../position/overlay-side';
import { AnchoredOrigin } from '../position/placement';
import { OverlaySide } from '../position/position-presets';
import { arrowPath } from './arrow-path';

/**
 * Keeps a panel's arrow centred on its anchor, 
 * and draws the arrow to the size its stylesheet gives it.
 */
export class ArrowTracker {
    /** ID of the pending frame, or `null` when no update is pending. */
    private _frameId: number | null = null;

    /** The document the panel is in, whose window schedules the frames. */
    constructor(
        private readonly _document: Document,
        private readonly _property: string
    ) {}

    /** Updates the arrow on the next frame. */
    update(
        side: OverlaySide,
        anchor: AnchoredOrigin,
        overlay: HTMLElement,
        surface: HTMLElement,
        arrow?: SVGSVGElement | null
    ): void {
        const view = this._document.defaultView;
        if (!view) return;

        this.cancel();
        this._frameId = requestFrame(view, () => {
            this._frameId = null;
            if (arrow) drawArrow(view, arrow);
            const center = anchorCenter(anchor);
            // We keep the last offset rather than write one measured against the viewport's origin.
            if (!center) return;

            const overlayRect = overlay.getBoundingClientRect();
            let left = overlayRect.left;
            let top = overlayRect.top;
            let element: HTMLElement | null = surface;
            while (element && element !== overlay) {
                left += element.offsetLeft;
                top += element.offsetTop;
                element = element.offsetParent as HTMLElement | null;
            }

            const along = side === 'top' || side === 'bottom' ? center.x - left : center.y - top;
            // We snap to the device's pixels, or the arrow's edges blur.
            const ratio = view.devicePixelRatio || 1;
            surface.style.setProperty(this._property, `${Math.round(along * ratio) / ratio}px`);
        });
    }

    /** Drops a pending update. Call it when the panel is detached or destroyed. */
    cancel(): void {
        if (this._frameId === null) return;
        cancelFrame(this._document.defaultView, this._frameId);
        this._frameId = null;
    }
}

/** Draws an arrow to its box. A box with no measurable size keeps its drawing. */
function drawArrow(view: Window, arrow: SVGSVGElement): void {
    const style = view.getComputedStyle(arrow);
    const width = parseFloat(style.width);
    const height = parseFloat(style.height);
    if (!(width > 0 && height > 0)) return;

    const path = arrowPath(width, height);
    if (arrow.getAttribute('viewBox') === path.viewBox) return;
    arrow.setAttribute('viewBox', path.viewBox);
    for (const shape of Array.from(arrow.querySelectorAll('[data-arrow]'))) {
        const role = shape.getAttribute('data-arrow');
        if (role === 'fill') shape.setAttribute('d', path.fill);
        else if (role === 'line') shape.setAttribute('d', path.stroke);
    }
}
