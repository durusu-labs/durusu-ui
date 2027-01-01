import { InjectionToken, Signal } from '@angular/core';
import { Size } from '@durusu/ui/common';
import { ScrollAnimationEffect } from './scroll-animation-types';

/**
 * Group API a scroll animation needs.
 * @docs-private
 */
export interface _ScrollAnimationGroupHost {
    readonly effect: Signal<ScrollAnimationEffect | undefined>;
    readonly distance: Signal<Size | undefined>;
    readonly once: Signal<boolean | undefined>;
    /** Queues a member that scrolled into view, to arrive in turn. */
    _queue(member: _ScrollAnimationMember): void;
    /** Drops a destroyed member. */
    _forget(member: _ScrollAnimationMember): void;
}

/**
 * Member API a group needs.
 * @docs-private
 */
export interface _ScrollAnimationMember {
    readonly _host: HTMLElement;
    _ownDelay(): number;
    _arrive(delay: number): void;
}

/**
 * Token through which scroll animations reach their group.
 * @docs-private
 */
export const DURUSU_SCROLL_ANIMATION_GROUP = new InjectionToken<_ScrollAnimationGroupHost>(
    'ScrollAnimationGroup'
);
