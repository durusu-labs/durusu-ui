// @vitest-environment jsdom

import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { compile } from 'sass';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { required } from '@durusu/base/testing';
import { QrCode } from './qr-code';
import { provideQrCodeConfig, provideQrCodeLabels } from './qr-code-config';
import { QrCodeModule } from './qr-code-module';
import { QrErrorCorrection } from './qr-encoder';

afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
});

@Component({
    imports: [QrCodeModule],
    template: `
        <durusu-qr-code
            #code="durusuQrCode"
            [value]="value()"
            [errorCorrection]="errorCorrection()"
            [aria-label]="name()"
        >
            @if (logo()) {
                <img qrCodeLogo src="logo.svg" alt="" />
            }
        </durusu-qr-code>
    `
})
class Host {
    readonly value = signal('https://durusu-ng.dev');
    readonly errorCorrection = signal<QrErrorCorrection | undefined>(undefined);
    readonly name = signal<string | undefined>(undefined);
    readonly logo = signal(false);
}

let fixture: ComponentFixture<Host>;

function setup(providers: unknown[] = []): Host {
    TestBed.configureTestingModule({ providers: providers as never[] });
    fixture = TestBed.createComponent(Host);
    render();
    return fixture.componentInstance;
}

function render(): void {
    fixture.detectChanges();
    TestBed.tick();
}

const root = () => fixture.nativeElement as HTMLElement;
const element = () => required(root().querySelector<HTMLElement>('durusu-qr-code'), 'host');
const component = () => fixture.debugElement.children[0]?.componentInstance as QrCode;
const svg = () => required(element().querySelector('svg'), 'svg');
const path = () => required(svg().querySelector('path'), 'path').getAttribute('d') ?? '';

describe('QrCode', () => {
    it('is an image named "QR code", whose drawing assistive technology skips', () => {
        setup();
        expect(element().getAttribute('role')).toBe('img');
        expect(element().getAttribute('aria-label')).toBe('QR code');
        expect(svg().getAttribute('aria-hidden')).toBe('true');
        expect(svg().getAttribute('shape-rendering')).toBe('crispEdges');
    });

    it('takes a name of its own, or the element that names it', () => {
        const host = setup([provideQrCodeLabels({ qrCode: 'Msimbo wa QR' })]);
        expect(element().getAttribute('aria-label')).toBe('Msimbo wa QR');
        host.name.set('Link to the docs');
        render();
        expect(element().getAttribute('aria-label')).toBe('Link to the docs');
        host.name.set('  ');
        render();
        expect(element().getAttribute('aria-label')).toBe('Msimbo wa QR');
    });

    it('drops a level it does not know, and says so', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const host = setup([provideQrCodeConfig({ errorCorrection: 'low' })]);
        const low = path();
        host.errorCorrection.set('best' as never);
        render();
        expect(path()).toBe(low);
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it('draws the code of its value in one path, one unit a module', () => {
        setup();
        const size = required(component().matrix(), 'matrix').size;
        expect(svg().getAttribute('viewBox')).toBe(`0 0 ${size} ${size}`);
        expect(path().startsWith('M0 0h7v1h-7z')).toBe(true);
        expect(element().querySelectorAll('path')).toHaveLength(1);
    });

    it('draws again when the value or the level changes', () => {
        const host = setup();
        const first = path();
        host.value.set('https://durusu-ng.dev/components/share');
        render();
        const second = path();
        expect(second).not.toBe(first);
        host.errorCorrection.set('high');
        render();
        expect(path()).not.toBe(second);
    });

    it('takes its level from the config', () => {
        setup([provideQrCodeConfig({ errorCorrection: 'high' })]);
        const dense = required(component().matrix(), 'matrix').size;
        TestBed.resetTestingModule();
        setup();
        expect(dense).toBeGreaterThan(required(component().matrix(), 'matrix').size);
    });

    it('draws nothing for no value', () => {
        const host = setup();
        host.value.set('');
        render();
        expect(element().querySelector('svg')).toBeNull();
        expect(element().classList).toContain('duc-qr-code--empty');
        expect(component().toSvg()).toBe('');
    });

    it('draws nothing for a value too long for a code, and warns in development', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const host = setup();
        host.value.set('x'.repeat(3000));
        render();
        expect(element().querySelector('svg')).toBeNull();
        expect(warn).toHaveBeenCalledTimes(1);
        expect(String(warn.mock.calls[0]?.[0])).toContain('too long for a QR code');
    });

    it('puts a logo over the centre, hidden from assistive technology', () => {
        const host = setup();
        host.logo.set(true);
        render();
        const logo = required(element().querySelector('img'), 'logo');
        expect(logo.classList).toContain('duc-qr-code__logo');
        expect(logo.getAttribute('aria-hidden')).toBe('true');
    });

    it('gives the code as an SVG file, black on white with a quiet zone of four modules', () => {
        setup();
        const size = required(component().matrix(), 'matrix').size + 8;
        const file = component().toSvg();
        expect(file).toContain(`viewBox="0 0 ${size} ${size}"`);
        expect(file).toContain('xmlns="http://www.w3.org/2000/svg"');
        expect(file).toContain(`<path fill="#fff" d="M0 0h${size}v${size}H0z"/>`);
        expect(file).toContain('<path d="M4 4h7v1h-7z');
    });

    describe('styles', () => {
        const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
        const sassWarnings: string[] = [];
        let css = '';

        beforeAll(() => {
            css = compile(here('./qr-code.scss'), {
                loadPaths: [here('../../../node_modules'), here('..')],
                logger: { warn: message => sassWarnings.push(message) }
            }).css;
        });

        it('compiles without a warning, in the durusu layer', () => {
            expect(sassWarnings).toEqual([]);
            expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
        });

        it('stays black on white whatever the theme, and under forced colours', () => {
            expect(css).toContain('fill: var(--duc-qr-code-module-color, #000)');
            expect(css).toContain('background-color: var(--duc-qr-code-background-color, #fff)');
            expect(css).toMatch(/forced-colors: active[^}]*\{[^}]*\{\s*forced-color-adjust: none/);
        });
    });
});
