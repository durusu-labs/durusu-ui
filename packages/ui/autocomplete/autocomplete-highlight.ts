import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    input,
    ViewEncapsulation
} from '@angular/core';
import { valueOr } from '@durusu/base/utils';
import { OptionFilter, segments } from '@durusu/ui/option';
import { Autocomplete } from './autocomplete';

/** Suggestion label with the typed text highlighted. Matching ignores case and accents. */
@Component({
    selector: 'durusu-autocomplete-highlight',
    // Kept on one line, since whitespace between the runs would render.
    template: `@for (segment of _segments(); track $index) {
        @if (segment.match) {
            <mark class="duc-autocomplete__match">{{ segment.text }}</mark>
        } @else {
            <ng-container>{{ segment.text }}</ng-container>
        }
    }`,
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: { class: 'duc-autocomplete-highlight' }
})
export class AutocompleteHighlight {
    private readonly _autocomplete = inject(Autocomplete);

    /** Label to display. */
    readonly text = input.required<string>();

    /** Where the typed text may match in the label. Defaults to `'contains'`. */
    readonly filter = input('contains', {
        transform: valueOr<Extract<OptionFilter, 'contains' | 'startsWith'>>('contains')
    });

    /** Label split into matching and non-matching runs. */
    protected readonly _segments = computed(() =>
        segments(this.text(), this._autocomplete.query(), this.filter())
    );
}
