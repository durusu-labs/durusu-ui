import { NgTemplateOutlet } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    ElementRef,
    input,
    TemplateRef,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { TransitionPhase } from '@durusu/base/motion';
import { classMap } from '@durusu/ui/common';
import { MenuPosition, MenuWidth } from './menu-types';

/**
 * Menu in the overlay, one per trigger, which the trigger attaches and drives.
 * @docs-private
 */
@Component({
    selector: 'durusu-menu-panel',
    imports: [NgTemplateOutlet],
    // The static class draws the closed style first, so the entry fade runs.
    template: `
        <div class="duc-menu" [class]="_classes()" [style]="_style()">
            <div
                #surface
                class="duc-menu__surface"
                role="menu"
                tabindex="-1"
                [attr.id]="id()"
                [attr.aria-label]="ariaLabel()"
                [attr.aria-labelledby]="_labelledby()"
            >
                <div class="duc-menu__content">
                    @if (content(); as template) {
                        <ng-container
                            [ngTemplateOutlet]="template"
                            [ngTemplateOutletContext]="context()"
                        />
                    }
                </div>
            </div>
        </div>
    `,
    styleUrl: './menu.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class MenuPanel {
    /** The content the menu renders. */
    readonly content = input<TemplateRef<unknown> | null>(null);

    /** Context of lazy content: the trigger's data. */
    readonly context = input<Record<string, unknown> | null>(null);

    /** ID of the menu element. */
    readonly id = input('');

    /** Accessible name of the menu. */
    readonly ariaLabel = input<string | null>(null);

    /** ID of the element that names the menu. An `ariaLabel` wins over it. */
    readonly ariaLabelledby = input<string | null>(null);

    /** Side of its anchor the menu landed on, which it rises from as it enters. */
    readonly placement = input<MenuPosition>('bottom');

    /** Whether the menu keeps the `offset` gap from its anchor. */
    readonly gap = input(true);

    /** Width of the trigger in pixels, which the menu is never narrower than. */
    readonly triggerWidth = input<number | null>(null);

    /** How wide the menu is: the `width` token, or its trigger's width and wider for its items. */
    readonly width = input<MenuWidth>('fixed');

    /** Animation phase of the overlay, which the `ConnectedPanel` passes in. */
    readonly phase = input<TransitionPhase>('closed');

    /** The menu element, which takes focus when it has no item to focus. */
    readonly _surface = viewChild.required<ElementRef<HTMLElement>>('surface');

    /** The menu's `aria-labelledby`, which only applies with no `aria-label`. */
    protected readonly _labelledby = computed(() =>
        this.ariaLabel() ? null : this.ariaLabelledby()
    );

    /** Classes of the menu's outer element. */
    protected readonly _classes = computed(() => {
        const phase = this.phase();
        return classMap({
            block: 'duc-menu',
            modifiers: [
                this.placement(),
                ['gap', this.gap()],
                ['origin-width', this.width() === 'origin'],
                // From `opening`, so the entry has a transition to run.
                ['open', phase === 'opening' || phase === 'open'],
                // On its way out the menu only fades.
                ['leaving', phase === 'closing']
            ]
        });
    });

    /** The trigger's width, for the menu's least width. */
    protected readonly _style = computed(() => {
        const width = this.triggerWidth();
        return width === null ? null : { '--_duc-menu-trigger-width': `${width}px` };
    });
}
