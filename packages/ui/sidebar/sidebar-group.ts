import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChildren,
    effect,
    ElementRef,
    inject,
    input,
    InputSignalWithTransform,
    linkedSignal,
    output,
    OutputEmitterRef,
    Signal,
    untracked,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { IdGenerator } from '@durusu/base/a11y';
import { disclosure } from '@durusu/base/disclosure';
import { valueOr } from '@durusu/base/utils';
import { classMap } from '@durusu/ui/common';
import { DURUSU_SIDEBAR, DURUSU_SIDEBAR_ACTIVATABLE } from './sidebar-context';
import { BooleanInput, SidebarState } from './sidebar-types';

/** Labelled set of items in a sidebar, optionally collapsible. */
@Component({
    selector: 'durusu-sidebar-group',
    exportAs: 'durusuSidebarGroup',
    template: `
        @if (label()) {
            <div class="duc-sidebar-group__header">
                @if (collapsible()) {
                    <button
                        #toggleButton
                        type="button"
                        class="duc-sidebar-group__label duc-sidebar-group__toggle"
                        [id]="_labelId"
                        [attr.aria-expanded]="expanded()"
                        [attr.aria-controls]="_regionId"
                        [attr.tabindex]="_rail() ? -1 : null"
                        (click)="toggle()"
                    >
                        <span class="duc-sidebar-group__text">{{ label() }}</span>
                        <svg
                            class="duc-sidebar-group__chevron"
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                            focusable="false"
                        >
                            <path d="m6 9 6 6 6-6" />
                        </svg>
                    </button>
                } @else {
                    <div class="duc-sidebar-group__label" [id]="_labelId">
                        <span class="duc-sidebar-group__text">{{ label() }}</span>
                    </div>
                }
                <ng-content select="[sidebarGroupAction]" />
            </div>
        }
        <div class="duc-sidebar-group__region" #region [attr.inert]="_open() ? null : ''">
            <div
                class="duc-sidebar-group__body"
                [id]="_regionId"
                [attr.role]="label() ? 'group' : null"
                [attr.aria-labelledby]="label() ? _labelId : null"
                [attr.hidden]="_hidden()"
                (beforematch)="_set(true)"
            >
                <ng-content />
            </div>
        </div>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    host: {
        '[class]': '_hostClasses()',
        '[attr.data-state]': '_dataState()'
    }
})
export class SidebarGroup {
    private readonly _sidebar = inject(DURUSU_SIDEBAR, { optional: true });
    private readonly _ids = inject(IdGenerator);

    protected readonly _labelId = this._ids.nextId('duc-sidebar-group-label');
    protected readonly _regionId = this._ids.nextId('duc-sidebar-group');

    /** Heading of the group. */
    readonly label: InputSignalWithTransform<string, string | null | undefined> = input('', {
        transform: valueOr('')
    });

    /** Whether the label toggles the items. */
    readonly collapsible: InputSignalWithTransform<boolean, BooleanInput> = input<
        boolean,
        BooleanInput
    >(false, { transform: booleanAttribute });

    /** Whether a collapsible group shows its items. Defaults to `true`. */
    readonly expandedInput: InputSignalWithTransform<boolean, BooleanInput> = input<
        boolean,
        BooleanInput
    >(true, {
        // `expanded` is the state read back, so the input it follows takes another name.
        // eslint-disable-next-line @angular-eslint/no-input-rename
        alias: 'expanded',
        transform: booleanAttribute
    });

    /** Emits when a collapsible group shows or hides its items. */
    readonly expandedChange: OutputEmitterRef<boolean> = output<boolean>();

    private readonly _expanded = linkedSignal(() => this.expandedInput());

    /** Whether the group shows its items. */
    readonly expanded: Signal<boolean> = computed(() => !this.collapsible() || this._expanded());

    private readonly _items = contentChildren(DURUSU_SIDEBAR_ACTIVATABLE, { descendants: true });

    /** Whether the group holds the current page. */
    readonly current: Signal<boolean> = computed(() => this._items().some(item => item.current()));

    /** Whether the sidebar is a rail. */
    protected readonly _rail = computed(() => this._sidebar?._rail() ?? false);

    /** Whether the items show. The rail always shows them. */
    protected readonly _open = computed(() => this.expanded() || this._rail());

    private readonly _region = viewChild.required<ElementRef<HTMLElement>>('region');
    private readonly _toggle = viewChild<ElementRef<HTMLButtonElement>>('toggleButton');

    private readonly _state = disclosure({
        expanded: this._open,
        region: () => this._region().nativeElement,
        focusOnClose: () => this._toggle()?.nativeElement.focus()
    });

    protected readonly _hidden = this._state.hidden;

    protected readonly _dataState = computed<SidebarState>(() =>
        this._open() ? 'expanded' : 'collapsed'
    );

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-sidebar-group',
            modifiers: [
                ['open', this._open()],
                ['labelled', !!this.label()],
                ['collapsible', this.collapsible()],
                ['static', !this._state.ready()]
            ]
        })
    );

    constructor() {
        effect(() => {
            const current = this.current();
            untracked(() => {
                if (current && this._sidebar?._expandCurrent !== false) this._set(true);
            });
        });
    }

    /** Toggles a collapsible group's items. */
    toggle(): void {
        this._set(!this._expanded());
    }

    protected _set(expanded: boolean): void {
        if (!this.collapsible() || expanded === this._expanded()) return;
        this._expanded.set(expanded);
        this.expandedChange.emit(expanded);
    }
}
