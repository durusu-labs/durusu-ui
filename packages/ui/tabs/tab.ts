import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChildren,
    forwardRef,
    inject,
    input,
    TemplateRef,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { IdGenerator } from '@durusu/base/a11y';
import { valueOr } from '@durusu/base/utils';
import { TabContent } from './tab-content';
import { TabLabel } from './tab-label';
import { DURUSU_TAB, DURUSU_TAB_GROUP } from './tabs-types';

/** A tab of a tab group. The group renders its label and panel. */
@Component({
    selector: 'durusu-tab',
    exportAs: 'durusuTab',
    // Captured, so the group renders it in its panel.
    template: '<ng-template #content><ng-content /></ng-template>',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    providers: [{ provide: DURUSU_TAB, useExisting: forwardRef(() => Tab) }]
})
export class Tab {
    /**
     * Group that the tab belongs to.
     * @docs-private
     */
    readonly _group = inject(DURUSU_TAB_GROUP, { optional: true });

    /** Text label of the tab. */
    readonly label = input('', { transform: valueOr('') });

    /** Value of the tab, used by the group's `value`. */
    readonly value = input<unknown>();

    /** Whether the tab is disabled. */
    readonly disabled = input(false, { transform: booleanAttribute });

    /** Accessible name of the tab. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** Id of the element that labels the tab. */
    readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });

    private readonly _id = inject(IdGenerator).nextId('duc-tab');

    /** @docs-private */
    readonly _tabId = `${this._id}-tab`;

    /** @docs-private */
    readonly _panelId = `${this._id}-panel`;

    private readonly _written = viewChild.required<TemplateRef<unknown>>('content');

    // Descendants, filtered to exclude nested tabs' templates.
    private readonly _contents = contentChildren(TabContent, { descendants: true });
    private readonly _labels = contentChildren(TabLabel, { descendants: true });

    /**
     * Lazy content template, or the projected content.
     * @docs-private
     */
    readonly _content = computed(
        () => this._contents().find(content => content._tab === this)?.template ?? this._written()
    );

    /**
     * Custom label template.
     * @docs-private
     */
    readonly _labelTemplate = computed(
        () => this._labels().find(label => label._tab === this)?.template
    );
}
