// Server-side rendering of tooltip triggers, where there's no layout, pointer or overlay. Runs in
// plain Node.
import { Component, getPlatform, provideZonelessChangeDetection } from '@angular/core';
import { bootstrapApplication, provideClientHydration } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import { describe, expect, it } from 'vitest';
import { TooltipModule } from './tooltip-module';

@Component({
    selector: 'durusu-server-tooltips',
    imports: [TooltipModule],
    template: `
        <button id="text" durusuTooltip="Saves your draft">Save</button>
        <button id="icon" durusuTooltip="Delete"><svg aria-hidden="true"></svg></button>
        <button id="rich" [durusuTooltip]="rich" tooltipAriaLabel="Copy, Control C">Copy</button>
        <button id="off" durusuTooltip="Not now" tooltipDisabled disabled>Later</button>
        <button id="click" durusuTooltip="More" tooltipTrigger="click" tooltipPosition="end">
            More
        </button>
        <label for="field">Email</label>
        <input id="field" durusuTooltip="We never share it" tooltipPositionTarget="#text" />
        <ng-template #rich>Copy <kbd>Ctrl</kbd> <kbd>C</kbd></ng-template>
    `
})
class ServerTooltips {}

describe('server side rendering of tooltips', () => {
    it.skipIf(getPlatform() !== null)('renders its triggers without errors', async () => {
        const errors: string[] = [];
        const originalError = console.error;
        console.error = (...args: unknown[]) => {
            const error = args.find(arg => arg instanceof Error);
            errors.push(error instanceof Error ? error.message : args.map(String).join(' '));
        };
        try {
            const html = await renderApplication(
                context =>
                    bootstrapApplication(
                        ServerTooltips,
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
                        '<html><body><durusu-server-tooltips></durusu-server-tooltips></body></html>'
                }
            );
            expect(errors).toEqual([]);
            expect(html.match(/duc-tooltip__trigger/g)).toHaveLength(6);
            // Nothing shows on the server, so no overlay is built for it.
            expect(html).not.toContain('durusu-tooltip-panel');
            expect(html).not.toContain('role="tooltip"');
        } finally {
            console.error = originalError;
        }
    });
});
