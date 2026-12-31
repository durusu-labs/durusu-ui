import { rootNodeOf } from '@durusu/base/platform';
import { cancelFrame, Listeners, normalizeClasses, requestFrame } from '@durusu/base/utils';
import { listenForOutsideScroll } from '../scroll/outside-scroll';
import { ConnectedPosition, validatePosition, ViewportMargin } from './connected-position';
import { originElement } from './origin';
import { AnchoredOrigin, OverlayPoint, Placement, PlacementHost } from './placement';

/** Returns the error for attaching a placement that already places another panel. */
export function getPlacementAlreadyAttachedError(): Error {
    return Error(
        '[durusu-anchored-placement] The placement already places another panel. Create a ' +
            'placement for each panel.'
    );
}

/** Returns the error for attaching a placement that has no positions to choose from. */
export function getPlacementWithoutPositionsError(): Error {
    return Error(
        '[durusu-anchored-placement] The placement has no positions to choose from. Give it at ' +
            'least one with `withPositions()` before it is attached.'
    );
}

/** A point in the viewport, in pixels. */
interface Point {
    x: number;
    y: number;
}

/** A box in the viewport, in pixels. */
type Rect = Omit<DOMRect, 'x' | 'y' | 'toJSON'>;

/** The viewport, inset by the margin, to test the fit, and whole, to pin the panel. */
interface Viewport {
    /** The viewport inset by the margin. */
    narrowed: Rect;
    /** Width of the whole viewport. */
    width: number;
    /** Height of the whole viewport. */
    height: number;
}

/** One decision, where the panel goes, and what it was decided from. */
interface Decision {
    /** The position applied. */
    position: ConnectedPosition;
    /** The panel's top left corner in the viewport, on the pixel grid. */
    point: Point;
    /** The anchor's box as laid out, not rounded, since offsets from the anchor start there. */
    origin: Rect;
    /** The anchor's box rounded down, as the fit test compares it. */
    originFloored: Rect;
    /** The viewport the decision was made in. */
    viewport: Viewport;
    /** Whether the panel is pinned by its right edge rather than its left. */
    pinRight: boolean;
    /** The panel's size the decision was made for. */
    panel: { width: number; height: number };
    /** Room toward the edges the panel grows to. */
    space: { width: number; height: number };
}

/** The panel's size at rest, with no limit from the room available. */
interface NaturalSize {
    /** Width rounded down, for the fit test. */
    width: number;
    /** Height rounded down, for the fit test. */
    height: number;
    /** Width not rounded, to keep the inline start edge on the pixel grid. */
    rawWidth: number;
}

/** Number of anchor names generated so far, which keeps each one unique. */
let nextAnchorId = 0;

/** The physical insets, every one that either way of placing writes. */
const INSETS = ['top', 'bottom', 'left', 'right'] as const;

/** Places a panel against an anchor. */
export class AnchoredPlacement implements Placement {
    /** Listeners for the position applied, called whenever the panel moves against its anchor. */
    readonly positionChanges = new Listeners<ConnectedPosition>();

    private _host: PlacementHost | undefined;
    private _panel: HTMLElement | undefined;
    private _origin: AnchoredOrigin;
    private _positions: ConnectedPosition[] = [];
    private _viewportMargin: ViewportMargin = 0;
    /** Whether the position chosen at open is kept while the panel stays open. */
    private _locked = false;
    /** Whether the panel may take more room as it becomes available. */
    private _growAfterOpen = true;
    /** Whether a panel that fits no position keeps its side of the anchor, and shrinks. */
    private _shrinkToFit = false;
    /** Whether the panel follows its anchor across scrolls. */
    private _autoReposition = true;

    /** Whether the position is chosen afresh, at the first apply after attach or a resize. */
    private _initial = false;
    /** The last decision written. */
    private _last: Decision | null = null;
    /** Where the last apply put the panel against its anchor, and both their sizes. */
    private _lastGeometry = '';
    /** The room last written, which is the most there can be while growth is off. */
    private _writtenSpace: { width: number; height: number } | undefined;
    /** The panel's size at rest, measured at the last apply. */
    private _natural: NaturalSize | undefined;
    /** Offset of the fixed layout from the client boxes, which Safari's pinch zoom shifts. */
    private _shift: Point = { x: 0, y: 0 };
    /** Whether the panel's direction is right to left. */
    private _rtl = false;
    /** Whether the panel follows its anchor by CSS anchor positioning. */
    private _native = false;
    /** The anchor name this placement gives its anchor. */
    private readonly _anchorName = `--dub-anchor-${String(nextAnchorId++)}`;
    /** Takes the anchor name off the anchor again. */
    private _releaseAnchor: (() => void) | undefined;
    /** The classes of the position applied, which are on the panel. */
    private _appliedPanelClasses: string[] = [];
    /** Removes the scroll and resize listeners. */
    private _listening: (() => void) | undefined;
    /** ID of the pending animation frame, or `0` when none is pending. */
    private _frame = 0;
    /** Whether the pending frame places the panel whole, rather than checking the decision. */
    private _frameApplies = false;
    private _disposed = false;

    constructor(
        origin: AnchoredOrigin,
        private readonly _document: Document
    ) {
        this._origin = origin;
    }

    /** Whether the panel follows its anchor natively, by CSS anchor positioning. */
    get anchoredNatively(): boolean {
        return this._native;
    }

    /** Starts placing a panel, and following its anchor. */
    attach(host: PlacementHost): void {
        if (this._host && host !== this._host) {
            throw getPlacementAlreadyAttachedError();
        }
        if (!this._positions.length) {
            throw getPlacementWithoutPositionsError();
        }
        this._host = host;
        this._panel = host.element;
        this._disposed = false;
        this._initial = true;
        this._last = null;
        this._lastGeometry = '';
        this._writtenSpace = undefined;
        this._listen();
    }

    /** Measures the panel and its anchor, and places the panel. */
    apply(): void {
        this._cancelFrame();
        if (!this._canApply()) return;
        const panel = this._panel as HTMLElement;
        this._clearPanelClasses();
        this._resetPanelStyles();

        // Every read happens here, before any write, so that the writes cannot force a second
        // layout during the apply.
        this._rtl = this._host?.getDirection() === 'rtl';
        const box = panel.getBoundingClientRect();
        // The panel is reset to the fixed layout's corner, and where it lands is the shift.
        this._shift = { x: box.left < 0 ? box.left : 0, y: box.top < 0 ? box.top : 0 };
        this._natural = {
            width: Math.floor(box.width),
            height: Math.floor(box.height),
            rawWidth: box.width
        };
        this._native = this._canAnchorNatively();
        const decision = this._decide(this._natural);
        if (decision) this._write(decision);
        this._initial = false;
    }

    /** Stops following the anchor, and leaves the placement ready to be attached again. */
    detach(): void {
        this._clearPanelClasses();
        this._last = null;
        this._lastGeometry = '';
        this._natural = undefined;
        this._listening?.();
        this._listening = undefined;
        this._releaseAnchor?.();
        this._releaseAnchor = undefined;
    }

    /** Clears everything the placement wrote, and lets the panel go for good. */
    dispose(): void {
        if (this._disposed) return;
        if (this._panel) this._clearPanelStyles();
        this.detach();
        this.positionChanges.clear();
        this._host = undefined;
        this._disposed = true;
    }

    /** Changes the anchor. The next apply places the panel against the new one. */
    setOrigin(origin: AnchoredOrigin): this {
        if (origin !== this._origin) {
            this._releaseAnchor?.();
            this._releaseAnchor = undefined;
        }
        this._origin = origin;
        return this;
    }

    /** Gets the current anchor, for callers that need to know where it is now. */
    getOrigin(): AnchoredOrigin {
        return this._origin;
    }

    /** Sets the positions to choose from, in order of preference. */
    withPositions(positions: readonly ConnectedPosition[]): this {
        positions.forEach(validatePosition);
        // A copy, so that a caller changing its array afterwards does not reach in here.
        this._positions = positions.slice();
        if (this._last && !this._positions.includes(this._last.position)) this._last = null;
        return this;
    }

    /** Sets the distance in pixels kept between the panel and the viewport's edges. */
    withViewportMargin(margin: ViewportMargin): this {
        this._viewportMargin = margin;
        return this;
    }

    /** Sets whether the position chosen at open is kept while the panel stays open. */
    withLockedPosition(locked = true): this {
        this._locked = locked;
        return this;
    }

    /** Sets whether the panel follows its anchor across scrolls. */
    withAutoReposition(enabled = true): this {
        this._autoReposition = enabled;
        return this;
    }

    /** Sets whether the panel may take more room as it becomes available while it is open. */
    withGrowAfterOpen(grow = true): this {
        this._growAfterOpen = grow;
        return this;
    }

    /** Sets whether a panel that fits no position shrinks, rather than covering its anchor. */
    withShrinkToFit(shrink = true): this {
        this._shrinkToFit = shrink;
        return this;
    }

    /** Listens for the scrolls, resizes and changes of size that move the panel. */
    private _listen(): void {
        this._listening?.();
        const view = this._document.defaultView;
        const panel = this._panel;
        if (!view || !panel) return;
        const onResize = () => {
            // A resize chooses the position afresh, locked or not.
            this._initial = true;
            this._schedule(true);
        };
        view.addEventListener('resize', onResize);
        // Anchored natively, the browser moves the panel, and only the decision needs checking.
        const stopScroll = listenForOutsideScroll(this._document, panel, () => {
            if (this._autoReposition) this._schedule(!this._native);
        });
        // Content that grows or shrinks moves the edges of a panel that is not pinned by them, such
        // as a centred one, and changes what fits.
        const resize =
            typeof ResizeObserver === 'undefined'
                ? null
                : new ResizeObserver(() => this._schedule(true));
        resize?.observe(panel);
        this._listening = () => {
            view.removeEventListener('resize', onResize);
            stopScroll();
            resize?.disconnect();
            this._cancelFrame();
        };
    }

    /** Schedules an update for the next frame, once however often it is asked for. */
    private _schedule(apply: boolean): void {
        if (this._disposed) return;
        this._frameApplies ||= apply;
        if (this._frame) return;
        this._frame = requestFrame(this._document.defaultView, () => {
            this._frame = 0;
            const whole = this._frameApplies;
            this._frameApplies = false;
            if (whole) this.apply();
            else this._check();
        });
    }

    private _cancelFrame(): void {
        cancelFrame(this._document.defaultView, this._frame);
        this._frame = 0;
        this._frameApplies = false;
    }

    /**
     * Decides again from the anchor's new box and the panel's size at rest, and writes only what
     * changed.
     */
    private _check(): void {
        if (!this._canApply() || !this._natural || !this._last) {
            this.apply();
            return;
        }
        const decision = this._decide(this._natural);
        if (!decision) return;
        const last = this._last;
        const moved =
            decision.position !== last.position ||
            Math.round(decision.point.x - decision.origin.left) !==
                Math.round(last.point.x - last.origin.left) ||
            Math.round(decision.point.y - decision.origin.top) !==
                Math.round(last.point.y - last.origin.top);
        if (moved) {
            this._write(decision);
            return;
        }
        // In the same place, only the room may need writing, and only while it limits the panel.
        const written = this._writtenSpace;
        const natural = this._natural;
        const height = (room: number) => Math.min(room, natural.height);
        const width = (room: number) => Math.min(room, natural.width);
        const short =
            !written ||
            height(decision.space.height) !== height(written.height) ||
            width(decision.space.width) !== width(written.width);
        this._last = decision;
        if (short) this._writeSpace(decision.space);
    }

    /** Whether there is a panel to place, in a window, with positions to choose from. */
    private _canApply(): boolean {
        return (
            !this._disposed &&
            !!this._document.defaultView &&
            !!this._host?.hasAttached() &&
            this._positions.length > 0
        );
    }

    /** Decides where the panel goes, or returns `null` when there are no positions. */
    private _decide(size: NaturalSize): Decision | null {
        const origin = this._originRect();
        const originFloored = floorRect(origin);
        const viewport = this._viewport();
        const panel = { width: size.width, height: size.height };

        const decided = (position: ConnectedPosition, point: Point): Decision => {
            const pinRight = this._pinsRight(position);
            return {
                position,
                point,
                origin,
                originFloored,
                viewport,
                pinRight,
                panel,
                space: this._space(point, panel, position, pinRight, viewport.narrowed)
            };
        };

        if (!this._initial && this._locked && this._last) {
            const last = this._last;
            const position = last.position;
            // Where it was placed against its anchor, a push included, it stays as both move with
            // the page. Placed afresh, a panel that was pushed would leave the viewport again.
            if (sameSize(last.panel, panel) && sameSize(last.originFloored, originFloored)) {
                const x = last.point.x + origin.left - last.origin.left;
                const y = last.point.y + origin.top - last.origin.top;
                return decided(position, this._snap({ x, y }));
            }
            const corner = this._panelPoint(
                this._originPoint(originFloored, position),
                panel,
                position
            );
            const point = this._withOffsets(corner, position);
            return decided(
                position,
                this._snap(this._push(point, panel, viewport.narrowed, position))
            );
        }

        let fallback: { position: ConnectedPosition; point: Point; visible: number } | null = null;
        for (const position of this._positions) {
            const corner = this._panelPoint(
                this._originPoint(originFloored, position),
                panel,
                position
            );
            const point = this._withOffsets(corner, position);
            const fit = this._fit(point, panel, viewport.narrowed);
            if (fit.fits) return decided(position, this._snap(point));
            if (!fallback || fallback.visible < fit.visible) {
                fallback = { position, point, visible: fit.visible };
            }
        }
        if (!fallback) return null;
        const pushed = this._push(fallback.point, panel, viewport.narrowed, fallback.position);
        // Most visible is the side with the most room.
        const keepsSide = this._shrinkToFit && fallback.position.overlayY !== 'center';
        const point = keepsSide ? { x: pushed.x, y: fallback.point.y } : pushed;
        return decided(fallback.position, this._snap(point));
    }

    /** Gets the anchor's box in the viewport. A point is a box with no size. */
    private _originRect(): Rect {
        const element = originElement(this._origin);
        if (element) return toRect(element.getBoundingClientRect());
        const point = this._origin as OverlayPoint;
        return {
            top: point.y,
            bottom: point.y,
            left: point.x,
            right: point.x,
            width: 0,
            height: 0
        };
    }

    /** Gets the point on the anchor that a position connects to. */
    private _originPoint(origin: Rect, position: ConnectedPosition): Point {
        let horizontal: number;
        if (position.originX === 'center') {
            // Centred from the left edge, since working from the right goes wrong in a right to
            // left layout.
            horizontal = origin.left + origin.width / 2;
        } else {
            const start = this._rtl ? origin.right : origin.left;
            const end = this._rtl ? origin.left : origin.right;
            horizontal = position.originX === 'start' ? start : end;
        }
        const vertical =
            position.originY === 'center'
                ? origin.top + origin.height / 2
                : position.originY === 'top'
                  ? origin.top
                  : origin.bottom;
        return { x: horizontal, y: vertical };
    }

    /** Gets the panel's top left corner, from the point on the anchor its position meets. */
    private _panelPoint(
        origin: Point,
        panel: { width: number; height: number },
        position: ConnectedPosition
    ): Point {
        const shiftX =
            position.overlayX === 'center'
                ? -panel.width / 2
                : (position.overlayX === 'start') === !this._rtl
                  ? 0
                  : -panel.width;
        const shiftY =
            position.overlayY === 'center'
                ? -panel.height / 2
                : position.overlayY === 'top'
                  ? 0
                  : -panel.height;
        return { x: origin.x + shiftX, y: origin.y + shiftY };
    }

    /** Adds a position's offsets to a point. */
    private _withOffsets(point: Point, position: ConnectedPosition): Point {
        const offsetX = position.offsetX ?? 0;
        return {
            x: point.x + (this._rtl ? -offsetX : offsetX),
            y: point.y + (position.offsetY ?? 0)
        };
    }

    /** Tests whether the panel fits in the viewport at a point, and how much of it shows. */
    private _fit(
        point: Point,
        panel: { width: number; height: number },
        viewport: Rect
    ): { fits: boolean; visible: number } {
        const clip = (length: number, ...overflows: number[]) =>
            overflows.reduce((value, overflow) => value - Math.max(overflow, 0), length);
        const width = clip(
            panel.width,
            viewport.left - point.x,
            point.x + panel.width - viewport.right
        );
        const height = clip(
            panel.height,
            viewport.top - point.y,
            point.y + panel.height - viewport.bottom
        );
        const visible = Math.max(width, 0) * Math.max(height, 0);
        // A panel with no size would fit everywhere, and the first position would always win.
        const area = panel.width * panel.height;
        return { fits: area > 0 && visible === area, visible };
    }

    /**
     * Pushes the panel into the viewport. One larger than the viewport keeps the edge it is pinned
     * by inside, so that the room left for it to shrink to is the viewport.
     */
    private _push(
        point: Point,
        panel: { width: number; height: number },
        viewport: Rect,
        position: ConnectedPosition
    ): Point {
        const right = viewport.right - panel.width;
        const bottom = viewport.bottom - panel.height;
        const left =
            panel.width <= viewport.width
                ? Math.min(Math.max(point.x, viewport.left), right)
                : this._pinsRight(position)
                  ? right
                  : viewport.left;
        const top =
            panel.height <= viewport.height
                ? Math.min(Math.max(point.y, viewport.top), bottom)
                : position.overlayY === 'bottom'
                  ? bottom
                  : viewport.top;
        return { x: left, y: top };
    }

    /** Whether a panel in a position is pinned by its right edge, and so grows to the left. */
    private _pinsRight(position: ConnectedPosition): boolean {
        return this._rtl ? position.overlayX !== 'end' : position.overlayX === 'end';
    }

    /** Gets the viewport, whole and inset by the margin. */
    private _viewport(): Viewport {
        const root = this._document.documentElement;
        // The client sizes leave the scrollbars out, as the fixed layout does.
        const width = root.clientWidth;
        const height = root.clientHeight;
        const top = this._margin('top');
        const left = this._margin(this._rtl ? 'end' : 'start');
        const right = width - this._margin(this._rtl ? 'start' : 'end');
        const bottom = height - this._margin('bottom');
        return {
            narrowed: { top, left, right, bottom, width: right - left, height: bottom - top },
            width,
            height
        };
    }

    /** Gets the viewport margin on one side. */
    private _margin(side: 'top' | 'bottom' | 'start' | 'end'): number {
        const margin = this._viewportMargin;
        return typeof margin === 'number' ? margin : (margin[side] ?? 0);
    }

    /**
     * Gets the room toward the edges the panel grows to, which is upward for a panel pinned by its
     * bottom.
     */
    private _space(
        point: Point,
        panel: { width: number; height: number },
        position: ConnectedPosition,
        pinRight: boolean,
        viewport: Rect
    ): { width: number; height: number } {
        const height =
            position.overlayY === 'bottom'
                ? point.y + panel.height - viewport.top
                : viewport.bottom - point.y;
        const width = pinRight ? point.x + panel.width - viewport.left : viewport.right - point.x;
        // While growth is off, the room only shrinks while the panel is open.
        const floor = this._growAfterOpen ? undefined : this._writtenSpace;
        return {
            width: Math.max(floor ? Math.min(width, floor.width) : width, 0),
            height: Math.max(floor ? Math.min(height, floor.height) : height, 0)
        };
    }

    /** Snaps a point to the device's pixel grid. */
    private _snap(point: Point): Point {
        const ratio = this._document.defaultView?.devicePixelRatio || 1;
        return { x: Math.round(point.x * ratio) / ratio, y: Math.round(point.y * ratio) / ratio };
    }

    /** Whether the panel can follow its anchor by CSS anchor positioning. */
    private _canAnchorNatively(): boolean {
        if (!this._autoReposition) return false;
        const element = originElement(this._origin);
        if (!element || rootNodeOf(element) !== this._document) return false;
        const css = this._document.defaultView?.CSS;
        return typeof css?.supports === 'function' && css.supports('anchor-name: --a');
    }

    /** Writes a decision to the panel, and reports a move against the anchor. */
    private _write(decision: Decision): void {
        const panel = this._panel as HTMLElement;
        const natural = this._natural as NaturalSize;
        const style = panel.style;
        const { position, point, origin, viewport, pinRight } = decision;
        // Text lays out from the inline start edge, which `point` holds on the pixel grid, so a
        // fractional width goes to the other edge.
        const remainder = natural.rawWidth - natural.width;
        const left = this._rtl ? point.x - remainder : point.x;
        const right = this._rtl ? point.x + natural.width : point.x + natural.rawWidth;
        const top = point.y;
        const bottom = point.y + natural.height;
        const pinBottom = position.overlayY === 'bottom';

        for (const inset of INSETS) style.removeProperty(inset);
        if (this._native) {
            this._claimAnchor();
            style.setProperty('position-anchor', this._anchorName);
            // Offsets from the anchor's edges, which the browser keeps as the anchor moves.
            if (pinBottom) style.setProperty('bottom', fromAnchor('top', origin.top - bottom));
            else style.setProperty('top', fromAnchor('top', top - origin.top));
            if (pinRight) style.setProperty('right', fromAnchor('right', origin.right - right));
            else style.setProperty('left', fromAnchor('left', left - origin.left));
        } else {
            style.removeProperty('position-anchor');
            this._releaseAnchor?.();
            this._releaseAnchor = undefined;
            const shift = this._shift;
            if (pinBottom) style.setProperty('bottom', px(viewport.height - bottom + shift.y));
            else style.setProperty('top', px(top - shift.y));
            if (pinRight) style.setProperty('right', px(viewport.width - right + shift.x));
            else style.setProperty('left', px(left - shift.x));
        }
        this._writeSpace(decision.space);
        if (position.panelClass) this._addPanelClasses(position.panelClass);

        // Reported on any move against the anchor, not only a new position, since a push slides the
        // panel along its anchor and an arrow aims from this.
        const floored = decision.originFloored;
        const geometry = [
            point.x - floored.left,
            point.y - floored.top,
            natural.width,
            natural.height,
            floored.width,
            floored.height
        ].join();
        const changed = position !== this._last?.position || geometry !== this._lastGeometry;
        this._last = decision;
        this._lastGeometry = geometry;
        if (changed) this.positionChanges.emit(position);
    }

    /** Writes the room the panel has to its custom properties. */
    private _writeSpace(space: { width: number; height: number }): void {
        const style = (this._panel as HTMLElement).style;
        this._writtenSpace = { ...space };
        style.setProperty('--dub-overlay-available-height', px(space.height));
        style.setProperty('--dub-overlay-available-width', px(space.width));
    }

    /**
     * Names the anchor element as an anchor, keeping any name it already has, since a tooltip and a
     * popover can anchor to one button.
     */
    private _claimAnchor(): void {
        if (this._releaseAnchor) return;
        const element = originElement(this._origin) as HTMLElement | null;
        if (!element?.style) return;
        const name = this._anchorName;
        // An inline `none` names nothing, and cannot be listed with a name.
        const inline = element.style.getPropertyValue('anchor-name');
        const prior = inline === 'none' ? '' : inline;
        const computed = prior
            ? ''
            : (this._document.defaultView
                  ?.getComputedStyle(element)
                  .getPropertyValue('anchor-name') ?? '');
        const base = prior || (computed && computed !== 'none' ? computed : '');
        const written = base ? `${base}, ${name}` : name;
        element.style.setProperty('anchor-name', written);
        this._releaseAnchor = () => {
            const current = element.style.getPropertyValue('anchor-name');
            if (current === written) {
                if (inline) element.style.setProperty('anchor-name', inline);
                else element.style.removeProperty('anchor-name');
                return;
            }
            const rest = current
                .split(',')
                .map(anchorName => anchorName.trim())
                .filter(anchorName => anchorName && anchorName !== name);
            if (rest.length) element.style.setProperty('anchor-name', rest.join(', '));
            else if (inline === 'none') element.style.setProperty('anchor-name', inline);
            else element.style.removeProperty('anchor-name');
        };
    }

    /** Puts the panel at the fixed layout's corner, to read the shift from where it lands. */
    private _resetPanelStyles(): void {
        const style = (this._panel as HTMLElement).style;
        style.removeProperty('position-anchor');
        style.removeProperty('right');
        style.removeProperty('bottom');
        style.setProperty('top', '0px');
        style.setProperty('left', '0px');
        style.removeProperty('--dub-overlay-available-height');
        style.removeProperty('--dub-overlay-available-width');
    }

    /** Clears every style this placement writes. */
    private _clearPanelStyles(): void {
        const style = (this._panel as HTMLElement).style;
        for (const property of [...INSETS, 'position-anchor']) style.removeProperty(property);
        style.removeProperty('--dub-overlay-available-height');
        style.removeProperty('--dub-overlay-available-width');
    }

    private _addPanelClasses(classes: string | string[]): void {
        const added = normalizeClasses(classes).filter(
            cssClass => !this._appliedPanelClasses.includes(cssClass)
        );
        this._appliedPanelClasses.push(...added);
        (this._panel as HTMLElement).classList.add(...added);
    }

    private _clearPanelClasses(): void {
        for (const cssClass of this._appliedPanelClasses) this._panel?.classList.remove(cssClass);
        this._appliedPanelClasses = [];
    }
}

/** Converts a number of pixels to CSS, rounded to a thousandth. */
function px(value: number): string {
    return `${String(Math.round(value * 1000) / 1000)}px`;
}

/** Gets an offset from one of the anchor's edges, in CSS. */
function fromAnchor(side: 'top' | 'left' | 'right', offset: number): string {
    return `calc(anchor(${side}) + ${px(offset)})`;
}

/** Copies a box's edges and size. */
function toRect(rect: DOMRect | Rect): Rect {
    return {
        top: rect.top,
        bottom: rect.bottom,
        left: rect.left,
        right: rect.right,
        width: rect.width,
        height: rect.height
    };
}

/** Whether two boxes are of one size. */
function sameSize(
    a: { width: number; height: number },
    b: { width: number; height: number }
): boolean {
    return a.width === b.width && a.height === b.height;
}

/** Rounds a box down, since differences of a fraction of a pixel under zoom break comparisons. */
function floorRect(rect: Rect): Rect {
    const left = Math.floor(rect.left);
    const top = Math.floor(rect.top);
    const width = Math.floor(rect.width);
    const height = Math.floor(rect.height);
    // Each edge is rounded on its own, as two rounded parts would put the far edge 2px short.
    return {
        left,
        top,
        width,
        height,
        right: Math.floor(rect.right),
        bottom: Math.floor(rect.bottom)
    };
}
