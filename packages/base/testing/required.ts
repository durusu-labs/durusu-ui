/** Gets a value a test depends on, and fails the test with a clear message when it is missing. */
export function required<T>(value: T | null | undefined, what = 'value'): T {
    if (value == null) throw new Error(`Expected ${what} to be present.`);
    return value;
}
