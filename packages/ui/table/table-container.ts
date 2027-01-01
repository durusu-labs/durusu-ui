import {
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    ElementRef,
    Injector,
    ViewEncapsulation,
    afterEveryRender,
    afterNextRender,
    computed,
    inject,
    input,
    signal,
    viewChild
} from '@angular/core';
import { SharedResizeObserver } from '@durusu/base/observers';

/** Frame and scrolling box around a table, with a footer for a paginator. */
@Component({
    selector: 'durusu-table-container',
    exportAs: 'durusuTableContainer',
    template: `
        <div
            #viewport
            class="duc-table-container__viewport"
            [attr.role]="_named() ? 'region' : null"
            [attr.aria-label]="ariaLabel() || null"
            [attr.aria-labelledby]="ariaLabelledby() || null"
            [attr.tabindex]="_overflows() ? 0 : null"
        >
            <ng-content />
        </div>
        <div class="duc-table-container__footer">
            <ng-content select="durusu-paginator, [tableContainerFooter]" />
        </div>
    `,
    host: {
        class: 'duc-table-container',
        // The name goes to the region inside.
        '[attr.aria-label]': 'null',
        '[attr.aria-labelledby]': 'null'
    },
    styleUrl: './table.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class TableContainer {
    /** Name of the scrolling region. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** ID of the element that names the scrolling region. */
    readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });

    /** Scrolling box, which holds the table. */
    private readonly _viewport = viewChild.required<ElementRef<HTMLElement>>('viewport');

    /** Whether the content overflows the scrolling box. */
    protected readonly _overflows = signal(false);

    /** Whether the scrolling box is named, which makes it a region. */
    protected readonly _named = computed(() => !!(this.ariaLabel() || this.ariaLabelledby()));

    constructor() {
        const observer = inject(SharedResizeObserver);
        const destroyRef = inject(DestroyRef);
        const injector = inject(Injector);
        afterNextRender(() => {
            const viewport = this._viewport().nativeElement;
            const measure = () =>
                this._overflows.set(
                    viewport.scrollHeight > viewport.clientHeight + 1 ||
                        viewport.scrollWidth > viewport.clientWidth + 1
                );
            // Watches the box and the table, which resizes as rows come and go.
            const stopViewport = observer.observe(viewport, measure);
            let content: Element | null = null;
            let stopContent = () => undefined as void;
            // Another table may take the first one's place, as after a loading state.
            const watch = () => {
                if (viewport.firstElementChild === content) return;
                content = viewport.firstElementChild;
                stopContent();
                stopContent = content ? observer.observe(content, measure) : () => undefined;
                measure();
            };
            watch();
            measure();
            afterEveryRender({ read: watch }, { injector });
            destroyRef.onDestroy(() => {
                stopViewport();
                stopContent();
            });
        });
    }
}
