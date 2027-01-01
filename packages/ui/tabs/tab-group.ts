import { NgTemplateOutlet } from '@angular/common';
import {
    afterNextRender,
    afterRenderEffect,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChildren,
    effect,
    ElementRef,
    forwardRef,
    inject,
    Injector,
    input,
    isDevMode,
    linkedSignal,
    model,
    output,
    signal,
    untracked,
    viewChild,
    viewChildren,
    ViewEncapsulation
} from '@angular/core';
import { KeyManager } from '@durusu/base/a11y';
import { getDirection } from '@durusu/base/bidi';
import { resolveEasing } from '@durusu/base/motion';
import { clamp, devWarning } from '@durusu/base/utils';
import { Orientation, classMap } from '@durusu/ui/common';
import { Tab } from './tab';
import { TabLink } from './tab-link';
import { injectTabsConfig } from './tabs-config';
import { TabsBar } from './tabs-bar';
import { missingTabWarning, nestedTabGroupWarning, tabCountWarning } from './tabs-errors';
import {
    DURUSU_TAB_BAR,
    DURUSU_TAB_GROUP,
    TabBar,
    TabChange,
    TabsActivation,
    TabsAlign,
    TabsRenderMode
} from './tabs-types';

/**
 * Easing of the panels' height, as the stylesheet writes the indicator's.
 * @docs-private
 */
export const TABS_PANEL_EASING =
    'var(--duc-tabs-indicator-transition-easing, var(--durusu-sys-easing-move))';

/** Recommended range for the number of tabs in a group. */
const MIN_TABS = 2;
const MAX_TABS = 7;

/** Tabs and their panels, selected by value or by index. */
@Component({
    selector: 'durusu-tab-group',
    exportAs: 'durusuTabGroup',
    imports: [NgTemplateOutlet, TabsBar, TabLink],
    templateUrl: './tab-group.html',
    styleUrl: './tabs.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    providers: [
        { provide: DURUSU_TAB_GROUP, useExisting: forwardRef(() => TabGroup) },
        { provide: DURUSU_TAB_BAR, useExisting: forwardRef(() => TabGroup) }
    ],
    host: {
        '[class]': '_hostClasses()',
        // `align` is also a legacy HTML attribute.
        '[attr.align]': 'null',
        // The tablist takes the name.
        '[attr.aria-label]': 'null',
        '[attr.aria-labelledby]': 'null'
    }
})
export class TabGroup implements TabBar {
    private readonly _config = injectTabsConfig();

    /** Value of the selected tab. Takes precedence over the index. */
    readonly value = model<unknown>();

    /** Index of the selected tab. */
    readonly selectedIndex = model(0);

    /** Orientation of the tab bar. Defaults to the config's. */
    readonly orientation = input<Orientation | undefined>();

    /** Alignment of the tabs along the bar. Defaults to the config's. */
    readonly align = input<TabsAlign | undefined>();

    /** Whether the arrow keys select tabs. Defaults to the config's. */
    readonly activation = input<TabsActivation | undefined>();

    /** When the panels are built. Defaults to the config's. */
    readonly renderMode = input<TabsRenderMode | undefined>();

    /** Accessible name of the tab list. */
    readonly ariaLabel = input<string | undefined>(undefined, { alias: 'aria-label' });

    /** Id of the element that labels the tab list. */
    readonly ariaLabelledby = input<string | undefined>(undefined, { alias: 'aria-labelledby' });

    /** Emits when the user selects a tab. */
    readonly selectionChange = output<TabChange>();

    /** @docs-private */
    readonly _isNav = false;

    private readonly _injector = inject(Injector);
    private readonly _element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** @docs-private */
    readonly _orientation = computed(() => this.orientation() ?? this._config.orientation);

    private readonly _activation = computed(() => this.activation() ?? this._config.activation);

    // Descendants, filtered to exclude nested groups' tabs.
    private readonly _allTabs = contentChildren(Tab, { descendants: true });

    protected readonly _tabs = computed(() => this._allTabs().filter(tab => tab._group === this));

    /** Index of the selected tab. The binding that changed last wins. */
    protected readonly _selected = linkedSignal<SelectionSource, number>({
        // Values too, since a tab's value can be set after the tab.
        source: () => ({
            tabs: this._tabs(),
            values: this._tabs().map(tab => tab.value()),
            value: this.value(),
            index: this.selectedIndex()
        }),
        computation: (source, previous) => {
            const byValue =
                source.value === undefined
                    ? -1
                    : source.values.findIndex(value => Object.is(value, source.value));
            const indexMoved = !!previous && source.index !== previous.source.index;
            const valueMoved = !!previous && !Object.is(source.value, previous.source.value);
            if (indexMoved && !valueMoved) return source.index;
            if (byValue >= 0) return byValue;
            // With no value to go by, the selection stays with its tab when others come or go.
            const last = previous && !indexMoved ? previous.source.tabs[previous.value] : undefined;
            const place = last ? source.tabs.indexOf(last) : -1;
            return place >= 0 ? place : source.index;
        }
    });

    /** Index of the tab the arrow keys last reached. */
    private readonly _focused = linkedSignal(() => this._selected());

    /** Keyboard navigation between the tabs. */
    private readonly _keys: KeyManager<Tab> = new KeyManager<Tab>({
        items: this._tabs,
        skip: tab => tab.disabled(),
        wrap: true,
        homeAndEnd: true,
        orientation: this._orientation,
        direction: () =>
            getDirection(this._buttons()[this._keys.activeIndex()]?.nativeElement ?? this._element),
        onActivate: (_tab, index) => {
            this._focused.set(index);
            this._buttons()[index]?.nativeElement.focus();
            if (this._activation() === 'automatic') this._select(index);
        }
    });

    /** Index of the tab in the tab order. */
    protected readonly _tabStop = computed(() => {
        const tab = this._tabs()[this._focused()];
        return tab && !tab.disabled() ? this._focused() : this._selected();
    });

    /** Tabs whose panels have been built. */
    private readonly _drawn = signal<ReadonlySet<Tab>>(new Set());

    /** Whether panel changes animate. Off for the first panel. */
    private readonly _animate = signal(false);

    /** Previous tab, while its panel fades out. */
    protected readonly _leaving = linkedSignal<LeavingSource, Tab | null>({
        source: () => ({ tab: this._tabs()[this._selected()], animate: this._animate() }),
        computation: (source, previous) => {
            const last = previous?.source.tab;
            return source.animate &&
                CAN_ANIMATE &&
                last &&
                last !== source.tab &&
                this._tabs().includes(last)
                ? last
                : null;
        }
    });

    private readonly _panels = viewChild.required<ElementRef<HTMLElement>>('panels');

    private readonly _buttons = viewChildren<TabLink, ElementRef<HTMLElement>>(TabLink, {
        read: ElementRef
    });

    protected readonly _hostClasses = computed(() => {
        const orientation = this._orientation();
        // Alignment applies to horizontal bars only.
        const align = orientation === 'vertical' ? 'start' : (this.align() ?? this._config.align);
        return {
            ...classMap({ block: 'duc-tabs', modifiers: [orientation, `align-${align}`] }),
            ...classMap({ block: 'duc-tab-group', modifiers: [['static', !this._animate()]] })
        };
    });

    constructor() {
        if (isDevMode()) {
            if (inject(DURUSU_TAB_GROUP, { optional: true, skipSelf: true })) {
                devWarning(nestedTabGroupWarning());
            }
            let warned = false;
            effect(() => {
                const count = this._tabs().length;
                if (warned || !count || (count >= MIN_TABS && count <= MAX_TABS)) return;
                warned = true;
                devWarning(tabCountWarning(count));
            });
        }

        // Keeps the selection on an enabled tab and both bindings in sync.
        let previousTabs: readonly Tab[] | undefined;
        effect(() => {
            const tabs = this._tabs();
            const index = this._selected();
            const tab = tabs[index];
            // Tracked, so a group with every tab disabled selects the first one enabled again.
            const next = tab && !tab.disabled() ? index : this._nearest(index);
            // Tracked, so an unknown value is reset and a late tab value is picked up.
            this.value();
            tab?.value();
            const tabsChanged = tabs !== previousTabs;
            previousTabs = tabs;
            if (!tabs.length) return;
            untracked(() => {
                if (next === undefined) return;
                // Only warn for an out-of-range index that was set, not one left by removed tabs.
                if (!tab && !tabsChanged && isDevMode()) devWarning(missingTabWarning(index, next));
                this._sync(next);
            });
        });

        // Focus in a panel that is about to hide goes to the selected tab. Checked before the
        // panels change, while focus is still there.
        let shown: Tab | undefined;
        effect(() => {
            const tab = this._tabs()[this._selected()];
            untracked(() => {
                const last = shown;
                shown = tab;
                if (!last || !tab || last === tab) return;
                const panel = this._panels().nativeElement;
                if (!panel.contains(panel.ownerDocument.activeElement)) return;
                afterNextRender(() => this.focus(), { injector: this._injector });
            });
        });

        // Builds the selected panel and releases removed ones.
        effect(() => {
            const tabs = this._tabs();
            const tab = tabs[this._selected()];
            untracked(() => {
                const drawn = new Set([...this._drawn()].filter(kept => tabs.includes(kept)));
                if (tab) drawn.add(tab);
                this._drawn.set(drawn);
            });
        });

        afterNextRender(() => this._animate.set(true));

        // Eases the panel area between the panels' heights as they cross-fade.
        afterRenderEffect(() => {
            const leaving = this._leaving();
            if (!leaving) return;
            const panels = this._panels().nativeElement;
            const last = panels.querySelector<HTMLElement>(`#${CSS.escape(leaving._panelId)}`);
            const running = panels.getAnimations();
            const railElement = panels.previousElementSibling;
            const rail =
                panels.parentElement?.classList.contains('duc-tabs--vertical') &&
                railElement instanceof HTMLElement &&
                railElement.offsetTop === panels.offsetTop
                    ? railElement.offsetHeight
                    : 0;
            const from = running.length
                ? panels.offsetHeight
                : Math.max(last?.offsetHeight ?? 0, rail);
            for (const animation of running) animation.cancel();
            // No fade running, e.g. animation turned off in a stylesheet.
            const fade = last?.getAnimations?.()[0];
            if (!fade) {
                this._leaving.set(null);
                return;
            }
            // Resolved from the fade, since the token may be an unresolved `min()`.
            const timing = fade.effect?.getComputedTiming();
            const duration = typeof timing?.duration === 'number' ? timing.duration : 0;
            const to = panels.offsetHeight;
            if (!duration || !from || from === to) return;
            panels.animate(
                [
                    { blockSize: `${String(from)}px`, overflow: 'clip' },
                    { blockSize: `${String(to)}px`, overflow: 'clip' }
                ],
                { duration, easing: resolveEasing(panels, TABS_PANEL_EASING) }
            );
        });
    }

    /** Focuses the tab in the tab order. */
    focus(options?: FocusOptions): void {
        this._buttons()[this._tabStop()]?.nativeElement.focus(options);
    }

    /** Hides the previous panel once its fade ends. */
    protected _onPanelAnimationEnd(event: AnimationEvent, tab: Tab): void {
        const panel = event.currentTarget as HTMLElement;
        if (event.target !== panel || this._leaving() !== tab) return;
        if (event.type === 'animationcancel' && panel.getAnimations().length) return;
        this._leaving.set(null);
    }

    protected _isDrawn(tab: Tab): boolean {
        return (this.renderMode() ?? this._config.renderMode) === 'eager' || this._drawn().has(tab);
    }

    protected _onClick(index: number): void {
        this._focused.set(index);
        this._select(index);
    }

    /** Resets the tab stop to the selected tab when focus leaves the tabs. */
    protected _onFocusout(event: FocusEvent): void {
        const list = (event.currentTarget as HTMLElement).parentElement;
        if (!list?.contains(event.relatedTarget as Node | null))
            this._focused.set(this._selected());
    }

    protected _onKeydown(event: KeyboardEvent, from: number): void {
        // Enter and Space click the button natively.
        this._keys.updateActiveItem(from);
        this._keys.onKeydown(event);
    }

    /** Index of the enabled tab nearest to `index`. */
    private _nearest(index: number): number | undefined {
        const tabs = this._tabs();
        const from = clamp(index, 0, tabs.length - 1);
        for (let distance = 0; distance < tabs.length; distance++) {
            for (const candidate of [from + distance, from - distance]) {
                const tab = tabs[candidate];
                if (tab && !tab.disabled()) return candidate;
            }
        }
        return undefined;
    }

    private _select(index: number): void {
        const tab = this._tabs()[index];
        if (!tab || tab.disabled() || index === this._selected()) return;
        this._sync(index);
        // Clears the value, so the previous tab's value no longer selects it.
        if (tab.value() === undefined) this.value.set(undefined);
        this.selectionChange.emit({ index, value: tab.value() });
    }

    /** Syncs both bindings to the tab at `index`. */
    private _sync(index: number): void {
        const value = this._tabs()[index]?.value();
        this._selected.set(index);
        if (this.selectedIndex() !== index) this.selectedIndex.set(index);
        if (value !== undefined && !Object.is(this.value(), value)) this.value.set(value);
    }
}

/** Whether the browser supports animations. */
const CAN_ANIMATE =
    typeof Element !== 'undefined' && typeof Element.prototype.getAnimations === 'function';

interface LeavingSource {
    readonly tab: Tab | undefined;
    readonly animate: boolean;
}

interface SelectionSource {
    readonly tabs: readonly Tab[];
    readonly values: readonly unknown[];
    readonly value: unknown;
    readonly index: number;
}
