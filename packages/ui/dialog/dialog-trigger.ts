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
import { Dialog } from './dialog';
import { DialogOptions } from './dialog-config';
import { DialogContext, DialogRef } from './dialog-ref';
import { DialogService } from './dialog-service';

/**
 * What a trigger reads of a `<durusu-dialog>`.
 * @docs-private
 */
export interface DialogTriggerTarget {
    /** Opens the dialog. */
    show(): void;
    /** ID of the open dialog's element. */
    readonly _openId: Signal<string | null>;
}

/** Whether a trigger's target is a `<durusu-dialog>`, rather than content to open. */
function isDialog(target: unknown): target is DialogTriggerTarget {
    return target instanceof Dialog;
}

/** Directive that opens a dialog on click: a `<durusu-dialog>`, a component or a template. */
@Directive({
    selector: '[dialogTriggerFor]',
    exportAs: 'dialogTrigger',
    host: {
        'aria-haspopup': 'dialog',
        '[attr.aria-expanded]': '_openId() !== null',
        '[attr.aria-controls]': '_openId()',
        '(click)': 'open()'
    }
})
export class DialogTrigger<Result = unknown> {
    private readonly _dialogs = inject(DialogService);
    private readonly _injector = inject(Injector);

    /** The dialog the trigger opens: a `<durusu-dialog>`, a component or a template. */
    readonly dialogTriggerFor = input.required<
        DialogTriggerTarget | Type<unknown> | TemplateRef<DialogContext<never, Result>>
    >();

    /** Options for a component or a template. A `<durusu-dialog>` takes its own inputs. */
    readonly dialogTriggerOptions = input({}, { transform: valueOr<DialogOptions>({}) });

    /** Emits once a component or template dialog has entered. */
    readonly dialogOpened = output<void>();

    /** Emits the result once a component or template dialog has closed. */
    readonly dialogClosed = output<Result | undefined>();

    /** The dialog the trigger opened through the service, while it is open. */
    private readonly _own = signal<DialogRef<Result> | null>(null);

    /** Whether the trigger has left the page, so that it emits nothing. */
    private _destroyed = false;

    /** ID of the open dialog's element, for `aria-controls`. */
    protected readonly _openId = computed(() => {
        const target = this.dialogTriggerFor();
        if (isDialog(target)) return target._openId();
        return this._own()?.id ?? null;
    });

    constructor() {
        // A dialog it opened outlives it, since it is the caller's to close.
        inject(DestroyRef).onDestroy(() => (this._destroyed = true));
    }

    /** Opens the dialog, as a click does. */
    open(): void {
        untracked(() => {
            const target = this.dialogTriggerFor();
            if (isDialog(target)) {
                target.show();
                return;
            }
            // One that is leaving is replaced.
            const state = this._own()?.state();
            if (state === 'opening' || state === 'open') return;
            const ref = this._dialogs.open<Result>(target, {
                injector: this._injector,
                ...this.dialogTriggerOptions()
            });
            this._own.set(ref);
            void ref.opened.then(() => {
                if (!this._destroyed) this.dialogOpened.emit();
            });
            void ref.closed.then(result => {
                if (this._own() === ref) this._own.set(null);
                if (!this._destroyed) this.dialogClosed.emit(result);
            });
        });
    }
}
