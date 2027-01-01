/**
 * Warning for a trigger that isn't on a button.
 * @docs-private
 */
export function triggerNotButtonWarning(): string {
    return (
        '[durusu-collapsible] A [collapsibleTriggerFor] is not on a <button>, so the keyboard ' +
        "can't reach or press it, and assistive technology doesn't read it as a control. Put it " +
        'on a <button type="button">.'
    );
}

/**
 * Warning for a `[collapsibleIcon]` outside a trigger.
 * @docs-private
 */
export function iconOutsideTriggerWarning(): string {
    return (
        '[durusu-collapsible] A [collapsibleIcon] is not inside a [collapsibleTriggerFor], so ' +
        'nothing turns it. Put it in the trigger, or style the icon by its own state.'
    );
}
