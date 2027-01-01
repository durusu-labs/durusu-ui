import {
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    DestroyRef,
    effect,
    inject,
    Injector,
    input,
    model,
    output,
    signal,
    TemplateRef,
    untracked,
    ViewEncapsulation
} from '@angular/core';
import { optionalBooleanAttribute } from '@durusu/base/utils';
import { DrawerOptions, resolveDrawerConfig } from './drawer-config';
import { DrawerContext, DrawerRef } from './drawer-ref';
import { DrawerService } from './drawer-service';
import { DrawerAutoFocus, DrawerCanDismiss, DrawerPosition, DrawerRole } from './drawer-types';

/** Component that declares a drawer in a template, shown while `open` is true. */
@Component({
    selector: 'durusu-drawer',
    exportAs: 'durusuDrawer',
    template: '',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    // Nothing of the element itself shows in the page.
    host: { hidden: '' }
})
export class Drawer<Result = unknown, Data = unknown> {
    private readonly _drawers = inject(DrawerService);
    private readonly _injector = inject(Injector);

    /** Whether the drawer is open. Two-way: closing it sets this back to `false`. */
    readonly open = model(false);

    /** Data for the content: the template's `$implicit`, and `injectDrawerData()`. */
    readonly data = input<Data>();

    /** Edge of the viewport the drawer slides in from. Defaults to the config's. */
    readonly position = input<DrawerPosition>();

    /** Whether the drawer is modal. Defaults to the config's. */
    readonly modal = input<boolean | undefined, boolean | string | null | undefined>(undefined, {
        transform: optionalBooleanAttribute
    });

    /** Whether the drawer floats off the viewport's edges. Defaults to the config's. */
    readonly floating = input<boolean | undefined, boolean | string | null | undefined>(undefined, {
        transform: optionalBooleanAttribute
    });

    /** Whether the drawer draws a close button in its header. Defaults to the config's. */
    readonly showCloseButton = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        {
            transform: optionalBooleanAttribute
        }
    );

    /** Accessible name of the close button. Defaults to the config's. */
    readonly closeLabel = input<string>();

    /** Width of a `start` or `end` drawer, as a CSS length. Defaults to the `width` token. */
    readonly width = input<string>();

    /** Height of a `top` or `bottom` drawer, as a CSS length. Defaults to its content's. */
    readonly height = input<string>();

    /** How long the drawer takes to enter: a CSS time, or milliseconds. Defaults to the theme's. */
    readonly enterDuration = input<string | number>();

    /** How long the drawer takes to exit: a CSS time, or milliseconds. Defaults to the theme's. */
    readonly exitDuration = input<string | number>();

    /** Role of a modal drawer. Defaults to the config's. */
    readonly role = input<DrawerRole>();

    /** Where focus lands when the drawer opens. Defaults to the config's. */
    readonly autoFocus = input<DrawerAutoFocus>();

    /** Whether focus goes back to where it was at open. Defaults to the config's. */
    readonly restoreFocus = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        {
            transform: optionalBooleanAttribute
        }
    );

    /** Whether Escape or a scrim click may close the drawer. Defaults to `true`. */
    readonly canDismiss = input<DrawerCanDismiss>();

    /** Classes added to the overlay pane, as a theming scope. */
    readonly panelClass = input<string | readonly string[]>();

    /** Classes added to the scrim. */
    readonly backdropClass = input<string | readonly string[]>();

    /** Accessible name of the drawer, in place of its title. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** ID of the element that names the drawer. Defaults to its `drawerTitle`. */
    readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });

    /** ID of the element that describes the drawer. */
    readonly ariaDescribedby = input<string | undefined>(undefined, {
        alias: 'aria-describedby'
    });

    /** Emits once the drawer has entered. Not emitted if it closed before entering. */
    readonly opened = output<void>();

    /** Emits the result once the drawer has closed, `undefined` for Escape and the scrim. */
    readonly closed = output<Result | undefined>();

    /** The drawer's content. */
    protected readonly _template =
        contentChild.required<TemplateRef<DrawerContext<Data, Result>>>(TemplateRef);

    private readonly _ref = signal<DrawerRef<Result> | null>(null);

    /** The open drawer's ref, or `null` while it is closed. */
    readonly ref = this._ref.asReadonly();

    /**
     * ID of the open drawer's element.
     * @docs-private
     */
    readonly _openId = computed(() => this._ref()?.id ?? null);

    /**
     * Whether the drawer is open and not leaving.
     * @docs-private
     */
    readonly _showing = computed(() => isShowing(this._ref()));

    /**
     * Whether the drawer opens modal.
     * @docs-private
     */
    readonly _modal = computed(() => this.modal() ?? resolveDrawerConfig(this._injector).modal);

    /** Whether the element has been destroyed. */
    private _destroyed = false;

    constructor() {
        effect(() => {
            const open = this.open();
            untracked(() => (open ? this._show() : this._ref()?.close()));
        });
        inject(DestroyRef).onDestroy(() => {
            this._destroyed = true;
            this._ref()?.close();
        });
    }

    /** Opens the drawer, as setting `open` to `true` does, or again while it leaves. */
    show(): void {
        untracked(() => {
            // `open` stays true through the exit, so setting it would change nothing.
            if (this.open()) this._show();
            else this.open.set(true);
        });
    }

    /** Closes the drawer with a result, as a `drawerClose` button does. */
    close(result?: Result): void {
        const ref = this._ref();
        if (ref) ref.close(result);
        else this.open.set(false);
    }

    /** Opens the drawer, or closes it when it is open. */
    toggle(): void {
        if (this._showing()) this.close();
        else this.show();
    }

    /** Opens the drawer through the service, unless it is open. One that is leaving is replaced. */
    private _show(): void {
        if (isShowing(this._ref())) return;
        const ref = this._drawers.open<Result, Data>(this._template(), this._options());
        this._ref.set(ref);
        void ref.opened.then(() => {
            if (!this._destroyed && this._ref() === ref) this.opened.emit();
        });
        void ref.closed.then(result => {
            if (this._destroyed) return;
            // A drawer opened again during the exit keeps `open` true.
            if (this._ref() === ref) {
                this._ref.set(null);
                this.open.set(false);
            }
            this.closed.emit(result);
        });
    }

    /** Gets the options the drawer opens with, from its inputs. */
    private _options(): DrawerOptions<Data> {
        return {
            injector: this._injector,
            data: this.data(),
            position: this.position(),
            modal: this.modal(),
            floating: this.floating(),
            showCloseButton: this.showCloseButton(),
            closeLabel: this.closeLabel(),
            width: this.width(),
            height: this.height(),
            enterDuration: this.enterDuration(),
            exitDuration: this.exitDuration(),
            role: this.role(),
            autoFocus: this.autoFocus(),
            restoreFocus: this.restoreFocus(),
            canDismiss: this.canDismiss(),
            panelClass: this.panelClass(),
            backdropClass: this.backdropClass(),
            ariaLabel: this.ariaLabel(),
            ariaLabelledby: this.ariaLabelledby(),
            ariaDescribedby: this.ariaDescribedby()
        };
    }
}

/** Whether a drawer is open and not leaving. */
function isShowing(ref: Pick<DrawerRef, 'state'> | null): boolean {
    const state = ref?.state();
    return state === 'opening' || state === 'open';
}
