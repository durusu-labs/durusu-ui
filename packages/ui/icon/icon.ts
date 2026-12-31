import {
    afterNextRender,
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    effect,
    ElementRef,
    inject,
    input,
    isDevMode,
    signal,
    untracked,
    ViewEncapsulation
} from '@angular/core';
import { MotionService } from '@durusu/base/motion';
import { optionalNumberAttribute, optionalStringAttribute, devWarning } from '@durusu/base/utils';
import { Color, classMap, colorAttribute, sizeAttribute } from '@durusu/ui/common';
import { injectIconConfig } from './icon-config';
import { namelessControlWarning } from './icon-errors';
import { IconRegistry, parseIconName } from './icon-registry';
import { IconColor, IconFlip, IconFontSet } from './icon-types';
import { IconName } from './icons';

/** Warnings already given, once each in a session. */
const warned = new Set<string>();

/** Transforms an input value to an `IconColor`. */
function iconColorAttribute(value: IconColor | null | undefined): IconColor | undefined {
    if (value?.trim() === 'muted') return 'muted';
    return colorAttribute(value as Color | null | undefined);
}

/** Transforms an input value to degrees. Blank or unreadable values are 0. */
function degreesAttribute(value: number | string | null | undefined): number {
    return optionalNumberAttribute(value) ?? 0;
}

/** Component that draws an icon by name from the `IconRegistry`. */
@Component({
    selector: 'durusu-icon',
    exportAs: 'durusuIcon',
    template: '',
    styleUrl: './icon.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        '[class]': '_hostClasses()',
        '[attr.role]': '_named() ? "img" : null',
        '[attr.aria-label]': '_named() ? ariaLabel() : null',
        '[attr.aria-labelledby]': '_named() ? ariaLabelledby() : null',
        '[attr.aria-hidden]': '_named() ? null : "true"',
        '[attr.data-icon]': 'name() || null',
        '[style.transform]': '_transform()'
    }
})
export class Icon {
    private readonly _registry = inject(IconRegistry);
    private readonly _config = injectIconConfig();
    private readonly _animation = inject(MotionService);
    private readonly _host: HTMLElement = inject(ElementRef).nativeElement;

    /** The icon's name: `search`, or `namespace:name` for an icon of a namespace. */
    readonly name = input<IconName | (string & {}), string | null | undefined>('', {
        transform: value => optionalStringAttribute(value) ?? ''
    });

    /** Size of the icon when it stands alone. Defaults to the config's. */
    readonly size = input(undefined, { transform: sizeAttribute });

    /** Colour of the icon. Defaults to the surrounding text's. */
    readonly color = input(undefined, { transform: iconColorAttribute });

    /** Clockwise rotation in degrees, such as 90 for a chevron pointing down. */
    readonly rotate = input(0, { transform: degreesAttribute });

    /** Mirror image of the icon. Defaults to none. */
    readonly flip = input<IconFlip | undefined>(undefined);

    /** Whether the icon points along the reading direction, so it mirrors in right-to-left text. */
    readonly directional = input(false, { transform: booleanAttribute });

    /** Whether the icon spins, as a loading indicator. Still when motion is reduced. */
    readonly spin = input(false, { transform: booleanAttribute });

    /** Accessible name of the icon, which makes it an image. Unset, it is decorative. */
    readonly ariaLabel = input(undefined, {
        alias: 'aria-label',
        transform: optionalStringAttribute
    });

    /** ID of the element that names the icon. */
    readonly ariaLabelledby = input(undefined, {
        alias: 'aria-labelledby',
        transform: optionalStringAttribute
    });

    private readonly _found = signal(true);

    /** Whether the icon was found. While it isn't, its box is empty and keeps its place. */
    readonly found = this._found.asReadonly();

    /** What the box holds: the name drawn, and the `<svg>` or font it was drawn from. */
    private _drawn: { name: string; from: SVGElement | IconFontSet | null } = {
        name: '',
        from: null
    };

    /** Whether the icon is named, and so an image rather than decoration. */
    protected readonly _named = computed(() => Boolean(this.ariaLabel() || this.ariaLabelledby()));

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-icon',
            modifiers: [
                this.size() ?? this._config.size,
                this.color(),
                ['spin', this.spin() && this._animation.animate()],
                ['directional', this.directional()],
                ['missing', !this._found()]
            ]
        })
    );

    protected readonly _transform = computed(() => {
        const transforms: string[] = [];
        const turn = this.rotate();
        if (turn) transforms.push(`rotate(${turn}deg)`);
        const flip = this.flip();
        if (flip === 'horizontal' || flip === 'both') transforms.push('scaleX(-1)');
        if (flip === 'vertical' || flip === 'both') transforms.push('scaleY(-1)');
        return transforms.length > 0 ? transforms.join(' ') : null;
    });

    constructor() {
        effect(onCleanup => {
            const name = this.name();
            this._registry.version();
            untracked(() => {
                const [namespace, icon] = parseIconName(name);
                const font = name ? this._registry.font(namespace) : null;
                if (!name || font) {
                    this._draw(name, font, () => (font ? this._glyph(font, icon) : null));
                    this._found.set(true);
                    return;
                }
                // Until the icon arrives the box keeps what it holds: the icon before it, or
                // the server's drawing.
                const subscription = this._registry._original(name).subscribe({
                    next: svg => {
                        this._draw(name, svg, () => this._registry._copy(svg));
                        this._found.set(true);
                    },
                    error: (error: unknown) => {
                        this._draw(name, null, () => null);
                        this._found.set(false);
                        this._warnOnce(
                            name,
                            error instanceof Error ? error.message : String(error)
                        );
                    }
                });
                onCleanup(() => subscription.unsubscribe());
            });
        });

        afterNextRender(() => {
            if (isDevMode()) this._checkName();
        });
    }

    /**
     * Fills the box, unless it already holds this name drawn from the same source:
     * registering other icons leaves a drawn icon, and its spin, alone.
     */
    private _draw(
        name: string,
        from: SVGElement | IconFontSet | null,
        make: () => Node | null
    ): void {
        if (from && this._drawn.from === from && this._drawn.name === name) return;
        this._drawn = { name, from };
        const host = this._host;
        // Not `replaceChildren()`, which the server's DOM lacks.
        while (host.firstChild) host.removeChild(host.firstChild);
        const drawing = make();
        if (drawing) host.appendChild(drawing);
    }

    /** Makes an icon font's glyph: a child with the font's classes, which translation leaves alone. */
    private _glyph(font: IconFontSet, icon: string): HTMLElement {
        const glyph = this._host.ownerDocument.createElement('span');
        const classes = `duc-icon__glyph ${font.className}`;
        if (font.glyph === 'ligature') {
            glyph.className = classes;
            glyph.textContent = icon;
        } else {
            // Set whole, which takes any name; `classList.add()` throws for one with a space.
            glyph.className = `${classes} ${font.glyph.classPrefix}${icon}`;
        }
        // A translator would otherwise rewrite a ligature's name, and the glyph with it.
        glyph.setAttribute('translate', 'no');
        return glyph;
    }

    private _warnOnce(key: string, message: string): void {
        if (!isDevMode() || warned.has(key)) return;
        warned.add(key);
        devWarning(message);
    }

    /** Warns when a decorative icon is all a button or link holds. */
    private _checkName(): void {
        if (this._named()) return;
        const control = this._host.closest('button, a[href], [role="button"], [role="link"]');
        if (!control || control.closest('[aria-hidden="true"]')) return;
        if (['aria-label', 'aria-labelledby', 'title'].some(name => control.hasAttribute(name))) {
            return;
        }
        const walker = control.ownerDocument.createTreeWalker(control, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            if (!this._host.contains(node) && (node.textContent ?? '').trim() !== '') return;
        }
        this._warnOnce(`name:${this.name()}`, namelessControlWarning(this.name()));
    }
}
