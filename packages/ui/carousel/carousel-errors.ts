/**
 * Warning for a carousel without an accessible name.
 * @docs-private
 */
export function unnamedCarouselWarning(): string {
    return (
        '[durusu-carousel] Give the carousel an aria-label or aria-labelledby. It is a region, and ' +
        'screen readers list regions by name: "Featured products".'
    );
}
