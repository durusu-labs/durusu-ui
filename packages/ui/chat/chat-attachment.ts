import {
    ChangeDetectionStrategy,
    Component,
    computed,
    ElementRef,
    inject,
    input,
    ViewEncapsulation
} from '@angular/core';
import { trackScrollerTabStop } from '@durusu/base/a11y';
import { Orientation, classMap, orientationAttribute } from '@durusu/ui/common';
import { attachmentStatusAttribute } from './chat-types';

/** File or picture sent with a message: its media, name, details and actions. */
@Component({
    selector: 'durusu-chat-attachment',
    exportAs: 'durusuChatAttachment',
    template: `
        <ng-content select="[chatAttachmentMedia]" />
        <div class="duc-chat-attachment__content">
            <ng-content select="[chatAttachmentTitle]" />
            <ng-content select="[chatAttachmentDescription]" />
            <ng-content />
        </div>
        <ng-content select="[chatAttachmentActions]" />
    `,
    styleUrl: './chat-attachment.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        '[class]': '_hostClasses()',
        '[attr.aria-busy]': 'status() === "uploading" || null'
    }
})
export class ChatAttachment {
    /** State of the attachment. An upload in flight pulses, a failed one takes the danger edge. */
    readonly status = input('done', { transform: attachmentStatusAttribute });

    /** Whether the media sits beside the text (`horizontal`, the default) or above it. */
    readonly orientation = input<Orientation | undefined, Orientation | null | undefined>(
        undefined,
        { transform: orientationAttribute }
    );

    /** Classes applied to the host. */
    protected readonly _hostClasses = computed(() => {
        const status = this.status();
        return classMap({
            block: 'duc-chat-attachment',
            modifiers: [
                status !== 'done' && status,
                this.orientation() === 'vertical' && 'vertical'
            ]
        });
    });
}

/** Row of attachments. It scrolls sideways when they do not fit. */
@Component({
    selector: 'durusu-chat-attachment-group',
    exportAs: 'durusuChatAttachmentGroup',
    template: '<ng-content />',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        class: 'duc-chat-attachment-group',
        role: 'group',
        '[attr.tabindex]': '_tabStop() ? 0 : null'
    }
})
export class ChatAttachmentGroup {
    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** Whether the row is a tab stop, for the keyboard to scroll cards that hold no controls. */
    protected readonly _tabStop = trackScrollerTabStop(() => this._host);
}
