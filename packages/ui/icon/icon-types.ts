import { SafeHtml, SafeResourceUrl } from '@angular/platform-browser';
import { Color } from '@durusu/ui/common';

/** Possible colours of an icon: the colour roles, and `muted`. Unset, the text's colour. */
export type IconColor = Color | 'muted';

/** Possible mirror images of an icon: across, upside down, or both. */
export type IconFlip = 'horizontal' | 'vertical' | 'both';

/** An icon's markup: an `<svg>` string, or one marked safe with `DomSanitizer`. */
export type IconSvg = string | SafeHtml;

/** Object that can be used to prepare the icons registered together. */
export interface IconOptions {
    /** `viewBox` of an `<svg>` that has none and no width and height to derive it from. */
    viewBox?: string;

    /** Attributes set on each `<svg>` where it doesn't set them, such as `fill: 'none'`. */
    attributes?: Readonly<Record<string, string>>;
}

/** Object that can be used to register icons under a namespace, read as `namespace:name`. */
export interface IconNamespaceOptions extends IconOptions {
    /** Namespace of the icons. Defaults to the default namespace. */
    namespace?: string;
}

/** A URL a resolver found for an icon, with the options to prepare it with. */
export interface ResolvedIconUrl {
    readonly url: string | SafeResourceUrl;
    readonly options?: IconOptions;
}

/** Function that finds a URL for an unregistered icon, or `null` to pass to the next resolver. */
export type IconResolver = (
    name: string,
    namespace: string
) => string | SafeResourceUrl | ResolvedIconUrl | null;

/** An icon font: a namespace whose icons are glyphs of a font, not SVG. */
export interface IconFontSet {
    /** Classes that set the font, such as `material-symbols-outlined`. */
    readonly className: string;

    /** How a name becomes a glyph: a `ligature`, or a `classPrefix` such as `'fa-'`. */
    readonly glyph: 'ligature' | { readonly classPrefix: string };
}
