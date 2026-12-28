/**
 * Returns the warning for a raised card inside another raised card.
 * @docs-private
 */
export function nestedRaisedCardWarning(): string {
    return (
        '[durusu-card] A raised card is inside another raised card, and their shadows stack. ' +
        'Make the inner card appearance="filled", or "outlined" where it needs an edge.'
    );
}
