import { NgTemplateOutlet } from '@angular/common';
import {
    afterNextRender,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChildren,
    DestroyRef,
    effect,
    ElementRef,
    forwardRef,
    inject,
    Injector,
    input,
    isDevMode,
    model,
    output,
    signal,
    untracked,
    viewChildren,
    ViewEncapsulation
} from '@angular/core';
import { _A11yStylesLoader, IdGenerator, KeyManager } from '@durusu/base/a11y';
import { SharedResizeObserver } from '@durusu/base/observers';
import { devWarning, StylesRegistry, optionalBooleanAttribute } from '@durusu/base/utils';
import { MotionService } from '@durusu/base/motion';
import { Disclosure } from '@durusu/base/disclosure';
import { getDirection } from '@durusu/base/bidi';
import { Orientation, classMap } from '@durusu/ui/common';
import { Step } from './step';
import { injectStepperConfig, injectStepperLabels } from './stepper-config';
import { stepCountWarning, unavailableStepWarning } from './stepper-errors';
import { StepperIcon } from './stepper-slots';
import {
    DURUSU_STEPPER,
    StepperIconContext,
    StepperLabelPosition,
    StepperRef,
    StepperRenderMode,
    StepperSelectionChange,
    StepState
} from './stepper-types';

/** Recommended range of step counts. */
const MIN_STEPS = 3;
const MAX_STEPS = 6;

/** Step as the template draws it. */
interface StepView {
    readonly step: Step;
    readonly index: number;
    readonly state: StepState;
    readonly selected: boolean;
    /** Whether it can be opened now. */
    readonly reachable: boolean;
    /** Whether it shows as done. */
    readonly done: boolean;
    /** Whether its panel is built. */
    readonly built: boolean;
    readonly icon: StepperIcon | undefined;
    readonly iconContext: StepperIconContext;
    /** Status read as its description, such as "Step 2 of 4, completed". */
    readonly status: string;
}

/** Guides the user through a task in ordered steps. */
@Component({
    selector: 'durusu-stepper',
    exportAs: 'durusuStepper',
    templateUrl: './stepper.html',
    styleUrl: './stepper.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [NgTemplateOutlet, Disclosure],
    providers: [{ provide: DURUSU_STEPPER, useExisting: forwardRef(() => Stepper) }],
    host: {
        '[class]': '_hostClasses()',
        // The list takes the name, as the host has no role.
        '[attr.aria-label]': 'null'
    }
})
export class Stepper implements StepperRef {
    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _injector = inject(Injector);
    private readonly _animations = inject(MotionService);
    private readonly _config = injectStepperConfig();

    /** @docs-private */
    protected readonly _labels = injectStepperLabels();

    /** Index of the open step. Writing it skips the rules. */
    readonly selectedIndex = model(0);

    /** Orientation of the stepper. Defaults to the config's. */
    readonly orientation = input<Orientation | undefined>();

    /** Position of a horizontal stepper's labels. Defaults to the config's. */
    readonly labelPosition = input<StepperLabelPosition | undefined>();

    /** When a step's panel is built. Defaults to the config's. */
    readonly renderMode = input<StepperRenderMode | undefined>();

    /** Whether each step must be done before the next opens. Defaults to the config's. */
    readonly linear = input<boolean | undefined, string | boolean | null | undefined>(undefined, {
        transform: optionalBooleanAttribute
    });

    /** Accessible name of the step list. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** Emits when another step opens. */
    readonly selectionChange = output<StepperSelectionChange>();

    /**
     * ID of the step list, which also names the panels.
     * @docs-private
     */
    protected readonly _listId = inject(IdGenerator).nextId('duc-stepper-list');

    // All descendants, filtered to its own, as a nested stepper has its own.
    private readonly _allSteps = contentChildren(Step, { descendants: true });

    /** Steps of the stepper, in order. */
    readonly steps = computed(() => this._allSteps().filter(step => step._stepper === this));

    private readonly _allIcons = contentChildren(StepperIcon, { descendants: true });

    private readonly _icons = computed(() => {
        const byState = new Map<StepState, StepperIcon>();
        for (const icon of this._allIcons()) {
            if (icon._stepper === this) byState.set(icon.state(), icon);
        }
        return byState;
    });

    private readonly _headers = viewChildren<ElementRef<HTMLButtonElement>>('header');

    /** @docs-private */
    protected readonly _vertical = computed(
        () => (this.orientation() ?? this._config.orientation) === 'vertical'
    );

    private readonly _labelPosition = computed(
        () => this.labelPosition() ?? this._config.labelPosition
    );

    private readonly _renderMode = computed(() => this.renderMode() ?? this._config.renderMode);

    private readonly _linear = computed(() => this.linear() ?? this._config.linear);

    /** Whether the headers are tabs: steps in any order, in a row. */
    protected readonly _tabs = computed(() => !this._linear() && !this._vertical());

    /** Whether the row's labels overflow it, which compacts it. */
    private readonly _compact = signal(false);

    /** Width of the row with every label, measured as it overflowed. */
    private _fullWidth = 0;

    protected readonly _hostClasses = computed(() => {
        const vertical = this._vertical();
        return classMap({
            block: 'duc-stepper',
            modifiers: [
                vertical ? 'vertical' : 'horizontal',
                !vertical && `label-${this._labelPosition()}`,
                this._linear() && 'linear',
                !vertical && this._compact() && 'compact'
            ]
        });
    });

    /** Open step, or `null` with no steps. */
    readonly selectedStep = computed(() => this.steps()[this.selectedIndex()] ?? null);

    // Keyed by step, so a step added before another does not take its state.
    /** Steps whose panel is built. */
    private readonly _built = signal<ReadonlySet<Step>>(new Set());

    /** Steps opened and left, which show their errors or as done. */
    private readonly _visited = signal<ReadonlySet<Step>>(new Set());

    /** Steps Next was pressed on while not done, which show their errors. */
    private readonly _attempted = signal<ReadonlySet<Step>>(new Set());

    /** Step last open, to tell which one was left. */
    private _previous: Step | null = null;

    private readonly _keys = new KeyManager<Step>({
        items: this.steps,
        onActivate: (_step, index) => this._headers()[index]?.nativeElement.focus(),
        // A header that can't be opened is still focusable.
        skip: () => false,
        homeAndEnd: true,
        orientation: () => (this._vertical() ? 'vertical' : 'horizontal'),
        direction: () => getDirection(this._host)
    });

    /**
     * Index of the header Tab reaches.
     * @docs-private
     */
    protected readonly _tabStop = computed(() => {
        const active = this._keys.activeIndex();
        return active >= 0 ? active : this.selectedIndex();
    });

    /** @docs-private */
    protected readonly _views = computed<readonly StepView[]>(() => {
        const steps = this.steps();
        const selected = this.selectedIndex();
        const labels = this._labels;
        const eager = this._renderMode() === 'eager';
        const built = this._built();
        const icons = this._icons();
        return steps.map((step, index) => {
            const state = this._stateOf(step);
            const error = state === 'error';
            const done = !error && this._shownDone(step);
            const reachable = this._reachable(index);
            const status = [
                labels.position(index + 1, steps.length),
                error && labels.error,
                done && labels.completed,
                done && step.editable() && index !== selected && labels.editable,
                !reachable && !done && !error && labels.unavailable
            ]
                .filter(Boolean)
                .join(', ');
            return {
                step,
                index,
                state,
                selected: index === selected,
                reachable,
                done,
                built: eager || built.has(step),
                icon: icons.get(state),
                iconContext: {
                    $implicit: index,
                    index,
                    active: index === selected,
                    optional: step.optional()
                },
                status
            };
        });
    });

    constructor() {
        inject(StylesRegistry).register(_A11yStylesLoader);

        if (isDevMode()) {
            let warned = false;
            effect(() => {
                const count = this.steps().length;
                if (warned || !count || (count >= MIN_STEPS && count <= MAX_STEPS)) return;
                warned = true;
                devWarning(stepCountWarning(count));
            });
        }

        // The step left is visited and the one opened is built. The initial step is not a visit.
        let previousIndex = -1;
        effect(() => {
            const index = this.selectedIndex();
            const steps = this.steps();
            const current = steps[index];
            const previous = this._previous;
            const indexMoved = index !== previousIndex;
            previousIndex = index;
            // The open step stays open when steps before it are added or removed.
            if (!indexMoved && previous && previous !== current && steps.includes(previous)) {
                this.selectedIndex.set(steps.indexOf(previous));
                return;
            }
            if (!current) return;
            untracked(() => {
                this._previous = current;
                if (previous && previous !== current) {
                    // Checked before the panels change, while focus is still there.
                    if (this._focusInPanel()) this._focusHeaderAfterRender();
                    if (!previous.disabled() && steps.includes(previous)) {
                        this._visited.update(visited => new Set(visited).add(previous));
                    }
                }
                if (!this._built().has(current)) {
                    this._built.update(built => new Set(built).add(current));
                }
                if (this._keys.activeIndex() !== index) this._keys.updateActiveItem(index);
            });
        });

        // Keeps the open header in view.
        effect(() => {
            this.selectedIndex();
            this._vertical();
            this._headers();
            afterNextRender(() => this._scrollSelectedIntoView(), { injector: this._injector });
        });

        // Moves off an open step that can't be open.
        effect(() => {
            this.selectedIndex();
            // Every step's, as the one to open instead may be enabled later.
            for (const step of this.steps()) step.disabled();
            afterNextRender(() => this._validateSelection(), { injector: this._injector });
        });

        // Checks whether the labels fit on resize and as the steps change.
        const stopObserving = inject(SharedResizeObserver).observe(this._host, () =>
            this._checkFit()
        );
        effect(() => {
            for (const step of this.steps()) {
                step.label();
                step.description();
            }
            this._labelPosition();
            this._vertical();
            untracked(() => this._expand());
        });

        inject(DestroyRef).onDestroy(() => {
            this._keys.destroy();
            stopObserving();
        });
    }

    /** Goes to the next step. A linear stepper stays on a step that is not done. */
    next(): void {
        const steps = this.steps();
        const current = this.selectedIndex();
        const target = steps.findIndex((step, index) => index > current && !step.disabled());
        if (target < 0) return;
        if (this._reachable(target)) {
            this.select(target);
            return;
        }
        // Shows why: the step itself, or one before it that is no longer done.
        const blocking = steps.slice(0, target).filter(step => this._holdsBack(step));
        for (const step of blocking) step._touchControl();
        this._attempted.update(attempted => new Set([...attempted, ...blocking]));
    }

    /** Goes back to the nearest step before that can be opened. */
    previous(): void {
        for (let index = this.selectedIndex() - 1; index >= 0; index--) {
            if (this._reachable(index)) {
                this.select(index);
                return;
            }
        }
    }

    /**
     * Opens a step by the stepper's rules, as its header does.
     * @param index Index of the step.
     * @returns Whether the step is open now.
     */
    select(index: number): boolean {
        const steps = this.steps();
        const previouslySelectedIndex = this.selectedIndex();
        if (index === previouslySelectedIndex) return true;
        const step = steps[index];
        if (!step || !this._reachable(index)) return false;
        this.selectedIndex.set(index);
        this.selectionChange.emit({
            selectedIndex: index,
            previouslySelectedIndex,
            selectedStep: step,
            previouslySelectedStep: steps[previouslySelectedIndex] ?? null
        });
        return true;
    }

    /** Resets the stepper to the first step that can be opened, as new. */
    reset(): void {
        this._visited.set(new Set());
        this._attempted.set(new Set());
        const index = Math.max(
            0,
            this.steps().findIndex(step => !step.disabled())
        );
        const first = this.steps()[index] ?? null;
        // Not a step left, so it isn't marked as visited.
        this._previous = first;
        this._built.set(new Set(first ? [first] : []));
        for (const step of this.steps()) step.stepControl()?.markAsUntouched();
        if (this._focusInPanel()) this._focusHeaderAfterRender();
        this.selectedIndex.set(index);
    }

    /**
     * IDs that name a panel.
     * @docs-private
     */
    protected _panelLabelledBy(headerId: string): string {
        return this.ariaLabel() ? `${this._listId} ${headerId}` : headerId;
    }

    /** @docs-private */
    protected _onHeaderClick(index: number): void {
        this._keys.updateActiveItem(index);
        this.select(index);
    }

    /** @docs-private */
    protected _onHeaderFocus(index: number): void {
        this._keys.updateActiveItem(index);
    }

    /**
     * Moves between headers with the arrows, Home and End.
     * @docs-private
     */
    protected _onKeydown(event: KeyboardEvent): void {
        if (this._keys.activeIndex() < 0) this._keys.updateActiveItem(this.selectedIndex());
        this._keys.onKeydown(event);
    }

    /** Whether a step shows its error. */
    private _hasError(step: Step): boolean {
        const attempted = this._attempted().has(step);
        if (step.stepControl()) {
            return step._controlInvalid() && (this._visited().has(step) || attempted);
        }
        return step.errorState() || (attempted && !step._isComplete());
    }

    /** Whether a step shows as done. */
    private _shownDone(step: Step): boolean {
        return step._isComplete() || this._visited().has(step);
    }

    /** State of a step's mark. */
    private _stateOf(step: Step): StepState {
        const set = step.state();
        if (set) return set;
        if (this._hasError(step)) return 'error';
        return this._shownDone(step) ? 'done' : 'number';
    }

    /** Whether a step can be opened now. */
    private _reachable(index: number): boolean {
        const steps = this.steps();
        const step = steps[index];
        if (!step || step.disabled()) return false;
        if (!this._linear()) return true;
        const selected = this.selectedIndex();
        if (index === selected) return true;
        if (index < selected) return step.editable();
        return !steps.slice(0, index).some(each => this._holdsBack(each));
    }

    /** Whether a linear stepper stops at a step: one not done, unless optional or disabled. */
    private _holdsBack(step: Step): boolean {
        return !step._isComplete() && !step.optional() && !step.disabled();
    }

    /** Compacts a row whose labels overflow it. */
    private _checkFit(): void {
        const list = this._host.querySelector<HTMLElement>(':scope > .duc-stepper__list');
        if (!list || this._vertical()) return;
        if (!this._compact()) {
            if (list.scrollWidth > list.clientWidth + 1) {
                this._fullWidth = list.scrollWidth;
                this._compact.set(true);
            }
        } else if (list.clientWidth >= this._fullWidth) {
            this._expand();
        }
    }

    /**
     * Shows every label, then checks that they fit: a row narrow enough for the styles to compact
     * it hides its full width.
     */
    private _expand(): void {
        this._compact.set(false);
        afterNextRender(() => this._checkFit(), { injector: this._injector });
    }

    /** Whether focus is in a panel. */
    private _focusInPanel(): boolean {
        const focused = this._host.ownerDocument.activeElement;
        return (
            !!focused &&
            this._host.contains(focused) &&
            !this._headers().some(header => header.nativeElement === focused)
        );
    }

    /** Moves focus from a closing panel to the open step's header. */
    private _focusHeaderAfterRender(): void {
        afterNextRender(() => this._keys.setActiveItem(this.selectedIndex()), {
            injector: this._injector
        });
    }

    /** Scrolls the open header into view within the row, never the page. */
    private _scrollSelectedIntoView(): void {
        if (this._vertical()) return;
        const header = this._headers()[this.selectedIndex()]?.nativeElement;
        const row = header?.closest<HTMLElement>('.duc-stepper__list');
        if (!header || !row) return;
        const box = header.getBoundingClientRect();
        const rowBox = row.getBoundingClientRect();
        const delta =
            box.left < rowBox.left
                ? box.left - rowBox.left
                : box.right > rowBox.right
                  ? box.right - rowBox.right
                  : 0;
        if (!delta) return;
        row.scrollBy({
            left: delta,
            behavior: this._animations.scrollBehavior()
        });
    }

    /** Opens the first step that can be. */
    private _validateSelection(): void {
        const steps = this.steps();
        if (!steps.length) return;
        const selected = this.selectedIndex();
        const step = steps[selected];
        if (step && !step.disabled()) return;
        const first = steps.findIndex(each => !each.disabled());
        if (first < 0) return;
        if (isDevMode()) {
            const reason = step ? 'disabled' : `not one of the ${String(steps.length)} steps`;
            devWarning(unavailableStepWarning(selected, reason, first));
        }
        this.selectedIndex.set(first);
    }
}
