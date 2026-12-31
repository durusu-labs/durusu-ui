import {
    computed,
    DestroyRef,
    Directive,
    effect,
    ElementRef,
    inject,
    input,
    Renderer2
} from '@angular/core';
import { ModalContainer } from '@durusu/base/modal';
import { injectDialogLabels } from './dialog-config';
import { DialogContainer } from './dialog-container';

/** SVG namespace, for the icon the button draws. */
const SVG_NAMESPACE = 'svg';

/** Path of the icon while the dialog keeps its size: corners pointing out. */
const MAXIMIZE_PATH = 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5';

/** Path of the icon while the dialog is maximized: corners pointing in. */
const RESTORE_PATH = 'M8 4v4H4M16 4v4h4M8 20v-4H4M16 20v-4h4';

/**
 * Directive that makes a button maximize the dialog it is in, and restore it when pressed again.
 * It goes on any button, a `durusuIconButton` too, and draws its own icon when left empty.
 */
@Directive({
    selector: 'button[dialogMaximize]',
    exportAs: 'dialogMaximize',
    host: {
        type: 'button',
        class: 'duc-dialog__maximize',
        '[attr.aria-label]': 'ariaLabel() ?? _labels.maximize',
        '[attr.aria-pressed]': 'pressed()',
        '[hidden]': '_hidden()',
        '(click)': '_container?.toggleMaximized()'
    }
})
export class DialogMaximize {
    private readonly _host = inject<ElementRef<HTMLButtonElement>>(ElementRef).nativeElement;
    private readonly _renderer = inject(Renderer2);

    /** The labels, for the button's default name. */
    protected readonly _labels = injectDialogLabels();

    /** The dialog the button is in, or `null` in a drawer, which takes the same content. */
    protected readonly _container = dialogContainer();

    /** Accessible name of the button. Defaults to the labels' `maximize`. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** Whether the button is pressed, which it is while the dialog is maximized. */
    readonly pressed = computed(() => !!this._container?.maximized());

    /** Whether the button is hidden, outside a dialog and while the dialog fills the screen. */
    protected readonly _hidden = computed(() => !this._container || this._container.fullscreen());

    /** The path of the icon the button draws, or `null` when it holds content of its own. */
    private _iconPath: Element | null | undefined;

    constructor() {
        const container = this._container;
        if (container) {
            container._maximizers.update(count => count + 1);
            inject(DestroyRef).onDestroy(() => container._maximizers.update(count => count - 1));
        }

        // Runs after the button's content has rendered, so that it only draws in an empty button.
        effect(() => {
            const pressed = this.pressed();
            if (this._iconPath === undefined) this._iconPath = this._drawIcon();
            this._iconPath?.setAttribute('d', pressed ? RESTORE_PATH : MAXIMIZE_PATH);
        });
    }

    /** Draws the icon in the button, unless it holds content of its own. */
    private _drawIcon(): Element | null {
        const host = this._host;
        if (host.children.length > 0 || host.textContent?.trim()) return null;
        const renderer = this._renderer;
        const svg = renderer.createElement('svg', SVG_NAMESPACE) as Element;
        const attributes: Record<string, string> = {
            class: 'duc-dialog__maximize-icon',
            viewBox: '0 0 24 24',
            fill: 'none',
            'aria-hidden': 'true',
            focusable: 'false'
        };
        for (const [name, value] of Object.entries(attributes)) {
            renderer.setAttribute(svg, name, value);
        }
        const path = renderer.createElement('path', SVG_NAMESPACE) as Element;
        const stroke: Record<string, string> = {
            stroke: 'currentColor',
            'stroke-width': '2',
            'stroke-linecap': 'round',
            'stroke-linejoin': 'round'
        };
        for (const [name, value] of Object.entries(stroke)) {
            renderer.setAttribute(path, name, value);
        }
        renderer.appendChild(svg, path);
        renderer.appendChild(host, svg);
        return path;
    }
}

/** Gets the dialog the current element is in, but not a drawer, which takes the same content. */
function dialogContainer(): DialogContainer | null {
    const container = inject(ModalContainer, { optional: true });
    return container instanceof DialogContainer ? container : null;
}
