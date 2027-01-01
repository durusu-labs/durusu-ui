import { Directive, ElementRef, inject, input, model, output } from '@angular/core';
import { disclosure, DisclosureHidden } from './disclosure-state';

/**
 * Directive that puts a `DisclosureState` on a template's region.
 * @docs-private
 */
@Directive({
    selector: '[durusuDisclosure]',
    exportAs: 'durusuDisclosure',
    host: {
        class: 'dub-disclosure',
        '[class.dub-disclosure--open]': 'state.expanded()',
        '[class.dub-disclosure--settled]': 'state.settled()',
        '[class.dub-disclosure--static]': '!state.ready()',
        '[attr.inert]': 'state.expanded() ? null : ""'
    }
})
export class Disclosure {
    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** Whether the region is open. */
    readonly expanded = model(false);

    /** How the body is hidden once it has closed. Defaults to `'until-found'`. */
    readonly hiddenMode = input<DisclosureHidden>('until-found');

    /** Emits when the region has finished opening. */
    readonly afterExpand = output<void>();

    /** Emits when the region has finished closing. */
    readonly afterCollapse = output<void>();

    /** The region's state with its phase, its body's `hidden` attribute, and `onBeforeMatch()`. */
    readonly state = disclosure({
        expanded: this.expanded,
        region: () => this._host,
        hidden: this.hiddenMode,
        changed: expanded => this.expanded.set(expanded),
        afterExpand: () => this.afterExpand.emit(),
        afterCollapse: () => this.afterCollapse.emit()
    });
}
