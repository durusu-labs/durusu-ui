import { Placement, PlacementHost } from './placement';

/** Where a panel sits on one axis of the viewport, and how far in from the edge. */
interface AxisPin {
    /** The edge the panel is pinned to, or `center`. */
    readonly at: 'start' | 'end' | 'center';
    /** Distance from the pinned edge, or from both edges when centred, as a CSS length. */
    readonly offset: string;
}

/** The properties a viewport placement writes, which it clears on detach. */
const WRITTEN = [
    'inset-block-start',
    'inset-block-end',
    'inset-inline-start',
    'inset-inline-end',
    'margin-block-start',
    'margin-block-end',
    'margin-inline-start',
    'margin-inline-end'
] as const;

/** Pins a panel to the viewport with CSS alone. */
export class ViewportPlacement implements Placement {
    private _host: PlacementHost | undefined;
    private _block: AxisPin = { at: 'center', offset: '0' };
    private _inline: AxisPin = { at: 'center', offset: '0' };

    /** Pins the top edge, `offset` in from the viewport's. */
    top(offset = '0'): this {
        this._block = { at: 'start', offset };
        return this;
    }

    /** Pins the bottom edge, `offset` in from the viewport's. */
    bottom(offset = '0'): this {
        this._block = { at: 'end', offset };
        return this;
    }

    /** Pins the inline start edge, which is the left in a left to right layout. */
    start(offset = '0'): this {
        this._inline = { at: 'start', offset };
        return this;
    }

    /** Pins the inline end edge, which is the right in a left to right layout. */
    end(offset = '0'): this {
        this._inline = { at: 'end', offset };
        return this;
    }

    /** Centres the panel vertically, `margin` clear of the top and the bottom. */
    centerVertically(margin = '0'): this {
        this._block = { at: 'center', offset: margin };
        return this;
    }

    /** Centres the panel horizontally, `margin` clear of the sides. */
    centerHorizontally(margin = '0'): this {
        this._inline = { at: 'center', offset: margin };
        return this;
    }

    /** Starts placing a panel. */
    attach(host: PlacementHost): void {
        this._host = host;
    }

    /** Places the panel. */
    apply(): void {
        const host = this._host;
        if (!host?.hasAttached()) return;
        const style = host.element.style;
        const { width, height, maxWidth, maxHeight } = host.size;
        // A panel the size of the viewport must sit flush, 
        // since a margin would push it over the edge.
        const full = (size: unknown, max: unknown, unit: string) =>
            (size === '100%' || size === `100${unit}`) &&
            (!max || max === '100%' || max === `100${unit}`);
        writeAxis(style, 'block', full(height, maxHeight, 'vh') ? flush(this._block) : this._block);
        writeAxis(
            style,
            'inline',
            full(width, maxWidth, 'vw') ? flush(this._inline) : this._inline
        );
    }

    /** Clears what `apply` wrote, and leaves the placement ready to be attached again. */
    detach(): void {
        const style = this._host?.element.style;
        for (const property of WRITTEN) style?.removeProperty(property);
    }

    /** Clears what `apply` wrote, and lets the panel go. */
    dispose(): void {
        this.detach();
        this._host = undefined;
    }
}

/** Gets the same pin with no distance from the edge. */
function flush(pin: AxisPin): AxisPin {
    return { ...pin, offset: '0' };
}

/** Writes the insets and margins that pin a panel on one axis. */
function writeAxis(style: CSSStyleDeclaration, axis: 'block' | 'inline', pin: AxisPin): void {
    const set = (property: string, value: string) => style.setProperty(property, value);
    if (pin.at === 'center') {
        // Both insets and auto margins keep the panel centred while the panel fits, 
        // and the leading edge kept in view when it does not.
        set(`inset-${axis}-start`, pin.offset);
        set(`inset-${axis}-end`, pin.offset);
        set(`margin-${axis}-start`, 'auto');
        set(`margin-${axis}-end`, 'auto');
        return;
    }
    const pinned = pin.at;
    const free = pin.at === 'start' ? 'end' : 'start';
    set(`inset-${axis}-${pinned}`, pin.offset);
    set(`inset-${axis}-${free}`, 'auto');
    set(`margin-${axis}-start`, '0');
    set(`margin-${axis}-end`, '0');
}
