import { NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import {
    afterRenderEffect,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    DOCUMENT,
    effect,
    ElementRef,
    forwardRef,
    inject,
    linkedSignal,
    signal,
    ViewEncapsulation
} from '@angular/core';
import { ModalContainer } from '@durusu/base/modal';
import { IconButton } from '@durusu/ui/button';
import { injectDialogLabels } from './dialog-config';
import { DialogFullscreen } from './dialog-types';
import { clamp, devicePixelOffset } from '@durusu/base/utils';
import { classMap } from '@durusu/ui/common';

/**
 * Settings the container reads beyond the modal engine's.
 * @docs-private
 */
export interface DialogSurfaceSettings {
    /** Whether the dialog fills the screen. */
    fullscreen?: DialogFullscreen;
    /** Media query where `fullscreen: 'auto'` fills the screen. */
    fullscreenMedia?: string;
    /** Whether the dialog moves when its header is dragged. */
    draggable?: boolean;
    /** Whether the dialog draws its own close button. */
    showCloseButton?: boolean;
    /** Whether the dialog can be dismissed, or a function that says so. */
    canDismiss?: unknown;
    /** Accessible name of the dialog's own close button. */
    closeLabel?: string;
    /** Whether the dialog opens maximized. */
    maximized?: boolean;
}

/** Position of a dragged dialog's pane, in viewport pixels. */
interface PanePosition {
    readonly left: number;
    readonly top: number;
}

/** Properties a drag writes on the pane, over the ones its placement writes. */
const DRAG_PROPERTIES = ['left', 'top', 'right', 'bottom', 'margin'] as const;

/** Elements in the header that keep a press for themselves, so that it does not drag. */
const NOT_A_HANDLE =
    'button, a[href], input, select, textarea, label, [contenteditable], [role="button"], [tabindex]';

/** Elements a press drags the dialog by: the header, or the title when there is none. */
const HANDLE = '.duc-dialog__header, .duc-dialog__title';

/**
 * Container that renders a dialog's content in the overlay.
 * @docs-private
 */
@Component({
    selector: 'durusu-dialog-container',
    imports: [NgComponentOutlet, NgTemplateOutlet, IconButton],
    template: `
        <div class="duc-dialog__surface" [class.duc-dialog__surface--closable]="_closeButton()">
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
                    class="duc-dialog__close"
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
    styleUrl: './dialog.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    providers: [{ provide: ModalContainer, useExisting: forwardRef(() => DialogContainer) }],
    host: {
        // Static, so the dialog is styled closed from its first frame.
        class: 'duc-dialog',
        '[class]': '_hostClasses()',
        '(pointerdown)': '_pointerDown($event)',
        '(dblclick)': '_doubleClick($event)'
    }
})
export class DialogContainer extends ModalContainer {
    /** The host's classes. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-dialog',
            modifiers: [
                // From `opening`, so the entrance has a transition to run.
                ['open', this.phase() === 'opening' || this.phase() === 'open'],
                ['leaving', this.phase() === 'closing'],
                ['fullscreen', this.fullscreen()],
                ['maximized', this.maximized() && !this.fullscreen()],
                ['draggable', this._canDrag()],
                ['dragging', this._dragging()],
                ['content-above', this._contentAbove()],
                ['content-below', this._contentBelow()]
            ]
        })
    );

    /** Name of the BEM block the content parts class themselves under. */
    readonly _block = 'duc-dialog';

    /** Key of the template context that holds the ref. */
    readonly _refKey = 'dialogRef';

    /** The words the dialog says, for its close button. */
    protected readonly _labels = injectDialogLabels();

    private readonly _element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _view = inject(DOCUMENT).defaultView;

    /**
     * Settings as the dialog service resolved them.
     * @docs-private
     */
    protected readonly _dialog = computed(() => this.settings() as DialogSurfaceSettings);

    /** Count of the changes of the full-screen media query, which `fullscreen` reads. */
    private readonly _mediaChanges = signal(0);

    /** Whether the dialog fills the screen, by its `fullscreen` setting and the screen's size. */
    readonly fullscreen = computed(() => {
        const { fullscreen, fullscreenMedia } = this._dialog();
        if (fullscreen !== 'auto') return !!fullscreen;
        this._mediaChanges();
        return !!fullscreenMedia && !!this._view?.matchMedia?.(fullscreenMedia).matches;
    });

    /** Whether the dialog fills the viewport by choice. A full-screen dialog already does. */
    readonly maximized = linkedSignal(() => !!this._dialog().maximized);

    /**
     * Number of `dialogMaximize` buttons in the dialog.
     * @docs-private
     */
    readonly _maximizers = signal(0);

    /** Where a drag left the pane, or `null` where its position put it. */
    private readonly _moved = signal<PanePosition | null>(null);

    /** Whether the dialog is being dragged. */
    protected readonly _dragging = signal(false);

    /** Whether some content is hidden above, under the title. */
    protected readonly _contentAbove = signal(false);

    /** Whether some of the content is hidden below, above the actions. */
    protected readonly _contentBelow = signal(false);

    /** Whether the dialog draws its close button: asked for, able to close, none in the header. */
    protected readonly _closeButton = computed(() => {
        const { showCloseButton, canDismiss } = this._dialog();
        return !!showCloseButton && canDismiss !== false && this._headerCloses() === 0;
    });

    /** Accessible name of the close button: the dialog's own, or the labels' `close`. */
    protected readonly _closeLabel = computed(
        () => this._dialog().closeLabel || this._labels.close
    );

    /** Whether the dialog fills the viewport, so that it neither drags nor keeps a drag's place. */
    private readonly _filling = computed(() => this.fullscreen() || this.maximized());

    /** Whether a press on the header drags the dialog now. */
    protected readonly _canDrag = computed(() => !!this._dialog().draggable && !this._filling());

    constructor() {
        super();
        effect(onCleanup => {
            const { fullscreen, fullscreenMedia } = this._dialog();
            if (fullscreen !== 'auto' || !fullscreenMedia) return;
            const query = this._view?.matchMedia?.(fullscreenMedia);
            if (!query?.addEventListener) return;
            const changed = () => this._mediaChanges.update(count => count + 1);
            query.addEventListener('change', changed);
            onCleanup(() => query.removeEventListener('change', changed));
        });

        // A dragged position goes on the pane, except while the dialog fills the viewport.
        effect(() => {
            const pane = this._pane();
            if (!pane) return;
            const moved = this._filling() ? null : this._moved();
            for (const property of DRAG_PROPERTIES) pane.style.removeProperty(property);
            if (!moved) return;
            const setImportant = (property: string, value: string) =>
                pane.style.setProperty(property, value, 'important');
            setImportant('left', `${moved.left}px`);
            setImportant('top', `${moved.top}px`);
            setImportant('right', 'auto');
            setImportant('bottom', 'auto');
            setImportant('margin', '0');
        });

        // Rules part scrolled content from the title and actions. Size changes affect them too.
        afterRenderEffect(onCleanup => {
            // Runs again once the content part registers its ID.
            this._contentId();
            // Flush content scrolls inside itself, if at all, so it draws no rules.
            const content = this._element.querySelector<HTMLElement>(
                '.duc-dialog__content:not(.duc-dialog__content--flush)'
            );
            if (!content) {
                this._contentAbove.set(false);
                this._contentBelow.set(false);
                return;
            }
            const measure = () => {
                const hiddenBelow = content.scrollHeight - content.clientHeight - content.scrollTop;
                // Half a pixel of slack, for the fractions a zoomed page scrolls by.
                this._contentAbove.set(content.scrollTop > 0.5);
                this._contentBelow.set(hiddenBelow > 0.5);
            };
            const ResizeObserverType = this._view?.ResizeObserver;
            const resizeObserver = ResizeObserverType ? new ResizeObserverType(measure) : null;
            const observeSizes = () => {
                resizeObserver?.disconnect();
                resizeObserver?.observe(content);
                for (const child of Array.from(content.children)) resizeObserver?.observe(child);
            };
            const Mutation = this._view?.MutationObserver;
            const mutation = Mutation
                ? new Mutation(() => {
                      observeSizes();
                      measure();
                  })
                : null;
            observeSizes();
            mutation?.observe(content, { childList: true });
            content.addEventListener('scroll', measure, { passive: true });
            measure();
            onCleanup(() => {
                content.removeEventListener('scroll', measure);
                resizeObserver?.disconnect();
                mutation?.disconnect();
            });
        });

        // Centring leaves the pane on a fraction of a pixel when the room around it is odd. Drawn
        // there while it zooms, the dialog would shift and sharpen once it rests.
        afterRenderEffect(onCleanup => {
            const pane = this._pane();
            if (!pane) return;
            // A drag and filling the viewport move the pane too.
            this._moved();
            this._filling();
            const snap = () => this._snapToPixels();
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

        // A smaller viewport keeps a moved dialog inside it.
        const resized = () => {
            const moved = this._moved();
            if (moved) this._moved.set(this._clamp(moved));
        };
        this._view?.addEventListener('resize', resized);
        inject(DestroyRef).onDestroy(() => this._view?.removeEventListener('resize', resized));
    }

    /** Keeps the dialog's role when it is not modal, as a non-modal dialog is still a dialog. */
    protected override _nonModalRole(): string {
        return this.settings().role;
    }

    /**
     * Pulses the surface, to show that the dialog refused to close.
     * @docs-private
     */
    override _refuse(): void {
        const element = this._element;
        const refused = 'duc-dialog--refused';
        element.classList.remove(refused);
        // A reflow between, so that a pulse already running starts again.
        void element.offsetWidth;
        element.classList.add(refused);
        const ended = (event: AnimationEvent) => {
            if (event.animationName !== 'duc-dialog-refuse') return;
            element.classList.remove(refused);
            element.removeEventListener('animationend', ended);
        };
        element.addEventListener('animationend', ended);
    }

    /**
     * Closes the dialog from its close button, asking `canDismiss` first.
     * @docs-private
     */
    protected _dismiss(): void {
        this._ref.dismiss();
    }

    /** Maximizes the dialog, or gives back the size and place it had. */
    toggleMaximized(): void {
        if (!this.fullscreen()) this.maximized.update(maximized => !maximized);
    }

    /** Moves the dialog back to where its position puts it, as before a drag. */
    resetPosition(): void {
        this._moved.set(null);
    }

    /**
     * Starts a drag on a press on the header or the title.
     * @docs-private
     */
    protected _pointerDown(event: PointerEvent): void {
        // A second finger does not start another drag.
        if (!this._canDrag() || event.button !== 0 || event.isPrimary === false) return;
        const target = event.target instanceof Element ? event.target : null;
        if (!this._isHandle(target)) return;
        const pane = this._pane();
        if (!pane) return;
        const start = pane.getBoundingClientRect();
        const startX = event.clientX;
        const startY = event.clientY;
        const element = this._element;
        // Text under the pointer is not selected as it moves.
        event.preventDefault();
        this._dragging.set(true);
        try {
            element.setPointerCapture(event.pointerId);
        } catch {
            // A synthetic pointer cannot be captured, and its moves still bubble to the element.
        }
        const move = (moved: PointerEvent) => {
            if (moved.pointerId !== event.pointerId) return;
            this._moved.set(
                this._clamp({
                    left: start.left + moved.clientX - startX,
                    top: start.top + moved.clientY - startY
                })
            );
        };
        const end = (ended: PointerEvent) => {
            if (ended.pointerId !== event.pointerId) return;
            this._dragging.set(false);
            element.removeEventListener('pointermove', move);
            element.removeEventListener('pointerup', end);
            element.removeEventListener('pointercancel', end);
        };
        element.addEventListener('pointermove', move);
        element.addEventListener('pointerup', end);
        element.addEventListener('pointercancel', end);
    }

    /**
     * Maximizes the dialog on a double-click on its header.
     * @docs-private
     */
    protected _doubleClick(event: MouseEvent): void {
        if (this._maximizers() === 0 || this.fullscreen()) return;
        const target = event.target instanceof Element ? event.target : null;
        if (this._isHandle(target)) this.toggleMaximized();
    }

    /** Whether a press on `target` drags the dialog: it is in the handle, and not a control. */
    private _isHandle(target: Element | null): boolean {
        const handle = target?.closest(HANDLE);
        if (!handle || !this._element.contains(handle)) return false;
        const own = target?.closest(NOT_A_HANDLE);
        return !own || !handle.contains(own);
    }

    /** Offsets the dialog in its pane by the fraction that puts it on whole device pixels. */
    private _snapToPixels(): void {
        const pane = this._pane();
        if (!pane) return;
        const { left, top } = pane.getBoundingClientRect();
        const ratio = this._view?.devicePixelRatio || 1;
        const style = this._element.style;
        for (const [property, position] of [
            ['left', left],
            ['top', top]
        ] as const) {
            const offset = devicePixelOffset(position, ratio);
            // A hundredth of a pixel is the noise of the measurement.
            if (Math.abs(offset) < 0.01) style.removeProperty(property);
            else style.setProperty(property, `${offset.toFixed(3)}px`);
        }
    }

    /** Gets the overlay pane, a `<div>`, that the dialog renders in. */
    private _pane(): HTMLElement | null {
        return this._element.parentElement as HTMLElement | null;
    }

    /** Gets a place for the pane that keeps all of it inside the viewport, where it fits. */
    private _clamp(position: PanePosition): PanePosition {
        const pane = this._pane();
        const view = this._view;
        if (!pane || !view) return position;
        const { width, height } = pane.getBoundingClientRect();
        const within = (value: number, room: number) =>
            Math.round(clamp(value, 0, Math.max(0, room)));
        // The viewport without its scrollbars, which a blocked page keeps.
        const root = view.document.documentElement;
        return {
            left: within(position.left, (root.clientWidth || view.innerWidth) - width),
            top: within(position.top, (root.clientHeight || view.innerHeight) - height)
        };
    }
}
