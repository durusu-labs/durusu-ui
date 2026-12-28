/** 
 * Warning for a label in a group that isn't written just before its control. 
 * @docs-private 
 */
export function misplacedLabelWarning(): string {
    return (
        '[durusu-input-group] The label floats where it is written. Write <label fieldLabel> ' +
        'just before the control it names.'
    );
}

/** 
 * Warning for a control after the first with no accessible name. 
 * @docs-private 
 */
export function unnamedControlWarning(): string {
    return (
        '[durusu-input-group] The label names only the first control of the group. Give every ' +
        'other control an aria-label.'
    );
}

/** 
 * Warning for a label that floats in a group with a row above its control. 
 * @docs-private 
 */
export function labelOverBlockRowWarning(): string {
    return (
        '[durusu-input-group] A label written in the group rests over its first row. Put the ' +
        'label above the group when an addon has align="block-start".'
    );
}
