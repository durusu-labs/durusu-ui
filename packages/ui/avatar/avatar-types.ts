import { InjectionToken, Signal } from '@angular/core';
import { oneOfAttribute } from '@durusu/base/utils';
import { Size } from '@durusu/ui/common';

/** Possible shapes of an avatar. */
export type AvatarShape = 'circle' | 'square';

/** Possible presence statuses. Each new one needs a `status-*-color` token. */
export type AvatarStatus = 'online' | 'away' | 'busy' | 'do-not-disturb' | 'offline';

/** Possible corners for a status. `start` and `end` follow the text direction. */
export type AvatarStatusPosition = 'top-start' | 'top-end' | 'bottom-start' | 'bottom-end';

/** Shapes an avatar takes. */
const SHAPES: Readonly<Record<AvatarShape, true>> = { circle: true, square: true };

/** Statuses an avatar takes. */
const STATUSES: Readonly<Record<AvatarStatus, true>> = {
    online: true,
    away: true,
    busy: true,
    'do-not-disturb': true,
    offline: true
};

/** Corners a status takes. */
const STATUS_POSITIONS: Readonly<Record<AvatarStatusPosition, true>> = {
    'top-start': true,
    'top-end': true,
    'bottom-start': true,
    'bottom-end': true
};

/**
 * Transforms an input value to an `AvatarShape`.
 * @docs-private
 */
export function shapeAttribute(value: AvatarShape | null | undefined): AvatarShape | undefined {
    return oneOfAttribute(SHAPES, value, 'shape');
}

/**
 * Transforms an input value to an `AvatarStatus`.
 * @docs-private
 */
export function statusAttribute(value: AvatarStatus | null | undefined): AvatarStatus | undefined {
    return oneOfAttribute(STATUSES, value, 'status');
}

/**
 * Transforms an input value to an `AvatarStatusPosition`.
 * @docs-private
 */
export function statusPositionAttribute(
    value: AvatarStatusPosition | null | undefined
): AvatarStatusPosition | undefined {
    return oneOfAttribute(STATUS_POSITIONS, value, 'statusPosition');
}

/**
 * Avatar group API used by its avatars.
 * @docs-private
 */
export interface AvatarGroupParent {
    /** Size for avatars that don't set one. */
    readonly size: Signal<Size | undefined>;
    /** Whether an avatar is outside the group's visible window. */
    _isHidden(avatar: unknown): boolean;
}

/**
 * Injection token that provides an avatar's group.
 * @docs-private
 */
export const DURUSU_AVATAR_GROUP = new InjectionToken<AvatarGroupParent>('DURUSU_AVATAR_GROUP');
