import {
    afterNextRender,
    ChangeDetectionStrategy,
    Component,
    computed,
    ElementRef,
    inject,
    Injector,
    input,
    Signal,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { columnLabel } from '@durusu/base/table';
import { Button, IconButton } from '@durusu/ui/button';
import { Checkbox } from '@durusu/ui/checkbox';
import { Popover, PopoverTrigger } from '@durusu/ui/popover';
import { injectTableLabels } from './table-config';

/** Column, as a column picker reads it. */
export interface PickableColumn {
    /** Name of the column. */
    readonly name: Signal<string>;
    /** Returns the name of the column in the list. */
    label?(): string | undefined;
    /** Returns whether the column may be hidden. */
    hideable?(): boolean;
}

/** Table, as a column picker drives it. A `Table` is one. */
export interface ColumnPickerTarget {
    /** Names of the columns shown, two-way. */
    readonly columns: { (): readonly string[]; set(names: readonly string[]): void };
    /** Names of the columns shown, resolved. */
    readonly shownColumns: Signal<readonly string[]>;
    /** Every declared column, in the order they joined. */
    readonly declaredColumns: Signal<readonly PickableColumn[]>;
}

/** Column as the picker lists it. */
interface PickerItem {
    readonly name: string;
    readonly label: string;
    readonly shown: boolean;
    readonly hideable: boolean;
    /** Index among the columns shown, or `-1` when hidden. */
    readonly position: number;
}

/** Button that opens a popover to show, hide and reorder a table's columns. */
@Component({
    selector: 'durusu-column-picker',
    exportAs: 'durusuColumnPicker',
    imports: [Checkbox, Popover, PopoverTrigger, Button, IconButton],
    template: `
        <button
            durusuButton="outlined"
            type="button"
            class="duc-column-picker__trigger"
            [popoverTriggerFor]="panel"
            (click)="_remember()"
        >
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                <path
                    d="M4 5.5h16v13H4zM9.5 5.5v13M14.5 5.5v13"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.6"
                    stroke-linejoin="round"
                />
            </svg>
            <ng-content>{{ _labels.columns }}</ng-content>
        </button>
        <durusu-popover #panel position="bottom" [aria-label]="_labels.columns">
            <ul #list class="duc-column-picker__list">
                @for (item of _items(); track item.name) {
                    <li class="duc-column-picker__item" [attr.data-column]="item.name">
                        <durusu-checkbox
                            class="duc-column-picker__check"
                            [checked]="item.shown"
                            [disabled]="!item.hideable || (item.shown && _shownCount() === 1)"
                            (change)="_toggle(item)"
                        >
                            {{ item.label }}
                        </durusu-checkbox>
                        <span class="duc-column-picker__moves">
                            <button
                                durusuIconButton
                                type="button"
                                size="small"
                                class="duc-column-picker__up"
                                [disabled]="item.position <= 0"
                                [attr.aria-label]="_labels.moveColumnUp(item.label)"
                                (click)="_move(item, -1)"
                            >
                                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                                    <path
                                        d="M7 14l5-5 5 5"
                                        fill="none"
                                        stroke="currentColor"
                                        stroke-width="2"
                                        stroke-linecap="round"
                                        stroke-linejoin="round"
                                    />
                                </svg>
                            </button>
                            <button
                                durusuIconButton
                                type="button"
                                size="small"
                                class="duc-column-picker__down"
                                [disabled]="item.position < 0 || item.position >= _shownCount() - 1"
                                [attr.aria-label]="_labels.moveColumnDown(item.label)"
                                (click)="_move(item, 1)"
                            >
                                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                                    <path
                                        d="M7 10l5 5 5-5"
                                        fill="none"
                                        stroke="currentColor"
                                        stroke-width="2"
                                        stroke-linecap="round"
                                        stroke-linejoin="round"
                                    />
                                </svg>
                            </button>
                        </span>
                    </li>
                }
            </ul>
            <div class="duc-column-picker__footer">
                <button durusuButton="text" type="button" size="small" (click)="_reset()">
                    {{ _labels.resetColumns }}
                </button>
            </div>
        </durusu-popover>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: { class: 'duc-column-picker' }
})
export class ColumnPicker {
    protected readonly _labels = injectTableLabels();
    private readonly _injector = inject(Injector);

    /** The list in this picker's panel. */
    private readonly _list = viewChild<ElementRef<HTMLElement>>('list');

    /** Table whose columns the picker shows, hides and orders. */
    readonly for = input.required<ColumnPickerTarget>();

    /** Columns of the table when the picker was first opened, for Reset. */
    private _default: readonly string[] | null = null;

    /** Columns shown, then the hidden ones in declaration order. */
    protected readonly _items = computed<readonly PickerItem[]>(() => {
        const table = this.for();
        const shown = table.shownColumns();
        const declared = table.declaredColumns();
        const byName = new Map(declared.map(column => [column.name(), column]));
        const item = (name: string, position: number): PickerItem | null => {
            const column = byName.get(name);
            if (!column) return null;
            return {
                name,
                label: columnLabel(column),
                shown: position >= 0,
                hideable: column.hideable?.() ?? true,
                position
            };
        };
        const hidden = declared.map(column => column.name()).filter(name => !shown.includes(name));
        return [
            ...shown.map((name, position) => item(name, position)),
            ...hidden.map(name => item(name, -1))
        ].filter((each): each is PickerItem => each !== null);
    });

    protected readonly _shownCount = computed(() => this.for().shownColumns().length);

    /** Remembers the columns before the first change, for Reset. */
    protected _remember(): void {
        this._default ??= [...this.for().columns()];
    }

    /** Shows or hides a column. A shown column returns where it was declared. Focus stays with it. */
    protected _toggle(item: PickerItem): void {
        const table = this.for();
        // Its row moves in the list, which takes focus from it.
        afterNextRender(() => this._panelRow(item.name)?.querySelector('input')?.focus(), {
            injector: this._injector
        });
        const shown = [...table.shownColumns()];
        if (item.shown) {
            table.columns.set(shown.filter(name => name !== item.name));
            return;
        }
        // After the last shown column declared before it.
        const declared = table.declaredColumns().map(column => column.name());
        const at = declared.indexOf(item.name);
        let index = 0;
        shown.forEach((name, position) => {
            if (declared.indexOf(name) < at) index = position + 1;
        });
        shown.splice(index, 0, item.name);
        table.columns.set(shown);
    }

    /** Moves a shown column up or down a place. Focus stays with it. */
    protected _move(item: PickerItem, by: -1 | 1): void {
        const table = this.for();
        const shown = [...table.shownColumns()];
        const to = item.position + by;
        if (item.position < 0 || to < 0 || to >= shown.length) return;
        [shown[item.position], shown[to]] = [shown[to] ?? '', shown[item.position] ?? ''];
        table.columns.set(shown);
        // At an end the pressed button turns off, so its neighbour takes focus.
        afterNextRender(
            () => {
                const row = this._panelRow(item.name);
                const pressed = row?.querySelector<HTMLButtonElement>(
                    by < 0 ? '.duc-column-picker__up' : '.duc-column-picker__down'
                );
                const other = row?.querySelector<HTMLButtonElement>(
                    by < 0 ? '.duc-column-picker__down' : '.duc-column-picker__up'
                );
                (pressed && !pressed.disabled ? pressed : other)?.focus();
            },
            { injector: this._injector }
        );
    }

    /** Resets the columns. */
    protected _reset(): void {
        this.for().columns.set(this._default ?? []);
    }

    private _panelRow(name: string): HTMLElement | null {
        const rows = Array.from(this._list()?.nativeElement.children ?? []) as HTMLElement[];
        return rows.find(row => row.dataset['column'] === name) ?? null;
    }
}
