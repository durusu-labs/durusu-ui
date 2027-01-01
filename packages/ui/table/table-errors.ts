/**
 * Error for a select column that has no selection to read and drive.
 * @docs-private
 */
export function missingSelectionError(): Error {
    return Error(
        'Durusu table: a select column needs a selection. Give it [selection], or give the ' +
            'table a [view].'
    );
}

/**
 * Error for a sort state whose direction is not one of the three.
 * @docs-private
 */
export function invalidSortDirectionError(direction: string): Error {
    return Error(`Durusu table: "${direction}" is not a sort direction. Use 'asc', 'desc' or ''.`);
}

/**
 * Error for two sort headers that answer to the same name.
 * @docs-private
 */
export function duplicateSortIdError(id: string): Error {
    return Error(`Durusu table: more than one sort header is named "${id}".`);
}

/**
 * Error for a sort header that has no name to sort by.
 * @docs-private
 */
export function missingSortIdError(): Error {
    return Error(
        'Durusu table: a sort header needs a name, from its column or its own `tableSortHeader`.'
    );
}

/**
 * Error for a sort header that has no sort to join.
 * @docs-private
 */
export function sortHeaderOutsideSortError(): Error {
    return Error(
        'Durusu table: a sort header must sit inside an element that carries `tableSort`.'
    );
}

/**
 * Error for a drag handle with no reorder to act on it.
 * @docs-private
 */
export function handleOutsideReorderError(): Error {
    return Error(
        'Durusu table: a row drag handle has no reorder to join. Add `tableRowReorder` to the ' +
            'table.'
    );
}
