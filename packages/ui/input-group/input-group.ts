import {
    afterEveryRender,
    afterNextRender,
    AfterViewInit,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChildren,
    DOCUMENT,
    effect,
    ElementRef,
    forwardRef,
    inject,
    input,
    isDevMode,
    signal,
    ViewEncapsulation
} from '@angular/core';
import { DISABLED_GROUP } from '@durusu/base/forms';
import { SharedResizeObserver } from '@durusu/base/observers';
import { devWarning, requestFrame, roundTo, valueOr } from '@durusu/base/utils';
import { classMap, Size } from '@durusu/ui/common';
import {
    BoxedFieldControl,
    connectToField,
    DURUSU_FIELD_LABEL_BOX,
    FieldContext,
    FieldLabel,
    FieldLabelBox
} from '@durusu/ui/field';
import { injectInputGroupConfig } from './input-group-config';
import { DURUSU_INPUT_GROUP, InputGroupControl, InputGroupHost } from './input-group-control';
import {
    labelOverBlockRowWarning,
    misplacedLabelWarning,
    unnamedControlWarning
} from './input-group-errors';
import { InputGroupAddon } from './input-group-slots';
import {
    InputGroupDividers,
    InputGroupFloatLabel,
    InputGroupLabelPosition
} from './input-group-types';

/** The place and room of a label written in a group, in pixels. */
interface LabelBox {
    /** Distance from the box's start to the label's. */
    readonly start: number;
    /** Width of the label's text at full size. */
    readonly text: number;
    /** Width of the box from the label's start to the box's end. */
    readonly room: number;
    /** Width the label has at rest: that of the control it rests over, less its padding. */
    readonly restRoom: number;
}

/** Elements in the box that handle a press themselves. */
/** Returns controls in the order of their boxes in the document, others where they stood. */
function inDocumentOrder(controls: readonly InputGroupControl[]): readonly InputGroupControl[] {
    return [...controls].sort((a, b) => {
        if (!a.boxElement || !b.boxElement) return 0;
        const position = a.boxElement.compareDocumentPosition(b.boxElement);
        if (position & Node.DOCUMENT_POSITION_FOLLOWING) return -1;
        return position & Node.DOCUMENT_POSITION_PRECEDING ? 1 : 0;
    });
}

const INTERACTIVE_SELECTOR = 'a, button, input, select, textarea, label, [tabindex]';

/**
 * Component that draws one box round a control and what sits with it: icons, text, buttons,
 * a label that floats, rows above or below, and further controls.
 */
@Component({
    selector: 'durusu-input-group',
    exportAs: 'durusuInputGroup',
    template: '<ng-content />',
    styleUrl: './input-group.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    providers: [
        { provide: DURUSU_INPUT_GROUP, useExisting: forwardRef(() => InputGroup) },
        { provide: DURUSU_FIELD_LABEL_BOX, useExisting: forwardRef(() => InputGroup) },
        {
            provide: DISABLED_GROUP,
            // A group inside a disabled one, such as a field set, is disabled too.
            useFactory: () => {
                const outer = inject(DISABLED_GROUP, { optional: true, skipSelf: true });
                const group = inject(InputGroup);
                return computed(() => group.disabledInput() || !!outer?.());
            }
        }
    ],
    host: {
        '[class]': '_hostClasses()',
        '[attr.role]': '_isGroup() ? "group" : null',
        '[attr.aria-labelledby]': '_isGroup() ? labelId() : null',
        '[attr.aria-disabled]': '(_isGroup() && disabled()) || null',
        '[style.--_duc-input-group-label-start.px]': '_labelBox()?.start',
        '[style.--_duc-input-group-label-text.px]': '_labelBox()?.text',
        '[style.--_duc-input-group-label-room.px]': '_labelBox()?.room',
        '[style.--_duc-input-group-label-rest-room.px]': '_labelBox()?.restRoom',
        '(mousedown)': '_onPress($event)',
        '(click)': '_onClick($event)'
    }
})
export class InputGroup implements InputGroupHost, FieldLabelBox, BoxedFieldControl, AfterViewInit {
    private readonly _config = injectInputGroupConfig();
    private readonly _document = inject(DOCUMENT);

    /**
     * Implemented as part of `InputGroupContext`.
     * @docs-private
     */
    readonly box = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** Size of the box, which matches a button of the same size. Defaults to the config's value. */
    // eslint-disable-next-line @angular-eslint/no-input-rename
    readonly sizeInput = input<Size | undefined>(undefined, { alias: 'size' });

    /** Whether everything in the group is disabled. */
    // eslint-disable-next-line @angular-eslint/no-input-rename
    readonly disabledInput = input(false, { alias: 'disabled', transform: booleanAttribute });

    /** Dividers between what the group holds. With them, text addons are tinted. */
    readonly dividers = input('none', { transform: valueOr<InputGroupDividers>('none') });

    /** Where a label written in the group floats. Defaults to the config's value. */
    readonly labelPosition = input<InputGroupLabelPosition>();

    /** Behaviour of a label written in the group. Defaults to the config's value. */
    readonly floatLabel = input<InputGroupFloatLabel>();

    /**
     * The controls in the box, in the order they connected.
     * @docs-private
     */
    readonly _controls = signal<readonly InputGroupControl[]>([]);
    /**
     * The labels in the box, in the order they connected.
     * @docs-private
     */
    private readonly _labels = contentChildren(FieldLabel);
    private readonly _addons = contentChildren(InputGroupAddon);

    /** The field round the group, which names and describes it. */
    private readonly _field: FieldContext | null;

    /** The group's first control, which a label names and rests over. */
    private readonly _first = computed<InputGroupControl | undefined>(() => this._ordered()[0]);

    /**
     * The controls as the box shows them. A control that comes back, as inside an `@if`,
     * connects after those that stayed, and is still the first when it is written first.
     */
    private readonly _ordered = computed(() => inDocumentOrder(this._controls()));

    /** Whether the group has shown its first state. Until then its label doesn't transition. */
    private readonly _settled = signal(false);

    /**
     * The label's place and room in the box, which size it and the gap the edge leaves for it.
     * `null` until measured, as on the server, or with no label.
     */
    protected readonly _labelBox = signal<LabelBox | null>(null, {
        equal: (a, b) =>
            a?.start === b?.start &&
            a?.text === b?.text &&
            a?.room === b?.room &&
            a?.restRoom === b?.restRoom
    });

    /**
     * Implemented as part of `InputGroupContext`.
     * @docs-private
     */
    readonly size = computed<Size>(
        () => this.sizeInput() ?? this._field?.size() ?? this._config.size
    );

    /**
     * Implemented as part of `InputGroupContext`.
     * @docs-private
     */
    readonly labelId = computed(() => this._labels()[0]?.id() ?? this._field?.labelId() ?? null);

    /**
     * Whether the group holds several things to operate: more than one control,
     * or a control and a button beside it, which the group's name then tells what it acts on.
     */
    protected readonly _isGroup = computed(
        () =>
            this._controls().length > 1 ||
            (this._controls().length === 1 &&
                this.labelId() !== null &&
                this._addons().some(addon => addon._operable()))
    );

    /**
     * Implemented as part of `InputGroupContext`.
     * @docs-private
     */
    readonly describedBy = computed(() => this._field?.describedBy() ?? null);

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly boxElement = this.box;

    /**
     * Implemented as part of `FieldLabelBox`.
     * @docs-private
     */
    readonly context: FieldContext = {
        labelId: this.labelId,
        describedBy: this.describedBy,
        box: signal(this.box).asReadonly(),
        size: this.size
    };

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly boxed = true;

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly labelable = true;

    /**
     * Implemented as part of `BoxedFieldControl`.
     * @docs-private
     */
    readonly controlType = 'input-group';

    /**
     * ID of the first control, when a label's `for` can point at it.
     * @docs-private
     */
    readonly id = computed(() => {
        const first = this._first();
        return first?.labelable ? first.id() : null;
    });

    /**
     * Implemented as part of `FieldLabelBox`.
     * @docs-private
     */
    readonly labelFor = this.id;

    /**
     * Whether the first control has nothing to show, so a label rests over it.
     * @docs-private
     */
    readonly empty = computed(() => this._first()?.empty() ?? true);

    /**
     * Whether a control in the group has focus.
     * @docs-private
     */
    readonly focused = computed(() => this._controls().some(control => control.focused()));

    /**
     * Whether the group, or every control in it, is disabled.
     * @docs-private
     */
    readonly disabled = computed(() => {
        const controls = this._controls();
        return (
            this.disabledInput() ||
            (controls.length > 0 && controls.every(control => control.disabled()))
        );
    });

    /**
     * Whether the first control is required.
     * @docs-private
     */
    readonly required = computed(() => this._first()?.required() ?? false);

    /**
     * Whether the first control is read-only.
     * @docs-private
     */
    readonly readonly = computed(() => this._first()?.readonly?.() ?? false);

    /**
     * Whether a control in the group shows its errors now.
     * @docs-private
     */
    readonly errorState = computed(
        // A disabled group validates nothing, whatever its controls' forms still say.
        () => !this.disabledInput() && this._controls().some(control => control.errorState())
    );

    /**
     * Validation errors of the first control that shows them.
     * @docs-private
     */
    readonly errors = computed(
        () =>
            this._controls()
                .find(control => control.errorState())
                ?.errors?.() ?? []
    );

    /**
     * Character count of the first control.
     * @docs-private
     */
    readonly characterCount = computed(() => this._first()?.characterCount?.() ?? null);

    /**
     * Classes of the host, which carry the group's state to its stylesheet.
     * @docs-private
     */
    protected readonly _hostClasses = computed(() => {
        const hasLabel = this._labels().length > 0;
        const inside = (this.labelPosition() ?? this._config.labelPosition) === 'inside';
        const floated = this.focused() || !this.empty();
        return classMap({
            block: 'duc-input-group',
            modifiers: [
                this.size(),
                this.dividers() === 'full' && 'dividers-full',
                hasLabel && 'has-label',
                hasLabel && inside && 'label-inside',
                // A label that floats onto the edge, which it cuts a gap in.
                hasLabel && !inside && 'notched',
                // Once measured, a label is capped to its room, and its gap is cut out of the edge.
                hasLabel && this._labelBox() !== null && 'label-sized',
                hasLabel && !inside && this._labelBox() !== null && 'cut',
                hasLabel &&
                    (this.floatLabel() ?? this._config.floatLabel) === 'auto' &&
                    !floated &&
                    'resting',
                hasLabel && this.required() && 'required',
                !this._settled() && 'settling',
                this.focused() && 'focused',
                this.errorState() && 'invalid',
                this.disabled() && 'disabled',
                this.readonly() && 'readonly',
                this._addons().some(addon => addon.align() !== 'inline') && 'rows',
                this._first()?.controlType
            ]
        });
    });

    constructor() {
        this._field = connectToField(this);
        // Transitions return two frames after the first render.
        afterNextRender(() => {
            const view = this._document.defaultView;
            requestFrame(view, () => requestFrame(view, () => this._settled.set(true)));
        });
        // With no render at all, the box is resized by its layout or shown after being hidden,
        // and a font that arrives late changes the width of the label's text.
        const resizes = inject(SharedResizeObserver);
        effect(onCleanup => {
            if (this._labels().length === 0) return;
            const measure = (): void => {
                this._labelBox.set(this._measureLabel());
            };
            const stop = resizes.observe(this.box, measure, 'border-box');
            const fonts = this._document.fonts as FontFaceSet | undefined;
            fonts?.addEventListener('loadingdone', measure);
            onCleanup(() => {
                stop();
                fonts?.removeEventListener('loadingdone', measure);
            });
        });
        // After each render, since an addon before the label, the label's text,
        // the size and the direction all move the label,
        // and none of them need resize the box.
        afterEveryRender({
            read: () => {
                this._labelBox.set(this._measureLabel());
            }
        });
    }

    ngAfterViewInit(): void {
        if (!isDevMode()) return;
        const label = this.box.querySelector(':scope > label.duc-field-label');
        if (label) {
            const next = label.nextElementSibling;
            if (!next || next.matches('[inputgroupaddon], button, a')) {
                devWarning(misplacedLabelWarning());
            }
            if (this._addons().some(addon => addon.align() === 'block-start')) {
                devWarning(labelOverBlockRowWarning());
            }
        }
        const unnamed = Array.from(
            this.box.querySelectorAll<HTMLElement>(':scope > :is(input, textarea)')
        )
            .slice(1)
            .some(
                control =>
                    !control.getAttribute('aria-label') && !control.getAttribute('aria-labelledby')
            );
        if (unnamed) devWarning(unnamedControlWarning());
    }

    /** Measures the label written in the group, or returns `null` with none, or none laid out. */
    private _measureLabel(): LabelBox | null {
        if (this._labels().length === 0) return null;
        const label = this.box.querySelector<HTMLElement>(':scope > label.duc-field-label');
        if (!label || label.offsetHeight === 0) return null;
        const box = this.box.getBoundingClientRect();
        const own = label.getBoundingClientRect();
        // The label is drawn scaled while it floats, and its text is measured at full size.
        const scale = own.height / label.offsetHeight || 1;
        const range = this._document.createRange();
        range.selectNodeContents(label);
        const text = range.getBoundingClientRect().width / scale;
        if (text === 0) return null;
        // The label scales from its start, which is the one side that stays put as it floats.
        const rtl = label.matches(':dir(rtl)');
        const start = rtl ? box.right - own.right : own.left - box.left;
        // By its class, since a browser extension can add an element of its own before it.
        const control = this.box
            .querySelector(':scope > .duc-field-label ~ .duc-input-group__control')
            ?.getBoundingClientRect();
        // In a divided box the control has padding at both ends, which the label starts after.
        const inset = control ? (rtl ? control.right - own.right : own.left - control.left) : 0;
        return {
            start: roundTo(start, 2),
            // Up, so that a label that fits is never a hair too narrow for its own text.
            text: Math.ceil(text * 10) / 10,
            room: roundTo(box.width - start, 2),
            restRoom: roundTo(control ? control.width - 2 * inset : 0, 2)
        };
    }

    /** Focuses the group's first control that isn't disabled. */
    focus(options?: FocusOptions): void {
        this._ordered()
            .find(control => !control.disabled())
            ?.focus(options);
    }

    /**
     * Implemented as part of `FieldLabelBox`.
     * @docs-private
     */
    focusControl(): void {
        if (!this.disabled()) this.focus();
    }

    /**
     * Implemented as part of `InputGroupHost`.
     * @docs-private
     */
    connect(control: InputGroupControl): void {
        this._controls.update(controls => [...controls, control]);
    }

    /**
     * Implemented as part of `InputGroupHost`.
     * @docs-private
     */
    disconnect(control: InputGroupControl): void {
        this._controls.update(controls => controls.filter(each => each !== control));
    }

    /** Keeps focus in the control while the user presses the box beside it. */
    protected _onPress(event: MouseEvent): void {
        if (this.focused() && !this._pressedPart(event)) event.preventDefault();
    }

    /** Focuses the first control when the user clicks in the box beside it. */
    protected _onClick(event: MouseEvent): void {
        if (this.focused() || this.disabled() || this._pressedPart(event)) return;
        this.focus();
    }

    /** Whether a press landed on something in the box that handles it, such as a button. */
    private _pressedPart(event: MouseEvent): boolean {
        const part = event.target instanceof Element && event.target.closest(INTERACTIVE_SELECTOR);
        // Something focusable round the group, such as a dialog, is no part of the box.
        return !!part && part !== this.box && this.box.contains(part);
    }
}
