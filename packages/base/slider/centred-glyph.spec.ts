// @vitest-environment jsdom
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    installResizeObserverMock,
    required,
    resize,
    uninstallResizeObserverMock
} from '@durusu/base/testing';
import { CentredGlyph } from './centred-glyph';

@Component({
    imports: [CentredGlyph],
    template: `<span durusuCentredGlyph style="font: 20px serif">
        @if (icon()) {
            <i></i>
        }
        {{ text() }}</span
    >`
})
class Host {
    readonly text = signal('🌙');
    readonly icon = signal(false);
}

/** Waits for pending mutation records to be delivered. */
const flush = () => new Promise<void>(resolve => setTimeout(resolve));

describe('CentredGlyph', () => {
    /** Ems a glyph is drawn off its line: 0.1 to the right, and its middle 0.5 over the baseline. */
    let glyph: { left: number; right: number; above: number; below: number };

    beforeEach(() => {
        installResizeObserverMock();
        glyph = { left: -0.2, right: 1.2, above: 1, below: 0 };
        const context = {
            font: '',
            measureText() {
                const size = Number(/([\d.]+)px/.exec(this.font)?.[1]);
                return {
                    width: 1.2 * size,
                    actualBoundingBoxLeft: glyph.left * size,
                    actualBoundingBoxRight: glyph.right * size,
                    actualBoundingBoxAscent: glyph.above * size,
                    actualBoundingBoxDescent: glyph.below * size,
                    fontBoundingBoxAscent: 0.9 * size,
                    fontBoundingBoxDescent: 0.2 * size
                };
            }
        };
        vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
            context as unknown as CanvasRenderingContext2D & ImageBitmapRenderingContext
        );
    });

    afterEach(() => {
        uninstallResizeObserverMock();
        vi.restoreAllMocks();
    });

    async function render() {
        const fixture = TestBed.createComponent(Host);
        await fixture.whenStable();
        const element = required(
            (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('span'),
            'the glyph'
        );
        return { fixture, element, host: fixture.componentInstance };
    }

    it('moves a glyph by how far it is drawn from the middle of its line', async () => {
        const { element } = await render();
        // Drawn from 0.2 to 1.2 of a 1.2 wide line, and 0.15 over the middle of the line.
        expect(element.style.translate).toBe('-2px 3px');
    });

    it('measures again when the text or the size changes', async () => {
        const { fixture, element, host } = await render();
        glyph = { left: 0, right: 1.2, above: 0.7, below: 0 };
        host.text.set('😀');
        await fixture.whenStable();
        await flush();
        expect(element.style.translate).toBe('0px');
        glyph = { left: 0, right: 1.2, above: 1.1, below: 0 };
        element.style.fontSize = '40px';
        resize(element);
        expect(element.style.translate).toBe('0px 8px');
    });

    it('leaves an element, such as an icon, and an empty text as they are', async () => {
        const { fixture, element, host } = await render();
        host.icon.set(true);
        await fixture.whenStable();
        await flush();
        expect(element.style.translate).toBe('');
        host.icon.set(false);
        host.text.set(' ');
        await fixture.whenStable();
        await flush();
        expect(element.style.translate).toBe('');
    });

    it('stops measuring once destroyed', async () => {
        const { fixture, element } = await render();
        fixture.destroy();
        const measured = vi.mocked(HTMLCanvasElement.prototype.getContext).mock.calls.length;
        element.textContent = '🌅';
        await flush();
        expect(HTMLCanvasElement.prototype.getContext).toHaveBeenCalledTimes(measured);
    });
});
