/**
 * Warning for a progress bar with no accessible name.
 * @docs-private
 */
export function unnamedProgressBarWarning(): string {
    return (
        '[durusu-progress-bar] A progress bar needs a name: set label, such as "Uploading ' +
        'report", aria-label or aria-labelledby. Bind them as [aria-label], not ' +
        '[attr.aria-label], which the bar would overwrite.'
    );
}
