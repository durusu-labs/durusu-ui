/**
 * Builds a template's context from a trigger's data: `$implicit` is the data whole, 
 * for `let-row`, and an object's own keys are there too, for `let-name="name"`.
 */
export function dataContext(data: unknown): Record<string, unknown> {
    const keys = typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : {};
    return { ...keys, $implicit: data };
}
