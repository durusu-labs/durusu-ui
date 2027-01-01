import {
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
    ViewEncapsulation
} from '@angular/core';
import { classMap } from '@durusu/ui/common';
import { markerAppearanceAttribute } from './chat-types';

/**
 * Line between messages that is nobody's message: a date break, "New messages",
 * or a note such as "Amina joined". It has no role of its own;
 * give a note that changes `role="status"`.
 */
@Component({
    selector: 'durusu-chat-marker',
    exportAs: 'durusuChatMarker',
    template: `
        <ng-content select="[chatMarkerIcon]" />
        <span class="duc-chat-marker__text"><ng-content /></span>
    `,
    styleUrl: './chat-marker.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { '[class]': '_hostClasses()' }
})
export class ChatMarker {
    /** Look of the marker: a plain line of text, or a label between two rules. */
    readonly appearance = input('plain', { transform: markerAppearanceAttribute });

    /** Classes applied to the host. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-chat-marker',
            modifiers: [this.appearance() === 'separator' && 'separator']
        })
    );
}
