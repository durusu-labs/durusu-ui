import {
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChildren,
    DestroyRef,
    Directive,
    ElementRef,
    inject,
    input,
    output,
    signal,
    TemplateRef,
    viewChild
} from '@angular/core';
import { IdGenerator } from '@durusu/base/a11y';
import { optionalBooleanAttribute, valueOr } from '@durusu/base/utils';
import { classMap } from '@durusu/ui/common';
import { PopoverTrigger } from './popover-trigger';
import { PopoverPosition } from './popover-types';

/** Marks an `<ng-template>` as popover content, rendered afresh at each open. */
@Directive({ selector: 'ng-template[popoverContent]' })
export class PopoverContent {
    /** @docs-private */
    readonly template = inject<TemplateRef<unknown>>(TemplateRef);

    /**
     * Popover it is in. A popover nested in it keeps its own.
     * @docs-private
     */
    readonly _popover: Popover | null = inject(Popover, { optional: true });
}

/** Content of a popover, shown in an overlay by a `[popoverTriggerFor]`. */
@Component({
    selector: 'durusu-popover',
    exportAs: 'durusuPopover',
    template: '<ng-template><ng-content /></ng-template>',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        // The name belongs to the panel; on this empty element it would name nothing.
        '[attr.aria-label]': 'null',
        '[attr.aria-labelledby]': 'null'
    }
})
export class Popover {
    /** Preferred side of the trigger. Flips when there is no room. */
    readonly position = input('bottom', { transform: valueOr<PopoverPosition>('bottom') });

    /** Whether the popover draws an arrow. Defaults to the config's. */
    readonly showArrow = input(undefined, { transform: optionalBooleanAttribute });

    /** Accessible name of the popover, when it has no `popoverTitle`. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** ID of the element that names the popover. Wins over `popoverTitle`. */
    readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });

    /** Classes added to the overlay pane, after the config's. */
    readonly panelClass = input<string | readonly string[] | undefined>(undefined);

    /** Emits once the popover has entered. */
    readonly opened = output<void>();

    /** Emits once the popover has left. Not emitted if it closed before entering. */
    readonly closed = output<void>();

    /** ID of the popover's dialog element. */
    readonly id = inject(IdGenerator).nextId('duc-popover');

    /**
     * ID of the `popoverTitle` in the content, if any.
     * @docs-private
     */
    readonly _titleId = signal<string | null>(null);

    /**
     * Trigger that has the popover open, if any.
     * @docs-private
     */
    readonly _trigger = signal<PopoverTrigger | null>(null);

    /** Content projected straight into the popover. */
    private readonly _projected = viewChild.required(TemplateRef);

    // Content templates, including wrapped ones, excluding those of nested popovers.
    private readonly _lazyTemplates = contentChildren(PopoverContent, { descendants: true });
    private readonly _lazy = computed(() =>
        this._lazyTemplates().find(content => content._popover === this)
    );

    /**
     * Template the panel renders.
     * @docs-private
     */
    readonly _template = computed(() => this._lazy()?.template ?? this._projected());

    /** Whether the popover is open or opening. */
    isOpen(): boolean {
        return this._trigger()?.isOpen() ?? false;
    }

    /** Closes the popover and returns focus to its trigger. */
    close(): void {
        this._trigger()?.close();
    }
}

/** Heading of the popover, which names it. */
@Directive({
    selector: '[popoverTitle]',
    host: { class: 'duc-popover__title', '[id]': 'id' }
})
export class PopoverTitle {
    /** ID of the title. */
    protected readonly id: string;

    constructor() {
        const popover = inject(Popover);
        const id = `${popover.id}-title`;
        this.id = id;
        popover._titleId.set(id);
        // Content in a template or `@if` can leave before the popover does.
        inject(DestroyRef).onDestroy(() => {
            if (popover._titleId() === id) popover._titleId.set(null);
        });
    }
}

/** Row of buttons at the popover's foot. */
@Directive({
    selector: '[popoverActions]',
    host: {
        '[class]': '_hostClasses()',
        // `align` is also a legacy HTML attribute.
        '[attr.align]': 'null'
    }
})
export class PopoverActions {
    /** Alignment of the buttons. Defaults to `'end'`. */
    readonly align = input('end', { transform: valueOr<'start' | 'center' | 'end'>('end') });

    /** Classes of the row. */
    protected readonly _hostClasses = computed(() => {
        const align = this.align();
        return classMap({
            block: 'duc-popover',
            element: 'actions',
            modifiers: [`align-${align}`]
        });
    });
}

/** Closes the popover it is in when clicked, and returns focus to the trigger. */
@Directive({
    selector: '[popoverClose]',
    exportAs: 'popoverClose',
    host: {
        '[attr.type]': '_type',
        '(click)': '_popover?.close()'
    }
})
export class PopoverClose {
    /** Popover it is in, found through the declaring injector. */
    protected readonly _popover = inject(Popover, { optional: true });

    /** Keeps the button from submitting a form. */
    protected readonly _type =
        inject<ElementRef<HTMLElement>>(ElementRef).nativeElement.tagName === 'BUTTON'
            ? 'button'
            : null;
}
