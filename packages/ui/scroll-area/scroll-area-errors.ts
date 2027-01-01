/**
 * Warning for a scroll area that is a tab stop with no name.
 * @docs-private
 */
export function unnamedScrollAreaWarning(): string {
    return (
        '[durusu-scroll-area] A scroll area scrolls with nothing focusable inside it, so it is a ' +
        'tab stop for the keyboard, but it has no name to announce when it is reached. Give it ' +
        'an `aria-label` or `aria-labelledby`, such as "Order history" or "Terms of service".'
    );
}
