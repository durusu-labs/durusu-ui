/**
 * Warning for a fluid container that is also given a size.
 * @docs-private
 */
export function fluidSizeWarning(): string {
    return (
        '[durusu-container] A fluid container has a size, which it ignores: fluid, it spans all ' +
        'the room it has. Drop the size, or drop fluid to cap the width at that size.'
    );
}
