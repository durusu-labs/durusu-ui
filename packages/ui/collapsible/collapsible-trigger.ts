import {
    computed,
    Directive,
    effect,
    ElementRef,
    inject,
    input,
    InputSignal,
    isDevMode,
    Signal
} from '@angular/core';
import { isHeldPress } from '@durusu/base/a11y';
import { devWarning } from '@durusu/base/utils';
import { Collapsible } from './collapsible';
import { triggerNotButtonWarning } from './collapsible-errors';
import { CollapsibleState } from './collapsible-types';

/** Directive that opens and closes a `durusu-collapsible`. Use it on a button. */
@Directive({
    selector: '[collapsibleTriggerFor]',
    exportAs: 'collapsibleTrigger',
    host: {
        class: 'duc-collapsible-trigger',
        '[class.duc-collapsible-trigger--static]': '!collapsible()._ready()',
        '[attr.aria-expanded]': 'collapsible().expanded()',
        '[attr.aria-controls]': 'collapsible().id()',
        '[attr.aria-disabled]': 'collapsible().disabled() || null',
        '[attr.data-state]': 'state()',
        '(click)': '_onClick()',
        '(keydown)': '_onKeydown($event)'
    }
})
export class CollapsibleTrigger {
    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** Collapsible that the trigger opens and closes. */
    readonly collapsible: InputSignal<Collapsible> = input.required<Collapsible>({
        alias: 'collapsibleTriggerFor'
    });

    /** `data-state` of the collapsible, for styling. */
    readonly state: Signal<CollapsibleState> = computed<CollapsibleState>(() =>
        this.collapsible().state()
    );

    constructor() {
        const host = this._host;
        const isButton = host.tagName === 'BUTTON';
        if (isButton && !host.hasAttribute('type')) {
            host.setAttribute('type', 'button');
        } else if (!isButton && isDevMode()) {
            devWarning(triggerNotButtonWarning(), host);
        }

        // Registers with the collapsible so focus can return here as it closes.
        effect(onCleanup => {
            const collapsible = this.collapsible();
            collapsible._addTrigger(host);
            onCleanup(() => collapsible._removeTrigger(host));
        });
    }

    protected _onClick(): void {
        const collapsible = this.collapsible();
        if (collapsible.disabled()) return;
        collapsible._pressedBy(this._host);
        collapsible.toggle();
    }

    /** Toggles once however long the key is held. */
    protected _onKeydown(event: KeyboardEvent): void {
        if (isHeldPress(event)) event.preventDefault();
    }
}
