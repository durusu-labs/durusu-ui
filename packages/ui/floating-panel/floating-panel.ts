import {
    booleanAttribute,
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
import { ModalContext, ModalRef, ModalService } from '@durusu/base/modal';
import { modalPanel } from '@durusu/base/overlay';
import { normalizeClasses, optionalBooleanAttribute, valueOr } from '@durusu/base/utils';
import { injectFloatingPanelConfig } from './floating-panel-config';
import { FloatingPanelContainer } from './floating-panel-container';
import {
    DURUSU_FLOATING_PANEL_HOST,
    FloatingPanelHost,
    FloatingPanelPosition,
    FloatingPanelSize,
    FloatingPanelStage
} from './floating-panel-types';

/** Context of a floating panel's template: its data, and the open panel as `floatingPanelRef`. */
export type FloatingPanelContext<Data = unknown> = ModalContext<Data, void, 'floatingPanelRef'>;

/**
 * Component that declares a floating panel in a template, shown while `open` is true:
 * a small window over the page, moved by its title bar, resized from its edges and corners,
 * and minimized or maximized from its title bar. The page under it stays in use.
 */
@Component({
    selector: 'durusu-floating-panel',
    exportAs: 'durusuFloatingPanel',
    template: '',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    // Nothing of the element itself shows in the page.
    host: { class: 'duc-floating-panel-host', hidden: '' }
})
export class FloatingPanel<Data = unknown> implements FloatingPanelHost {
    private readonly _modals = inject(ModalService);
    private readonly _injector = inject(Injector);
    private readonly _config = injectFloatingPanelConfig();

    /** Whether the panel is open. Two-way: closing it sets this back to `false`. */
    readonly open = model(false);

    /** Text of the title bar, which names the panel. */
    readonly label = input.required<string>();

    /** Data for the content, as the template's `$implicit`. */
    readonly data = input<Data>();

    /**
     * Where the panel's top left corner is, in pixels from the viewport's.
     * Two-way: a drag sets it. Left unset, the panel opens in the middle of the viewport.
     */
    readonly position = model<FloatingPanelPosition | undefined>(undefined);

    /** The panel's size, in pixels. Two-way: a resize sets it. Defaults to the config's. */
    readonly size = model<FloatingPanelSize>(this._config.size);

    /** The panel's stage: `'default'`, `'minimized'` or `'maximized'`. Two-way. */
    readonly stage = model<FloatingPanelStage>('default');

    /** Smallest size the panel is resized to. Defaults to the config's. */
    readonly minSize = input(this._config.minSize, {
        transform: valueOr<FloatingPanelSize>(this._config.minSize)
    });

    /** Largest size the panel is resized to. Defaults to the viewport's. */
    readonly maxSize = input<FloatingPanelSize>();

    /** Whether the panel moves by its title bar. Defaults to the config's. */
    readonly draggable = input(this._config.draggable, { transform: booleanAttribute });

    /** Whether the panel is resized from its edges and corners. Defaults to the config's. */
    readonly resizable = input(this._config.resizable, { transform: booleanAttribute });

    /** Whether the title bar has a minimize button. Defaults to `true`. */
    readonly minimizable = input(true, { transform: booleanAttribute });

    /** Whether the title bar has a maximize button. Defaults to `true`. */
    readonly maximizable = input(true, { transform: booleanAttribute });

    /** Whether Escape, pressed inside the panel, closes it. Defaults to the config's. */
    readonly closeOnEscape = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** Whether focus goes back to where it was at open. Defaults to the config's. */
    readonly restoreFocus = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** Classes added to the overlay pane, as a theming scope. */
    readonly panelClass = input<string | readonly string[]>();

    /** Emits once the panel has entered. Not emitted if it closed before entering. */
    readonly opened = output<void>();

    /** Emits once the panel has closed. */
    readonly closed = output<void>();

    /** The panel's content. */
    protected readonly _template =
        contentChild.required<TemplateRef<FloatingPanelContext<Data>>>(TemplateRef);

    private readonly _ref = signal<ModalRef<void> | null>(null);

    /** The open panel's ref, or `null` while it is closed. */
    readonly ref = this._ref.asReadonly();

    /**
     * ID of the open panel's element.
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

    /** Opens the panel, as setting `open` to `true` does, or again while it leaves. */
    show(): void {
        untracked(() => {
            // `open` stays true through the exit, so setting it would change nothing.
            if (this.open()) this._show();
            else this.open.set(true);
        });
    }

    /** Closes the panel, as its close button does. */
    close(): void {
        const ref = this._ref();
        if (ref) ref.close();
        else this.open.set(false);
    }

    /** Opens the panel, or closes it if it is open. */
    toggle(): void {
        if (this.open()) this.close();
        else this.show();
    }

    /** Opens the panel on the modal engine, unless it is open. One that is leaving is replaced. */
    private _show(): void {
        const state = this._ref()?.state();
        if (state === 'opening' || state === 'open') return;
        const ref = this._modals.open<void>(
            this._template(),
            {
                name: 'duc-floating-panel',
                container: FloatingPanelContainer,
                // The fading element, whose opacity transition ends each phase.
                animated: '.duc-floating-panel',
                pane: {
                    ...modalPanel({
                        panelClass: [
                            'duc-floating-panel-pane',
                            ...normalizeClasses(this.panelClass() ?? this._config.panelClass)
                        ],
                        // The page stays in use beside it: no scrim, no lock.
                        modal: false,
                        backdrop: 'none',
                        scroll: 'none'
                    }),
                    // Until the panel's own box is written on the pane.
                    positioning: { global: 'center', margin: '0px' }
                }
            },
            {
                role: 'dialog',
                modal: false,
                // The panel itself, so that the arrow keys move it and no field opens a keyboard.
                autoFocus: 'dialog',
                restoreFocus: this.restoreFocus() ?? this._config.restoreFocus,
                canDismiss: this.closeOnEscape() ?? this._config.closeOnEscape,
                data: this.data(),
                injector: Injector.create({
                    parent: this._injector,
                    providers: [
                        {
                            provide: DURUSU_FLOATING_PANEL_HOST,
                            useValue: this satisfies FloatingPanelHost
                        }
                    ]
                })
            }
        );
        this._ref.set(ref);
        void ref.opened.then(() => {
            if (!this._destroyed && this._ref() === ref) this.opened.emit();
        });
        void ref.closed.then(() => {
            if (this._destroyed) return;
            // A panel opened again during the exit keeps `open` true.
            if (this._ref() === ref) {
                this._ref.set(null);
                this.open.set(false);
            }
            this.closed.emit();
        });
    }
}
