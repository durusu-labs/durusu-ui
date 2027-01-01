import {
    booleanAttribute,
    contentChild,
    Directive,
    inject,
    input,
    TemplateRef
} from '@angular/core';
import { finiteNumberOr } from '@durusu/base/utils';

/** Icon of a meter group's part, drawn in its legend entry in place of the swatch. */
@Directive({ selector: 'ng-template[meterItemIcon]' })
export class MeterItemIcon {
    /** @docs-private */
    readonly template = inject<TemplateRef<unknown>>(TemplateRef);
}

/** One part of a meter group, which the group draws. */
@Directive({
    // An element, so a group's parts read as its content.
    // eslint-disable-next-line @angular-eslint/directive-selector
    selector: 'durusu-meter-item',
    exportAs: 'durusuMeterItem',
    host: { hidden: '' }
})
export class MeterItem {
    /** Name of the part, written in the legend and said as its meter's name. */
    readonly label = input.required<string>();

    /** Length of the part along the bar. A negative value counts as none. */
    readonly value = input(0, { transform: finiteNumberOr(0) });

    /** Whether the part is "Other", the small parts folded into one, drawn in `outline`. */
    readonly other = input(false, { transform: booleanAttribute });

    /** Text said in place of the part's written value. */
    readonly valueText = input<string | undefined>(undefined);

    /**
     * The part's icon, if any.
     * @docs-private
     */
    readonly _icon = contentChild(MeterItemIcon);
}
