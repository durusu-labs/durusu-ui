import { defineConfig } from '@durusu/base/config';
import { QrErrorCorrection } from './qr-encoder';

/** Object that can be used to configure the default options for QR codes. */
export interface QrCodeConfig {
    /** How much of a code can be damaged or covered and still be read. Defaults to `'medium'`. */
    errorCorrection: QrErrorCorrection;
}

/** Text used by the QR code, provided separately for localization. */
export interface QrCodeLabels {
    /** Name of a code that nothing else names. */
    qrCode: string;
}

/** Config definition for the QR code. */
const qrCodeConfig = defineConfig<QrCodeConfig>('QrCodeConfig', { errorCorrection: 'medium' });

/** Label definition for the QR code. */
const qrCodeLabels = defineConfig<QrCodeLabels>('QrCodeLabels', { qrCode: 'QR code' });

/** Provides the default options for QR codes. Nested providers merge with their parents. */
export const provideQrCodeConfig = qrCodeConfig.provide;

/** Provides the QR code's labels. Nested providers merge with their parents. */
export const provideQrCodeLabels = qrCodeLabels.provide;

/**
 * Injects the current QR code config.
 * @docs-private
 */
export const injectQrCodeConfig = qrCodeConfig.inject;

/**
 * Injects the current QR code labels.
 * @docs-private
 */
export const injectQrCodeLabels = qrCodeLabels.inject;
