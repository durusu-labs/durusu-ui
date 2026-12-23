// @vitest-environment node
// Renders a component that reads the shared scales and `classMap()` on the server,
// with no DOM globals at all, as server side rendering does.
// Where a setup has started TestBed it skips itself, since TestBed's browser platform would be reused.

import {
    ChangeDetectionStrategy,
    Component,
    computed,
    getPlatform,
    input,
    provideZonelessChangeDetection
} from '@angular/core';
import { bootstrapApplication, provideClientHydration } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { describe, expect, it } from 'vitest';
import {
    classMap,
    colorWithNeutralAttribute,
    orientationAttribute,
    sizeAttribute
} from './public-api';

@Component({
    selector: 'durusu-server-swatch',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { '[class]': '_hostClasses()' },
    template: `<ng-content />`
})
class ServerSwatch {
    readonly size = input(undefined, { transform: sizeAttribute });
    readonly color = input(undefined, { transform: colorWithNeutralAttribute });
    readonly orientation = input(undefined, { transform: orientationAttribute });

    protected readonly _hostClasses = computed(() =>
        classMap({
            block: 'duc-swatch',
            modifiers: [
                this.size() ?? 'medium',
                this.color() ?? 'primary',
                ['vertical', this.orientation() === 'vertical']
            ]
        })
    );
}

@Component({
    selector: 'durusu-server-common-page',
    imports: [ServerSwatch],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-server-swatch id="plain">Plain</durusu-server-swatch>
        <durusu-server-swatch id="set" size="large" color="neutral" orientation="vertical">
            Set
        </durusu-server-swatch>
    `
})
class ServerCommonPage {}

describe('server side rendering of common, with no DOM globals', () => {
    it('has no browser globals in this environment', () => {
        expect(typeof window).toBe('undefined');
        expect(typeof document).toBe('undefined');
    });

    it.skipIf(getPlatform() !== null)(
        'renders the scales and the classes without errors',
        async () => {
            const errors: unknown[] = [];
            const originalError = console.error;
            console.error = (...args: unknown[]) => errors.push(args);
            try {
                const html = await renderApplication(
                    context =>
                        bootstrapApplication(
                            ServerCommonPage,
                            {
                                providers: [
                                    provideZonelessChangeDetection(),
                                    provideServerRendering(),
                                    provideClientHydration()
                                ]
                            },
                            context
                        ),
                    {
                        document:
                            '<!doctype html><html><head></head><body>' +
                            '<durusu-server-common-page></durusu-server-common-page>' +
                            '</body></html>',
                        url: '/'
                    }
                );
                expect(errors).toEqual([]);
                expect(html).toMatch(
                    /id="plain"[^>]*class="duc-swatch duc-swatch--medium duc-swatch--primary"/
                );
                expect(html).toMatch(
                    /id="set"[^>]*class="duc-swatch duc-swatch--large duc-swatch--neutral duc-swatch--vertical"/
                );
            } finally {
                console.error = originalError;
            }
        }
    );
});
