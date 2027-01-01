import { Directive } from '@angular/core';

/** Picture at the centre of a QR code, over its modules: a logo or an icon. */
@Directive({
    selector: '[qrCodeLogo]',
    host: {
        class: 'duc-qr-code__logo',
        'aria-hidden': 'true'
    }
})
export class QrCodeLogo {}
