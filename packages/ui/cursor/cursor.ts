import {
    afterNextRender,
    afterRenderEffect,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    ElementRef,
    inject,
    input,
    signal,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { observeContent } from '@durusu/base/observers';
import { optionalNumberAttribute } from '@durusu/base/utils';
import { Color, classMap, colorAttribute } from '@durusu/ui/common';
import { injectCursorConfig } from './cursor-config';

/**
 * Pointer with a title tag, such as another person's cursor on a shared board.
 * The content is the title. Drawn only: it never takes the mouse, the keyboard or a text selection.
 */
@Component({
    selector: 'durusu-cursor',
    exportAs: 'durusuCursor',
    templateUrl: './cursor.html',
    styleUrl: './cursor.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        '[class]': '_hostClasses()',
        '[style.translate]': '_translate()'
    }
})
export class Cursor {
    private readonly _config = injectCursorConfig();
    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** Color of the pointer and its tag. Defaults to the config's value. */
    readonly color = input<Color | undefined, Color | null | undefined>(undefined, {
        transform: colorAttribute
    });

    /**
     * Distance of the pointer's tip from the left edge of the positioned ancestor, in pixels.
     * Setting `x` or `y` places the cursor, and it glides to each new point.
     */
    readonly x = input<number | undefined, number | string | null | undefined>(undefined, {
        transform: optionalNumberAttribute
    });

    /** Distance of the pointer's tip from the top edge of the positioned ancestor, in pixels. */
    readonly y = input<number | undefined, number | string | null | undefined>(undefined, {
        transform: optionalNumberAttribute
    });

    /** Whether `x` or `y` places the cursor. */
    private readonly _placed = computed(() => this.x() !== undefined || this.y() !== undefined);

    private readonly _title = viewChild.required<ElementRef<HTMLElement>>('title');

    /** Whether the title holds nothing but space, so that its tag can hide. */
    private readonly _untitled = signal(false);

    /** Whether the cursor is at its first point, and glides to the next. */
    private readonly _glides = signal(false);

    /** Classes applied to the host. */
    protected readonly _hostClasses = computed(() => {
        const color = this.color() ?? this._config.color;
        return classMap({
            block: 'duc-cursor',
            modifiers: [
                color !== 'primary' && color,
                this._placed() && 'placed',
                this._glides() && 'glides',
                this._untitled() && 'untitled'
            ]
        });
    });

    /** Offset of a placed cursor from the corner of its positioned ancestor. */
    protected readonly _translate = computed(() =>
        this._placed() ? `${this.x() ?? 0}px ${this.y() ?? 0}px` : null
    );

    constructor() {
        const destroyRef = inject(DestroyRef);
        afterNextRender(() => {
            const title = this._title().nativeElement;
            // Space round an empty binding is no title, and CSS can't tell.
            const read = () =>
                this._untitled.set(!title.textContent?.trim() && title.childElementCount === 0);
            read();
            destroyRef.onDestroy(observeContent(title, read));
        });

        // A cursor appears at its first point. Without a style read between them,
        // the browser would take the place and the glide as one change,
        // and glide there from the corner.
        afterRenderEffect({
            read: () => {
                const placed = this._placed();
                if (placed) void getComputedStyle(this._host).translate;
                this._glides.set(placed);
            }
        });
    }
}
