/**
 * Warning for a selected step that can't be open.
 * @docs-private
 */
export function unavailableStepWarning(index: number, reason: string, next: number): string {
    return (
        `[durusu-stepper] selectedIndex ${String(index)} is ${reason}: opening step ` +
        `${String(next)}. Indexes count from 0.`
    );
}

/**
 * Warning for a stepper with fewer than three or more than six steps.
 * @docs-private
 */
export function stepCountWarning(count: number): string {
    return (
        `[durusu-stepper] A stepper has ${String(count)} step${count === 1 ? '' : 's'}. Use ` +
        'three to six; for fewer, one form with sections, and for more, group the steps.'
    );
}
