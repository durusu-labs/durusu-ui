import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    input,
    signal,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { trackScrollerTabStop } from '@durusu/base/a11y';
import { SharedResizeObserver } from '@durusu/base/observers';
import {
    devWarning,
    optionalBooleanAttribute,
    optionalNumberAttribute,
    parseRatio
} from '@durusu/base/utils';
import { IconButton } from '@durusu/ui/button';
import { classMap } from '@durusu/ui/common';
import { injectBrowserFrameConfig, injectBrowserFrameLabels } from './browser-frame-config';
import { unreadableRatioWarning } from './browser-frame-errors';
import { BrowserFrameMedia } from './browser-frame-slots';
import { BrowserFrameRatio } from './browser-frame-types';

/** Scheme at the start of an address, which a browser's address bar leaves out. */
const SCHEME = /^[a-z][a-z\d+.-]*:\/\//i;

/** Transforms `viewportWidth` to a width in pixels, unset when it is not above 0. */
function viewportWidthAttribute(value: number | string | null | undefined): number | undefined {
    const width = optionalNumberAttribute(value);
    return width !== undefined && width > 0 ? width : undefined;
}

/**
 * Component that shows a screenshot, a recording or a live page in a drawn browser window:
 * the window's buttons, an address bar and a screen.
 */
@Component({
    selector: 'durusu-browser-frame',
    exportAs: 'durusuBrowserFrame',
    templateUrl: './browser-frame.html',
    styleUrl: './browser-frame.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    encapsulation: ViewEncapsulation.None,
    imports: [IconButton],
    host: { '[class]': '_hostClasses()' }
})
export class BrowserFrame {
    private readonly _config = injectBrowserFrameConfig();
    protected readonly _labels = injectBrowserFrameLabels();

    /** Address shown in the address bar, without its scheme. Unset, the bar is left out. */
    readonly url = input<string | null | undefined>();

    /**
     * Shape of the screen, width to height: a number, text such as `'16 / 10'`,
     * or `'auto'` for a screen as tall as what it shows. Defaults to the config's.
     */
    readonly ratio = input<BrowserFrameRatio | null | undefined>();

    /**
     * Width that the page is laid out at, in pixels, then scaled to fit the frame.
     * Unset, the page is as wide as the frame.
     */
    readonly viewportWidth = input<number | undefined, number | string | null | undefined>(
        undefined,
        { transform: viewportWidthAttribute }
    );

    /** Whether the screen scrolls a page taller than it, instead of cropping it. */
    readonly scrollable = input(false, { transform: booleanAttribute });

    /**
     * Whether the toolbar draws a browser's icons: sidebar, back, forward, shield, reload, share,
     * new tab and tabs. Defaults to the config's.
     */
    readonly showNavigation = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    private readonly _screen = viewChild.required<ElementRef<HTMLElement>>('screen');
    private readonly _media = contentChild(BrowserFrameMedia);

    /** The recording that the frame plays, for its pause button. */
    protected readonly _recording = computed(() => {
        const media = this._media();
        return media?.recording() ? media : undefined;
    });

    /** Whether the screen is a tab stop, for the keyboard to scroll it. */
    private readonly _tabStop = trackScrollerTabStop(() => this._screen().nativeElement);
    protected readonly _focusable = computed(() => this.scrollable() && this._tabStop());

    /** Width of the screen, in pixels. 0 until it is measured. */
    private readonly _screenWidth = signal(0);

    /** The address as an address bar writes it: no scheme, and no slash after a bare host. */
    protected readonly _address = computed(() => {
        const address = (this.url() ?? '').trim().replace(SCHEME, '');
        return address.indexOf('/') === address.length - 1 ? address.slice(0, -1) : address;
    });

    /** Whether the address shows a padlock: every address but one written with `http://`. */
    protected readonly _secure = computed(() => !/^http:\/\//i.test((this.url() ?? '').trim()));

    protected readonly _showNavigation = computed(
        () => this.showNavigation() ?? this._config.showNavigation
    );

    /** The screen's shape as a CSS ratio, or `null` for one as tall as what it shows. */
    protected readonly _ratio = computed(() => {
        for (const given of [this.ratio(), this._config.ratio]) {
            if (given == null || given === '') continue;
            if (typeof given === 'string' && given.trim() === 'auto') return null;
            const ratio = parseRatio(given);
            if (ratio) return ratio;
        }
        return '16 / 10';
    });

    /** How much the page is scaled to fit the frame, once the screen is measured. */
    protected readonly _scale = computed(() => {
        const width = this.viewportWidth();
        return width && this._screenWidth() > 0 ? this._screenWidth() / width : null;
    });

    protected readonly _screenLabel = computed(() =>
        this.scrollable() ? this._labels.screen(this._address()) : null
    );

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-browser-frame',
            modifiers: [
                ['auto', this._ratio() === null],
                ['scrollable', this.scrollable()],
                ['scaled', this.viewportWidth() !== undefined]
            ]
        })
    );

    constructor() {
        const resize = inject(SharedResizeObserver);
        const destroyRef = inject(DestroyRef);
        let stop: (() => void) | undefined;
        destroyRef.onDestroy(() => stop?.());

        // Measured only while a page is scaled to it.
        effect(() => {
            stop?.();
            stop = undefined;
            if (this.viewportWidth() === undefined) return;
            const screen = this._screen().nativeElement;
            // To a fraction of a pixel, and without a scrollbar: a rounded width leaves a gap.
            stop = resize.observe(screen, entry => this._screenWidth.set(entry.contentRect.width));
        });

        effect(() => {
            const given = this.ratio();
            if (given == null || given === '') return;
            if (typeof given === 'string' && given.trim() === 'auto') return;
            if (!parseRatio(given)) devWarning(unreadableRatioWarning(given));
        });
    }
}
