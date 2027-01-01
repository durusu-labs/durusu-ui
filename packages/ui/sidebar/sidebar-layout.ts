import {
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChildren,
    Signal,
    ViewEncapsulation
} from '@angular/core';
import { Sidebar } from './sidebar';

/** Page layout with one or more sidebars beside the content. */
@Component({
    selector: 'durusu-sidebar-layout',
    exportAs: 'durusuSidebarLayout',
    template: '<ng-content select="durusu-sidebar" /><ng-content />',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        class: 'duc-sidebar-layout',
        '[class.duc-sidebar-layout--inset]': '_inset()'
    }
})
export class SidebarLayout {
    /** Sidebars in the layout, in order. */
    readonly sidebars: Signal<readonly Sidebar[]> = contentChildren(Sidebar);

    /** First sidebar, which an unbound trigger in the layout toggles. */
    readonly _sidebar: Signal<Sidebar | undefined> = computed(() => this.sidebars()[0]);

    /** Whether a sidebar is inset, raising the page beside it. */
    protected readonly _inset = computed(() =>
        this.sidebars().some(sidebar => sidebar._variantInEffect() === 'inset')
    );
}
