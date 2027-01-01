import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    inject,
    input,
    model,
    TemplateRef,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { IdGenerator } from '@durusu/base/a11y';
import { valueOr } from '@durusu/base/utils';
import { splitterSizeAttribute } from './splitter-types';

/** A pane inside a splitter. Its content is rendered by the splitter. */
@Component({
    selector: 'durusu-splitter-pane',
    exportAs: 'durusuSplitterPane',
    template: '<ng-template #content><ng-content /></ng-template>',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None
})
export class SplitterPane {
    /**
     * ID of the rendered pane, which the gutter after it controls.
     * @docs-private
     */
    readonly _id: string = inject(IdGenerator).nextId('duc-splitter-pane');

    /** Initial size, such as `30`, `'30%'` or `'240px'`. Shares the leftover room when unset. */
    readonly size = input(null, { transform: splitterSizeAttribute });

    /** Minimum size of the pane. Defaults to 0. */
    readonly minSize = input(null, { transform: splitterSizeAttribute });

    /** Maximum size of the pane. Defaults to 100%. */
    readonly maxSize = input(null, { transform: splitterSizeAttribute });

    /** Whether the pane can be collapsed. */
    readonly collapsible = input(false, { transform: booleanAttribute });

    /** Size of the pane when collapsed, such as `'48px'` for a rail. Defaults to 0. */
    readonly collapsedSize = input(null, { transform: splitterSizeAttribute });

    /** Whether the pane is collapsed. Only applies to `collapsible` panes. */
    readonly collapsed = model(false);

    /** Whether to remove the pane's padding, e.g. for an editor or a nested splitter. */
    readonly flush = input(false, { transform: booleanAttribute });

    /** Accessible label of the pane, also used by the gutter after it. */
    readonly label = input('', { transform: valueOr('') });

    /**
     * Template holding the pane's content.
     * @docs-private
     */
    readonly _content = viewChild.required('content', { read: TemplateRef });
}
