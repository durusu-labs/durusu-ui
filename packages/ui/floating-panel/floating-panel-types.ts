import { InjectionToken, Signal, WritableSignal } from '@angular/core';

/** Possible stages of a floating panel: its own size, its title bar alone, or the whole viewport. */
export type FloatingPanelStage = 'default' | 'minimized' | 'maximized';

/** A point of the viewport, in pixels from its top left corner. */
export interface FloatingPanelPosition {
    /** Distance from the viewport's left edge. */
    x: number;
    /** Distance from the viewport's top edge. */
    y: number;
}

/** A size, in pixels. */
export interface FloatingPanelSize {
    /** The width. */
    width: number;
    /** The height. */
    height: number;
}

/** Possible edges and corners a floating panel is resized from, as compass points. */
export type FloatingPanelEdge = 'n' | 'e' | 's' | 'w' | 'ne' | 'se' | 'sw' | 'nw';

/**
 * What the open panel reads and writes of the `<durusu-floating-panel>` that declared it.
 * @docs-private
 */
export interface FloatingPanelHost {
    /** Text of the title bar, which names the panel. */
    readonly label: Signal<string>;
    /** Where the panel's top left corner is, or `undefined` for the middle of the viewport. */
    readonly position: WritableSignal<FloatingPanelPosition | undefined>;
    /** The panel's size at its default stage. */
    readonly size: WritableSignal<FloatingPanelSize>;
    /** The panel's stage. */
    readonly stage: WritableSignal<FloatingPanelStage>;
    /** The smallest size the panel is resized to. */
    readonly minSize: Signal<FloatingPanelSize>;
    /** The largest size the panel is resized to, or `undefined` for the viewport. */
    readonly maxSize: Signal<FloatingPanelSize | undefined>;
    /** Whether the panel moves by its title bar. */
    readonly draggable: Signal<boolean>;
    /** Whether the panel is resized from its edges and corners. */
    readonly resizable: Signal<boolean>;
    /** Whether the title bar has a minimize button. */
    readonly minimizable: Signal<boolean>;
    /** Whether the title bar has a maximize button. */
    readonly maximizable: Signal<boolean>;
}

/**
 * Injection token that provides the declaring `<durusu-floating-panel>` to its open panel.
 * @docs-private
 */
export const DURUSU_FLOATING_PANEL_HOST = new InjectionToken<FloatingPanelHost>(
    'FloatingPanelHost'
);
