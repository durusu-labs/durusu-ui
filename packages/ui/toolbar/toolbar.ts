import {
    afterEveryRender,
    afterNextRender,
    afterRenderEffect,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    contentChildren,
    DestroyRef,
    Directive,
    effect,
    ElementRef,
    inject,
    Injector,
    input,
    isDevMode,
    signal,
    untracked,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { SharedResizeObserver } from '@durusu/base/observers';
import { optionalBooleanAttribute, optionalStringAttribute, devWarning } from '@durusu/base/utils';
import { getDirection } from '@durusu/base/bidi';
import { scrollableAncestor } from '@durusu/base/scrolling';
import { IconButton } from '@durusu/ui/button';
import { Orientation, classMap, orientationAttribute } from '@durusu/ui/common';
import {
    Menu,
    MenuItem,
    MenuItemType,
    MenuSeparator,
    MenuTrigger,
    provideMenuConfig
} from '@durusu/ui/menu';
import { injectToolbarConfig, injectToolbarLabels } from './toolbar-config';
import { fieldItemWarning, filledButtonsWarning, unnamedToolbarWarning } from './toolbar-errors';
import { DURUSU_TOOLBAR, ToolbarItem, ToolbarTitle } from './toolbar-slots';
import { ToolbarSeparator } from './toolbar-separator';

/** Selector of the elements that can take focus in a toolbar. */
const CONTROLS =
    'button:not([disabled]), a[href], input:not([disabled]):not([type="hidden"]), ' +
    'select:not([disabled]), textarea:not([disabled]), ' +
    '[contenteditable]:not([contenteditable="false"]), [tabindex]';

/** Marks a control whose tab index the toolbar manages. */
const MANAGED = 'data-duc-toolbar-control';

/** Widgets with their own arrow keys, which the toolbar steps over. */
const COMPOSITE =
    '[role="listbox"], [role="grid"], [role="tree"], [role="tablist"], [role="menu"], ' +
    '[role="menubar"]';

/** Input types whose arrow keys the toolbar leaves alone. */
const TEXT_TYPES = new Set([
    'text',
    'search',
    'email',
    'url',
    'tel',
    'password',
    'number',
    'date',
    'time',
    'datetime-local',
    'month',
    'week',
    'range'
]);

/** Controls of a collapsed item that become menu items. */
const MENU_CONTROLS =
    'button, a[href], [role="button"], [role="radio"], [role="checkbox"], [role="switch"]';

/** Controls that a menu can't hold. */
const UNCOLLAPSIBLE =
    'input:not([type="hidden"]), select, textarea, [contenteditable]:not([contenteditable="false"]), ' +
    '[role="combobox"], [role="slider"], [role="spinbutton"], [role="textbox"], [aria-haspopup]';

/** Classes set while measuring, without waiting for a render. */
const COLLAPSED_ITEM = 'duc-toolbar__item--collapsed';
const COLLAPSED_SEPARATOR = 'duc-toolbar__separator--collapsed';
const HIDDEN_MORE = 'duc-toolbar__more--hidden';
const MEASURING = 'duc-toolbar--measuring';

/**
 * Item of the "More" menu, standing for a collapsed control.
 * @docs-private
 */
export interface ToolbarMenuEntry {
    /** Control in the bar that the item clicks. */
    readonly control: HTMLElement;
    readonly label: string;
    readonly type: MenuItemType;
    readonly checked: boolean;
    readonly disabled: boolean;
    /** Whether a separator comes before the item. */
    readonly separatorBefore: boolean;
    /** Icon of the control, copied into the item. */
    readonly icon: SVGElement | null;
}

/**
 * Copies a collapsed control's icon into its menu item.
 * @docs-private
 */
@Directive({ selector: '[toolbarMenuIcon]' })
export class ToolbarMenuIcon {
    /** Icon to copy. */
    readonly source = input.required<SVGElement>({ alias: 'toolbarMenuIcon' });

    constructor() {
        const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
        effect(() => {
            const source = this.source();
            const copy = source.cloneNode(true) as SVGElement;
            // Drawn by the icon's own stylesheet in the bar.
            const stroke = source.ownerDocument.defaultView?.getComputedStyle(source).strokeWidth;
            if (stroke) copy.style.strokeWidth = stroke;
            copy.removeAttribute('id');
            copy.setAttribute('aria-hidden', 'true');
            copy.setAttribute('focusable', 'false');
            // Not `replaceChildren()`, which the server's DOM lacks.
            while (host.firstChild) host.removeChild(host.firstChild);
            host.appendChild(copy);
        });
    }
}

/** Bar of a title and actions for one surface, with ARIA toolbar keyboard navigation. */
@Component({
    selector: 'durusu-toolbar, [durusuToolbar]',
    exportAs: 'durusuToolbar',
    imports: [Menu, MenuItem, MenuSeparator, MenuTrigger, ToolbarMenuIcon, IconButton],
    templateUrl: './toolbar.html',
    styleUrl: './toolbar.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    providers: [{ provide: DURUSU_TOOLBAR, useExisting: Toolbar }],
    viewProviders: [provideMenuConfig({ align: 'end' })],
    host: {
        role: 'toolbar',
        '[class]': '_hostClasses()',
        '[attr.aria-orientation]': 'orientation()',
        '[attr.aria-label]': 'ariaLabel() ?? null',
        // Named by its title when unnamed.
        '[attr.aria-labelledby]':
            'ariaLabelledby() ?? (ariaLabel() ? null : (_title()?.id() ?? null))',
        '(focusin)': '_onFocusin($event)'
    }
})
export class Toolbar {
    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _config = injectToolbarConfig();
    private readonly _labels = injectToolbarLabels();
    private readonly _injector = inject(Injector);

    /** Orientation of the toolbar. */
    readonly orientation = input<Orientation, Orientation | null | undefined>('horizontal', {
        transform: (value: Orientation | null | undefined) =>
            orientationAttribute(value) ?? 'horizontal'
    });

    /** Whether the arrow keys wrap around the ends. Defaults to the config's. */
    readonly wrap = input<boolean | undefined, boolean | string | null | undefined>(undefined, {
        transform: optionalBooleanAttribute
    });

    /** Whether the bar sticks to the top of its scroller. */
    readonly sticky = input(false, { transform: booleanAttribute });

    /** Label of the "More" button. Defaults to the config's. */
    readonly moreLabel = input<string | undefined, string | null | undefined>(undefined, {
        transform: optionalStringAttribute
    });

    /** Accessible name of the toolbar. Defaults to its title. */
    readonly ariaLabel = input<string | undefined, string | null | undefined>(undefined, {
        alias: 'aria-label',
        transform: optionalStringAttribute
    });

    /** Id of the element that labels the toolbar. */
    readonly ariaLabelledby = input<string | undefined, string | null | undefined>(undefined, {
        alias: 'aria-labelledby',
        transform: optionalStringAttribute
    });

    protected readonly _title = contentChild(ToolbarTitle);
    private readonly _items = contentChildren(ToolbarItem, { descendants: true });
    private readonly _separators = contentChildren(ToolbarSeparator, { descendants: true });
    private readonly _moreButton = viewChild.required('moreButton', {
        read: ElementRef<HTMLElement>
    });

    /**
     * Whether the toolbar is vertical.
     * @docs-private
     */
    readonly _vertical = computed(() => this.orientation() === 'vertical');

    private readonly _wrap = computed(() => this.wrap() ?? this._config.wrap);
    protected readonly _moreLabel = computed(() => this.moreLabel() ?? this._labels.more);

    /** Whether the bar is stuck with content scrolled under it. */
    private readonly _stuck = signal(false);

    /** Collapsed items, in order. */
    private _collapsed: readonly ToolbarItem[] = [];

    /** Items of the "More" menu. */
    protected readonly _entries = signal<readonly ToolbarMenuEntry[]>([], {
        equal: sameEntries
    });

    /** Items already warned about for holding a field. */
    private readonly _warned = new WeakSet<HTMLElement>();

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-toolbar',
            modifiers: [
                this.orientation(),
                this.sticky() && 'sticky',
                this.sticky() && this._stuck() && 'stuck'
            ]
        })
    );

    /** Control last focused, which Tab comes back to. */
    private _active: HTMLElement | null = null;

    constructor() {
        const destroyRef = inject(DestroyRef);

        // Runs before the controls' own key handlers.
        const onKeydown = (event: KeyboardEvent) => this._onKeydown(event);
        this._host.addEventListener('keydown', onKeydown, true);
        destroyRef.onDestroy(() => this._host.removeEventListener('keydown', onKeydown, true));

        // After every render, as tab indexes, controls and their state can change.
        afterEveryRender({
            write: () => {
                this._syncTabStops();
                if (this._collapsed.length > 0) this._entries.set(this._menuEntries());
            }
        });

        // Measures when the bar resizes, its items change, or fonts load.
        const stopObserving = inject(SharedResizeObserver).observe(this._host, () =>
            this._measure()
        );
        destroyRef.onDestroy(stopObserving);
        effect(() => {
            this._items();
            this._separators();
            this._vertical();
            afterNextRender({ write: () => this._measure() }, { injector: this._injector });
        });
        this._host.ownerDocument.fonts?.ready.then(() => {
            if (!destroyRef.destroyed) this._measure();
        });

        // Scrolls are captured on the document, so any scroller is heard.
        afterRenderEffect({
            read: onCleanup => {
                if (!this.sticky()) {
                    untracked(() => this._stuck.set(false));
                    return;
                }
                const document = this._host.ownerDocument;
                const scroller = pageOrScrollParent(this._host);
                const check = () => this._stuck.set(isStuck(this._host, scroller));
                check();
                const options = { capture: true, passive: true };
                document.addEventListener('scroll', check, options);
                document.defaultView?.addEventListener('resize', check, { passive: true });
                onCleanup(() => {
                    document.removeEventListener('scroll', check, options);
                    document.defaultView?.removeEventListener('resize', check);
                });
            }
        });

        if (isDevMode()) {
            afterNextRender(() => {
                const named =
                    this.ariaLabel() ||
                    this.ariaLabelledby() ||
                    this._title() ||
                    this._host.hasAttribute('aria-label') ||
                    this._host.hasAttribute('aria-labelledby');
                if (!named) devWarning(unnamedToolbarWarning(), this._host);
                const filled = this._host.querySelectorAll('.duc-button--filled').length;
                if (filled > 1) devWarning(filledButtonsWarning(filled), this._host);
            });
        }
    }

    /** Focusable, shown controls, in order. */
    controls(): HTMLElement[] {
        return Array.from(this._host.querySelectorAll<HTMLElement>(CONTROLS)).filter(element =>
            this._isControl(element)
        );
    }

    /** Focuses the tab stop. */
    focus(options?: FocusOptions): void {
        this._stop()?.focus(options);
    }

    /** Measures again what fits, after a change it can't see. */
    measure(): void {
        this._measure();
    }

    protected _onFocusin(event: FocusEvent): void {
        const target = event.target;
        if (!(target instanceof HTMLElement)) return;
        const control = this.controls().find(each => each === target || each.contains(target));
        if (!control || control === this._active) return;
        this._active = control;
        this._syncTabStops();
    }

    /** Clicks the control that a menu item stands for. */
    protected _choose(entry: ToolbarMenuEntry): void {
        entry.control.click();
    }

    private _onKeydown(event: KeyboardEvent): void {
        // Shift with an arrow selects text in a field.
        if (
            event.defaultPrevented ||
            event.altKey ||
            event.ctrlKey ||
            event.metaKey ||
            event.shiftKey
        ) {
            return;
        }
        const target = event.target;
        if (!(target instanceof HTMLElement)) return;
        const controls = this.controls();
        const current = controls.indexOf(target);
        // Not one of its controls.
        if (current < 0) return;

        const step = this._stepFor(event.key, target);
        if (step === null) return;

        const last = controls.length - 1;
        let next: number;
        if (step === 'first') next = 0;
        else if (step === 'last') next = last;
        else {
            next = current + step;
            if (next < 0) next = this._wrap() ? last : 0;
            if (next > last) next = this._wrap() ? 0 : last;
        }
        // Stops the control's own handler from moving it again.
        event.preventDefault();
        event.stopPropagation();
        const control = controls[next];
        if (!control || control === target) return;
        this._active = control;
        this._syncTabStops();
        control.focus();
    }

    /** Action of a key from a control. */
    private _stepFor(key: string, target: HTMLElement): number | 'first' | 'last' | null {
        const vertical = this._vertical();
        const rtl = getDirection(this._host) === 'rtl';
        const forward = vertical ? 'ArrowDown' : rtl ? 'ArrowLeft' : 'ArrowRight';
        const back = vertical ? 'ArrowUp' : rtl ? 'ArrowRight' : 'ArrowLeft';

        // Fields keep their arrow keys, Home and End.
        if (takesArrows(target) && [forward, back, 'Home', 'End'].includes(key)) return null;
        if (key === forward) return 1;
        if (key === back) return -1;
        if (key === 'Home') return 'first';
        if (key === 'End') return 'last';
        return null;
    }

    /** Control that Tab comes in on. */
    private _stop(): HTMLElement | null {
        const controls = this.controls();
        if (this._active && controls.includes(this._active)) return this._active;
        return controls[0] ?? null;
    }

    /** Sets the tab stop: 0 on the active control, -1 on the others. */
    private _syncTabStops(): void {
        const controls = this.controls();
        const stop = this._active && controls.includes(this._active) ? this._active : controls[0];
        for (const control of controls) {
            const tabIndex = control === stop ? '0' : '-1';
            if (control.getAttribute('tabindex') !== tabIndex) {
                control.setAttribute('tabindex', tabIndex);
            }
            control.setAttribute(MANAGED, '');
        }
        const kept = new Set(controls);
        // A control that is no longer one, collapsed or hidden, isn't a stop.
        const managed = this._host.querySelectorAll<HTMLElement>(`[${MANAGED}]`);
        for (const element of Array.from(managed)) {
            if (!kept.has(element) && element.getAttribute('tabindex') === '0') {
                element.setAttribute('tabindex', '-1');
            }
        }
    }

    private _isControl(element: HTMLElement): boolean {
        // Left out when its own widget gave it -1, except radios, which the toolbar roves.
        if (
            element.getAttribute('tabindex') === '-1' &&
            !element.hasAttribute(MANAGED) &&
            element.getAttribute('role') !== 'radio'
        ) {
            return false;
        }
        if (element.closest('.duc-toolbar') !== this._host) return false;
        const composite = element.parentElement?.closest(COMPOSITE);
        if (composite && this._host.contains(composite)) return false;
        if (element.closest(`[inert], .${COLLAPSED_ITEM}, .${HIDDEN_MORE}`)) return false;
        // Hidden controls aren't reached.
        return element.getClientRects().length > 0 || !isLaidOut(this._host);
    }

    /** Collapses items from the last back until the bar fits. */
    private _measure(): void {
        const more = this._moreButton().nativeElement;
        const collapsible = this._vertical() || !isLaidOut(this._host) ? [] : this._collapsible();
        let collapsed: readonly ToolbarItem[] = [];
        const fitsFrom = (index: number): boolean => {
            collapsed = collapsible.slice(index);
            this._setCollapsed(collapsed, more);
            return this._host.scrollWidth <= this._host.clientWidth + 1;
        };

        this._host.classList.add(MEASURING);
        if (collapsible.length === 0) this._setCollapsed(collapsed, more);
        else if (!fitsFrom(collapsible.length)) {
            // Every try lays the bar out, so the first item to collapse is searched for by halves.
            let first = 0;
            let last = collapsible.length - 1;
            while (first < last) {
                const middle = Math.ceil((first + last) / 2);
                if (fitsFrom(middle)) first = middle;
                else last = middle - 1;
            }
            fitsFrom(first);
        }
        this._host.classList.remove(MEASURING);

        const lostFocus = collapsed.some(item =>
            item._element.contains(this._host.ownerDocument.activeElement)
        );
        this._collapsed = collapsed;
        this._entries.set(this._menuEntries());
        this._syncTabStops();
        if (lostFocus) {
            this._active = more;
            this._syncTabStops();
            more.focus();
        }
    }

    /** Items that may collapse, in order. */
    private _collapsible(): ToolbarItem[] {
        return this._items().filter(item => {
            const element = item._element;
            if (element.closest('.duc-toolbar') !== this._host) return false;
            const holdsField =
                element.matches(UNCOLLAPSIBLE) || !!element.querySelector(UNCOLLAPSIBLE);
            if (holdsField && isDevMode() && !this._warned.has(element)) {
                this._warned.add(element);
                devWarning(fieldItemWarning(), element);
            }
            return !holdsField;
        });
    }

    /** Collapses these items and shows the others, hiding orphaned separators. */
    private _setCollapsed(collapsed: readonly ToolbarItem[], more: HTMLElement): void {
        const gone = new Set(collapsed);
        for (const item of this._items()) {
            item._element.classList.toggle(COLLAPSED_ITEM, gone.has(item));
        }
        more.classList.toggle(HIDDEN_MORE, collapsed.length === 0);
        for (const separator of this._separators()) {
            separator._element.classList.remove(COLLAPSED_SEPARATOR);
        }
        // Hides separators left with nothing to separate.
        const children = Array.from(this._host.children).filter(
            child => !isGone(child) || child.classList.contains('duc-toolbar__separator')
        );
        let previous: Element | null = null;
        for (const [index, child] of children.entries()) {
            if (!child.classList.contains('duc-toolbar__separator')) {
                if (!child.classList.contains('duc-toolbar__spacer')) previous = child;
                continue;
            }
            const next = children
                .slice(index + 1)
                .find(each => !each.classList.contains(COLLAPSED_SEPARATOR));
            const besideCollapsed = [child.previousElementSibling, child.nextElementSibling].some(
                sibling => !!sibling?.classList.contains(COLLAPSED_ITEM)
            );
            const alone =
                besideCollapsed ||
                !previous ||
                previous.classList.contains('duc-toolbar__separator') ||
                !next ||
                next === more ||
                next.classList.contains('duc-toolbar__separator') ||
                next.classList.contains('duc-toolbar__spacer');
            if (alone) child.classList.add(COLLAPSED_SEPARATOR);
            else previous = child;
        }
    }

    /** Builds the menu's items from the collapsed controls. */
    private _menuEntries(): ToolbarMenuEntry[] {
        const entries: ToolbarMenuEntry[] = [];
        const separators = this._separators().map(each => each._element);
        let previous: { element: HTMLElement; group: boolean } | null = null;
        for (const item of this._collapsed) {
            const element = item._element;
            const controls = element.matches(MENU_CONTROLS)
                ? [element]
                : Array.from(element.querySelectorAll<HTMLElement>(MENU_CONTROLS));
            if (controls.length === 0) continue;
            const group = controls.length > 1;
            const before = previous;
            // Starts a new group at a group of controls or a separator.
            const separatorBefore =
                !!before &&
                (group ||
                    before.group ||
                    separators.some(
                        separator =>
                            follows(separator, before.element) && follows(element, separator)
                    ));
            controls.forEach((control, index) => {
                entries.push({
                    control,
                    label: (!group && item.label()) || nameOf(control),
                    type: menuItemTypeOf(control),
                    checked:
                        (control.getAttribute('aria-pressed') ??
                            control.getAttribute('aria-checked')) === 'true',
                    disabled:
                        (control instanceof HTMLButtonElement && control.disabled) ||
                        control.getAttribute('aria-disabled') === 'true',
                    separatorBefore: index === 0 && separatorBefore,
                    icon: control.querySelector('svg')
                });
            });
            previous = { element, group };
        }
        return entries;
    }
}

/** Whether a control takes the arrow keys itself. */
function takesArrows(element: HTMLElement): boolean {
    if (element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) return true;
    if (element instanceof HTMLInputElement) return TEXT_TYPES.has(element.type);
    if (element.isContentEditable) return true;
    const role = element.getAttribute('role');
    return role === 'slider' || role === 'spinbutton' || role === 'textbox' || role === 'combobox';
}

/** Whether the page is laid out. jsdom lays nothing out. */
function isLaidOut(host: HTMLElement): boolean {
    return host.getClientRects().length > 0;
}

/** Whether a child of the bar is collapsed or the hidden menu button. */
function isGone(element: Element): boolean {
    return (
        element.classList.contains(COLLAPSED_ITEM) ||
        element.classList.contains(COLLAPSED_SEPARATOR) ||
        element.classList.contains(HIDDEN_MORE)
    );
}

/** Whether `later` comes after `earlier` in the document. */
function follows(later: Element, earlier: Element): boolean {
    return !!(earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING);
}

/** Accessible name of a control. */
function nameOf(control: HTMLElement): string {
    const label = control.getAttribute('aria-label')?.trim();
    if (label) return label;
    const labelledby = control
        .getAttribute('aria-labelledby')
        ?.split(/\s+/)
        .map(id => control.ownerDocument.getElementById(id)?.textContent?.trim() ?? '')
        .filter(Boolean)
        .join(' ');
    if (labelledby) return labelledby;
    return control.textContent?.trim() || control.getAttribute('title')?.trim() || '';
}

/** Type of menu item a control becomes. */
function menuItemTypeOf(control: HTMLElement): MenuItemType {
    const role = control.getAttribute('role');
    if (role === 'radio') return 'radio';
    if (control.hasAttribute('aria-pressed') || role === 'checkbox' || role === 'switch') {
        return 'checkbox';
    }
    return 'action';
}

/** Whether two lists of menu items would draw the same menu. */
function sameEntries(
    first: readonly ToolbarMenuEntry[],
    second: readonly ToolbarMenuEntry[]
): boolean {
    return (
        first.length === second.length &&
        first.every((entry, index) => {
            const other = second[index];
            return (
                !!other &&
                entry.control === other.control &&
                entry.label === other.label &&
                entry.type === other.type &&
                entry.checked === other.checked &&
                entry.disabled === other.disabled &&
                entry.separatorBefore === other.separatorBefore &&
                entry.icon === other.icon
            );
        })
    );
}

/** Whether a sticky bar is stuck with content scrolled under it. */
function isStuck(host: HTMLElement, scroller: HTMLElement | null): boolean {
    const document = host.ownerDocument;
    const scrolled = scroller
        ? scroller.scrollTop > 0
        : (document.scrollingElement?.scrollTop ?? 0) > 0;
    if (!scrolled) return false;
    const edge = scroller ? scroller.getBoundingClientRect().top + scroller.clientTop : 0;
    const top = Number.parseFloat(getComputedStyle(host).top) || 0;
    return host.getBoundingClientRect().top - edge <= top + 0.5;
}

/** Nearest ancestor that scrolls vertically, or null for the page. */
function pageOrScrollParent(element: HTMLElement): HTMLElement | null {
    const parent = scrollableAncestor(element, { axis: 'block' });
    const document = element.ownerDocument;
    return parent === document.body || parent === document.documentElement ? null : parent;
}
