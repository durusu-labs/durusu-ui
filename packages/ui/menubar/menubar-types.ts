import { InjectionToken } from '@angular/core';
import { Menubar } from './menubar';

/**
 * Injection token that provides the menubar an item sits in.
 * @docs-private
 */
export const DURUSU_MENUBAR = new InjectionToken<Menubar>('Menubar');
