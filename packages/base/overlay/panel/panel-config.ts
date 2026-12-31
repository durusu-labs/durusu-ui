import { Direction } from '@durusu/base/bidi';
import { defineConfig } from '@durusu/base/config';
import { Listeners } from '@durusu/base/utils';
import { OverlayPoint, OverlaySizeConfig } from '../position/placement';
import { KeydownScope } from '../core/dispatchers';
import { ConnectedPosition } from '../position/connected-position';
import { GlobalAnchor, OverlaySide } from '../position/position-presets';

/** Possible anchors of a panel, an element, or a point in the viewport. */
export type OverlayOrigin = HTMLElement | OverlayPoint;

/** Possible behaviors of a panel as the page scrolls. */
export type PanelScrollBehavior = 'reposition' | 'block' | 'close' | 'none';

/** Possible backdrops of a panel. */
export type PanelBackdrop = 'none' | 'transparent' | 'dim' | (string & {});

/** Positioning that connects a panel to an anchor, through positions it falls back through. */
export interface AnchoredPositioning {
    /** The element or point the panel connects to. */
    connectedTo: OverlayOrigin;
    /** Positions in order of preference. The first the panel fits in is applied. */
    positions: readonly ConnectedPosition[];
    /** Distance in pixels kept from the viewport's edges. */
    viewportMargin?: number;
    /** Selector of the element in the panel whose `transform-origin` follows the side applied. */
    transformOriginSelector?: string;
    /** Whether the panel may take more room as it becomes available while it is open. */
    growAfterOpen?: boolean;
    /**
     * Whether a panel that fits no position shrinks to the room beside its anchor,
     * rather than being pushed over it.
     */
    shrinkToFit?: boolean;
    /** Whether the position chosen at open is kept while the panel stays open. */
    lockPosition?: boolean;
    /** Whether the panel follows its anchor as its ancestors scroll. */
    autoReposition?: boolean;
}

/** Positioning that pins a panel to a point of the viewport. */
export interface GlobalPositioning {
    /** The point of the viewport the panel is pinned to. */
    global: GlobalAnchor;
    /** Distance from the edges the panel is pinned to, as a CSS length. */
    margin?: string;
}

/** Distances of a panel from each side of the viewport. */
export interface GlobalOffsets {
    /** Distance from the top edge, as a CSS length. */
    top?: string;
    /** Distance from the bottom edge, as a CSS length. */
    bottom?: string;
    /** Distance from the inline start edge, as a CSS length. */
    start?: string;
    /** Distance from the inline end edge, as a CSS length. */
    end?: string;
}

/** Positioning that places a panel by its distance from the sides of the viewport. */
export interface GlobalOffsetPositioning {
    /** Distances from each side of the viewport. */
    offsets: GlobalOffsets;
}

/** Positioning that pins a panel to an edge of the viewport, as drawers and sheets are. */
export interface EdgePositioning {
    /** The edge the panel is pinned to. */
    edge: OverlaySide;
    /** Size of the panel away from the edge, as a CSS length. */
    size?: string;
    /** Distance from the edges the panel would touch, as a CSS length, for a panel that floats. */
    inset?: string;
}

/** Possible ways to position a panel. */
export type PanelPositioning =
    AnchoredPositioning | GlobalPositioning | GlobalOffsetPositioning | EdgePositioning;

/** Object that can be used to configure a panel. */
export interface PanelConfig extends OverlaySizeConfig {
    /** Where the panel goes. */
    positioning: PanelPositioning;
    /** What the panel does as the page scrolls. Defaults to `'none'`. */
    scroll?: PanelScrollBehavior;
    /** Whether a panel with `scroll: 'reposition'` closes once its anchor leaves the view. */
    closeWhenAnchorHidden?: boolean;
    /** The panel's backdrop. Defaults to `'none'`. */
    backdrop?: PanelBackdrop;
    /** Classes on the backdrop, besides the one for its kind. */
    backdropClass?: string | readonly string[];
    /** Classes on the panel, besides `dub-overlay__panel`. */
    panelClass?: string | readonly string[];
    /** CSS custom properties on the panel and its backdrop, such as one open's durations. */
    properties?: Readonly<Record<string, string>>;
    /** Whether the panel is disposed when the user goes to another page of the application. */
    disposeOnNavigation?: boolean;
    /** Where the keys the panel receives come from. Defaults to `'page'`. */
    keydownScope?: KeydownScope;

    /** Whether the page and the panels beneath go out of reach while the panel is open. */
    modal?: boolean;
    /** Reads the panel's direction. Defaults to the direction around its anchor or the body. */
    direction?: () => Direction;

    /** Config that applies at a breakpoint. */
    responsive?: { breakpoint: string } & Partial<
        Omit<PanelConfig, 'responsive' | 'disposeOnNavigation'>
    >;
}

/** Object that can be used to configure the defaults of every panel in an application. */
export type PanelDefaults = Partial<Omit<PanelConfig, 'positioning' | 'responsive'>>;

/** The definition of the panel defaults. */
const panelDefaults = defineConfig<PanelDefaults>('PanelDefaults', {});

/** Provides the defaults of every panel, under each panel's own config. */
export const providePanelConfig = panelDefaults.provide;

/**
 * Gets the panel defaults in effect in an injector.
 * @docs-private
 */
export const resolvePanelConfig = panelDefaults.resolve;

/** A live handle to a panel, which components and directives work with. */
export interface PanelRef {
    /** The panel element. */
    readonly panelElement: HTMLElement;
    /** Listeners for clicks on the backdrop. */
    readonly backdropClicks: Listeners<MouseEvent>;
    /** Listeners for the presses that land outside the panel. */
    readonly outsidePointerEvents: Listeners<MouseEvent>;
    /** Listeners for the keys the panel receives. */
    readonly keydowns: Listeners<KeyboardEvent>;
    /** Listeners for the position applied, called whenever the panel moves against its anchor. */
    readonly positionChanges: Listeners<ConnectedPosition>;
    /** Listeners called once the panel's content is detached, by a scroll too. */
    readonly detachments: Listeners<void>;
    /** Fades the backdrop out ahead of the panel, for an exit in stages. */
    detachBackdrop(): void;
    /**
     * Gives the page back as the exit starts: it leaves the inert state and the panel stops taking
     * keys and outside presses. The scroll stays locked until the panel has gone.
     */
    releasePage(): void;
    /** Whether a node is inside the panel. */
    contains(node: Node | null): boolean;
    /** Moves the panel to a new anchor. For anchored panels only. */
    updateAnchor(origin: OverlayOrigin): void;
    /** Replaces the positions the panel falls back through. */
    updatePositions(positions: readonly ConnectedPosition[]): void;
    /** Places the panel again, from where its anchor is now. */
    reposition(): void;
}
