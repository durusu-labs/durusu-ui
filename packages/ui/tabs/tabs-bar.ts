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
import { SharedResizeObserver } from '@durusu/base/observers';
import { MotionService } from '@durusu/base/motion';
import { getDirection } from '@durusu/base/bidi';
import { IconButton } from '@durusu/ui/button';
import { injectTabsLabels } from './tabs-config';
import { DURUSU_TAB_BAR } from './tabs-types';

/**
 * Row of tabs shared by the group and the nav.
 * @docs-private
 */
@Component({
    selector: 'durusu-tabs-bar',
    exportAs: 'durusuTabsBar',
    imports: [IconButton],
    templateUrl: './tabs-bar.html',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { class: 'duc-tabs__bar' }
})
export class TabsBar {
    private readonly _animation = inject(MotionService);

    protected readonly _bar = inject(DURUSU_TAB_BAR);

    protected readonly _labels = injectTabsLabels();

    /** Active item, which the indicator slides to. */
    readonly selected = input<unknown>();

    /** Items of the bar, measured for overflow. */
    readonly items = input<readonly unknown[]>([]);

    /** Role of the list. */
    readonly listRole = input<string | undefined>();

    /** Accessible name of the list. */
    readonly listLabel = input<string | undefined>();

    /** Id of the element that labels the list. */
    readonly listLabelledby = input<string | undefined>();

    private readonly _list = viewChild.required<ElementRef<HTMLElement>>('list');

    protected readonly _vertical = computed(() => this._bar._orientation() === 'vertical');

    protected readonly _overflowing = signal(false);
    protected readonly _canScrollBackward = signal(false);
    protected readonly _canScrollForward = signal(false);

    constructor() {
        const destroyRef = inject(DestroyRef);

        // Only horizontal bars get paging buttons.
        const measure = () => {
            const list = this._list().nativeElement;
            const { scrollWidth, clientWidth } = list;
            // Negative in RTL.
            const start = Math.abs(list.scrollLeft);
            const overflowing = !this._vertical() && scrollWidth - clientWidth > 1;
            this._overflowing.set(overflowing);
            this._canScrollBackward.set(overflowing && start > 1);
            this._canScrollForward.set(overflowing && start + clientWidth < scrollWidth - 1);
        };

        // Observes every tab too, since a growing label can overflow a list of fixed size.
        const resizes = inject(SharedResizeObserver);
        let stops: (() => void)[] = [];
        const stopObserving = () => stops.forEach(stop => stop());
        destroyRef.onDestroy(stopObserving);
        afterRenderEffect(() => {
            this.items();
            this._vertical();
            const list = this._list().nativeElement;
            stopObserving();
            measure();
            stops = [list, ...Array.from(list.children)].map(element =>
                resizes.observe(element, measure)
            );
        });

        // Slides the indicator from the previous tab to the active one.
        let previous: HTMLElement | undefined;
        let first = true;
        afterRenderEffect({
            earlyRead: () => {
                this.selected();
                this.items();
                // The paging buttons narrow the list.
                this._overflowing();
                const vertical = this._vertical();
                const list = this._list().nativeElement;
                // Not only children, since a nav's links may sit in list items.
                const indicator =
                    list.querySelector<HTMLElement>('.duc-tab--active > .duc-tab__indicator') ??
                    undefined;
                const from =
                    previous && previous !== indicator && previous.isConnected
                        ? previous.getBoundingClientRect()
                        : undefined;
                const to = indicator?.getBoundingClientRect();
                // Scrolls the active tab into view within the list, clear of the edge fade.
                let delta = 0;
                const tabElement = indicator?.parentElement;
                if (tabElement && !vertical) {
                    const tabRect = tabElement.getBoundingClientRect();
                    const listRect = list.getBoundingClientRect();
                    const fade = parseFloat(getComputedStyle(list).scrollPaddingInlineStart) || 0;
                    if (tabRect.left < listRect.left + fade) {
                        delta = tabRect.left - listRect.left - fade;
                    } else if (tabRect.right > listRect.right - fade) {
                        delta = tabRect.right - listRect.right + fade;
                    }
                }
                const instant = first;
                previous = indicator;
                first = false;
                return { list, indicator, from, to, delta, instant };
            },
            write: read => {
                const { list, indicator, from, to, delta, instant } = read();
                if (delta) list.scrollBy({ left: delta, behavior: this._behavior(instant) });
                if (!indicator || !from || !to?.width || !to.height) return;
                indicator.style.transition = 'none';
                indicator.style.translate = `${String(from.left - to.left)}px ${String(from.top - to.top)}px`;
                indicator.style.scale = `${String(from.width / to.width)} ${String(from.height / to.height)}`;
                // The stylesheet's transition takes it from here.
                void indicator.offsetWidth;
                indicator.style.transition = '';
                indicator.style.translate = '';
                indicator.style.scale = '';
            }
        });

        afterNextRender(() => {
            const list = this._list().nativeElement;
            list.addEventListener('scroll', measure, { passive: true });
            destroyRef.onDestroy(() => list.removeEventListener('scroll', measure));
        });
    }

    /** Scrolls the list by most of its width. */
    protected _scroll(direction: 1 | -1): void {
        const list = this._list().nativeElement;
        const isRtl = getDirection(list) === 'rtl';
        list.scrollBy({
            left: direction * (isRtl ? -1 : 1) * list.clientWidth * 0.8,
            behavior: this._behavior(false)
        });
    }

    private _behavior(instant: boolean): ScrollBehavior {
        return instant ? 'instant' : this._animation.scrollBehavior();
    }
}
