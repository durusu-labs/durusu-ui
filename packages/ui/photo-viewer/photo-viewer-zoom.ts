import { clamp } from '@durusu/base/utils';

/** A point or an offset, in CSS pixels, from the frame's centre. */
export interface ZoomPoint {
    readonly x: number;
    readonly y: number;
}

/** A width and a height, in CSS pixels. */
export interface ZoomBox {
    readonly width: number;
    readonly height: number;
}

/** No offset: the photo centred. */
export const CENTRE: ZoomPoint = { x: 0, y: 0 };

/** Zoom factor of a button, key or wheel step: half again, or back by as much. */
export const ZOOM_STEP = 1.5;

/** Zoom of a double click or tap, unless the maximum is less. */
export const DOUBLE_TAP_ZOOM = 2;

/** Returns the size a photo is drawn at, fitted whole in its frame. */
export function fittedSize(frame: ZoomBox, natural: ZoomBox | null): ZoomBox {
    if (!natural || natural.width <= 0 || natural.height <= 0) return frame;
    const ratio = Math.min(frame.width / natural.width, frame.height / natural.height);
    return { width: natural.width * ratio, height: natural.height * ratio };
}

/** Clamps a zoom between 1, fitted, and `max`. */
export function clampZoom(zoom: number, max: number): number {
    if (!Number.isFinite(zoom)) return 1;
    return clamp(zoom, 1, Math.max(1, max));
}

/** Clamps an offset so a zoomed photo's edges never pull inside the frame. */
export function clampPan(
    pan: ZoomPoint,
    zoom: number,
    frame: ZoomBox,
    content: ZoomBox
): ZoomPoint {
    const reachX = Math.max(0, (content.width * zoom - frame.width) / 2);
    const reachY = Math.max(0, (content.height * zoom - frame.height) / 2);
    return {
        x: clamp(pan.x, -reachX, reachX) || 0,
        y: clamp(pan.y, -reachY, reachY) || 0
    };
}

/** Returns the offset that keeps the point at `at` in place as the zoom changes. */
export function zoomAt(pan: ZoomPoint, zoom: number, next: number, at: ZoomPoint): ZoomPoint {
    const ratio = next / zoom;
    return { x: at.x - (at.x - pan.x) * ratio, y: at.y - (at.y - pan.y) * ratio };
}

/** Returns the zoom a step lands on. A step out near fitted snaps to fitted. */
export function stepZoom(zoom: number, direction: 1 | -1, max: number): number {
    const next = direction > 0 ? zoom * ZOOM_STEP : zoom / ZOOM_STEP;
    return next < 1.05 ? 1 : clampZoom(next, max);
}

/** Returns the zoom a wheel's turn lands on: a trackpad pinch, or the wheel with Control. */
export function wheelZoom(zoom: number, deltaY: number, max: number): number {
    // A mouse wheel's notch is about 100px and a pinch's a few, so each zooms sensibly.
    const delta = clamp(deltaY, -100, 100);
    return clampZoom(zoom * Math.exp(-delta * 0.01), max);
}

/** Returns the distance between two points. */
export function spread(first: ZoomPoint, second: ZoomPoint): number {
    return Math.hypot(first.x - second.x, first.y - second.y);
}

/** Returns the point halfway between two points. */
export function midpoint(first: ZoomPoint, second: ZoomPoint): ZoomPoint {
    return { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
}
