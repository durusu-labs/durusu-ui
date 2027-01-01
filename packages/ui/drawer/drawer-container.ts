import { NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import {
    afterRenderEffect,
    ChangeDetectionStrategy,
    Component,
    computed,
    DOCUMENT,
    ElementRef,
    forwardRef,
    inject,
    isDevMode,
    ViewEncapsulation
} from '@angular/core';
import { MODAL_SETTINGS, ModalContainer, ModalSettings } from '@durusu/base/modal';
import { devicePixelOffset, devWarning } from '@durusu/base/utils';
import { IconButton } from '@durusu/ui/button';
import { classMap } from '@durusu/ui/common';
import { DrawerConfig, DrawerOptions, injectDrawerLabels } from './drawer-config';
import { offAxisLengthWarning } from './drawer-errors';

/** Settings a drawer opens with: the modal's, and the drawer's own. */
type DrawerSettings = ModalSettings &
    Partial<Pick<DrawerConfig, 'position' | 'floating' | 'showCloseButton'>> &
    Pick<DrawerOptions, 'width' | 'height' | 'closeLabel'>;

/**
 * Container that renders a drawer's content in the overlay.
 * @docs-private
 */
@Component({
    selector: 'durusu-drawer-container',
    imports: [NgComponentOutlet, NgTemplateOutlet, IconButton],
    template: `
        <div class="duc-drawer__surface" [class.duc-drawer__surface--closable]="_closeButton()">
            @if (_template(); as template) {
                <ng-container
                    [ngTemplateOutlet]="template"
                    [ngTemplateOutletContext]="_context()"
                    [ngTemplateOutletInjector]="_injector"
                />
            } @else if (_component(); as component) {
                <ng-container [ngComponentOutlet]="component" />
            }
            <!-- Last in the tab order, so that focus starts in the content. -->
            @if (_closeButton()) {
                <button
                    durusuIconButton
                    size="medium"
                    type="button"
                    class="duc-drawer__close"
                    [attr.aria-label]="_closeLabel()"
                    (click)="_dismiss()"
                >
                    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                        <path d="M6 6l12 12M18 6 6 18" />
                    </svg>
                </button>
            }
        </div>
    `,
    styleUrl: './drawer.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    providers: [{ provide: ModalContainer, useExisting: forwardRef(() => DrawerContainer) }],
    host: {
        // Static, so the drawer is styled closed from its first frame.
        class: 'duc-drawer',
        '[class]': '_hostClasses()'
    }
})
export class DrawerContainer extends ModalContainer {
    /** The host's classes. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-drawer',
            modifiers: [
                // From `opening`, so the entrance has a transition to run.
                ['open', this.phase() === 'opening' || this.phase() === 'open'],
                ['leaving', this.phase() === 'closing']
            ]
        })
    );

    /** Name of the BEM block the content parts class themselves under. */
    readonly _block = 'duc-drawer';

    /** Key of the template context that holds the ref. */
    readonly _refKey = 'drawerRef';

    /** The drawer's own settings, which ride along with the modal's. */
    private readonly _drawer = computed(() => this.settings() as DrawerSettings);

    private readonly _element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _view = inject(DOCUMENT).defaultView;

    constructor() {
        super();
        // Classed before the overlay's first style, so the surface starts off-screen.
        const settings = inject(MODAL_SETTINGS) as DrawerSettings;
        const host = this._element;
        const position = settings.position ?? 'end';
        host.classList.add(`duc-drawer--${position}`);
        if (settings.floating) host.classList.add('duc-drawer--floating');
        // Sized along the axis it slides on; across it, it spans the viewport.
        const isSide = position === 'start' || position === 'end';
        const [length, across] = isSide
            ? [settings.width, 'height' as const]
            : [settings.height, 'width' as const];
        if (length !== undefined) host.style.setProperty('--_duc-drawer-size', length);
        if (settings[across] !== undefined && isDevMode()) {
            devWarning(offAxisLengthWarning(across, position));
        }

        // A length such as `80dvh` or `50%` leaves the drawer's far edge on a fraction of a pixel,
        // and with it a bottom or an end drawer's place. Drawn there while it slides, the drawer
        // would shift and sharpen once it rests.
        afterRenderEffect(onCleanup => {
            const pane = this._pane();
            if (!pane) return;
            const snap = () => this._snapToPixels(isSide);
            const ResizeObserverType = this._view?.ResizeObserver;
            const observer = ResizeObserverType ? new ResizeObserverType(snap) : null;
            observer?.observe(pane);
            this._view?.addEventListener('resize', snap);
            snap();
            onCleanup(() => {
                observer?.disconnect();
                this._view?.removeEventListener('resize', snap);
            });
        });
    }

    /** Whether the drawer draws its close button: asked for, and no close in the header. */
    protected readonly _closeButton = computed(
        () => this._drawer().showCloseButton !== false && this._headerCloses() === 0
    );

    private readonly _labels = injectDrawerLabels();

    /** Accessible name of the close button. */
    protected readonly _closeLabel = computed(
        () => this._drawer().closeLabel || this._labels.close
    );

    /** Closes the drawer from its close button, asking `canDismiss` first. */
    protected _dismiss(): void {
        this._ref.dismiss();
    }

    /**
     * Offsets the drawer in its pane, along the axis it slides on, by the fraction that puts it on
     * whole device pixels. It moves towards its edge, so that no gap opens there.
     */
    private _snapToPixels(isSide: boolean): void {
        const pane = this._pane();
        const view = this._view;
        if (!pane || !view) return;
        const rect = pane.getBoundingClientRect();
        const root = view.document.documentElement;
        const [property, near, far, room] = isSide
            ? (['left', rect.left, rect.right, root.clientWidth || view.innerWidth] as const)
            : (['top', rect.top, rect.bottom, root.clientHeight || view.innerHeight] as const);
        // The edge it rests at is the nearer one of the viewport's.
        const towardsEdge = near <= room - far ? Math.floor : Math.ceil;
        const ratio = view.devicePixelRatio;
        // A hundredth of a pixel is the noise of the measurement.
        if (Math.abs(devicePixelOffset(near, ratio)) < 0.01) {
            this._element.style.removeProperty(property);
        } else {
            const offset = devicePixelOffset(near, ratio, towardsEdge);
            this._element.style.setProperty(property, `${offset.toFixed(3)}px`);
        }
    }

    /** Gets the overlay pane, a `<div>`, that the drawer renders in. */
    private _pane(): HTMLElement | null {
        return this._element.parentElement as HTMLElement | null;
    }
}
