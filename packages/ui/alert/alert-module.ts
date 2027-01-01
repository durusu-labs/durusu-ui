import { NgModule } from '@angular/core';
import { Alert } from './alert';
import { AlertActions, AlertDismiss, AlertIcon, AlertTitle } from './alert-slots';

/** Module that exports the alert and its parts. */
@NgModule({
    imports: [Alert, AlertTitle, AlertIcon, AlertActions, AlertDismiss],
    exports: [Alert, AlertTitle, AlertIcon, AlertActions, AlertDismiss]
})
export class AlertModule {}
