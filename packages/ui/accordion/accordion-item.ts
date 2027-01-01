import { NgTemplateOutlet } from '@angular/common';
import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    contentChildren,
    ElementRef,
    forwardRef,
    inject,
    input,
    InputSignal,
    InputSignalWithTransform,
    output,
    OutputEmitterRef,
    Signal,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { IdGenerator, isHeldPress } from '@durusu/base/a11y';
import { disclosure } from '@durusu/base/disclosure';
import { optionalBooleanAttribute, valueOr } from '@durusu/base/utils';
import { classMap } from '@durusu/ui/common';
import { DURUSU_ACCORDION, injectAccordionConfig } from './accordion-config';
import { AccordionContent, AccordionToggle } from './accordion-slots';
import { AccordionToggleContext, DURUSU_ACCORDION_ITEM } from './accordion-types';

/** Values accepted by a boolean input. */
type BooleanInput = boolean | string | null | undefined;

/** Expandable section with a header and a body, inside a `<durusu-accordion>` or on its own. */
@Component({
    selector: 'durusu-accordion-item',
    exportAs: 'durusuAccordionItem',
    templateUrl: './accordion-item.html',
    styleUrl: './accordion.scss',
    imports: [NgTemplateOutlet],
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    // Items inside this item's content shouldn't join the outer accordion.
    providers: [
        { provide: DURUSU_ACCORDION, useValue: null },
        { provide: DURUSU_ACCORDION_ITEM, useExisting: forwardRef(() => AccordionItem) }
    ],
    host: {
        '[class]': '_hostClasses()'
    }
})
export class AccordionItem {
    private readonly _config = injectAccordionConfig();
    private readonly _ids = inject(IdGenerator);

    /**
     * Accordion that the item belongs to, if any.
     * @docs-private
     */
    readonly _accordion = inject(DURUSU_ACCORDION, { optional: true, skipSelf: true });

    /** Whether the item is expanded. */
    readonly expandedInput: InputSignalWithTransform<boolean, BooleanInput> = input<
        boolean,
        BooleanInput
    >(false, {
        // Renamed because `expanded` is the state that the user and the accordion also change.
        // eslint-disable-next-line @angular-eslint/no-input-rename
        alias: 'expanded',
        transform: booleanAttribute
    });

    /** Emits when the item is expanded or collapsed. */
    readonly expandedChange: OutputEmitterRef<boolean> = output<boolean>();

    /** Key of the item in the accordion's `value`. Defaults to its index. */
    readonly value: InputSignal<unknown> = input<unknown>(undefined);

    /** Whether the item is disabled. Its header stays focusable with `aria-disabled`. */
    readonly disabled: InputSignalWithTransform<boolean, BooleanInput> = input<
        boolean,
        BooleanInput
    >(false, { transform: booleanAttribute });

    /** Plain-text title of the item. Use `[accordionTitle]` for rich content. */
    readonly label: InputSignalWithTransform<string, string | null | undefined> = input('', {
        transform: valueOr('')
    });

    /** Plain-text line under the title. Use `[accordionDescription]` for rich content. */
    readonly description: InputSignalWithTransform<string, string | null | undefined> = input('', {
        transform: valueOr('')
    });

    /** Whether to show the toggle. Defaults to the accordion's value. */
    readonly showToggle: InputSignalWithTransform<boolean | undefined, BooleanInput> = input<
        boolean | undefined,
        BooleanInput
    >(undefined, { transform: optionalBooleanAttribute });

    /** Emits when the item starts expanding. */
    readonly opened: OutputEmitterRef<void> = output<void>();

    /** Emits when the item starts collapsing. */
    readonly closed: OutputEmitterRef<void> = output<void>();

    /** Emits when the item has finished expanding. */
    readonly afterExpand: OutputEmitterRef<void> = output<void>();

    /** Emits when the item has finished collapsing. */
    readonly afterCollapse: OutputEmitterRef<void> = output<void>();

    /** @docs-private */
    readonly _headerId: string = this._ids.nextId('duc-accordion-header');
    /** @docs-private */
    readonly _regionId: string = this._ids.nextId('duc-accordion-body');

    private readonly _header = viewChild.required<ElementRef<HTMLButtonElement>>('header');
    private readonly _region = viewChild.required<ElementRef<HTMLElement>>('region');
    // Includes descendants to reach wrapped templates, then filtered to this item's own.
    private readonly _contentDefs = contentChildren(AccordionContent, { descendants: true });
    /** Custom toggle declared directly on this item. */
    private readonly _toggleDef = contentChild(AccordionToggle, { descendants: false });

    /** Disclosure state shared with other expandable components. */
    private readonly _state = disclosure({
        expanded: this.expandedInput,
        disabled: () => this._disabled(),
        region: () => this._region().nativeElement,
        // Move focus back to the header before the body becomes inert.
        focusOnClose: () => this.focus(),
        changed: expanded => {
            this.expandedChange.emit(expanded);
            this._accordion?._itemChanged();
        },
        opened: () => this.opened.emit(),
        closed: () => this.closed.emit(),
        afterExpand: () => this.afterExpand.emit(),
        afterCollapse: () => this.afterCollapse.emit()
    });

    /** Whether the item is open. */
    readonly expanded: Signal<boolean> = this._state.expanded;

    /** Whether the lazy content has been created. */
    protected readonly _rendered = this._state.rendered;

    /**
     * Whether the item is disabled, by itself or by its accordion.
     * @docs-private
     */
    readonly _disabled: Signal<boolean> = computed(
        () => this.disabled() || (this._accordion?._disabled() ?? false)
    );

    /** Whether the header can't be used now: disabled, or the last item its accordion keeps open. */
    protected readonly _locked = computed(
        () =>
            this._disabled() ||
            (this.expanded() && !!this._accordion && !this._accordion._mayClose(this))
    );

    protected readonly _level = computed(
        () => this._accordion?._headingLevel() ?? this._config.headingLevel
    );

    protected readonly _showToggle = computed(
        () => this.showToggle() ?? this._accordion?._showToggle() ?? this._config.showToggle
    );

    protected readonly _toggleBefore = computed(
        () => (this._accordion?._togglePosition() ?? this._config.togglePosition) === 'before'
    );

    /** Whether the body has the `region` role. */
    protected readonly _isRegion = computed(() => this._accordion?._regions() ?? true);

    /** Custom toggle in effect, from the item or its accordion. */
    protected readonly _customToggle = computed(
        () => this._toggleDef()?.template ?? this._accordion?._toggleTemplate() ?? null
    );

    /** Context of the custom toggle. */
    protected readonly _toggleContext = computed<AccordionToggleContext>(() => ({
        $implicit: this.expanded(),
        expanded: this.expanded(),
        disabled: this._disabled()
    }));

    protected readonly _content = computed(
        () => this._contentDefs().find(content => content._item === this)?.template ?? null
    );

    /** Value of the body's `hidden` attribute once it has finished collapsing. */
    protected readonly _hidden = this._state.hidden;

    protected readonly _hostClasses = computed(() => ({
        ...classMap({
            block: 'duc-accordion-item',
            modifiers: [
                ['expanded', this.expanded()],
                ['settled', this._state.settled()],
                ['disabled', this._disabled()],
                ['toggle-before', this._toggleBefore()],
                ['no-toggle', !this._showToggle()],
                ['static', !this._state.ready()]
            ]
        }),
        // A standalone item uses the accordion class so that `accordion-overrides()` reaches it.
        'duc-accordion': this._accordion === null
    }));

    /** Expands the item, unless it is disabled. */
    open(): void {
        this._set(true);
    }

    /** Collapses the item, unless it's disabled or the last one the accordion keeps open. */
    close(): void {
        this._set(false);
    }

    /** Toggles the item, unless it is disabled. */
    toggle(): void {
        this._set(!this.expanded());
    }

    /** Focuses the item's header. */
    focus(options?: FocusOptions): void {
        this._header().nativeElement.focus(options);
    }

    /**
     * Whether an element is the item's header.
     * @docs-private
     */
    _isHeader(element: EventTarget | null): boolean {
        return element === this._header().nativeElement;
    }

    /**
     * Sets the expanded state on behalf of the accordion, ignoring `disabled`.
     * @docs-private
     */
    _write(expanded: boolean): void {
        this._state.write(expanded);
    }

    /** Toggles once however long the key is held. */
    protected _onHeaderKeydown(event: KeyboardEvent): void {
        if (isHeldPress(event)) event.preventDefault();
    }

    /** Expands the item when find-in-page matches text in its body. */
    protected _onBeforeMatch(): void {
        this._state.onBeforeMatch();
    }

    private _set(value: boolean): void {
        if (!value && this._accordion && !this._accordion._mayClose(this)) return;
        this._state.set(value);
    }
}
