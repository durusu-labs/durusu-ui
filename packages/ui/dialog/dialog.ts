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
import { DialogOptions } from './dialog-config';
import { DialogContext, DialogRef } from './dialog-ref';
import { DialogService } from './dialog-service';
import {
    DialogAutoFocus,
    DialogCanDismiss,
    DialogFullscreen,
    DialogPosition,
    DialogRole
} from './dialog-types';

/** Transforms the `fullscreen` input, which takes `'auto'` besides a boolean. */
function fullscreenAttribute(
    value: DialogFullscreen | string | null | undefined
): DialogFullscreen | undefined {
    return value === 'auto' ? 'auto' : optionalBooleanAttribute(value);
}

/** Component that declares a dialog in a template, shown while `open` is true. */
@Component({
    selector: 'durusu-dialog',
    exportAs: 'durusuDialog',
    template: '',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    // Nothing of the element itself shows in the page.
    host: { class: 'duc-dialog-host', hidden: '' }
})
export class Dialog<Result = unknown, Data = unknown> {
    private readonly _dialogs = inject(DialogService);
    private readonly _injector = inject(Injector);

    /** Whether the dialog is open. Two-way: closing it sets this back to `false`. */
    readonly open = model(false);

    /** Data for the content: the template's `$implicit`, and `injectDialogData()`. */
    readonly data = input<Data>();

    /** Whether the dialog fills the screen: `true`, `false` or `'auto'`. */
    readonly fullscreen = input<
        DialogFullscreen | undefined,
        DialogFullscreen | string | null | undefined
    >(undefined, {
        transform: fullscreenAttribute
    });

    /** Whether the dialog moves when its header is dragged. */
    readonly draggable = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        {
            transform: optionalBooleanAttribute
        }
    );

    /** Whether the dialog draws a close button. Defaults to the config's. */
    readonly showCloseButton = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        {
            transform: optionalBooleanAttribute
        }
    );

    /** Accessible name of the close button. Defaults to the labels' `close`. */
    readonly closeLabel = input<string>();

    /** Whether the dialog opens maximized. */
    readonly maximized = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        {
            transform: optionalBooleanAttribute
        }
    );

    /** Role of the dialog. Defaults to the config's. */
    readonly role = input<DialogRole>();

    /** Whether the dialog keeps the page out of reach, behind a scrim. Defaults to the config's. */
    readonly modal = input<boolean | undefined, boolean | string | null | undefined>(undefined, {
        transform: optionalBooleanAttribute
    });

    /** How long the dialog takes to enter, as a CSS time or milliseconds. Defaults to the theme's. */
    readonly enterDuration = input<string | number>();

    /** How long the dialog takes to exit, as a CSS time or milliseconds. Defaults to the theme's. */
    readonly exitDuration = input<string | number>();

    /** Where the dialog sits. Defaults to the config's. */
    readonly position = input<DialogPosition>();

    /** Where focus lands when the dialog opens. Defaults to the config's. */
    readonly autoFocus = input<DialogAutoFocus>();

    /** Whether focus goes back to where it was at open. Defaults to the config's. */
    readonly restoreFocus = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        {
            transform: optionalBooleanAttribute
        }
    );

    /** Whether Escape or a backdrop click may close the dialog. Defaults to `true`. */
    readonly canDismiss = input<DialogCanDismiss>();

    /** Whether a click on the scrim closes the dialog. Defaults to the config's. */
    readonly closeOnBackdropClick = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** Width of the pane, as a CSS length. Defaults to the content's. */
    readonly width = input<string>();

    /** Height of the pane, as a CSS length. */
    readonly height = input<string>();

    /** Largest width of the pane, as a CSS length. */
    readonly maxWidth = input<string>();

    /** Largest height of the pane, as a CSS length. */
    readonly maxHeight = input<string>();

    /** Classes added to the overlay pane, as a theming scope. */
    readonly panelClass = input<string | readonly string[]>();

    /** Classes added to the backdrop. */
    readonly backdropClass = input<string | readonly string[]>();

    /** Accessible name of the dialog, in place of its title. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** ID of the element that names the dialog. Defaults to its `dialogTitle`. */
    readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });

    /** ID of the element that describes the dialog. */
    readonly ariaDescribedby = input<string | undefined>(undefined, {
        alias: 'aria-describedby'
    });

    /** Emits once the dialog has entered. Not emitted if it closed before entering. */
    readonly opened = output<void>();

    /** Emits the result once the dialog has closed, `undefined` for Escape and the backdrop. */
    readonly closed = output<Result | undefined>();

    /** The dialog's content. */
    protected readonly _template =
        contentChild.required<TemplateRef<DialogContext<Data, Result>>>(TemplateRef);

    private readonly _ref = signal<DialogRef<Result> | null>(null);

    /** The open dialog's ref, or `null` while it is closed. */
    readonly ref = this._ref.asReadonly();

    /**
     * ID of the open dialog's element.
     * @docs-private
     */
    readonly _openId = computed(() => this._ref()?.id ?? null);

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

    /** Opens the dialog, as setting `open` to `true` does, or again while it leaves. */
    show(): void {
        untracked(() => {
            // `open` stays true through the exit, so setting it would change nothing.
            if (this.open()) this._show();
            else this.open.set(true);
        });
    }

    /** Closes the dialog with a result, as a `dialogClose` button does. */
    close(result?: Result): void {
        const ref = this._ref();
        if (ref) ref.close(result);
        else this.open.set(false);
    }

    /** Opens the dialog through the service, unless it is open. One that is leaving is replaced. */
    private _show(): void {
        const state = this._ref()?.state();
        if (state === 'opening' || state === 'open') return;
        const ref = this._dialogs.open<Result, Data>(this._template(), this._options());
        this._ref.set(ref);
        void ref.opened.then(() => {
            if (!this._destroyed && this._ref() === ref) this.opened.emit();
        });
        void ref.closed.then(result => {
            if (this._destroyed) return;
            // A dialog opened again during the exit keeps `open` true.
            if (this._ref() === ref) {
                this._ref.set(null);
                this.open.set(false);
            }
            this.closed.emit(result);
        });
    }

    /** Gets the options the dialog opens with, from its inputs. */
    private _options(): DialogOptions<Data> {
        return {
            injector: this._injector,
            data: this.data(),
            fullscreen: this.fullscreen(),
            draggable: this.draggable(),
            maximized: this.maximized(),
            showCloseButton: this.showCloseButton(),
            closeLabel: this.closeLabel(),
            role: this.role(),
            modal: this.modal(),
            enterDuration: this.enterDuration(),
            exitDuration: this.exitDuration(),
            position: this.position(),
            autoFocus: this.autoFocus(),
            restoreFocus: this.restoreFocus(),
            canDismiss: this.canDismiss(),
            closeOnBackdropClick: this.closeOnBackdropClick(),
            width: this.width(),
            height: this.height(),
            maxWidth: this.maxWidth(),
            maxHeight: this.maxHeight(),
            panelClass: this.panelClass(),
            backdropClass: this.backdropClass(),
            ariaLabel: this.ariaLabel(),
            ariaLabelledby: this.ariaLabelledby(),
            ariaDescribedby: this.ariaDescribedby()
        };
    }
}
