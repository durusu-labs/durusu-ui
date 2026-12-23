import {
    computed,
    Directive,
    effect,
    ElementRef,
    inject,
    InjectionToken,
    Injector,
    input,
    signal,
    TemplateRef,
    Type
} from '@angular/core';
import { FocusTrapFactory, InteractivityChecker } from '@durusu/base/a11y';
import { injectModalData, ModalContext, ModalRef, ModalState } from './modal-ref';

/** Possible roles of a modal. `alertdialog` is for urgent or destructive confirmations. */
export type ModalRole = 'dialog' | 'alertdialog';

/** Possible places focus goes when a modal opens. */
export type ModalAutoFocus = 'first-tabbable' | 'dialog' | false;

/** The settings of a modal that its container reads. */
export interface ModalSettings {
    /** Role of the modal. */
    role: ModalRole;
    /** Whether the modal keeps the page out of reach and focus inside. */
    modal?: boolean | undefined;
    /** Where focus goes when the modal opens. */
    autoFocus: ModalAutoFocus;
    /** Accessible name of the modal, in place of its title. */
    ariaLabel?: string | undefined;
    /** ID of the element that names the modal. Defaults to its title. */
    ariaLabelledBy?: string | undefined;
    /** ID of the element that describes the modal. Defaults to the content of an `alertdialog`. */
    ariaDescribedBy?: string | undefined;
}

/**
 * Injection token that provides the settings a modal opened with, 
 * so that its container can read them as it is created, before its `settings` input is set.
 */
export const MODAL_SETTINGS = new InjectionToken<ModalSettings>('ModalSettings');

/**
 * Base of every modal surface's container, with its role, its name, its focus trap and its content.
 */
@Directive({
    host: {
        '[attr.id]': '_ref.id',
        '[attr.role]': '_modal() ? settings().role : _nonModalRole()',
        '[attr.aria-modal]': '_modal() ? "true" : null',
        '[attr.aria-label]': 'settings().ariaLabel ?? null',
        '[attr.aria-labelledby]': '_labelledBy()',
        '[attr.aria-describedby]': '_describedBy()',
        tabindex: '-1'
    }
})
export abstract class ModalContainer {
    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _checker = inject(InteractivityChecker);
    protected readonly _ref = inject(ModalRef);
    /**
     * The injector template content resolves the ref and the data through, 
     * rather than the one where the template was declared.
     */
    protected readonly _injector = inject(Injector);

    /** The component or template the modal renders. */
    readonly content = input.required<Type<unknown> | TemplateRef<unknown>>();
    /** The modal's settings. */
    readonly settings = input.required<ModalSettings>();
    /** The modal's phase, to bind the surface's state classes to. */
    readonly phase = input<ModalState>('closed');

    /** Name of the BEM block the content's slots class themselves under. */
    abstract readonly _block: string;

    /**
     * ID of the title, which the title slot sets.
     * @docs-private
     */
    readonly _titleId = signal<string | null>(null);
    /**
     * ID of the content, which the content slot sets.
     * @docs-private
     */
    readonly _contentId = signal<string | null>(null);
    /**
     * How many close buttons sit in the content's header slot.
     * @docs-private
     */
    readonly _headerCloses = signal(0);
    /**
     * The element that takes focus when the modal opens, which the initial focus slot sets.
     * @docs-private
     */
    _initialFocus: HTMLElement | null = null;

    /** Whether the modal keeps the page out of reach and focus inside. */
    protected readonly _modal = computed(() => this.settings().modal !== false);

    /**
     * Gets the role of the surface while it is not modal: 
     * a region of the page, by default. 
     */
    protected _nonModalRole(): string {
        return 'complementary';
    }

    /** Key of the template context that holds the ref, named after the surface, as `drawerRef`. */
    abstract readonly _refKey: string;

    /** The data the modal was opened with. */
    private readonly _data = injectModalData();

    /** The context template content renders with. */
    protected readonly _context = computed(
        (): ModalContext => ({ $implicit: this._data, [this._refKey]: this._ref }) as ModalContext
    );

    /** The content, when it is a template. */
    protected readonly _template = computed(() => {
        const content = this.content();
        return content instanceof TemplateRef ? content : null;
    });

    /** The content, when it is a component. */
    protected readonly _component = computed(() => {
        const content = this.content();
        return content instanceof TemplateRef ? null : content;
    });

    /** ID of the element that names the modal, unless it has an `aria-label`. */
    protected readonly _labelledBy = computed(() => {
        const settings = this.settings();
        return settings.ariaLabel ? null : (settings.ariaLabelledBy ?? this._titleId());
    });

    /** ID of the element that describes the modal. */
    protected readonly _describedBy = computed(() => {
        const settings = this.settings();
        if (settings.ariaDescribedBy) return settings.ariaDescribedBy;
        return this._modal() && settings.role === 'alertdialog' ? this._contentId() : null;
    });

    constructor() {
        // Tab wraps inside a modal.
        const traps = inject(FocusTrapFactory);
        effect(onCleanup => {
            if (!this._modal()) return;
            const trap = traps.create(this._host);
            onCleanup(() => trap.destroy());
        });
    }

    /**
     * Shows that a dismissal was refused, as on a scrim click while `canDismiss` is `false`. 
     * A surface that shows nothing leaves it as it is.
     * @docs-private
     */
    _refuse(): void {}

    /**
     * Moves focus into the modal, as its entrance starts, 
     * so that keys typed during the entrance reach it.
     * @docs-private
     */
    _focusInitial(): void {
        const mode = this.settings().autoFocus;
        if (mode === false) return;
        const options: FocusOptions = { preventScroll: true };
        let target: HTMLElement | undefined;
        if (mode === 'first-tabbable') {
            // Focus is tried rather than checked, so a marked element that cannot take focus, 
            // such as a disabled or hidden one, gives way to the first tabbable element.
            const preferred = this._initialFocus;
            preferred?.focus(options);
            if (preferred && preferred === preferred.ownerDocument.activeElement) return;
            // With nothing else to focus, the surface itself is read out rather than the close
            // button it draws.
            const ownClose = `${this._block}__close`;
            target = this._checker
                .tabbables(this._host)
                .find(element => !element.classList.contains(ownClose));
        }
        (target ?? this._host).focus(options);
    }
}
