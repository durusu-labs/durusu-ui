import { NgModule } from '@angular/core';
import { Alert } from './alert';
import { AlertActions, AlertDismiss, AlertIcon, AlertTitle } from './alert-slots';

/** Alert parts, as a single import. */
const ALERT_PARTS = [Alert, AlertTitle, AlertIcon, AlertActions, AlertDismiss];

/** Module that exports the alert and its parts. */
@NgModule({ imports: ALERT_PARTS, exports: ALERT_PARTS })
export class AlertModule {}
