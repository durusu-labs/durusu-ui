import { inject, Injector, Service, TemplateRef, Type } from '@angular/core';
import { mergeConfig } from '@durusu/base/config';
import { ModalService } from '@durusu/base/modal';
import { drawerPanel } from '@durusu/base/overlay';
import { cssTime, normalizeClasses } from '@durusu/base/utils';
import { DrawerConfig, DrawerOptions, resolveDrawerConfig } from './drawer-config';
import { DrawerContainer } from './drawer-container';
import { DrawerContext, DrawerRef } from './drawer-ref';

/** Margin of a floating drawer from the viewport's edges, as the stylesheet writes it. */
export const DRAWER_FLOATING_INSET = 'var(--duc-drawer-inset, 12px)';

/** Service that opens drawers at the viewport's edges, from a component or a template. */
@Service()
export class DrawerService {
    private readonly _injector = inject(Injector);
    private readonly _modals = inject(ModalService);

    /** The open drawers, which `closeAll()` closes. Dialogs are not among them. */
    private readonly _open = new Set<{ close(): void }>();

    /** Opens a drawer with a component or a template, and returns its ref. */
    open<Result = unknown, Data = unknown>(
        content: Type<unknown> | TemplateRef<DrawerContext<Data, Result>>,
        options: DrawerOptions<Data> = {}
    ): DrawerRef<Result> {
        const injector = options.injector ?? this._injector;
        const settings = mergeConfig<DrawerConfig & DrawerOptions<Data>>(
            resolveDrawerConfig(injector),
            options
        );
        const { position, modal, floating } = settings;
        const ref = this._modals.open<Result>(
            content,
            {
                name: 'duc-drawer',
                container: DrawerContainer,
                // The sliding element, whose transition ends each phase.
                animated: '.duc-drawer__surface',
                // The pane and backdrop keep the overlay's classes.
                // The drawer's element carries its own, and its stylesheet themes the backdrop.
                pane: drawerPanel(position, {
                    ...(floating ? { inset: DRAWER_FLOATING_INSET } : {}),
                    panelClass: normalizeClasses(settings.panelClass),
                    backdropClass: normalizeClasses(settings.backdropClass),
                    disposeOnNavigation: settings.closeOnNavigation,
                    properties: durationProperties(settings),
                    // A drawer that is not modal leaves the page in use: no scrim, no lock.
                    ...(modal ? {} : { modal: false, backdrop: 'none', scroll: 'none' })
                })
                // Reduced motion swaps the slide for a fade, which the stylesheet runs.
            },
            { ...settings, injector }
        );
        this._open.add(ref);
        void ref.closed.then(() => this._open.delete(ref));
        return ref;
    }

    /** Closes every open drawer. `ModalService.closeAll()` closes dialogs as well. */
    closeAll(): void {
        for (const ref of this._open) ref.close();
    }
}

/** Gets the duration tokens one drawer overrides, for its pane and its scrim. */
function durationProperties(
    settings: Pick<DrawerOptions, 'enterDuration' | 'exitDuration'>
): Record<string, string> {
    const properties: Record<string, string> = {};
    const enter = cssTime(settings.enterDuration);
    const exit = cssTime(settings.exitDuration);
    if (enter) properties['--duc-drawer-enter-duration'] = enter;
    if (exit) properties['--duc-drawer-exit-duration'] = exit;
    return properties;
}
