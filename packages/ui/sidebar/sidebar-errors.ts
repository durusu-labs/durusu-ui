/**
 * Warning for a `sidebarTriggerFor` with no sidebar to toggle.
 * @docs-private
 */
export function missingSidebarWarning(): string {
    return (
        '[sidebarTriggerFor] No sidebar to toggle. Bind the sidebar, ' +
        '[sidebarTriggerFor]="nav" with #nav="durusuSidebar", or put the trigger inside the ' +
        'sidebar or its <durusu-sidebar-layout>.'
    );
}

/**
 * Warning for a submenu with no label.
 * @docs-private
 */
export function missingSubmenuLabelWarning(): string {
    return (
        '[durusu-sidebar-submenu] A submenu has no label, so its button has no name. Give it ' +
        'label="…".'
    );
}
