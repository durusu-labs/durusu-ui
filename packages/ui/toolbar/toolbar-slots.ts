import { Directive, ElementRef, inject, InjectionToken, input, Signal } from '@angular/core';
import { IdGenerator } from '@durusu/base/a11y';
import { optionalStringAttribute, textOr } from '@durusu/base/utils';

/**
 * Toolbar that its parts read from.
 * @docs-private
 */
export interface ToolbarContext {
    /** Whether the toolbar is vertical. */
    readonly _vertical: Signal<boolean>;
}

/**
 * Injection token for the toolbar.
 * @docs-private
 */
export const DURUSU_TOOLBAR = new InjectionToken<ToolbarContext>('DURUSU_TOOLBAR');

/** Title of a toolbar. Names the toolbar unless it has a name of its own. */
@Directive({
    selector: '[toolbarTitle]',
    host: {
        class: 'duc-toolbar__title',
        '[id]': 'id()'
    }
})
export class ToolbarTitle {
    private readonly _generatedId = inject(IdGenerator).nextId('duc-toolbar-title');

    /** Id of the title. */
    readonly id = input(this._generatedId, { transform: textOr(this._generatedId) });
}

/** Control that collapses into the toolbar's "More" menu when the bar runs out of room. */
@Directive({
    selector: '[toolbarItem]',
    host: { class: 'duc-toolbar__item' }
})
export class ToolbarItem {
    /** @docs-private */
    readonly _element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** Label of the menu item. Defaults to the control's `aria-label` or text. */
    readonly label = input<string | undefined, string | null | undefined>(undefined, {
        alias: 'toolbarItem',
        transform: optionalStringAttribute
    });
}
