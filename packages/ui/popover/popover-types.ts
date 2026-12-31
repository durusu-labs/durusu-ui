import { OverlaySide } from '@durusu/base/overlay';

/** Possible sides of the trigger a popover sits on. `start` and `end` mirror in RTL. */
export type PopoverPosition = OverlaySide;

/** Possible places focus lands when a popover opens. */
export type PopoverAutoFocus = 'first-tabbable' | 'panel' | false;

/** Possible behaviours as an ancestor of the trigger scrolls. */
export type PopoverScrollBehavior = 'reposition' | 'close' | 'block';
