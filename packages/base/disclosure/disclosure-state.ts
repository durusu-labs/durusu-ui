import {
    afterNextRender,
    assertInInjectionContext,
    computed,
    DestroyRef,
    effect,
    inject,
    Injector,
    linkedSignal,
    Signal,
    signal,
    untracked,
    WritableSignal
} from '@angular/core';
import { TransitionEndWatcher, TransitionPhase, MotionService } from '@durusu/base/motion';

/** Possible ways a closed body is hidden once it has finished closing. */
export type DisclosureHidden = 'until-found' | 'hidden';

/** Object that can be used to configure a `DisclosureState`. */
export interface DisclosureOptions {
    /** Whether it is open, as bound. The state follows each new value. */
    readonly expanded: () => boolean;

    /** Whether the user is kept from opening and closing it. Code still can. */
    readonly disabled?: () => boolean;

    /** The element whose transition opens and closes it. Each change waits for its end. */
    readonly region: () => HTMLElement | null | undefined;

    /** Property whose transition ends a change. Defaults to `'grid-template-rows'`. */
    readonly property?: string;

    /** How the body is hidden once it has closed. Defaults to `'until-found'`. */
    readonly hidden?: () => DisclosureHidden;

    /**
     * Moves focus out of a body that closes with focus in it, such as to its header,
     * so that focus is not lost as the body goes inert.
     */
    readonly focusOnClose?: () => void;

    /** Called when it opens or closes, by the user, by find in page or by code. */
    readonly changed?: (expanded: boolean) => void;

    /** Called when it starts to open. */
    readonly opened?: () => void;

    /** Called when it starts to close. */
    readonly closed?: () => void;

    /** Called when it has finished opening, its body at full height. */
    readonly afterExpand?: () => void;

    /** Called when it has finished closing, its body hidden. */
    readonly afterCollapse?: () => void;

    /** The injector, when the state is made outside an injection context. */
    readonly injector?: Injector;
}

/**
 * The state of one region that opens and closes, such as an accordion's item,
 * a collapsible, or a vertical stepper's step.
 */
export class DisclosureState {
    /** Whether it is open. */
    readonly expanded: Signal<boolean>;

    /** Its phase, closed, opening, open or closing. */
    readonly phase: Signal<TransitionPhase>;

    /** Whether it is open and at rest, when its body no longer needs to clip its content. */
    readonly settled: Signal<boolean>;

    /** Whether its lazy content should be rendered, from its first opening on. */
    readonly rendered: Signal<boolean>;

    /** Whether it has been laid out. Until then nothing moves, so it is drawn as it starts. */
    readonly ready: Signal<boolean>;

    /** The body's `hidden` attribute, how it is hidden once closed, or `null` otherwise. */
    readonly hidden: Signal<DisclosureHidden | null>;

    private readonly _expanded: WritableSignal<boolean>;
    private readonly _phase = signal<TransitionPhase>('closed');
    private readonly _rendered = signal(false);
    private readonly _ready = signal(false);
    private readonly _animations: MotionService;
    /** Settles a change when the region's transition ends. */
    private readonly _settleWatcher: TransitionEndWatcher;

    /** The value last followed, or `null` before the first. */
    private _followed: boolean | null = null;

    constructor(private readonly _options: DisclosureOptions) {
        const injector = _options.injector ?? inject(Injector);
        this._animations = injector.get(MotionService);
        this._settleWatcher = new TransitionEndWatcher(injector.get(DestroyRef));
        this._expanded = linkedSignal(() => _options.expanded());
        this.expanded = this._expanded.asReadonly();
        this.phase = this._phase.asReadonly();
        this.settled = computed(() => this._phase() === 'open');
        this.rendered = this._rendered.asReadonly();
        this.ready = this._ready.asReadonly();
        this.hidden = computed(() =>
            this._phase() === 'closed' ? (_options.hidden?.() ?? 'until-found') : null
        );

        afterNextRender(() => this._ready.set(true), { injector });
        effect(
            () => {
                const expanded = this.expanded();
                untracked(() => this._follow(expanded));
            },
            { injector }
        );
    }

    /** Opens it, unless it is disabled. Returns whether it changed. */
    open(): boolean {
        return this.set(true);
    }

    /** Closes it, unless it is disabled. Returns whether it changed. */
    close(): boolean {
        return this.set(false);
    }

    /** Opens or closes it, unless it is disabled. Returns whether it changed. */
    toggle(): boolean {
        return this.set(!this.expanded());
    }

    /** Opens or closes it as the user would, so not while disabled. Returns whether it changed. */
    set(expanded: boolean): boolean {
        if (this._options.disabled?.() || expanded === this.expanded()) return false;
        this.write(expanded);
        return true;
    }

    /**
     * Opens or closes it even while it is disabled, as a group does that closes one item when
     * another opens.
     */
    write(expanded: boolean): void {
        if (expanded === this.expanded()) return;
        this._expanded.set(expanded);
        this._options.changed?.(expanded);
    }

    /** Opens it when find in page reaches its text. Bind it to the body's `(beforematch)`. */
    onBeforeMatch(): void {
        this.write(true);
    }

    /** Starts the phase a new value calls for. */
    private _follow(expanded: boolean): void {
        if (expanded) this._rendered.set(true);
        const first = this._followed === null;
        if (expanded === this._followed) return;
        this._followed = expanded;
        // The first value is how it starts, not a change.
        if (first) {
            this._phase.set(expanded ? 'open' : 'closed');
            return;
        }
        if (expanded) {
            this._phase.set('opening');
            this._options.opened?.();
        } else {
            // Focus in the body would be lost as the body goes inert.
            const region = this._options.region();
            const active = region?.ownerDocument.activeElement;
            if (region && active && region.contains(active)) this._options.focusOnClose?.();
            this._phase.set('closing');
            this._options.closed?.();
        }
        // Until it is laid out, or with animations off, nothing moves.
        if (!this._ready() || !this._animations.animate()) {
            this._settle();
            return;
        }
        this._settleWatcher.watch(this._options.region(), () => this._settle(), {
            property: this._options.property ?? 'grid-template-rows'
        });
    }

    /** Ends a change that is running. */
    private _settle(): void {
        this._settleWatcher.cancel();
        const phase = this._phase();
        if (phase === 'opening') {
            this._phase.set('open');
            this._options.afterExpand?.();
        } else if (phase === 'closing') {
            this._phase.set('closed');
            this._options.afterCollapse?.();
        }
    }
}

/** Creates a `DisclosureState`, in an injection context or with the `injector` option. */
export function disclosure(options: DisclosureOptions): DisclosureState {
    if (!options.injector) assertInInjectionContext(disclosure);
    return new DisclosureState(options);
}
