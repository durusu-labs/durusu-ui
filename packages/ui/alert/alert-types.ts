import { ColorWithNeutral } from '@durusu/ui/common';

/** Possible colors of an alert. */
export type AlertColor = Extract<
    ColorWithNeutral,
    'neutral' | 'info' | 'success' | 'warning' | 'danger'
>;

/** Possible appearances of an alert. */
export type AlertAppearance = 'tonal' | 'outlined' | 'filled';

/** Possible politeness settings for an alert's announcement. `auto` follows the color. */
export type AlertLive = 'auto' | 'polite' | 'assertive' | 'off';

/** Possible positions of an alert's actions. */
export type AlertActionsPosition = 'below' | 'end';
