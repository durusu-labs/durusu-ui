import { NgTemplateOutlet } from '@angular/common';
import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChildren,
    ElementRef,
    forwardRef,
    inject,
    input,
    InputSignalWithTransform,
    output,
    OutputEmitterRef,
    Signal,
    signal,
    ViewEncapsulation
} from '@angular/core';
import { IdGenerator } from '@durusu/base/a11y';
import { disclosure } from '@durusu/base/disclosure';
import { optionalStringAttribute, valueOr } from '@durusu/base/utils';
import { classMap } from '@durusu/ui/common';
import { CollapsibleContent } from './collapsible-slots';
import { CollapsibleHidden, CollapsibleState, DURUSU_COLLAPSIBLE } from './collapsible-types';

/** Values a boolean input accepts. */
type BooleanInput = boolean | string | null | undefined;

/** Component that shows and hides a region under a trigger, per the WAI-ARIA disclosure pattern. */
@Component({
    selector: 'durusu-collapsible',
    exportAs: 'durusuCollapsible',
    imports: [NgTemplateOutlet],
    template: `
        <div
            class="duc-collapsible__body"
            [attr.hidden]="_hidden()"
            (beforematch)="_onBeforeMatch()"
        >
            <ng-content />
            @if (_content(); as content) {
                @if (_rendered()) {
                    <ng-container [ngTemplateOutlet]="content" />
                }
            }
        </div>
    `,
    styleUrl: './collapsible.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    providers: [{ provide: DURUSU_COLLAPSIBLE, useExisting: forwardRef(() => Collapsible) }],
    host: {
        '[class]': '_hostClasses()',
        '[id]': 'id()',
        '[attr.data-state]': 'state()',
        '[attr.inert]': 'expanded() ? null : ""'
    }
})
export class Collapsible {
    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _generatedId = inject(IdGenerator).nextId('duc-collapsible');

    /** Whether the collapsible is open. Bind `[(expanded)]` for two-way binding. */
    readonly expandedInput: InputSignalWithTransform<boolean, BooleanInput> = input<
        boolean,
        BooleanInput
    >(false, {
        // `expanded` is the resolved state, so the input takes another name.
        // eslint-disable-next-line @angular-eslint/no-input-rename
        alias: 'expanded',
        transform: booleanAttribute
    });

    /** Whether the triggers are disabled. They stay focusable with `aria-disabled`. */
    readonly disabled: InputSignalWithTransform<boolean, BooleanInput> = input<
        boolean,
        BooleanInput
    >(false, { transform: booleanAttribute });

    /** How the region is hidden once closed. `until-found` lets find in page open it. */
    readonly hiddenMode: InputSignalWithTransform<
        CollapsibleHidden,
        CollapsibleHidden | null | undefined
    > = input('until-found', { transform: valueOr<CollapsibleHidden>('until-found') });

    /** ID of the collapsible, named by its triggers' `aria-controls`. Generated when unset. */
    readonly idInput: InputSignalWithTransform<string | undefined, string | null | undefined> =
        input<string | undefined, string | null | undefined>(undefined, {
            // `id` is the resolved ID, so the input takes another name.
            // eslint-disable-next-line @angular-eslint/no-input-rename
            alias: 'id',
            transform: optionalStringAttribute
        });

    /** Emits when the collapsible opens or closes, by a trigger, find in page or code. */
    readonly expandedChange: OutputEmitterRef<boolean> = output<boolean>();

    /** Emits when opening starts. */
    readonly opened: OutputEmitterRef<void> = output<void>();

    /** Emits when closing starts. */
    readonly closed: OutputEmitterRef<void> = output<void>();

    /** Emits when opening finishes. */
    readonly afterExpand: OutputEmitterRef<void> = output<void>();

    /** Emits when closing finishes. */
    readonly afterCollapse: OutputEmitterRef<void> = output<void>();

    /** ID of the collapsible: the one given, or a generated one. */
    readonly id: Signal<string> = computed(() => this.idInput() ?? this._generatedId);

    /** Triggers, most recently pressed first, for returning focus on close. */
    private readonly _triggers = signal<readonly HTMLElement[]>([]);

    /** Disclosure state shared by every disclosure component. */
    private readonly _state = disclosure({
        expanded: this.expandedInput,
        disabled: this.disabled,
        region: () => this._host,
        hidden: this.hiddenMode,
        // Returns focus to a trigger that stays usable, not one in the region going inert.
        focusOnClose: () =>
            this._triggers()
                .find(trigger => !this._host.contains(trigger))
                ?.focus(),
        changed: expanded => this.expandedChange.emit(expanded),
        opened: () => this.opened.emit(),
        closed: () => this.closed.emit(),
        afterExpand: () => this.afterExpand.emit(),
        afterCollapse: () => this.afterCollapse.emit()
    });

    /** Whether the collapsible is open. */
    readonly expanded: Signal<boolean> = this._state.expanded;

    /** `data-state` of the collapsible, for styling. */
    readonly state: Signal<CollapsibleState> = computed(() =>
        this.expanded() ? 'open' : 'closed'
    );

    /**
     * Whether the collapsible has been laid out; nothing animates before.
     * @docs-private
     */
    readonly _ready: Signal<boolean> = this._state.ready;

    // Filtered below so that nested collapsibles keep their own.
    private readonly _contentDefs = contentChildren(CollapsibleContent, { descendants: true });
    protected readonly _content = computed(
        () => this._contentDefs().find(content => content._collapsible === this)?.template ?? null
    );

    /** Whether the lazy content has been created. */
    protected readonly _rendered = this._state.rendered;

    /** `hidden` attribute of the body, set once closing finishes. */
    protected readonly _hidden = this._state.hidden;

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-collapsible',
            modifiers: [
                ['expanded', this.expanded()],
                ['settled', this._state.settled()],
                ['static', !this._ready()]
            ]
        })
    );

    /** Opens the collapsible, unless disabled. */
    open(): void {
        this._state.open();
    }

    /** Closes the collapsible, unless disabled. */
    close(): void {
        this._state.close();
    }

    /** Toggles the collapsible, unless disabled. */
    toggle(): void {
        this._state.toggle();
    }

    /**
     * Records the pressed trigger, so focus returns to it on close.
     * @docs-private
     */
    _pressedBy(trigger: HTMLElement): void {
        this._triggers.update(all => [trigger, ...all.filter(each => each !== trigger)]);
    }

    /** @docs-private */
    _addTrigger(trigger: HTMLElement): void {
        this._triggers.update(all => (all.includes(trigger) ? all : [...all, trigger]));
    }

    /** @docs-private */
    _removeTrigger(trigger: HTMLElement): void {
        this._triggers.update(all => all.filter(each => each !== trigger));
    }

    /** Opens the collapsible when find in page reaches its text. */
    protected _onBeforeMatch(): void {
        this._state.onBeforeMatch();
    }
}
