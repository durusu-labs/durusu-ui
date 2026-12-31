/**
 * Warning for a switch with no accessible name.
 * @docs-private
 */
export function unnamedSwitchWarning(): string {
    return (
        '[durusu-switch] A switch needs a name: project a label that names the setting, ' +
        'such as "Notifications", or set aria-label or aria-labelledby. Bind them as ' +
        '[aria-label], not [attr.aria-label], which the switch would overwrite.'
    );
}

/**
 * Warning for an icon whose state is neither `checked` nor `unchecked`.
 * @docs-private
 */
export function invalidSwitchIconStateWarning(selector: string, state: unknown): string {
    const allowed =
        selector === 'switchThumbIcon'
            ? '"checked", "unchecked", or empty for both'
            : '"checked" or "unchecked"';
    return (
        `[${selector}] ${JSON.stringify(state) ?? typeof state} is not a state, so the icon ` +
        `never shows. Give it ${allowed}: <svg ${selector}="checked">.`
    );
}
