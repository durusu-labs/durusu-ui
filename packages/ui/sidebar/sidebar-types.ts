/** Possible sides of the layout a sidebar sits on. */
export type SidebarPosition = 'start' | 'end';

/** Possible values of a sidebar's `data-state`. */
export type SidebarState = 'expanded' | 'collapsed';

/** Possible ways a sidebar collapses: to a rail of icons, out of the layout, or not at all. */
export type SidebarCollapsible = 'icon' | 'offcanvas' | 'none';

/** Possible looks of a sidebar: flush with the edge, a floating panel, or inset. */
export type SidebarVariant = 'sidebar' | 'floating' | 'inset';

/**
 * Values a boolean input accepts: a binding, or a static attribute's string.
 * @docs-private
 */
export type BooleanInput = boolean | string | null | undefined;
