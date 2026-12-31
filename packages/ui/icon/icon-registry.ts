import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable, SecurityContext, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { defer, Observable, of, throwError } from 'rxjs';
import { catchError, finalize, map, shareReplay, switchMap } from 'rxjs/operators';
import { IdGenerator } from '@durusu/base/a11y';
import { iconBadUrlError, iconNotFoundError } from './icon-errors';
import { copySvg, extractFromSprite, normalizeSvg, parseSvg } from './icon-svg';
import {
    IconFontSet,
    IconNamespaceOptions,
    IconOptions,
    IconResolver,
    IconSvg
} from './icon-types';

/** An icon's source: its markup, or a URL to load it from; then, once read, its `<svg>`. */
interface IconSource {
    readonly markup?: string;
    readonly url?: string;
    readonly options?: IconOptions | undefined;
    svg?: SVGElement;
}

/** Splits `namespace:name` into its parts. No colon means the default namespace, `''`. */
export function parseIconName(value: string): [namespace: string, name: string] {
    const trimmed = value.trim();
    const colon = trimmed.indexOf(':');
    return colon === -1 ? ['', trimmed] : [trimmed.slice(0, colon), trimmed.slice(colon + 1)];
}

const key = (namespace: string, name: string) => `${namespace}:${name}`;

/** Service that holds the icons `<durusu-icon>` draws, sanitizing their markup. */
@Injectable({ providedIn: 'root' })
export class IconRegistry {
    private readonly _sanitizer = inject(DomSanitizer);
    private readonly _document = inject(DOCUMENT);
    // Provided in root, so no `provideHttpClient()` is needed.
    private readonly _http = inject(HttpClient);
    private readonly _ids = inject(IdGenerator);

    private readonly _icons = new Map<string, IconSource>();
    private readonly _sets = new Map<string, IconSource[]>();
    private readonly _extracted = new Map<string, SVGElement>();
    private readonly _fonts = new Map<string, IconFontSet>();
    private readonly _resolvers: IconResolver[] = [];
    private readonly _loading = new Map<string, Observable<string>>();
    private readonly _version = signal(0);

    /** Bumped when icons are registered or cleared, so icons look again. */
    readonly version = this._version.asReadonly();

    /** Registers an icon, optionally under `namespace:name`. */
    register(name: string, svg: IconSvg, options?: IconOptions): this {
        const [namespace, icon] = parseIconName(name);
        this._icons.set(key(namespace, icon), { markup: this._markup(svg), options });
        return this._changed();
    }

    /** Registers many icons, `{ name: svg }`, in one namespace, with one set of options. */
    registerMany(
        icons: Readonly<Record<string, IconSvg>>,
        options: IconNamespaceOptions = {}
    ): this {
        const { namespace = '', ...rest } = options;
        for (const [name, svg] of Object.entries(icons)) {
            this._icons.set(key(namespace, name), { markup: this._markup(svg), options: rest });
        }
        return this._changed();
    }

    /** Registers an icon loaded from a URL the first time it is drawn. */
    registerUrl(name: string, url: string | SafeResourceUrl, options?: IconOptions): this {
        const [namespace, icon] = parseIconName(name);
        this._icons.set(key(namespace, icon), { url: this._url(url), options });
        return this._changed();
    }

    /** Registers a sprite of `<symbol>`, `<svg>` or `<g>` icons with ids, as markup or a URL. */
    registerSet(sprite: IconSvg, options: IconNamespaceOptions = {}): this {
        const { namespace = '', ...rest } = options;
        return this._addSet(namespace, { markup: this._markup(sprite), options: rest });
    }

    /** Registers a sprite loaded from a URL the first time one of its icons is drawn. */
    registerSetUrl(url: string | SafeResourceUrl, options: IconNamespaceOptions = {}): this {
        const { namespace = '', ...rest } = options;
        return this._addSet(namespace, { url: this._url(url), options: rest });
    }

    /** Registers a namespace as an icon font, whose stylesheet you load. */
    registerFont(namespace: string, font: IconFontSet): this {
        this._fonts.set(namespace, font);
        return this._changed();
    }

    /** Adds a resolver for icons nothing registered has. Each found URL is registered. */
    addResolver(resolver: IconResolver): this {
        this._resolvers.push(resolver);
        return this._changed();
    }

    /** Gets the icon font a namespace is, if any. */
    font(namespace: string): IconFontSet | null {
        return this._fonts.get(namespace) ?? null;
    }

    /** Gets the names registered in a namespace, sorted. */
    names(namespace = ''): string[] {
        const prefix = `${namespace}:`;
        return [...this._icons.keys()]
            .filter(each => each.startsWith(prefix))
            .map(each => each.slice(prefix.length))
            .sort();
    }

    /** Gets a fresh copy of an icon's `<svg>`. Errors when it's missing or isn't SVG. */
    get(name: string): Observable<SVGElement> {
        return this._original(name).pipe(map(svg => this._copy(svg)));
    }

    /**
     * Gets the one `<svg>` every copy of an icon is made from,
     * which stays the same object until the icon is registered again.
     * @docs-private
     */
    _original(name: string): Observable<SVGElement> {
        // Deferred: a resolver's unreadable URL errors the stream, not the caller.
        return defer(() => this._find(name));
    }

    /**
     * Copies an icon's `<svg>`, with ids of its own.
     * @docs-private
     */
    _copy(svg: SVGElement): SVGElement {
        return copySvg(svg, () => this._ids.nextId('duc-icon'));
    }

    /** Forgets every icon, sprite, font and resolver. */
    clear(): this {
        this._icons.clear();
        this._sets.clear();
        this._extracted.clear();
        this._fonts.clear();
        this._resolvers.length = 0;
        this._loading.clear();
        return this._changed();
    }

    /** Reads an icon's registered, sprite or resolved source into its `<svg>`. */
    private _find(name: string): Observable<SVGElement> {
        const [namespace, icon] = parseIconName(name);
        if (!icon) return throwError(() => iconNotFoundError(name));

        const known = this._icons.get(key(namespace, icon));
        if (known) return this._read(known, name);

        return this._fromSets(namespace, icon).pipe(
            switchMap(svg => {
                if (svg) return of(svg);
                const resolved = this._resolve(namespace, icon);
                return resolved
                    ? this._read(resolved, name)
                    : throwError(() => iconNotFoundError(name));
            })
        );
    }

    private _changed(): this {
        this._version.update(version => version + 1);
        return this;
    }

    private _addSet(namespace: string, source: IconSource): this {
        const sets = this._sets.get(namespace) ?? [];
        this._sets.set(namespace, [...sets, source]);
        return this._changed();
    }

    /** Gets a URL from the resolvers, registered so they're asked once. */
    private _resolve(namespace: string, name: string): IconSource | null {
        for (const resolver of this._resolvers) {
            const found = resolver(name, namespace);
            if (found === null || found === undefined) continue;
            const { url, options } =
                typeof found === 'object' && 'url' in found ? found : { url: found };
            const source: IconSource = { url: this._url(url), options };
            this._icons.set(key(namespace, name), source);
            return source;
        }
        return null;
    }

    private _read(source: IconSource, name: string): Observable<SVGElement> {
        if (source.svg) return of(source.svg);
        const text = source.markup !== undefined ? of(source.markup) : this._load(source.url ?? '');
        // `defer` and `map`: markup that isn't SVG errors the stream, not the caller.
        return defer(() => text).pipe(
            map(markup => {
                source.svg ??= normalizeSvg(
                    parseSvg(markup, this._document, `Icon "${name}"`),
                    source.options
                );
                return source.svg;
            })
        );
    }

    /** Gets an icon from its namespace's sprites, or `null` when none of them has it. */
    private _fromSets(namespace: string, name: string): Observable<SVGElement | null> {
        const cached = this._extracted.get(key(namespace, name));
        if (cached) return of(cached);
        return this._findInSets(this._sets.get(namespace) ?? [], name, 0).pipe(
            map(svg => {
                // A sprite added later is searched last, so what was found stays found.
                if (svg) this._extracted.set(key(namespace, name), svg);
                return svg;
            })
        );
    }

    /**
     * Looks through the sprites in turn, loading each only when earlier ones lack the icon.
     * A sprite that fails to load or to parse is passed over, and its error
     * given only when no other sprite has the icon.
     */
    private _findInSets(
        sets: IconSource[],
        name: string,
        index: number,
        failure?: unknown
    ): Observable<SVGElement | null> {
        const set = sets[index];
        if (!set) return failure === undefined ? of(null) : throwError(() => failure);
        return this._spriteOf(set).pipe(
            map(sprite => extractFromSprite(sprite, name, this._document)),
            catchError((error: unknown) => {
                failure ??= error;
                return of(null);
            }),
            switchMap(svg =>
                svg
                    ? of(normalizeSvg(svg, set.options))
                    : this._findInSets(sets, name, index + 1, failure)
            )
        );
    }

    private _spriteOf(set: IconSource): Observable<SVGElement> {
        if (set.svg) return of(set.svg);
        const text = set.markup !== undefined ? of(set.markup) : this._load(set.url ?? '');
        return text.pipe(
            map(markup => {
                set.svg ??= parseSvg(markup, this._document, 'An icon sprite');
                return set.svg;
            })
        );
    }

    /** Loads a URL once, however many icons ask at the same time. */
    private _load(url: string): Observable<string> {
        const loading = this._loading.get(url);
        if (loading) return loading;
        const shared = this._http.get(url, { responseType: 'text' }).pipe(
            finalize(() => this._loading.delete(url)),
            shareReplay({ bufferSize: 1, refCount: true })
        );
        this._loading.set(url, shared);
        return shared;
    }

    private _markup(svg: IconSvg): string {
        return typeof svg === 'string'
            ? svg
            : (this._sanitizer.sanitize(SecurityContext.HTML, svg) ?? '');
    }

    private _url(url: string | SafeResourceUrl): string {
        if (typeof url === 'string') return url;
        const resolved = this._sanitizer.sanitize(SecurityContext.RESOURCE_URL, url);
        if (!resolved) throw iconBadUrlError();
        return resolved;
    }
}
