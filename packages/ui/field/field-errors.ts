/**
 * Warning for two hints at the same end of a field's line.
 * @docs-private
 */
export function duplicateHintWarning(align: string): string {
    return (
        `[durusu-field] The field has two hints aligned to the ${align}. ` +
        'Give it one hint at each end, at most.'
    );
}

/**
 * Error for a field with more than one label.
 * @docs-private
 */
export function duplicateLabelError(): Error {
    return Error('[durusu-field] The field has two labels. Give it one <label fieldLabel>.');
}

/**
 * Warning for a field that holds more than one control.
 * @docs-private
 */
export function extraControlWarning(): string {
    return (
        '[durusu-field] The field holds more than one control, and labels and describes only the ' +
        'first. Give each control a field of its own, or gather them in a <fieldset fieldSet>.'
    );
}

/**
 * Warning for a `<label fieldLabel>` whose component doesn't import `FieldLabel`.
 * @docs-private
 */
export function unmatchedLabelWarning(): string {
    return (
        '[durusu-field] The field has a <label fieldLabel> that is not its label. Import FieldLabel, ' +
        'or FieldModule, into the component whose template holds it.'
    );
}

/**
 * Error for a `durusuInput` whose component doesn't import `TextInput`.
 * @docs-private
 */
export function unmatchedInputError(): Error {
    return Error(
        '[durusu-field] The field holds a durusuInput that is not its control. Import TextInput, ' +
            'or InputModule, into the component whose template holds it.'
    );
}
