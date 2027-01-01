import {
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChildren,
    forwardRef,
    input,
    ViewEncapsulation
} from '@angular/core';
import { Orientation, classMap } from '@durusu/ui/common';
import { TabLink } from './tab-link';
import { injectTabsConfig } from './tabs-config';
import { TabsBar } from './tabs-bar';
import { DURUSU_TAB_BAR, TabBar, TabsAlign } from './tabs-types';

/** Navigation bar of tab links, with the router's outlet as the panel. */
@Component({
    // Attribute selector, to keep the native landmark.
    // eslint-disable-next-line @angular-eslint/component-selector
    selector: 'nav[tabNav]',
    exportAs: 'tabNav',
    imports: [TabsBar],
    template: `
        <durusu-tabs-bar [selected]="_current()" [items]="_links()"><ng-content /></durusu-tabs-bar>
    `,
    styleUrl: './tabs.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    providers: [{ provide: DURUSU_TAB_BAR, useExisting: forwardRef(() => TabNav) }],
    host: {
        '[class]': '_hostClasses()',
        // `align` is also a legacy HTML attribute.
        '[attr.align]': 'null'
    }
})
export class TabNav implements TabBar {
    private readonly _config = injectTabsConfig();

    /** Alignment of the links along the bar. Defaults to the config's. */
    readonly align = input<TabsAlign | undefined>();

    /** @docs-private */
    readonly _isNav = true;

    /**
     * Always horizontal.
     * @docs-private
     */
    readonly _orientation = computed((): Orientation => 'horizontal');

    protected readonly _links = contentChildren(TabLink, { descendants: true });

    protected readonly _current = computed(() => this._links().find(link => link.current()));

    protected readonly _hostClasses = computed(() => ({
        ...classMap({
            block: 'duc-tabs',
            modifiers: ['horizontal', `align-${this.align() ?? this._config.align}`]
        }),
        'duc-tab-nav': true
    }));
}
