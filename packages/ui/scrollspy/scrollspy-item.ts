import {
    afterNextRender,
    computed,
    DestroyRef,
    Directive,
    ElementRef,
    inject,
    input,
    isDevMode,
    signal
} from '@angular/core';
import { devWarning } from '@durusu/base/utils';
import { classMap } from '@durusu/ui/common';
import { Scrollspy } from './scrollspy';
import { nestingWarning, unnamedItemWarning } from './scrollspy-errors';

/** Returns the ID in an `href="#id"`, or `''`. */
function hrefId(element: HTMLElement): string {
    const href = element.getAttribute('href') ?? '';
    if (!href.startsWith('#') || href.length < 2) return '';
    try {
        return decodeURIComponent(href.slice(1));
    } catch {
        return href.slice(1);
    }
}

/** Counts the lists between a link and its scrollspy, including the scrollspy's own. */
function listDepth(link: HTMLElement, spy: HTMLElement): number {
    let depth = 0;
    for (let node = link.parentElement; node; node = node.parentElement) {
        if (node.matches('ul, ol')) depth++;
        if (node === spy) break;
    }
    return depth;
}

/** Directive for a link to a section in a `durusuScrollspy` list. */
@Directive({
    selector: '[scrollspyItem]',
    exportAs: 'scrollspyItem',
    host: {
        '[class]': '_hostClasses()',
        '[attr.aria-current]': 'active() ? "location" : null',
        '(click)': '_onClick($event)'
    }
})
export class ScrollspyItem {
    /** Classes of the host. */
    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-scrollspy',
            element: 'link',
            modifiers: [
                ['active', this.active()],
                ['nested', this.level() > 1]
            ]
        })
    );

    private readonly _spy = inject(Scrollspy);
    private readonly _host: HTMLElement = inject(ElementRef).nativeElement;

    /** ID of the section it links to. Defaults to the ID in an `<a href="#id">`. */
    readonly scrollspyItem = input('', {
        transform: (value: string | null | undefined) => (value ?? '').trim()
    });

    private readonly _href = signal(hrefId(this._host));
    private readonly _level = signal(1);

    /** ID of the section it spies on. */
    readonly sectionId = computed(() => this.scrollspyItem() || this._href());

    /** Whether its section is the current one. */
    readonly active = computed(() => {
        const id = this.sectionId();
        return id !== '' && this._spy.activeId() === id;
    });

    /** Nesting level: 1, or 2 in a nested list. */
    readonly level = this._level.asReadonly();

    constructor() {
        const unregister = this._spy._register({ element: this._host, id: this.sectionId });
        inject(DestroyRef).onDestroy(unregister);

        afterNextRender(() => {
            // A bound `[href]` is written after construction.
            this._href.set(hrefId(this._host));
            const depth = listDepth(this._host, this._spy._host);
            this._level.set(depth > 1 ? 2 : 1);
            if (!isDevMode()) return;
            if (this.sectionId() === '') devWarning(unnamedItemWarning());
            else if (depth > 2) devWarning(nestingWarning(this.sectionId()));
        });
    }

    /** Follows the link through the scrollspy, unless a modifier key opens it elsewhere. */
    protected _onClick(event: MouseEvent): void {
        const id = this.sectionId();
        if (
            id === '' ||
            event.defaultPrevented ||
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
        ) {
            return;
        }
        if (this._spy._follow(id)) event.preventDefault();
    }
}
