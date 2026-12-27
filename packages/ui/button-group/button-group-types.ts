import { ButtonAppearance } from '@durusu/ui/button';

/** Possible appearances of a button group: every button appearance with an edge or a fill. */
export type ButtonGroupAppearance = Exclude<ButtonAppearance, 'text'>;
