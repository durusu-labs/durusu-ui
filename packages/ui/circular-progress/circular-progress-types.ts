import { ProgressAnimationEnd, ProgressMode } from '@durusu/base/progress';
import { Color } from '@durusu/ui/common';

/** Possible modes of a circular progress. */
export type CircularProgressMode = ProgressMode;

/** Colour of a circular progress's arc: a colour role, or `'current'` for the content's colour. */
export type CircularProgressColor = Color | 'current';

/** Event emitted by `animationEnd` when the determinate arc settles on a value. */
export type CircularProgressAnimationEnd = ProgressAnimationEnd;
