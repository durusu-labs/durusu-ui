import { NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import {
    afterNextRender,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    DOCUMENT,
    effect,
    ElementRef,
    forwardRef,
    inject,
    signal,
    untracked,
    ViewEncapsulation
} from '@angular/core';
import { ModalContainer } from '@durusu/base/modal';
import { TopLayer } from '@durusu/base/overlay';
import { IconButton } from '@durusu/ui/button';
import { classMap } from '@durusu/ui/common';
import { injectFloatingPanelLabels } from './floating-panel-config';
import {
    centred,
    fitPosition,
    fitSize,
    PanelBounds,
    PanelBox,
    resizeBox
} from './floating-panel-geometry';
import {
    DURUSU_FLOATING_PANEL_HOST,
    FloatingPanelEdge,
    FloatingPanelPosition,
    FloatingPanelSize,
    FloatingPanelStage
} from './floating-panel-types';

/** Properties the panel's box writes on the pane, over the ones the overlay's placement writes. */
const BOX_PROPERTIES = ['left', 'top', 'right', 'bottom', 'margin', 'width', 'height'] as const;

/** Elements in the title bar that keep a press for themselves, so that it does not drag. */
const NOT_A_HANDLE = 'button, a[href], input, select, textarea, [role="button"], [tabindex]';

/** Distance an arrow key moves or resizes the panel, in pixels, and with Shift held. */
const KEY_STEP = 10;
const KEY_LARGE_STEP = 50;

/** The direction each arrow key moves in, across and down. */
const ARROWS: Readonly<Record<string, readonly [x: number, y: number]>> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1]
};

/** The open panes, in the order they stack, so that a press raises only one that is covered. */
const stack: HTMLElement[] = [];

/**
 * Container that renders a floating panel in the overlay: its title bar, its content and its
 * resize handles.
 * @docs-private
 */
@Component({
    selector: 'durusu-floating-panel-container',
    imports: [NgComponentOutlet, NgTemplateOutlet, IconButton],
    templateUrl: './floating-panel-container.html',
    styleUrl: './floating-panel.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    providers: [{ provide: ModalContainer, useExisting: forwardRef(() => FloatingPanelContainer) }],
    host: {
        // Static, so the panel is styled closed from its first frame.
        class: 'duc-floating-panel',
        '[class]': '_hostClasses()',
        '[attr.data-stage]': '_stage()',
        '(pointerdown.capture)': '_raise()',
        '(focusin)': '_raise()',
        '(keydown)': '_keydown($event)'
    }
})
export class FloatingPanelContainer extends ModalContainer {
    /** The host's classes. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-floating-panel',
            modifiers: [
                // From `opening`, so the entrance has a transition to run.
                ['open', this.phase() === 'opening' || this.phase() === 'open'],
                ['leaving', this.phase() === 'closing'],
                ['minimized', this._stage() === 'minimized'],
                ['maximized', this._stage() === 'maximized'],
                ['draggable', this._canDrag()],
                ['moving', this._moving()]
            ]
        })
    );

    /** Name of the BEM block the content parts class themselves under. */
    readonly _block = 'duc-floating-panel';

    /** Key of the template context that holds the ref. */
    readonly _refKey = 'floatingPanelRef';

    /** The words the title bar's buttons say. */
    protected readonly _labels = injectFloatingPanelLabels();

    /** The `<durusu-floating-panel>` that declared the panel, with its inputs and its state. */
    protected readonly _panel = inject(DURUSU_FLOATING_PANEL_HOST);

    /** The edges and corners the panel is resized from. */
    protected readonly _edges: readonly FloatingPanelEdge[] = [
        'n',
        'e',
        's',
        'w',
        'ne',
        'se',
        'sw',
        'nw'
    ];

    private readonly _element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _document = inject(DOCUMENT);
    private readonly _view = this._document.defaultView;
    private readonly _topLayer = inject(TopLayer);

    /** The panel's stage. */
    protected readonly _stage = computed<FloatingPanelStage>(() => this._panel.stage());

    /** Whether the panel is being moved or resized by the pointer. */
    protected readonly _moving = signal(false);

    /** Count of the viewport's resizes, which the panel's box reads. */
    private readonly _viewportChanges = signal(0);

    /** Whether a press on the title bar moves the panel now. */
    protected readonly _canDrag = computed(
        () => this._panel.draggable() && this._stage() !== 'maximized'
    );

    /** Whether the panel shows its resize handles now. */
    protected readonly _canResize = computed(
        () => this._panel.resizable() && this._stage() === 'default'
    );

    /** The middle of the viewport, where a panel with no position opens, worked out once. */
    private _middle: FloatingPanelPosition | undefined;

    /** The panel's box at its default stage: its size and its place, inside the viewport. */
    private readonly _box = computed<PanelBox>(() => {
        this._viewportChanges();
        const bounds = this._bounds();
        const size = fitSize(this._panel.size(), bounds);
        const wanted = this._panel.position() ?? (this._middle ??= centred(size, bounds.viewport));
        return { ...fitPosition(wanted, size, bounds.viewport), ...size };
    });

    /** The pane, once it is among the open ones. */
    private _stacked: HTMLElement | null = null;

    /** Stops the gesture under way, giving back the box it started from. */
    private _cancelGesture: (() => void) | null = null;

    constructor() {
        super();
        // The title names the panel.
        this._titleId.set(`${this._ref.id}-title`);

        // The box goes on the pane, except while the panel fills the viewport.
        effect(() => {
            const pane = this._pane();
            if (!pane) return;
            // A panel opens over the ones already open.
            if (!this._stacked) stack.push((this._stacked = pane));
            const stage = this._stage();
            const box = this._box();
            for (const property of BOX_PROPERTIES) pane.style.removeProperty(property);
            if (stage === 'maximized') return;
            const setImportant = (property: string, value: string) =>
                pane.style.setProperty(property, value, 'important');
            setImportant('left', `${box.x}px`);
            setImportant('top', `${box.y}px`);
            setImportant('right', 'auto');
            setImportant('bottom', 'auto');
            setImportant('margin', '0');
            setImportant('width', `${box.width}px`);
            // A minimized panel is as tall as its title bar.
            if (stage === 'default') setImportant('height', `${box.height}px`);
        });

        const resized = () => this._viewportChanges.update(count => count + 1);
        this._view?.addEventListener('resize', resized);

        inject(DestroyRef).onDestroy(() => {
            this._view?.removeEventListener('resize', resized);
            this._cancelGesture?.();
            if (this._stacked) remove(stack, this._stacked);
        });
    }

    /** A floating panel is a dialog that leaves the page in use. */
    protected override _nonModalRole(): string {
        return 'dialog';
    }

    /** Sets the panel's stage, as its title bar's buttons do. */
    setStage(stage: FloatingPanelStage): void {
        this._panel.stage.set(stage);
        // The button pressed goes, and focus with it.
        afterNextRender(
            () => {
                if (!this._element.contains(this._document.activeElement)) {
                    this._element.focus({ preventScroll: true });
                }
            },
            { injector: this._injector }
        );
    }

    /** Brings the panel over the other floating panels, when one of them covers it. */
    protected _raise(): void {
        const pane = this._pane();
        if (!pane || stack[stack.length - 1] === pane) return;
        remove(stack, pane);
        stack.push(pane);
        this._topLayer.show(pane);
    }

    /**
     * Moves the panel by its title bar.
     * @docs-private
     */
    protected _startDrag(event: PointerEvent): void {
        if (!this._canDrag() || !isPrimaryPress(event)) return;
        if (isControl(event)) return;
        const start = this._currentBox();
        const viewport = this._viewport();
        this._track(event, (deltaX, deltaY) => {
            const size = { width: start.width, height: start.height };
            this._panel.position.set(
                fitPosition({ x: start.x + deltaX, y: start.y + deltaY }, size, viewport)
            );
        });
    }

    /**
     * Resizes the panel from one of its edges or corners.
     * @docs-private
     */
    protected _startResize(event: PointerEvent, edge: FloatingPanelEdge): void {
        if (!this._canResize() || !isPrimaryPress(event)) return;
        const start = this._box();
        const bounds = this._bounds();
        this._track(event, (deltaX, deltaY) =>
            this._setBox(resizeBox(start, edge, deltaX, deltaY, bounds))
        );
    }

    /** Maximizes the panel on a double-click on its title bar, or gives back its size. */
    protected _headerDoubleClick(event: MouseEvent): void {
        if (isControl(event)) return;
        if (this._stage() !== 'default') this.setStage('default');
        else if (this._panel.maximizable()) this.setStage('maximized');
    }

    /**
     * Moves the panel with the arrow keys, and resizes it with Alt held.
     * @docs-private
     */
    protected _keydown(event: KeyboardEvent): void {
        // Only while the panel itself has focus, so that the keys stay the content's.
        if (event.target !== this._element || event.ctrlKey || event.metaKey) return;
        const arrow = ARROWS[event.key];
        if (!arrow || this._stage() === 'maximized') return;
        const step = event.shiftKey ? KEY_LARGE_STEP : KEY_STEP;
        const [x, y] = arrow;
        if (event.altKey) {
            if (!this._canResize()) return;
            const box = this._box();
            const edge: FloatingPanelEdge = x !== 0 ? 'e' : 's';
            this._setBox(resizeBox(box, edge, x * step, y * step, this._bounds()));
        } else {
            if (!this._panel.draggable()) return;
            const box = this._currentBox();
            this._panel.position.set(
                fitPosition(
                    { x: box.x + x * step, y: box.y + y * step },
                    { width: box.width, height: box.height },
                    this._viewport()
                )
            );
        }
        event.preventDefault();
    }

    /** Follows a press until it is let go, and gives back the starting box on Escape. */
    private _track(event: PointerEvent, moved: (deltaX: number, deltaY: number) => void): void {
        // Text under the pointer is not selected as it moves.
        event.preventDefault();
        this._element.focus({ preventScroll: true });
        const startPosition = untracked(this._panel.position);
        const startSize = untracked(this._panel.size);
        this._moving.set(true);
        // An embedded page would otherwise take the pointer that crosses it.
        if (event.target instanceof Element) event.target.setPointerCapture?.(event.pointerId);
        // On the document, since bringing the panel to the front shows it again, which would let
        // go of a pointer it had captured.
        const target = this._document;
        const move = (next: PointerEvent) => {
            if (next.pointerId !== event.pointerId) return;
            moved(next.clientX - event.clientX, next.clientY - event.clientY);
        };
        const stop = () => {
            this._moving.set(false);
            this._cancelGesture = null;
            target.removeEventListener('pointermove', move);
            target.removeEventListener('pointerup', end);
            target.removeEventListener('pointercancel', end);
            target.removeEventListener('keydown', escape, true);
        };
        const end = (ended: PointerEvent) => {
            if (ended.pointerId === event.pointerId) stop();
        };
        const cancel = () => {
            stop();
            this._panel.position.set(startPosition);
            this._panel.size.set(startSize);
        };
        const escape = (pressed: KeyboardEvent) => {
            if (pressed.key !== 'Escape') return;
            // The key ends the gesture, and nothing else.
            pressed.preventDefault();
            pressed.stopPropagation();
            cancel();
        };
        this._cancelGesture = cancel;
        target.addEventListener('pointermove', move);
        target.addEventListener('pointerup', end);
        target.addEventListener('pointercancel', end);
        target.addEventListener('keydown', escape, true);
    }

    /** Writes a box to the panel's size and position. */
    private _setBox(box: PanelBox): void {
        this._panel.size.set({ width: box.width, height: box.height });
        this._panel.position.set({ x: box.x, y: box.y });
    }

    /** Gets the box the panel shows now, which is shorter than its own while minimized. */
    private _currentBox(): PanelBox {
        const box = this._box();
        if (this._stage() !== 'minimized') return box;
        const height = this._pane()?.getBoundingClientRect().height;
        return { ...box, height: height || box.height };
    }

    /** Gets the sizes the panel is kept between. */
    private _bounds(): PanelBounds {
        return {
            min: this._panel.minSize(),
            max: this._panel.maxSize(),
            viewport: this._viewport()
        };
    }

    /** Gets the viewport's size, without its scrollbars. */
    private _viewport(): FloatingPanelSize {
        const root = this._document.documentElement;
        const view = this._view;
        return {
            width: root.clientWidth || view?.innerWidth || 0,
            height: root.clientHeight || view?.innerHeight || 0
        };
    }

    /** Gets the overlay pane, a `<div>`, that the panel renders in. */
    private _pane(): HTMLElement | null {
        return this._element.parentElement as HTMLElement | null;
    }
}

/** Whether an event in the title bar came from one of its controls, which keeps it. */
function isControl(event: Event): boolean {
    const target = event.target instanceof Element ? event.target : null;
    const header = event.currentTarget instanceof Element ? event.currentTarget : null;
    const control = target?.closest(NOT_A_HANDLE);
    return !!control && !!header && header.contains(control) && control !== header;
}

/** Whether a pointer event is the press of the main button, or of the first finger. */
function isPrimaryPress(event: PointerEvent): boolean {
    return event.button === 0 && event.isPrimary !== false;
}

/** Removes an item from a list. */
function remove<Item>(list: Item[], item: Item): void {
    const index = list.indexOf(item);
    if (index !== -1) list.splice(index, 1);
}
