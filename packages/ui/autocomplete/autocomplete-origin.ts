import { Directive, ElementRef, inject } from '@angular/core';

/** Element that the autocomplete panel aligns with and takes the width of. */
@Directive({
    selector: '[autocompleteOrigin]',
    exportAs: 'autocompleteOrigin'
})
export class AutocompleteOrigin {
    /** Element that the panel aligns with. */
    readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
}
