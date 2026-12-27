import { EnvironmentProviders, inject, provideEnvironmentInitializer } from '@angular/core';
import { SafeResourceUrl } from '@angular/platform-browser';
import { IconRegistry } from './icon-registry';
import { IconFontSet, IconNamespaceOptions, IconResolver, IconSvg } from './icon-types';

/** Registers icons, `{ name: svg }`, optionally in a namespace. */
export function provideIcons(
    icons: Readonly<Record<string, IconSvg>>,
    options?: IconNamespaceOptions
): EnvironmentProviders {
    return provideEnvironmentInitializer(() => {
        inject(IconRegistry).registerMany(icons, options);
    });
}

/** Registers a sprite by its URL, loaded the first time one of its icons is drawn. */
export function provideIconSet(
    url: string | SafeResourceUrl,
    options?: IconNamespaceOptions
): EnvironmentProviders {
    return provideEnvironmentInitializer(() => {
        inject(IconRegistry).registerSetUrl(url, options);
    });
}

/** Adds a resolver, which finds a URL for an icon by its name. */
export function provideIconResolver(resolver: IconResolver): EnvironmentProviders {
    return provideEnvironmentInitializer(() => {
        inject(IconRegistry).addResolver(resolver);
    });
}

/** Registers a namespace as an icon font, whose stylesheet you load. */
export function provideIconFont(namespace: string, font: IconFontSet): EnvironmentProviders {
    return provideEnvironmentInitializer(() => {
        inject(IconRegistry).registerFont(namespace, font);
    });
}
