import { compile, compileString } from 'sass';
import { beforeAll, describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import {
    CENTRE,
    clampPan,
    clampZoom,
    fittedSize,
    midpoint,
    spread,
    stepZoom,
    wheelZoom,
    zoomAt
} from './photo-viewer-zoom';

describe('the zoom arithmetic', () => {
    const frame = { width: 800, height: 600 };

    it('fits a photo whole in its frame, or takes the frame before it loads', () => {
        expect(fittedSize(frame, { width: 1600, height: 900 })).toEqual({
            width: 800,
            height: 450
        });
        expect(fittedSize(frame, { width: 300, height: 600 })).toEqual({ width: 300, height: 600 });
        expect(fittedSize(frame, null)).toEqual(frame);
        expect(fittedSize(frame, { width: 0, height: 0 })).toEqual(frame);
    });

    it('keeps a zoom between fitted and the most', () => {
        expect(clampZoom(0.4, 4)).toBe(1);
        expect(clampZoom(2.5, 4)).toBe(2.5);
        expect(clampZoom(9, 4)).toBe(4);
        expect(clampZoom(Number.NaN, 4)).toBe(1);
        expect(clampZoom(3, 0.5)).toBe(1);
    });

    it('keeps a zoomed photo’s edges at or past the frame’s', () => {
        const content = { width: 800, height: 450 };
        // Twice the size: 1600 x 900 in an 800 x 600 frame reaches 400 across and 150 down.
        expect(clampPan({ x: 1000, y: -1000 }, 2, frame, content)).toEqual({ x: 400, y: -150 });
        expect(clampPan({ x: 120, y: 40 }, 2, frame, content)).toEqual({ x: 120, y: 40 });
        // A letterboxed photo not yet taller than its frame cannot move up or down.
        expect(clampPan({ x: 0, y: 90 }, 1.2, frame, content)).toEqual({ x: 0, y: 0 });
        expect(clampPan({ x: 50, y: 50 }, 1, frame, content)).toEqual(CENTRE);
    });

    it('zooms about a point, keeping it where it is', () => {
        const at = { x: 100, y: -50 };
        const pan = zoomAt(CENTRE, 1, 2, at);
        expect(pan).toEqual({ x: -100, y: 50 });
        // The photo's point under `at`, (at - pan) / zoom, is the same before and after.
        expect((at.x - pan.x) / 2).toBe(at.x);
        expect(zoomAt(pan, 2, 1, at)).toEqual({ x: 0, y: 0 });
    });

    it('steps by half again, landing on fitted near it and never past the most', () => {
        expect(stepZoom(1, 1, 4)).toBe(1.5);
        expect(stepZoom(1.5, 1, 4)).toBe(2.25);
        expect(stepZoom(3.375, 1, 4)).toBe(4);
        expect(stepZoom(1.5, -1, 4)).toBe(1);
        expect(stepZoom(1.55, -1, 4)).toBe(1);
        expect(stepZoom(4, -1, 4)).toBeCloseTo(2.667, 3);
    });

    it('zooms a little for a pinch, about as much for a wheel’s notch either way', () => {
        expect(wheelZoom(1, -4, 4)).toBeCloseTo(1.041, 3);
        expect(wheelZoom(3, 100, 4)).toBeCloseTo(3 / Math.E, 3);
        expect(wheelZoom(1, -1000, 4)).toBeCloseTo(Math.E, 3);
        expect(wheelZoom(1, 1000, 4)).toBe(1);
    });

    it('measures two fingers: their spread and their centre', () => {
        expect(spread({ x: 0, y: 0 }, { x: 3, y: 4 })).toBe(5);
        expect(midpoint({ x: -10, y: 4 }, { x: 30, y: 8 })).toEqual({ x: 10, y: 6 });
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the photo viewer stylesheets', () => {
    const warnings: string[] = [];
    let css = '';
    let fullscreen = '';

    beforeAll(() => {
        const logger = { warn: (message: string) => warnings.push(message) };
        css = compile(here('./photo-viewer.scss'), { ...options, logger }).css;
        fullscreen = compile(here('./photo-viewer-fullscreen.scss'), { ...options, logger }).css;
    });

    it('compile without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
        expect(fullscreen.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('read every token through its property, onto real system tokens', () => {
        for (const token of [
            'stage-border-radius',
            'gap',
            'thumbnail-size',
            'thumbnail-gap',
            'thumbnail-border-radius',
            'current-thumbnail-ring-color',
            'hover-thumbnail-ring-color',
            'overlay-caption-background-color',
            'caption-title-font',
            'zoom-duration'
        ]) {
            expect(css).toContain(`--duc-photo-viewer-${token}`);
        }
        expect(css).toContain(
            'var(--duc-photo-viewer-stage-border-radius, var(--durusu-sys-radius-xl))'
        );
        expect(css).toContain('var(--duc-photo-viewer-thumbnail-size, 56px)');
        expect(css).toContain(
            'var(--duc-photo-viewer-current-thumbnail-ring-color, var(--durusu-sys-primary))'
        );
        expect(fullscreen).toContain(
            'var(--duc-photo-viewer-fullscreen-background-color, var(--durusu-sys-background))'
        );
        // Only the engine's own names: no draft names.
        expect(css + fullscreen).not.toMatch(/--durusu-sys-(text|fill|border|overlay)\b/);
    });

    it('draws the stage as the carousel’s slide, square and bare in full screen', () => {
        expect(css).toContain(
            '--duc-carousel-slide-border-radius: var(--duc-photo-viewer-stage-border-radius'
        );
        expect(css).toMatch(
            /\.duc-photo-viewer--fullscreen \{[^}]*--duc-carousel-slide-border-radius: 0/
        );
    });

    it('goes dark in full screen, and keeps rings and edges in forced colours', () => {
        expect(fullscreen).toMatch(/\.duc-photo-viewer-fullscreen--dark \{\s*color-scheme: dark/);
        expect(css).toMatch(/forced-colors: active/);
        expect(css).toContain('Highlight');
        expect(css).toMatch(/prefers-reduced-motion: reduce/);
    });
});

describe('photo viewer overrides', () => {
    const themeOnly = (body: string) =>
        compileString(`@use 'photo-viewer/photo-viewer-theme' as pv;\n${body}`, options).css;

    it('writes a known token as its property', () => {
        expect(themeOnly(`.t { @include pv.overrides((thumbnail-size: 4rem)); }`)).toContain(
            '--duc-photo-viewer-thumbnail-size: 4rem'
        );
    });

    it('fails the build on an unknown token', () => {
        for (const unknown of ['thumb-size', 'stage-radius', 'caption-color']) {
            expect(() => themeOnly(`.t { @include pv.overrides((${unknown}: red)); }`)).toThrow();
        }
    });
});
