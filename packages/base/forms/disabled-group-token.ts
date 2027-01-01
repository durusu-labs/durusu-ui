import { InjectionToken, Signal } from '@angular/core';

/**
 * Injection token for whether a group around a control disables it, such as a disabled field
 * set. A control bound to a form reads it through `FormBinding`, so that it looks and acts
 * disabled with the group, as its native element already is.
 */
export const DISABLED_GROUP = new InjectionToken<Signal<boolean>>('DISABLED_GROUP');
