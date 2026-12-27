import { OverlaySide } from '@durusu/base/overlay';

/** Side of the trigger that a tooltip sits on. `start` and `end` follow the text direction. */
export type TooltipPosition = OverlaySide;

/** Interaction that shows a tooltip. `hover` includes a long press on touch. */
export type TooltipTrigger = 'hover' | 'focus' | 'click' | 'manual';
