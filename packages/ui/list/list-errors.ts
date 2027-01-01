/**
 * Warning for a row with more than one action.
 * @docs-private
 */
export function multipleActionsWarning(): string {
    return (
        '[listItem] An item has more than one listItemAction. Only one link or button can stand ' +
        'for the row; make the others ordinary buttons in its end.'
    );
}

/**
 * Warning for an item outside a list.
 * @docs-private
 */
export function itemOutsideListWarning(): string {
    return (
        '[listItem] An item is not directly in a <ul durusuList> or an <ol durusuList>, so it ' +
        'is not one of its items: no list counts it, numbers it or draws its dividers.'
    );
}
