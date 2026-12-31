import { Service } from '@angular/core';

/** Tooltip, as the coordinator sees it. */
export interface CoordinatedTooltip {
    /** Hides the tooltip after `delay` milliseconds. */
    hide(delay?: number): void;
}

/**
 * Keeps one tooltip shown at a time, and lets the next skip its show delay.
 * @docs-private
 */
@Service()
export class TooltipCoordinator {
    /** Tooltip shown now. */
    private _current: CoordinatedTooltip | null = null;

    /** Time until which the next tooltip skips its show delay. */
    private _warmUntil = 0;

    /** Whether the next tooltip shows without its show delay. */
    get isWarm(): boolean {
        return this._current !== null || Date.now() < this._warmUntil;
    }

    /** Marks a tooltip as shown, hiding the previous one. */
    claim(tooltip: CoordinatedTooltip): void {
        const previous = this._current;
        this._current = tooltip;
        if (previous && previous !== tooltip) previous.hide(0);
    }

    /**
     * Marks a tooltip as hidden, warming the page for the skip window.
     * @param shown Whether the tooltip was seen.
     */
    release(tooltip: CoordinatedTooltip, skipWindow: number, shown: boolean): void {
        if (this._current !== tooltip) return;
        this._current = null;
        if (shown) this._warmUntil = Date.now() + skipWindow;
    }
}
