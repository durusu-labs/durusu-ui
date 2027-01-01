// @vitest-environment jsdom

import { Component, Provider, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { compile } from 'sass';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { required } from '@durusu/base/testing';
import { Color } from '@durusu/ui/common';
import { Cursor } from './cursor';
import { provideCursorConfig } from './cursor-config';
import { CursorModule } from './cursor-module';

afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
});

let fixture: ComponentFixture<unknown>;

function setup<T>(component: Type<T>, providers: Provider[] = []): T {
    TestBed.configureTestingModule({ providers });
    fixture = TestBed.createComponent(component);
    fixture.detectChanges();
    TestBed.tick();
    return fixture.componentInstance as T;
}

const render = () => {
    fixture.detectChanges();
    TestBed.tick();
};
const root = () => fixture.nativeElement as HTMLElement;
const one = (selector: string, from: ParentNode = root()) =>
    required(from.querySelector<HTMLElement>(selector), selector);
const host = () => one('durusu-cursor');
const classes = (element: Element) => [...element.classList].sort();

@Component({
    imports: [CursorModule],
    template: `
        <durusu-cursor [color]="color()" [x]="x()" [y]="y()">
            {{ title() }}
            @if (message()) {
                <span cursorMessage>{{ message() }}</span>
            }
        </durusu-cursor>
    `
})
class Host {
    readonly color = signal<Color | undefined>(undefined);
    readonly x = signal<number | string | null | undefined>(undefined);
    readonly y = signal<number | string | null | undefined>(undefined);
    readonly title = signal('Amina');
    readonly message = signal('');
}

@Component({
    imports: [CursorModule],
    template: `
        <durusu-cursor>
            <svg cursorPointer viewBox="0 0 16 16"><circle cx="8" cy="8" r="8" /></svg>
            Tomás
        </durusu-cursor>
    `
})
class CustomPointer {}

@Component({ imports: [Cursor], template: `<durusu-cursor />` })
class Bare {}

@Component({
    imports: [Cursor],
    template: `<durusu-cursor #cursor="durusuCursor" color="success" x="24" y="8"
        >Mei</durusu-cursor
    >`
})
class Attributes {}

describe('Cursor', () => {
    describe('parts', () => {
        it('draws an arrow that assistive technology skips, and the content as the title', () => {
            setup(Host);
            const arrow = one('.duc-cursor__arrow');
            expect(arrow.tagName.toLowerCase()).toBe('svg');
            expect(arrow.classList).toContain('duc-cursor__pointer');
            expect(arrow.getAttribute('aria-hidden')).toBe('true');
            expect(arrow.getAttribute('focusable')).toBe('false');
            expect(one('.duc-cursor__tag > .duc-cursor__title').textContent.trim()).toBe('Amina');
        });

        it('puts the message in the tag, under the title', () => {
            const component = setup(Host);
            expect(root().querySelector('.duc-cursor__message')).toBeNull();
            component.message.set('editing…');
            render();
            const message = one('.duc-cursor__tag > .duc-cursor__message');
            expect(message.textContent).toBe('editing…');
            expect(message.previousElementSibling?.classList).toContain('duc-cursor__title');
        });

        it('hides the title while it holds nothing but space', async () => {
            const component = setup(Host);
            expect(host().classList).not.toContain('duc-cursor--untitled');
            component.title.set('');
            render();
            await fixture.whenStable();
            await new Promise(resolve => setTimeout(resolve));
            render();
            expect(host().classList).toContain('duc-cursor--untitled');
            component.title.set('Amina');
            render();
            await new Promise(resolve => setTimeout(resolve));
            render();
            expect(host().classList).not.toContain('duc-cursor--untitled');
        });

        it('leaves the title empty when there is no content, so the tag can hide', () => {
            setup(Bare);
            expect(one('.duc-cursor__title').childNodes).toHaveLength(0);
            expect(root().querySelector('.duc-cursor__arrow')).not.toBeNull();
        });

        it('replaces the arrow with a custom pointer', () => {
            setup(CustomPointer);
            expect(root().querySelector('.duc-cursor__arrow')).toBeNull();
            const pointer = one('.duc-cursor__pointer');
            expect(pointer.querySelector('circle')).not.toBeNull();
            expect(pointer.getAttribute('aria-hidden')).toBe('true');
            expect(pointer.nextElementSibling?.classList).toContain('duc-cursor__tag');
            expect(one('.duc-cursor__title').textContent.trim()).toBe('Tomás');
        });
    });

    describe('color', () => {
        it('is primary, the base, by default', () => {
            setup(Host);
            expect(classes(host())).toEqual(['duc-cursor']);
        });

        it('takes a colour role, and falls back when it is cleared', () => {
            const component = setup(Host);
            component.color.set('danger');
            render();
            expect(classes(host())).toEqual(['duc-cursor', 'duc-cursor--danger']);
            component.color.set(undefined);
            render();
            expect(classes(host())).toEqual(['duc-cursor']);
        });

        it('takes its default from the config', () => {
            const component = setup(Host, [provideCursorConfig({ color: 'tertiary' })]);
            expect(classes(host())).toEqual(['duc-cursor', 'duc-cursor--tertiary']);
            component.color.set('primary');
            render();
            expect(classes(host())).toEqual(['duc-cursor']);
        });
    });

    describe('position', () => {
        it('stays in the flow with no point', () => {
            setup(Host);
            expect(host().classList).not.toContain('duc-cursor--placed');
            expect(host().style.translate).toBe('');
        });

        it('is placed at the point, in pixels, and follows it', () => {
            const component = setup(Host);
            component.x.set(120);
            component.y.set(48.5);
            render();
            expect(host().classList).toContain('duc-cursor--placed');
            expect(host().style.translate).toBe('120px 48.5px');
            component.x.set(-8);
            render();
            expect(host().style.translate).toBe('-8px 48.5px');
        });

        // The glide waits for a style read, or the browser would glide to the first point as well.
        it('glides only once it is at its first point', () => {
            const component = setup(Host);
            const glided: boolean[] = [];
            const read = getComputedStyle;
            vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
                if (element === host()) {
                    glided.push(host().classList.contains('duc-cursor--glides'));
                }
                return read(element, pseudo);
            });
            component.x.set(120);
            render();
            expect(glided[0]).toBe(false);
            expect(host().classList).toContain('duc-cursor--glides');
            component.x.set(null);
            render();
            expect(host().classList).not.toContain('duc-cursor--glides');
        });

        it('reads the missing coordinate as 0, and leaves the flow again when both are cleared', () => {
            const component = setup(Host);
            component.y.set(32);
            render();
            expect(host().style.translate).toBe('0px 32px');
            component.y.set(null);
            render();
            expect(host().classList).not.toContain('duc-cursor--placed');
            expect(host().style.translate).toBe('');
        });

        it('ignores a value that is not a number', () => {
            const component = setup(Host);
            component.x.set('left');
            render();
            expect(host().classList).not.toContain('duc-cursor--placed');
        });

        it('reads static attributes', () => {
            setup(Attributes);
            expect(classes(host())).toEqual([
                'duc-cursor',
                'duc-cursor--glides',
                'duc-cursor--placed',
                'duc-cursor--success'
            ]);
            expect(host().style.translate).toBe('24px 8px');
        });
    });

    describe('styles', () => {
        const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
        const sassWarnings: string[] = [];
        let css = '';

        beforeAll(() => {
            css = compile(here('./cursor.scss'), {
                loadPaths: [here('../../../node_modules'), here('..')],
                logger: { warn: message => sassWarnings.push(message) }
            }).css;
        });

        it('compiles without a warning, in the durusu layer', () => {
            expect(sassWarnings).toEqual([]);
            expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
        });

        it('never takes the pointer or a selection', () => {
            const base = required(/\.duc-cursor \{[^}]*\}/.exec(css), 'base rule')[0];
            expect(base).toContain('pointer-events: none');
            expect(base).toContain('user-select: none');
        });

        it('glides between points, and jumps under reduced motion', () => {
            expect(css).toMatch(/\.duc-cursor--glides \{[^}]*transition: translate /);
            expect(css).toMatch(/\.duc-cursor--glides[^{]*\{\s*transition: none/);
        });

        it('hides the tag of a cursor with no title and no message', () => {
            expect(css).toContain(
                '.duc-cursor--untitled .duc-cursor__tag:not(:has(> .duc-cursor__message))'
            );
        });

        it('has a modifier for every colour role but primary, the base', () => {
            for (const role of ['secondary', 'tertiary', 'success', 'warning', 'danger', 'info']) {
                expect(css).toContain(`.duc-cursor.duc-cursor--${role}`);
            }
            expect(css).not.toContain('.duc-cursor--primary');
        });
    });
});
