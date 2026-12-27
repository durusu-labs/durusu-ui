import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
    ViewEncapsulation
} from '@angular/core';
import { Pressable } from '@durusu/base/interaction';
import { ButtonBase } from './button-base';
import { injectFabConfig } from './button-config';

/** Styles a native `<button>` or `<a>` as a floating action button. */
@Component({
    // Attribute selector so native hosts keep their semantics.
    // eslint-disable-next-line @angular-eslint/component-selector
    selector: 'button[durusuFab], a[durusuFab]',
    exportAs: 'durusuFab',
    template: '<ng-content />',
    styleUrl: './button.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    hostDirectives: [Pressable]
})
export class Fab extends ButtonBase {
    protected readonly _selector = 'durusuFab';
    protected readonly _config = injectFabConfig();

    /** Whether to show a label next to the icon, as a pill. */
    readonly extended = input(false, { transform: booleanAttribute });

    protected readonly _modifiers = computed(() => ['fab', !this.extended() && 'icon']);
}
