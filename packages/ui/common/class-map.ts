/** A BEM modifier: a name that is on, a name with whether it is on, or a skipped falsy value. */
export type ClassModifier =
    string | readonly [name: string, on: boolean | null | undefined] | false | null | undefined;

/** Options for `classMap()`. */
export interface ClassMapOptions {
    /** The block, such as `duc-button`. */
    block: string;
    /** The element within the block, such as `label`. */
    element?: string | null;
    /** The modifiers that may be added. */
    modifiers?: readonly ClassModifier[];
}

/** Gets the BEM classes of a block or element with its modifiers on, for `[class]`. */
export function classMap({
    block,
    element,
    modifiers = []
}: ClassMapOptions): Record<string, boolean> {
    const baseClass = element ? `${block}__${element}` : block;
    const classes: Record<string, boolean> = { [baseClass]: true };
    for (const modifier of modifiers) {
        if (!modifier) continue;
        const [name, on] = typeof modifier === 'string' ? [modifier, true] : modifier;
        if (on) classes[`${baseClass}--${name}`] = true;
    }
    return classes;
}
