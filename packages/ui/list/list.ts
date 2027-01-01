import {
    ChangeDetectionStrategy,
    Component,
    computed,
    ElementRef,
    inject,
    input,
    signal,
    ViewEncapsulation
} from '@angular/core';
import { valueOr, finiteNumberOr } from '@durusu/base/utils';
import { classMap } from '@durusu/ui/common';
import { injectListConfig } from './list-config';
import { ListDividers, ListLayout, ListMarker } from './list-types';

/** Component that styles a native `<ul>`, `<ol>` or `<dl>`. */
@Component({
    // Only the native lists, which have their own semantics.
    // eslint-disable-next-line @angular-eslint/component-selector
    selector: 'ul[durusuList], ol[durusuList], dl[durusuList]',
    exportAs: 'durusuList',
    template: '<ng-content />',
    styleUrl: './list.scss',
    host: {
        '[class]': '_hostClasses()',
        // Safari drops a list's semantics when its markers are hidden, so lists say it again.
        '[attr.role]': '_isDescription ? null : "list"',
        '[style.--_list-start]': '_counterStart()',
        // Writes the native attribute back, for the browser's own numbers.
        '[attr.start]': '_isOrdered && start() !== 1 ? start() : null'
    },
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class List {
    private readonly _config = injectListConfig();

    /**
     * The list's element, the parent of its items.
     * @docs-private
     */
    readonly _element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** Number of items laid out as rows. */
    private readonly _rows = signal(0);

    /** Whether the host is a `<dl>`. */
    protected readonly _isDescription = this._element.tagName.toLowerCase() === 'dl';

    /** Whether the host is an `<ol>`. */
    protected readonly _isOrdered = this._element.tagName.toLowerCase() === 'ol';

    /** Marker of the items. Defaults to `'auto'`, the element's own, or none for rows. */
    readonly marker = input('auto', { transform: valueOr<ListMarker>('auto') });

    /** Dividers between the items. Defaults to the config's. */
    readonly dividers = input<ListDividers | undefined>(undefined);

    /** Layout of a description list. Defaults to the config's. */
    readonly layout = input<ListLayout | undefined>(undefined);

    /** Number of an ordered list's first item, as the native attribute. Defaults to `1`. */
    readonly start = input(1, { transform: finiteNumberOr(1) });

    /** The dividers in effect. */
    readonly resolvedDividers = computed<ListDividers>(
        () => this.dividers() ?? this._config.dividers
    );

    /** The marker in effect, resolving `auto` by the list's element and rows. */
    readonly resolvedMarker = computed<ListMarker>(() => {
        const marker = this.marker();
        if (marker !== 'auto') return marker;
        if (this._isDescription) return 'none';
        if (this._rows() === 0) return 'auto';
        return this._isOrdered ? 'decimal' : 'none';
    });

    /** Number the rows' numbering counts from, one before the first. */
    protected readonly _counterStart = computed(() => (this._isOrdered ? this.start() - 1 : null));

    protected readonly _hostClasses = computed(() => {
        const marker = this.resolvedMarker();
        const dividers = this.resolvedDividers();
        return classMap({
            block: 'duc-list',
            modifiers: [
                marker !== 'auto' && `marker-${marker}`,
                this._rows() > 0 && 'rows',
                dividers !== 'none' && `dividers-${dividers}`,
                this._isDescription && (this.layout() ?? this._config.layout)
            ]
        });
    });

    /**
     * Registers a row item, and returns its unregister function.
     * @docs-private
     */
    _registerRow(): () => void {
        this._rows.update(count => count + 1);
        return () => this._rows.update(count => count - 1);
    }
}
