/**
 * Error for a column or a row declared outside any table.
 * @docs-private
 */
export function outsideTableError(errorName: string): Error {
    return Error(
        `Durusu table: ${errorName} has no table to join. Declare it inside a Durusu table.`
    );
}

/**
 * Error for a name in a column list that no declared column answers to.
 * @docs-private
 */
export function unknownColumnError(name: string): Error {
    return Error(`Durusu table: no column named "${name}" was declared.`);
}

/**
 * Error for two columns declared with the same name.
 * @docs-private
 */
export function duplicateColumnError(name: string): Error {
    return Error(`Durusu table: more than one column is named "${name}".`);
}
