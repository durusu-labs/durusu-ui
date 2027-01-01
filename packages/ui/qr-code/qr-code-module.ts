import { NgModule } from '@angular/core';
import { QrCode } from './qr-code';
import { QrCodeLogo } from './qr-code-slots';

/** Module that exports the QR code and its logo. */
@NgModule({
    imports: [QrCode, QrCodeLogo],
    exports: [QrCode, QrCodeLogo]
})
export class QrCodeModule {}
