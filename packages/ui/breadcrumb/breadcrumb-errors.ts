/**
 * Returns the warning for a crumb outside a breadcrumb.
 * @docs-private
 */
export function orphanItemWarning(): string {
    return (
        '[durusu-breadcrumb-item] is not inside a <durusu-breadcrumb>, so it draws no separator ' +
        'and is no part of a trail. Put it directly inside the breadcrumb.'
    );
}

/**
 * Returns the warning for an invalid count input, which falls back to the config's value.
 * @docs-private
 */
export function countWarning(input: string, value: unknown, min: number): string {
    return (
        `[durusu-breadcrumb] ${input} ignored ${JSON.stringify(value)}, so the config's is used. ` +
        `It takes a whole number of ${min} or more.`
    );
}
