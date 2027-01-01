import {
    afterNextRender,
    afterRenderEffect,
    ApplicationRef,
    ComponentRef,
    computed,
    createComponent,
    DestroyRef,
    Directive,
    effect,
    ElementRef,
    inject,
    input,
    isDevMode,
    LOCALE_ID,
    Renderer2,
    TemplateRef
} from '@angular/core';
import { AriaDescriber } from '@durusu/base/a11y';
import { getDirection } from '@durusu/base/bidi';
import { SharedResizeObserver } from '@durusu/base/observers';
import { Platform } from '@durusu/base/platform';
import {
    devWarning,
    optionalNumberAttribute,
    optionalStringAttribute,
    StylesRegistry
} from '@durusu/base/utils';
import { ColorWithNeutral, classMap, colorWithNeutralAttribute } from '@durusu/ui/common';
import { injectBadgeConfig } from './badge-config';
import { formatBadgeCount } from './badge-count';
import { badgeHostNotElementError, childlessBadgeHostWarning } from './badge-errors';
import { _BadgeStylesLoader } from './badge-styles-loader';
import { _BadgeTemplate } from './badge-template';
import {
    appearanceAttribute,
    BadgeAppearance,
    BadgeContent,
    BadgePosition,
    positionAttribute
} from './badge-types';

/** Fraction of a corner's radius by which its curve recedes along the diagonal: 1 − 1/√2. */
const CORNER_INSET_FACTOR = 1 - Math.SQRT2 / 2;

/** Matches a count written as text, e.g. `durusuBadge="3"`. */
const DIGITS = /^\d+$/;

/** Selector for elements that draw none of their HTML children. */
const CHILDLESS =
    'img, input, textarea, select, video, audio, canvas, iframe, object, embed, hr, br, svg, svg *';

type PhysicalCorner =
    | 'borderTopLeftRadius'
    | 'borderTopRightRadius'
    | 'borderBottomLeftRadius'
    | 'borderBottomRightRadius';

/** Physical corner of each position, left to right. */
const LTR_CORNERS: Readonly<Record<BadgePosition, PhysicalCorner>> = {
    'top start': 'borderTopLeftRadius',
    'top end': 'borderTopRightRadius',
    'bottom start': 'borderBottomLeftRadius',
    'bottom end': 'borderBottomRightRadius'
};

/** Physical corner of each position, right to left. */
const RTL_CORNERS: Readonly<Record<BadgePosition, PhysicalCorner>> = {
    'top start': 'borderTopRightRadius',
    'top end': 'borderTopLeftRadius',
    'bottom start': 'borderBottomRightRadius',
    'bottom end': 'borderBottomLeftRadius'
};

/** Content of the badge, resolved from the input. */
type Shown =
    | { readonly type: 'hidden' }
    | { readonly type: 'dot' }
    | { readonly type: 'text'; readonly text: string }
    | { readonly type: 'template'; readonly template: TemplateRef<unknown> };

const HIDDEN: Shown = { type: 'hidden' };
const DOT: Shown = { type: 'dot' };

/** Gets a corner's horizontal radius in pixels. */
function radiusInPixels(corner: string, element: HTMLElement): number {
    const length = corner.trim().split(/\s+/)[0] ?? '';
    const value = parseFloat(length) || 0;
    return length.endsWith('%') ? (value / 100) * element.offsetWidth : value;
}

/** Transforms a number input, allowing `Infinity`. */
function maxAttribute(value: number | string | null | undefined): number | undefined {
    return Number(value) === Infinity ? Infinity : optionalNumberAttribute(value);
}

/** Pins a count, dot, text or icon badge to a corner of its host. */
@Directive({
    selector: '[durusuBadge]',
    exportAs: 'durusuBadge',
    host: { class: 'duc-badge-host' }
})
export class BadgeDirective {
    private readonly _host: HTMLElement = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _config = injectBadgeConfig();
    private readonly _locale = inject(LOCALE_ID);
    private readonly _platform = inject(Platform);
    private readonly _renderer = inject(Renderer2);
    private readonly _app = inject(ApplicationRef);
    private readonly _ariaDescriber = inject(AriaDescriber);

    /** Content of the badge. See `BadgeContent`. */
    readonly content = input<BadgeContent>(undefined, { alias: 'durusuBadge' });

    /** Color of the badge. Defaults to the config's value. */
    readonly badgeColor = input<ColorWithNeutral | undefined, ColorWithNeutral | null | undefined>(
        undefined,
        { transform: colorWithNeutralAttribute }
    );

    /** Appearance of the badge. Defaults to the config's value. */
    readonly badgeAppearance = input<
        BadgeAppearance | undefined,
        BadgeAppearance | null | undefined
    >(undefined, { transform: appearanceAttribute });

    /** Corner that the badge sits on. Defaults to the config's value. */
    readonly badgePosition = input<BadgePosition | undefined, BadgePosition | null | undefined>(
        undefined,
        { transform: positionAttribute }
    );

    /** Largest count shown in full. Defaults to the config's value. */
    readonly badgeMax = input<number | undefined, number | string | null | undefined>(undefined, {
        transform: maxAttribute
    });

    /** Description added to the host while the badge shows, e.g. "3 unread". */
    readonly badgeDescription = input<string | undefined, string | null | undefined>(undefined, {
        transform: optionalStringAttribute
    });

    /** Badge element, once created. */
    private _badge: HTMLElement | null = null;

    /** Component that draws the badge's template content. */
    private _template: ComponentRef<_BadgeTemplate> | null = null;

    /** Last rendered content, used to animate changes. `null` before the first render. */
    private _lastShown: Shown | null = null;

    /** Number of pops, whose parity picks which animation class to apply. */
    private _pops = 0;

    /** Whether a pop is playing, or waiting for the badge to be drawn. */
    private _popping = false;

    /** Last corner inset written, to skip redundant writes. */
    private _writtenInset = '';

    /** Last description added to the host. */
    private _description = '';

    /** Corner in effect. */
    private readonly _position = computed(() => this.badgePosition() ?? this._config.badgePosition);

    /** Content in effect. */
    private readonly _shown = computed<Shown>(() => {
        let content = this.content();
        if (content instanceof TemplateRef) return { type: 'template', template: content };
        if (content === true) return DOT;
        if (content === false || content == null) return HIDDEN;
        if (typeof content === 'string') {
            const text = content.trim();
            if (!text) return DOT;
            if (!DIGITS.test(text)) return { type: 'text', text: content };
            content = Number(text);
        }
        if (!(content >= 1)) return HIDDEN;
        const max = this.badgeMax() ?? this._config.badgeMax;
        return { type: 'text', text: formatBadgeCount(content, { max, locale: this._locale }) };
    });

    constructor() {
        // Node type 1 is an element. An `<ng-container>` gives a comment.
        if (isDevMode() && this._host.nodeType !== 1) {
            throw badgeHostNotElementError();
        }
        if (isDevMode() && this._host.matches(CHILDLESS)) {
            devWarning(childlessBadgeHostWarning(this._host.localName), this._host);
        }

        inject(StylesRegistry).register(_BadgeStylesLoader);
        const destroyRef = inject(DestroyRef);
        const resizes = inject(SharedResizeObserver);
        effect(() => this._render(this._shown()));
        effect(() =>
            this._describe(this._shown().type === 'hidden' ? '' : this.badgeDescription())
        );

        // Measure after render, and again when the corner changes.
        afterRenderEffect({
            read: () => {
                this._position();
                this.measure();
            }
        });

        afterNextRender(() => {
            // Classes, styles and resizes can change the radius. The inset is written on the badge,
            // so the observer doesn't see its own writes.
            if (typeof MutationObserver !== 'undefined') {
                const observer = new MutationObserver(() => this.measure());
                observer.observe(this._host, {
                    attributes: true,
                    attributeFilter: ['class', 'style', 'dir']
                });
                destroyRef.onDestroy(() => observer.disconnect());
            }
            destroyRef.onDestroy(resizes.observe(this._host, () => this.measure()));
        });

        destroyRef.onDestroy(() => {
            this._describe('');
            this._template?.destroy();
            this._badge?.remove();
        });
    }

    /** Re-measures the host's corner, e.g. after a stylesheet loads late. */
    measure(): void {
        const badge = this._badge;
        if (!badge || !this._platform.isBrowser) return;
        const host = this._host;
        const corners = getDirection(host) === 'rtl' ? RTL_CORNERS : LTR_CORNERS;
        const corner = getComputedStyle(host)[corners[this._position()]];
        const cap = Math.min(host.offsetWidth, host.offsetHeight) / 2;
        const radius = Math.min(radiusInPixels(corner, host), cap);
        const inset = `${Math.round(radius * CORNER_INSET_FACTOR)}px`;
        if (inset === this._writtenInset) return;
        this._writtenInset = inset;
        badge.style.setProperty('--_badge-corner', inset);
    }

    /** Renders the content and pops the badge when it changes. */
    private _render(shown: Shown): void {
        const badge = (this._badge ??= this._createBadge());
        const last = this._lastShown;
        if (!last || !sameShown(last, shown)) {
            if (last && shown.type !== 'hidden') {
                this._pops++;
                this._popping = true;
            }
            this._showContent(badge, shown);
            this._lastShown = shown;
        }

        const config = this._config;
        const pops = this._pops;
        const classes = classMap({
            block: 'duc-badge',
            modifiers: [
                'pinned',
                this.badgeAppearance() ?? config.badgeAppearance,
                this.badgeColor() ?? config.badgeColor,
                this._position().replace(' ', '-'),
                ['dot', shown.type === 'dot'],
                ['icon', shown.type === 'template'],
                ['hidden', shown.type === 'hidden'],
                ['pop', this._popping && pops % 2 === 1],
                ['pop-again', this._popping && pops % 2 === 0]
            ]
        });
        this._renderer.setAttribute(badge, 'class', Object.keys(classes).join(' '));
    }

    /** Puts the text or the template's nodes into the badge. */
    private _showContent(badge: HTMLElement, shown: Shown): void {
        this._template?.destroy();
        this._template = null;
        badge.textContent = shown.type === 'text' ? shown.text : '';
        if (shown.type === 'template') {
            const template = createComponent(_BadgeTemplate, {
                environmentInjector: this._app.injector
            });
            template.setInput('template', shown.template);
            this._renderer.appendChild(badge, template.location.nativeElement);
            this._app.attachView(template.hostView);
            template.changeDetectorRef.detectChanges();
            this._template = template;
        }
    }

    /** Creates the badge element at the end of the host. */
    private _createBadge(): HTMLElement {
        // Replace a server-rendered badge so hydration doesn't leave a copy behind.
        for (const child of Array.from(this._host.children)) {
            if (child.classList.contains('duc-badge--pinned')) child.remove();
        }
        const badge: HTMLElement = this._renderer.createElement('span');
        this._renderer.setAttribute(badge, 'aria-hidden', 'true');
        this._renderer.appendChild(this._host, badge);
        // A class left behind would play the pop again each time the page hides and shows the host.
        this._renderer.listen(badge, 'animationend', (event: AnimationEvent) => {
            if (event.target !== badge) return;
            this._popping = false;
            badge.classList.remove('duc-badge--pop', 'duc-badge--pop-again');
        });
        return badge;
    }

    /** Sets or clears the host's description. */
    private _describe(next = ''): void {
        if (next === this._description) return;
        if (this._description) this._ariaDescriber.removeDescription(this._host, this._description);
        if (next) this._ariaDescriber.describe(this._host, next);
        this._description = next;
    }
}

/** Whether two contents are the same, so the badge neither re-renders nor pops. */
function sameShown(shown: Shown, other: Shown): boolean {
    if (shown.type !== other.type) return false;
    if (shown.type === 'text' && other.type === 'text') return shown.text === other.text;
    if (shown.type === 'template' && other.type === 'template') {
        return shown.template === other.template;
    }
    return true;
}
