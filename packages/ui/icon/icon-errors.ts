/**
 * Error for an icon that no registered icon, sprite or resolver has.
 * @docs-private
 */
export function iconNotFoundError(name: string): Error {
    return new Error(
        `[durusu-icon] No icon is named "${name}". Register it with provideIcons(), or the ` +
            'sprite or resolver it comes from.'
    );
}

/**
 * Error for a `SafeResourceUrl` the sanitizer won't resolve.
 * @docs-private
 */
export function iconBadUrlError(): Error {
    return new Error('[durusu-icon] An icon URL marked safe could not be resolved to a URL.');
}

/**
 * Error for markup that isn't a well-formed `<svg>`.
 * @docs-private
 */
export function iconBadSvgError(source: string): Error {
    return new Error(`[durusu-icon] ${source} is not a well-formed <svg>.`);
}

/**
 * Warning for a decorative icon that is all a button or link holds.
 * @docs-private
 */
export function namelessControlWarning(name: string): string {
    return (
        `[durusu-icon] The icon "${name}" is all its button or link holds, which then has no ` +
        'name. Give the button an aria-label, or the icon one.'
    );
}
