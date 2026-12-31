/**
 * Warning for a length on the axis a drawer doesn't slide on.
 * @docs-private
 */
export function offAxisLengthWarning(length: 'width' | 'height', position: string): string {
    const instead = length === 'width' ? 'height' : 'width';
    return (
        `[durusu-drawer] ${length} is ignored on a ${position} drawer, which spans the ` +
        `${length === 'width' ? 'page' : 'viewport'} that way: set its ${instead} instead.`
    );
}
