import { inject, Injector, Service, TemplateRef, Type } from '@angular/core';
import { mergeConfig } from '@durusu/base/config';
import { ModalService } from '@durusu/base/modal';
import { modalPanel, PanelPositioning } from '@durusu/base/overlay';
import { cssTime, normalizeClasses } from '@durusu/base/utils';
import { DialogConfig, DialogOptions, resolveDialogConfig } from './dialog-config';
import { DialogContainer } from './dialog-container';
import { DialogContext, DialogRef } from './dialog-ref';
import { DialogPosition } from './dialog-types';
import { DialogPromptOptions, MessageDialog } from './message-dialog';

/** Margin of a dialog from the viewport's edges, as the stylesheet writes it. */
export const DIALOG_VIEWPORT_MARGIN = 'var(--duc-dialog-viewport-margin, 32px)';

/** Width of `prompt()` and of alert dialogs, as the stylesheet writes it. */
export const DIALOG_MESSAGE_WIDTH =
    'var(--duc-dialog-message-width, min(24rem, 100vw - 2 * var(--duc-dialog-viewport-margin, 32px)))';

/** Service that opens modal dialogs, from a component or a template, and asks for text. */
@Service()
export class DialogService {
    private readonly _injector = inject(Injector);
    private readonly _modals = inject(ModalService);

    /** The open dialogs, which `closeAll()` closes. Drawers are not among them. */
    private readonly _open = new Set<{ close(): void }>();

    /** Opens a dialog with a component or a template, and returns its ref. */
    open<Result = unknown, Data = unknown>(
        content: Type<unknown> | TemplateRef<DialogContext<Data, Result>>,
        options: DialogOptions<Data> = {}
    ): DialogRef<Result> {
        const injector = options.injector ?? this._injector;
        const settings = mergeConfig<DialogConfig & DialogOptions<Data>>(
            resolveDialogConfig(injector),
            options
        );
        const ref = this._modals.open<Result>(
            content,
            {
                name: 'duc-dialog',
                container: DialogContainer,
                // The fading element, whose opacity transition ends each phase.
                animated: '.duc-dialog',
                pane: {
                    ...modalPanel({
                        panelClass: [
                            'duc-dialog-pane',
                            ...(settings.width === undefined
                                ? []
                                : ['duc-dialog-pane--fixed-width']),
                            ...normalizeClasses(settings.panelClass)
                        ],
                        // The scrim takes the dialog's colour and fades with it.
                        backdropClass: [
                            'duc-dialog-backdrop',
                            ...normalizeClasses(settings.backdropClass)
                        ],
                        ...definedSizes({
                            width: settings.width,
                            height: settings.height,
                            maxWidth: settings.maxWidth,
                            maxHeight: settings.maxHeight
                        }),
                        disposeOnNavigation: settings.closeOnNavigation,
                        properties: {
                            ...durationProperties(settings),
                            ...offsetProperties(settings.position)
                        },
                        // A dialog that is not modal leaves the page in use: no scrim, no lock.
                        ...(settings.modal
                            ? {}
                            : { modal: false, backdrop: 'none', scroll: 'none' })
                    }),
                    positioning: dialogPositioning(settings.position)
                }
                // Reduced motion keeps the fade, which the stylesheet leaves on its own.
            },
            { ...settings, injector }
        );
        this._open.add(ref);
        void ref.closed.then(() => this._open.delete(ref));
        return ref;
    }

    /** Asks for a line of text, and resolves with it, or `null` when cancelled. */
    async prompt(options: DialogPromptOptions): Promise<string | null> {
        // The prompt's own fields are its data, and the rest open the dialog.
        const result = await this.open<string | null, DialogPromptOptions>(MessageDialog, {
            width: DIALOG_MESSAGE_WIDTH,
            // A question is answered by its buttons.
            showCloseButton: false,
            ...options,
            role: 'dialog',
            data: options
        }).closed;
        return typeof result === 'string' ? result : null;
    }

    /** Closes every open dialog. `ModalService.closeAll()` closes drawers as well. */
    closeAll(): void {
        for (const ref of this._open) ref.close();
    }
}

/** Gets the panel positioning for a dialog's `position`. */
function dialogPositioning(position: DialogPosition): PanelPositioning {
    return typeof position === 'string'
        ? { global: position, margin: DIALOG_VIEWPORT_MARGIN }
        : { offsets: position };
}

/** Gets the block offset a dialog is placed at, which its height leaves room for. */
function offsetProperties(position: DialogPosition): Record<string, string> {
    if (typeof position === 'string') return {};
    const offset = position.top ?? position.bottom;
    // A bare zero has no unit to calculate with, and needs no room.
    return offset && offset !== '0' ? { '--_duc-dialog-offset': offset } : {};
}

/** Gets the duration tokens one dialog overrides, for its pane and its scrim. */
function durationProperties(
    settings: Pick<DialogOptions, 'enterDuration' | 'exitDuration'>
): Record<string, string> {
    const properties: Record<string, string> = {};
    const enter = cssTime(settings.enterDuration);
    const exit = cssTime(settings.exitDuration);
    if (enter) properties['--duc-dialog-enter-duration'] = enter;
    if (exit) properties['--duc-dialog-exit-duration'] = exit;
    return properties;
}

/** Returns the pane's sizes, without unset ones, which the overlay would treat as set. */
function definedSizes(
    sizes: Record<'width' | 'height' | 'maxWidth' | 'maxHeight', string | undefined>
): Partial<Record<'width' | 'height' | 'maxWidth' | 'maxHeight', string>> {
    const defined: Partial<Record<'width' | 'height' | 'maxWidth' | 'maxHeight', string>> = {};
    for (const [key, value] of Object.entries(sizes) as [
        keyof typeof sizes,
        string | undefined
    ][]) {
        if (value !== undefined) defined[key] = value;
    }
    return defined;
}
