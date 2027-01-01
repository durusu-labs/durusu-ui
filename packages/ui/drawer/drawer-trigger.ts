import {
    computed,
    DestroyRef,
    Directive,
    inject,
    Injector,
    input,
    output,
    Signal,
    signal,
    TemplateRef,
    Type,
    untracked
} from '@angular/core';
import { valueOr } from '@durusu/base/utils';
import { Drawer } from './drawer';
import { DrawerOptions, resolveDrawerConfig } from './drawer-config';
import { DrawerContext, DrawerRef } from './drawer-ref';
import { DrawerService } from './drawer-service';

/**
 * What a trigger reads of a `<durusu-drawer>`.
 * @docs-private
 */
export interface DrawerTriggerTarget {
    /** Opens the drawer. */
    show(): void;
    /** Closes the drawer. */
    close(): void;
    /** ID of the open drawer's element. */
    readonly _openId: Signal<string | null>;
    /** Whether the drawer is open and not leaving. */
    readonly _showing: Signal<boolean>;
    /** Whether the drawer opens modal. */
    readonly _modal: Signal<boolean>;
}

/** Whether a trigger's target is a `<durusu-drawer>`, rather than content to open. */
function isDrawer(target: unknown): target is DrawerTriggerTarget {
    return target instanceof Drawer;
}

/** Directive that toggles a drawer on click: a `<durusu-drawer>`, a component or a template. */
@Directive({
    selector: '[drawerTriggerFor]',
    exportAs: 'drawerTrigger',
    host: {
        '[attr.aria-haspopup]': '_opensModal() ? "dialog" : null',
        '[attr.aria-expanded]': '_expanded()',
        '[attr.aria-controls]': '_controls()',
        '(click)': 'toggle()'
    }
})
export class DrawerTrigger<Result = unknown> {
    private readonly _injector = inject(Injector);
    private readonly _drawers = inject(DrawerService);

    /** The drawer the trigger opens: a `<durusu-drawer>`, a component or a template. */
    readonly drawerTriggerFor = input.required<
        DrawerTriggerTarget | Type<unknown> | TemplateRef<DrawerContext<never, Result>>
    >();

    /** Options for a component or a template. Defaults the parent to the trigger's injector. */
    readonly drawerTriggerOptions = input({}, { transform: valueOr<DrawerOptions>({}) });

    /** Emits once a component or template drawer has entered. */
    readonly drawerOpened = output<void>();

    /** Emits the result once a component or template drawer has closed. */
    readonly drawerClosed = output<Result | undefined>();

    /** The drawer the trigger opened through the service, while it is open. */
    private readonly _own = signal<DrawerRef<Result> | null>(null);

    /** Whether the trigger has left the page, so that it emits nothing. */
    private _destroyed = false;

    /** Whether the drawer opens modal, which a trigger announces as opening a dialog. */
    protected readonly _opensModal = computed(() => {
        const target = this.drawerTriggerFor();
        if (isDrawer(target)) return target._modal();
        return this.drawerTriggerOptions().modal ?? resolveDrawerConfig(this._injector).modal;
    });

    /** Whether the drawer shows. */
    protected readonly _expanded = computed(() => {
        const target = this.drawerTriggerFor();
        if (isDrawer(target)) return target._showing();
        const state = this._own()?.state();
        return state === 'opening' || state === 'open';
    });

    /** ID of what shows, for `aria-controls`. */
    protected readonly _controls = computed(() => {
        const target = this.drawerTriggerFor();
        if (isDrawer(target)) return target._openId();
        return this._own()?.id ?? null;
    });

    constructor() {
        // Its drawer's content resolves through this trigger's injector, so it closes with it.
        inject(DestroyRef).onDestroy(() => {
            this._destroyed = true;
            this._own()?.close();
        });
    }

    /** Opens the drawer, or closes it when it is open, as a click does. */
    toggle(): void {
        if (this._expanded()) this.close();
        else this.open();
    }

    /** Opens the drawer, unless it is open. */
    open(): void {
        untracked(() => {
            const target = this.drawerTriggerFor();
            if (isDrawer(target)) {
                target.show();
                return;
            }
            // One that is leaving is replaced.
            if (this._expanded()) return;
            const ref = this._drawers.open<Result>(target, {
                injector: this._injector,
                ...this.drawerTriggerOptions()
            });
            this._own.set(ref);
            void ref.opened.then(() => {
                if (!this._destroyed) this.drawerOpened.emit();
            });
            void ref.closed.then(result => {
                if (this._own() === ref) this._own.set(null);
                if (!this._destroyed) this.drawerClosed.emit(result);
            });
        });
    }

    /** Closes the drawer, with no result. */
    close(): void {
        const target = this.drawerTriggerFor();
        if (isDrawer(target)) {
            target.close();
        } else {
            this._own()?.close();
        }
    }
}
