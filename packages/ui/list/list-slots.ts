import { computed, DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';
import { optionalIntegerAttribute, valueOr } from '@durusu/base/utils';
import { classMap } from '@durusu/ui/common';
import { ListItem } from './list-item';
import { ListItemEndLayout } from './list-types';

/** Registers a row part with the item it is in, for as long as the part lives. */
function registerPart(): ListItem | null {
    const item = inject(ListItem, { optional: true });
    if (item) inject(DestroyRef).onDestroy(item._registerPart());
    return item;
}

/** Directive that marks what starts a row, when it isn't an avatar or an icon. */
@Directive({
    selector: '[listItemStart]',
    host: { class: 'duc-list-item__start-content' }
})
export class ListItemStart {
    constructor() {
        registerPart();
    }
}

/** Directive that marks what ends a row, such as a time, an amount or a badge. */
@Directive({
    selector: '[listItemEnd]',
    host: { '[class]': '_hostClasses()' }
})
export class ListItemEnd {
    /** Whether the children stack or sit in a line. Defaults to `'stacked'`. */
    readonly layout = input('stacked', { transform: valueOr<ListItemEndLayout>('stacked') });

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-list-item',
            element: 'end',
            modifiers: [['inline', this.layout() === 'inline']]
        })
    );

    constructor() {
        registerPart();
    }
}

/** Directive that marks a row's title, on one line. */
@Directive({
    selector: '[listItemTitle]',
    host: { class: 'duc-list-item__title' }
})
export class ListItemTitle {
    constructor() {
        registerPart();
    }
}

/** Directive that marks the text under a row's title, cut short after its number of lines. */
@Directive({
    selector: '[listItemDescription]',
    host: {
        '[class]': '_hostClasses()',
        '[style.--_lines]': '_lines()'
    }
})
export class ListItemDescription {
    /** Number of lines before the text is cut short. Defaults to `1`. */
    readonly lines = input(undefined, { transform: optionalIntegerAttribute });

    /** Number of lines in effect, at least one. */
    protected readonly _lines = computed(() => Math.max(1, this.lines() ?? 1));

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-list-item',
            element: 'description',
            modifiers: [['multiline', this._lines() > 1]]
        })
    );

    constructor() {
        registerPart();
    }
}

/** Directive that marks the link or button a row stands for, whose target covers the row. */
@Directive({
    selector: 'a[listItemAction], button[listItemAction]',
    host: {
        class: 'duc-list-item__action',
        '[attr.aria-current]': '_item?._ariaCurrent() ?? null',
        // A link can't be disabled, so it leaves the tab order and is marked instead.
        '[attr.aria-disabled]': '_isLink && _disabled() ? "true" : null',
        '[attr.tabindex]': '_isLink && _disabled() ? -1 : null',
        '[attr.disabled]': '!_isLink && _disabled() ? "" : null'
    }
})
export class ListItemAction {
    private readonly _element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** The item the action stands for. */
    protected readonly _item = registerPart();

    /** Whether the host is a link rather than a button. */
    protected readonly _isLink = this._element.tagName.toLowerCase() === 'a';

    /** Whether the item is disabled. */
    protected readonly _disabled = computed(() => this._item?.disabled() ?? false);

    constructor() {
        const destroyRef = inject(DestroyRef);
        if (this._item) destroyRef.onDestroy(this._item._registerAction(this._isLink));
        // In the capture phase, before the page's own click listeners.
        const stopIfDisabled = (event: Event) => {
            if (!this._disabled()) return;
            event.preventDefault();
            event.stopImmediatePropagation();
        };
        this._element.addEventListener('click', stopIfDisabled, true);
        destroyRef.onDestroy(() =>
            this._element.removeEventListener('click', stopIfDisabled, true)
        );
    }
}
