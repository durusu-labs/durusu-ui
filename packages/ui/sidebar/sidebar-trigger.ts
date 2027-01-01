import {
    computed,
    Directive,
    effect,
    ElementRef,
    inject,
    input,
    InputSignal,
    isDevMode,
    untracked
} from '@angular/core';
import { devWarning } from '@durusu/base/utils';
import { Sidebar } from './sidebar';
import { missingSidebarWarning } from './sidebar-errors';
import { SidebarLayout } from './sidebar-layout';

/** Button that collapses and expands a sidebar. */
@Directive({
    selector: '[sidebarTriggerFor]',
    exportAs: 'sidebarTrigger',
    host: {
        class: 'duc-sidebar-trigger',
        '[attr.aria-expanded]': '_expanded()',
        '[attr.aria-controls]': '_controls()',
        '[attr.data-state]': '_expanded() === false ? "collapsed" : "expanded"',
        '(click)': '_sidebar()?.toggle()'
    }
})
export class SidebarTrigger {
    private readonly _around = inject(Sidebar, { optional: true });
    private readonly _layout = inject(SidebarLayout, { optional: true });

    /** Sidebar to toggle. Empty, the sidebar or layout around the trigger. */
    readonly sidebar: InputSignal<Sidebar | '' | null | undefined> = input<
        Sidebar | '' | null | undefined
    >(undefined, { alias: 'sidebarTriggerFor' });

    /** Sidebar the trigger toggles. */
    protected readonly _sidebar = computed(
        () => this.sidebar() || this._around || this._layout?._sidebar() || null
    );

    /** Whether the sidebar is in full view. */
    protected readonly _expanded = computed(() => {
        const sidebar = this._sidebar();
        return sidebar ? sidebar.expanded() : null;
    });

    /** ID of the sidebar's navigation. */
    protected readonly _controls = computed(() => this._sidebar()?.navId ?? null);

    constructor() {
        const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
        effect(onCleanup => {
            const stop = this._sidebar()?._addTrigger(host);
            if (stop) onCleanup(stop);
        });
        if (isDevMode()) {
            let warned = false;
            effect(() => {
                const missing = !this._sidebar();
                untracked(() => {
                    // Once the layout's sidebar has had a render to appear.
                    if (missing && !warned && !this._layout) {
                        warned = true;
                        devWarning(missingSidebarWarning(), host);
                    }
                });
            });
        }
    }
}
