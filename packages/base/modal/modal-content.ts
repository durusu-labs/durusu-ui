import {
    booleanAttribute,
    computed,
    DestroyRef,
    Directive,
    ElementRef,
    inject,
    input
} from '@angular/core';
import { valueOr } from '@durusu/base/utils';
import { ModalContainer } from './modal-container';
import { ModalRef } from './modal-ref';

/** The modal's heading, which names the modal. */
@Directive({
    host: {
        '[class]': '_class',
        '[id]': 'id'
    }
})
export abstract class ModalTitle {
    private readonly _container = inject(ModalContainer);
    /** ID of the title, which names the modal. */
    protected readonly id = `${inject(ModalRef).id}-title`;
    protected readonly _class = `${this._container._block}__title`;

    constructor() {
        this._container._titleId.set(this.id);
    }
}

/** A row for the title and the controls beside it, such as a close button or a menu. */
@Directive({
    host: { '[class]': '_class' }
})
export abstract class ModalHeader {
    /** The modal the header belongs to. */
    readonly _container = inject(ModalContainer);
    protected readonly _class = `${this._container._block}__header`;
}

/** The modal's body, which is the region that scrolls. */
@Directive({
    host: { '[class]': '_hostClasses()', '[id]': 'id' }
})
export abstract class ModalContent {
    private readonly _container = inject(ModalContainer);
    private readonly _base = `${this._container._block}__content`;
    /** ID of the body, which describes an `alertdialog`. */
    protected readonly id = `${inject(ModalRef).id}-content`;

    /**
     * Whether the body is a padding free column that does not scroll,
     * so that its children lay out and scroll on their own.
     */
    readonly flush = input(false, { transform: booleanAttribute });

    /** The body's classes. */
    protected readonly _hostClasses = computed(() =>
        this.flush() ? `${this._base} ${this._base}--flush` : this._base
    );

    constructor() {
        this._container._contentId.set(this.id);
    }
}

/**
 * A row pinned to the modal's foot, below the content,
 * for what stays in reach as the content scrolls,
 * such as a user card or a summary beside the buttons.
 */
@Directive({
    host: { '[class]': '_class' }
})
export abstract class ModalFooter {
    protected readonly _class = `${inject(ModalContainer)._block}__footer`;
}

/**
 * Marks the element that takes focus when the modal opens,
 * in place of its first tabbable element.
 */
@Directive()
export abstract class ModalInitialFocus {
    constructor() {
        const container = inject(ModalContainer);
        const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
        container._initialFocus = element;
        // Content behind an `@if` or `@switch` can leave before the modal does.
        inject(DestroyRef).onDestroy(() => {
            if (container._initialFocus === element) container._initialFocus = null;
        });
    }
}

/** The modal's row of buttons. */
@Directive({
    host: {
        '[class]': '_hostClasses()',
        // `align` is also a legacy HTML attribute.
        '[attr.align]': 'null'
    }
})
export abstract class ModalActions {
    private readonly _base = `${inject(ModalContainer)._block}__actions`;

    /** Alignment of the buttons along the row. Defaults to `'end'`. */
    readonly align = input('end', { transform: valueOr<'start' | 'center' | 'end'>('end') });

    /** The row's classes, with its alignment. */
    protected readonly _hostClasses = computed(() => {
        const align = this.align();
        return `${this._base} ${this._base}--align-${align}`;
    });
}

/**
 * Transforms a close control's result,
 * so that a bare attribute closes with `undefined`, not `''`.
 */
export function modalCloseResult(value: unknown): unknown {
    return value === '' ? undefined : value;
}

/** Closes the modal when clicked, with the result its subclass binds. */
@Directive({
    // A close button inside a form must not submit it.
    host: { type: 'button', '(click)': '_ref.close(_result())' }
})
export abstract class ModalClose {
    protected readonly _ref = inject(ModalRef);

    constructor() {
        // A close control in the header stands in for a close button the surface would draw.
        const container = inject(ModalContainer);
        const header = inject(ModalHeader, { optional: true });
        if (header?._container !== container) return;
        container._headerCloses.update(count => count + 1);
        inject(DestroyRef).onDestroy(() => container._headerCloses.update(count => count - 1));
    }

    /** The result the modal closes with. */
    protected abstract _result(): unknown;
}
