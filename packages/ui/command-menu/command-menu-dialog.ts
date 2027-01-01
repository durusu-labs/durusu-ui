import {
    ChangeDetectionStrategy,
    Component,
    contentChild,
    DestroyRef,
    DOCUMENT,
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
import { isCommandShortcut } from '@durusu/base/a11y';
import { normalizeClasses, valueOr } from '@durusu/base/utils';
import { DialogContext, DialogPosition, DialogRef, DialogService } from '@durusu/ui/dialog';
import { injectCommandMenuConfig } from './command-menu-config';

/** Where the dialog sits, as the stylesheet writes it: under the top of the viewport. */
const POSITION: DialogPosition = { top: 'var(--duc-command-menu-dialog-offset, 12vh)' };

/** Width of the dialog, as the stylesheet writes it. */
const WIDTH = 'var(--duc-command-menu-dialog-width, min(36rem, 100vw - 32px))';

/**
 * Component that declares a command menu in a dialog,
 * shown while `open` is true and opened by a keyboard shortcut.
 * Its template holds the `<durusu-command-menu>`.
 */
@Component({
    selector: 'durusu-command-menu-dialog',
    exportAs: 'durusuCommandMenuDialog',
    template: '',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    // Nothing of the element itself shows in the page.
    host: { class: 'duc-command-menu-dialog-host', hidden: '' }
})
export class CommandMenuDialog {
    private readonly _dialogs = inject(DialogService);
    private readonly _injector = inject(Injector);
    private readonly _config = injectCommandMenuConfig();

    /** Whether the dialog is open. Two-way: closing it sets this back to `false`. */
    readonly open = model(false);

    /**
     * The key that opens and closes the dialog when pressed with Ctrl or ⌘, or `null` for none.
     * Defaults to the config's, `'k'`.
     */
    readonly shortcut = input<string | null>(this._config.shortcut);

    /** Accessible name of the dialog. */
    readonly ariaLabel = input('Command menu', {
        transform: valueOr<string>('Command menu'),
        alias: 'aria-label'
    });

    /** Classes added to the overlay pane, as a theming scope. */
    readonly panelClass = input<string | readonly string[]>();

    /** Emits once the dialog has entered. Not emitted if it closed before entering. */
    readonly opened = output<void>();

    /** Emits once the dialog has closed. */
    readonly closed = output<void>();

    /** The dialog's content, which holds the command menu. */
    protected readonly _template =
        contentChild.required<TemplateRef<DialogContext<unknown, void>>>(TemplateRef);

    private readonly _ref = signal<DialogRef<void> | null>(null);

    /** Whether the element has been destroyed. */
    private _destroyed = false;

    constructor() {
        effect(() => {
            const open = this.open();
            untracked(() => (open ? this._show() : this._ref()?.close()));
        });

        const document = inject(DOCUMENT);
        const onKeydown = (event: KeyboardEvent): void => {
            const shortcut = this.shortcut();
            if (!shortcut || !isCommandShortcut(event, shortcut)) return;
            // The browser's own use of the keys, such as its address bar, gives way.
            event.preventDefault();
            // Held, the keys act once.
            if (!event.repeat) this.toggle();
        };
        document.addEventListener('keydown', onKeydown);

        inject(DestroyRef).onDestroy(() => {
            this._destroyed = true;
            document.removeEventListener('keydown', onKeydown);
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

    /** Closes the dialog. */
    close(): void {
        const ref = this._ref();
        if (ref) ref.close();
        else this.open.set(false);
    }

    /** Opens the dialog, or closes it if it is open, as the shortcut does. */
    toggle(): void {
        const state = this._ref()?.state();
        if (state === 'opening' || state === 'open') this.close();
        else this.show();
    }

    /** Opens the dialog through the service, unless it is open. One that is leaving is replaced. */
    private _show(): void {
        const state = this._ref()?.state();
        if (state === 'opening' || state === 'open') return;
        const ref = this._dialogs.open<void>(this._template(), {
            injector: this._injector,
            ariaLabel: this.ariaLabel(),
            position: POSITION,
            width: WIDTH,
            // Escape, a click outside or a command closes it.
            showCloseButton: false,
            // The search field, so that typing starts at once.
            autoFocus: 'first-tabbable',
            panelClass: ['duc-command-menu-pane', ...normalizeClasses(this.panelClass())]
        });
        this._ref.set(ref);
        void ref.opened.then(() => {
            if (!this._destroyed && this._ref() === ref) this.opened.emit();
        });
        void ref.closed.then(() => {
            if (this._destroyed) return;
            // One opened again during the exit keeps `open` true.
            if (this._ref() === ref) {
                this._ref.set(null);
                this.open.set(false);
            }
            this.closed.emit();
        });
    }
}
