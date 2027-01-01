/** Warning given when a value is too long for any QR code at its error correction level. */
export function valueTooLongWarning(length: number, errorCorrection: string): string {
    return (
        `[durusu/qr-code] A value of ${length} characters is too long for a QR code at ` +
        `'${errorCorrection}' error correction, so nothing is drawn. Shorten it, or lower the level.`
    );
}
