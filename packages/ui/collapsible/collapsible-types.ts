import { InjectionToken } from '@angular/core';
import { Collapsible } from './collapsible';

/** Possible ways a closed collapsible is hidden; `until-found` lets find in page open it. */
export type CollapsibleHidden = 'until-found' | 'hidden';

/** Possible values of the `data-state` attribute, set when opening or closing starts. */
export type CollapsibleState = 'open' | 'closed';

/**
 * Injection token used to provide a collapsible to its parts.
 * @docs-private
 */
export const DURUSU_COLLAPSIBLE = new InjectionToken<Collapsible>('DURUSU_COLLAPSIBLE');
