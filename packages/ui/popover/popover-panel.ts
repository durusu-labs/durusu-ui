import { NgTemplateOutlet } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    ElementRef,
    inject,
    input,
    TemplateRef,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { InteractivityChecker, moveFocus } from '@durusu/base/a11y';
import { TransitionPhase } from '@durusu/base/motion';
import { classMap } from '@durusu/ui/common';
import { PopoverAutoFocus, PopoverPosition } from './popover-types';

/**
 * Surface of the popover, which `PopoverTrigger` attaches and drives.
 * @docs-private
 */
@Component({
    selector: 'durusu-popover-panel',
    imports: [NgTemplateOutlet],
    templateUrl: './popover.html',
    styleUrl: './popover.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class PopoverPanel {
    private readonly _checker = inject(InteractivityChecker);

    /** Content the popover renders. */
    readonly content = input<TemplateRef<unknown> | null>(null);

    /** ID of the dialog element. */
    readonly id = input('');

    /** Side the popover landed on, which may differ from the one asked for. */
    readonly placement = input<PopoverPosition>('bottom');

    /** Whether the popover draws its arrow. */
    readonly arrow = input(false);

    /** Accessible name of the dialog. */
    readonly ariaLabel = input<string | null>(null);

    /** ID of the element that names the dialog. `ariaLabel` wins over it. */
    readonly ariaLabelledby = input<string | null>(null);

    /** Whether the popover is modal, behind a backdrop. */
    readonly modal = input(false);

    /** Animation phase of the overlay. */
    readonly phase = input<TransitionPhase>('closed');

    /** Dialog element, focused when nothing in it can be. */
    readonly _surface = viewChild.required<ElementRef<HTMLElement>>('surface');

    /** Arrow element, positioned by the trigger's tracker. */
    readonly _arrowElement = viewChild.required<ElementRef<SVGSVGElement>>('arrow');

    /** The dialog's `aria-labelledby`, when it has no `aria-label`. */
    protected readonly _labelledby = computed(() =>
        this.ariaLabel() ? null : this.ariaLabelledby()
    );

    /** Classes of the popover element. */
    protected readonly _classes = computed(() => {
        const phase = this.phase();
        return classMap({
            block: 'duc-popover',
            modifiers: [
                this.placement(),
                ['arrow', this.arrow()],
                // Open from `opening`, so the entry transition runs.
                ['open', phase === 'opening' || phase === 'open'],
                // Leaving, it holds its place and fades.
                ['leaving', phase === 'closing']
            ]
        });
    });

    /** Moves focus into the popover. Returns whether focus moved. */
    focusInitial(autoFocus: PopoverAutoFocus): boolean {
        if (autoFocus === false) return false;
        const surface = this._surface().nativeElement;
        const target =
            (autoFocus === 'first-tabbable' ? this._checker.tabbables(surface)[0] : null) ??
            surface;
        return moveFocus(target);
    }
}
