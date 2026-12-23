import { ApplicationRef, provideZonelessChangeDetection, Provider } from '@angular/core';
import { createApplication } from '@angular/platform-browser';

// Helpers for the overlay specs.

/** The applications booted since the last `destroyApps`. */
const apps: ApplicationRef[] = [];

/** Boots a real zoneless application, which `destroyApps` tears down. */
export async function createTestApp(providers: Provider[] = []): Promise<ApplicationRef> {
    const app = await createApplication({
        providers: [provideZonelessChangeDetection(), ...providers]
    });
    apps.push(app);
    return app;
}

/** Tears down every application booted, and clears the page they left behind. */
export function destroyApps(): void {
    for (const app of apps.splice(0)) {
        try {
            app.destroy();
        } catch {
            // The spec has destroyed it already.
        }
    }
    document.body.replaceChildren();
    document.documentElement.removeAttribute('class');
    document.documentElement.removeAttribute('style');
}

/** Makes an element report a box, since jsdom performs no layout. */
export function setRect(
    element: Element,
    box: { left: number; top: number; width: number; height: number }
): void {
    const rect = {
        ...box,
        x: box.left,
        y: box.top,
        right: box.left + box.width,
        bottom: box.top + box.height,
        toJSON: () => ({})
    };
    element.getBoundingClientRect = () => rect as DOMRect;
}

/** Makes the root element report a viewport size, which the placements read from it. */
export function setViewport(width: number, height: number): void {
    const root = document.documentElement;
    Object.defineProperty(root, 'clientWidth', { value: width, configurable: true });
    Object.defineProperty(root, 'clientHeight', { value: height, configurable: true });
}
