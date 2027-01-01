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
import { DialogCanDismiss, DialogContext, DialogPosition, DialogRef } from '@durusu/ui/dialog';
import { AlertDialogService } from './alert-dialog-service';

/**
 * Component that declares an alert dialog in a template, shown while `open` is true.
 * It stops the page to ask one question, and a click outside it does not dismiss it.
 */
@Component({
    selector: 'durusu-alert-dialog',
    exportAs: 'durusuAlertDialog',
    template: '',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    // Nothing of the element itself shows in the page.
    host: { class: 'duc-dialog-host', hidden: '' }
})
export class AlertDialog<Result = boolean, Data = unknown> {
    private readonly _alerts = inject(AlertDialogService);
    private readonly _injector = inject(Injector);

    /** Whether the alert dialog is open. Two-way: closing it sets this back to `false`. */
    readonly open = model(false);

    /** Data for the content: the template's `$implicit`, and `injectDialogData()`. */
    readonly data = input<Data>();

    /** Whether Escape may close the alert dialog, as Cancel does. Defaults to `true`. */
    readonly canDismiss = input<DialogCanDismiss>();

    /** Where the alert dialog sits. Defaults to the dialog config's. */
    readonly position = input<DialogPosition>();

    /** Width of the pane, as a CSS length. Defaults to the dialog's `message-width` token. */
    readonly width = input<string>();

    /** Whether focus goes back to where it was at open. Defaults to `true`. */
    readonly restoreFocus = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** Classes added to the overlay pane, as a theming scope. */
    readonly panelClass = input<string | readonly string[]>();

    /** Classes added to the backdrop. */
    readonly backdropClass = input<string | readonly string[]>();

    /** How long the dialog takes to enter, as a CSS time or milliseconds. Defaults to the theme's. */
    readonly enterDuration = input<string | number>();

    /** How long the dialog takes to exit, as a CSS time or milliseconds. Defaults to the theme's. */
    readonly exitDuration = input<string | number>();

    /** Accessible name of the alert dialog, in place of its title. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** Emits once the alert dialog has entered. Not emitted if it closed before entering. */
    readonly opened = output<void>();

    /**
     * Emits the answer once the alert dialog has closed: `true` from `alertDialogAction`,
     * `false` from `alertDialogCancel`, and `undefined` for Escape.
     */
    readonly closed = output<Result | undefined>();

    /** The alert dialog's content. */
    protected readonly _template =
        contentChild.required<TemplateRef<DialogContext<Data, Result>>>(TemplateRef);

    private readonly _ref = signal<DialogRef<Result> | null>(null);

    /** The open alert dialog's ref, or `null` while it is closed. */
    readonly ref = this._ref.asReadonly();

    /**
     * ID of the open alert dialog's element.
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

    /** Opens the alert dialog, as setting `open` to `true` does, or again while it leaves. */
    show(): void {
        untracked(() => {
            // `open` stays true through the exit, so setting it would change nothing.
            if (this.open()) this._show();
            else this.open.set(true);
        });
    }

    /** Closes the alert dialog with a result, as its buttons do. */
    close(result?: Result): void {
        const ref = this._ref();
        if (ref) ref.close(result);
        else this.open.set(false);
    }

    /** Opens the alert dialog, unless it is open. One that is leaving is replaced. */
    private _show(): void {
        const state = this._ref()?.state();
        if (state === 'opening' || state === 'open') return;
        const ref = this._alerts.open<Result, Data>(this._template(), {
            injector: this._injector,
            data: this.data(),
            canDismiss: this.canDismiss(),
            position: this.position(),
            width: this.width(),
            restoreFocus: this.restoreFocus(),
            panelClass: this.panelClass(),
            backdropClass: this.backdropClass(),
            enterDuration: this.enterDuration(),
            exitDuration: this.exitDuration(),
            ariaLabel: this.ariaLabel()
        });
        this._ref.set(ref);
        void ref.opened.then(() => {
            if (!this._destroyed && this._ref() === ref) this.opened.emit();
        });
        void ref.closed.then(result => {
            if (this._destroyed) return;
            // One opened again during the exit keeps `open` true.
            if (this._ref() === ref) {
                this._ref.set(null);
                this.open.set(false);
            }
            this.closed.emit(result);
        });
    }
}
