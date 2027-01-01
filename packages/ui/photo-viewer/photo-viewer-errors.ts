/**
 * Warning for a photo viewer without an accessible name.
 * @docs-private
 */
export function unnamedPhotoViewerWarning(): string {
    return (
        '[durusu-photo-viewer] Give the viewer an aria-label or aria-labelledby. It is a region, ' +
        'and screen readers list regions by name: "Kitchen renovation photos".'
    );
}

/**
 * Warning for a photo without a description.
 * @docs-private
 */
export function missingAltWarning(index: number): string {
    return (
        `[durusu-photo-viewer] Photo ${index + 1} has no alt text. Say what it shows; leave it ` +
        'empty only for a photo that adds nothing to the page.'
    );
}
