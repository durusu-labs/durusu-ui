import {
    booleanAttribute,
    Directive,
    inject,
    input,
    InputSignal,
    InputSignalWithTransform
} from '@angular/core';
import { injectSidebarLabels } from './sidebar-config';
import { DURUSU_SIDEBAR } from './sidebar-context';
import { BooleanInput } from './sidebar-types';

/** Header of a sidebar, above the navigation. */
@Directive({
    selector: '[sidebarHeader]',
    host: { class: 'duc-sidebar__header' }
})
export class SidebarHeader {}

/** Footer of a sidebar, below the navigation. */
@Directive({
    selector: '[sidebarFooter]',
    host: { class: 'duc-sidebar__footer' }
})
export class SidebarFooter {}

/** Icon of a sidebar item, which stays in view in the rail. */
@Directive({
    selector: '[sidebarItemIcon]',
    host: { class: 'duc-sidebar-item__icon', 'aria-hidden': 'true' }
})
export class SidebarItemIcon {}

/** Content at the end of a sidebar item, such as a count. A dot in the rail. */
@Directive({
    selector: '[sidebarItemMeta]',
    host: { class: 'duc-sidebar-item__meta' }
})
export class SidebarItemMeta {}

/** Text in a sidebar's header or footer that fades out in the rail. */
@Directive({
    selector: '[sidebarText]',
    host: { class: 'duc-sidebar__text' }
})
export class SidebarText {}

/** Row that holds a sidebar item and its actions. */
@Directive({
    selector: '[sidebarRow]',
    host: { class: 'duc-sidebar__row' }
})
export class SidebarRow {}

/** Icon button at the end of an item in a `sidebarRow`. */
@Directive({
    selector: 'button[sidebarItemAction]',
    host: {
        class: 'duc-sidebar-action duc-sidebar-item__action',
        type: 'button',
        '[class.duc-sidebar-action--on-hover]': 'showOnHover()'
    }
})
export class SidebarItemAction {
    /** Whether it shows only on hover or focus, where there is hover. */
    readonly showOnHover: InputSignalWithTransform<boolean, BooleanInput> = input<
        boolean,
        BooleanInput
    >(false, { transform: booleanAttribute });
}

/** Icon button at the end of a sidebar group's label. */
@Directive({
    selector: 'button[sidebarGroupAction]',
    host: { class: 'duc-sidebar-action duc-sidebar-group__action', type: 'button' }
})
export class SidebarGroupAction {}

/** Handle along a sidebar's inner edge that toggles it. Out of the tab order. */
@Directive({
    selector: 'button[sidebarRail]',
    host: {
        class: 'duc-sidebar__rail',
        type: 'button',
        tabindex: '-1',
        '[attr.aria-label]': 'ariaLabel() || _defaultLabel',
        '[attr.title]': 'ariaLabel() || _defaultLabel',
        '(click)': '_sidebar?.toggle()'
    }
})
export class SidebarRail {
    protected readonly _sidebar = inject(DURUSU_SIDEBAR, { optional: true });
    protected readonly _defaultLabel = injectSidebarLabels().rail;

    /** Accessible name of the handle. Defaults to the labels' `rail`. */
    readonly ariaLabel: InputSignal<string | undefined> = input<string | undefined>(undefined, {
        alias: 'aria-label'
    });
}
