import { ChangeDetectionStrategy, Component, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { Collapsible } from './collapsible';
import { CollapsibleContent, CollapsibleIcon } from './collapsible-slots';
import { CollapsibleTrigger } from './collapsible-trigger';
import { CollapsibleHidden } from './collapsible-types';
import { CollapsibleModule } from './collapsible-module';

// Every value, keyed by its type, so new values must be added here.
const COLLAPSIBLE_HIDDEN_MODES = Object.keys({
    'until-found': 0,
    hidden: 0
} satisfies Record<CollapsibleHidden, 0>) as CollapsibleHidden[];

@Component({
    imports: [CollapsibleModule],
    template: `
        <button id="trigger" [collapsibleTriggerFor]="advanced">
            {{ advanced.expanded() ? 'Hide' : 'Show' }} advanced options
            <svg collapsibleIcon viewBox="0 0 24 24"><path d="m6 9 6 6 6-6" /></svg>
        </button>
        @if (second()) {
            <button id="second" type="button" [collapsibleTriggerFor]="advanced">Also</button>
        }
        <durusu-collapsible
            #advanced="durusuCollapsible"
            [(expanded)]="open"
            [disabled]="disabled()"
            [hiddenMode]="hiddenMode()"
            [id]="id()"
            (opened)="events.push('opened')"
            (closed)="events.push('closed')"
            (afterExpand)="events.push('after-expand')"
            (afterCollapse)="events.push('after-collapse')"
            (expandedChange)="events.push('change:' + $event)"
        >
            <label>Proxy <input id="field" /></label>
            <ng-template collapsibleContent>
                <label>Lazy <input id="lazy" /></label>
            </ng-template>
        </durusu-collapsible>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Basic {
    readonly open = signal(false);
    readonly disabled = signal(false);
    readonly second = signal(true);
    readonly hiddenMode = signal<CollapsibleHidden>('until-found');
    readonly id = signal<string | undefined>(undefined);
    readonly events: string[] = [];
}

@Component({
    imports: [CollapsibleModule],
    template: `
        <button id="trigger" type="button" [collapsibleTriggerFor]="details">
            Details <svg collapsibleIcon viewBox="0 0 24 24"></svg>
        </button>
        <durusu-collapsible #details expanded (opened)="events.push('opened')">
            <p id="text">Shown at first</p>
        </durusu-collapsible>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class OpenAtFirst {
    readonly events: string[] = [];
}

@Component({
    imports: [CollapsibleModule],
    template: `
        <button id="trigger" type="button" [collapsibleTriggerFor]="target() === 'a' ? a : b">
            Toggle
        </button>
        <durusu-collapsible #a id="a">A</durusu-collapsible>
        <durusu-collapsible #b id="b">B</durusu-collapsible>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Retargeted {
    readonly target = signal<'a' | 'b'>('a');
}

@Component({
    imports: [CollapsibleModule],
    template: `
        <form (submit)="$event.preventDefault(); submitted = submitted + 1">
            <button id="plain" [collapsibleTriggerFor]="one">Plain</button>
            <button id="submit" type="submit" [collapsibleTriggerFor]="one">Submit</button>
        </form>
        <durusu-collapsible #one>One</durusu-collapsible>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class InAForm {
    submitted = 0;
}

@Component({
    imports: [CollapsibleModule],
    template: `
        <button id="outer" type="button" [collapsibleTriggerFor]="outer">Outer</button>
        <durusu-collapsible #outer>
            <button id="inner" type="button" [collapsibleTriggerFor]="inner">
                Inner <svg collapsibleIcon viewBox="0 0 24 24"></svg>
            </button>
            <durusu-collapsible #inner><p>Deep</p></durusu-collapsible>
        </durusu-collapsible>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Nested {}

@Component({
    imports: [CollapsibleModule],
    template: `
        <div id="div" [collapsibleTriggerFor]="c">Not a button</div>
        <span collapsibleIcon>⌄</span>
        <durusu-collapsible #c>C</durusu-collapsible>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Misused {}

let fixture: ComponentFixture<unknown>;
let warn: ReturnType<typeof vi.spyOn>;

function setup<T>(component: Type<T>): T {
    fixture = TestBed.createComponent(component);
    render();
    return fixture.componentInstance as T;
}

function render(): void {
    fixture.detectChanges();
    TestBed.tick();
}

const root = () => fixture.nativeElement as HTMLElement;
const query = <E extends Element = HTMLElement>(selector: string, from: ParentNode = root()): E => {
    const found = from.querySelector<E>(selector);
    if (!found) throw new Error(`Expected ${selector}, found none.`);
    return found;
};
const exists = (selector: string) => root().querySelector(selector) !== null;
const click = (element: HTMLElement) => {
    element.click();
    render();
};

beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('a collapsible', () => {
    it('is closed at first: inert, hidden until found, its lazy content not made', () => {
        setup(Basic);
        const panel = query('durusu-collapsible');
        expect(panel.hasAttribute('inert')).toBe(true);
        expect(panel.getAttribute('data-state')).toBe('closed');
        expect(panel.classList).not.toContain('duc-collapsible--expanded');
        expect(query('.duc-collapsible__body').getAttribute('hidden')).toBe('until-found');
        expect(exists('#field')).toBe(true);
        expect(exists('#lazy')).toBe(false);
        expect(warn).not.toHaveBeenCalled();
    });

    it('is opened by its trigger, which says so, which one it controls, and its new label', () => {
        const host = setup(Basic);
        const trigger = query('#trigger');
        const panel = query('durusu-collapsible');
        expect(trigger.getAttribute('aria-expanded')).toBe('false');
        expect(trigger.getAttribute('aria-controls')).toBe(panel.id);
        expect(trigger.getAttribute('data-state')).toBe('closed');
        expect(trigger.textContent).toContain('Show advanced options');
        expect(panel.id).toMatch(/^duc-collapsible-/);

        click(trigger);
        expect(host.open()).toBe(true);
        expect(trigger.getAttribute('aria-expanded')).toBe('true');
        expect(trigger.getAttribute('data-state')).toBe('open');
        expect(trigger.textContent).toContain('Hide advanced options');
        expect(query('#second').getAttribute('aria-expanded')).toBe('true');
        expect(panel.getAttribute('data-state')).toBe('open');
        expect(panel.classList).toContain('duc-collapsible--expanded');
        expect(panel.hasAttribute('inert')).toBe(false);
        expect(query('.duc-collapsible__body').hasAttribute('hidden')).toBe(false);
        expect(exists('#lazy')).toBe(true);
        expect(host.events).toEqual(['change:true', 'opened', 'after-expand']);
    });

    it('closes by its trigger, inert at once and hidden once done', () => {
        const host = setup(Basic);
        click(query('#trigger'));
        host.events.length = 0;
        click(query('#trigger'));
        expect(host.open()).toBe(false);
        expect(host.events).toEqual(['change:false', 'closed', 'after-collapse']);
        expect(query('durusu-collapsible').hasAttribute('inert')).toBe(true);
        expect(query('.duc-collapsible__body').getAttribute('hidden')).toBe('until-found');
    });

    it('follows its binding both ways, and keeps its lazy content once made', () => {
        const host = setup(Basic);
        host.open.set(true);
        render();
        expect(query('#trigger').getAttribute('aria-expanded')).toBe('true');
        (query('#lazy') as HTMLInputElement).value = 'typed';
        click(query('#trigger'));
        expect(host.open()).toBe(false);
        expect((query('#lazy') as HTMLInputElement).value).toBe('typed');
        // A value set by its binding isn't a change it makes, so it isn't emitted.
        expect(host.events).toEqual([
            'opened',
            'after-expand',
            'change:false',
            'closed',
            'after-collapse'
        ]);
    });

    it('is opened and closed by code, and reads back', () => {
        setup(Basic);
        const collapsible = fixture.debugElement.children
            .find(each => each.name === 'durusu-collapsible')
            ?.injector.get(Collapsible);
        if (!collapsible) throw new Error('Expected the collapsible.');
        collapsible.open();
        render();
        expect(collapsible.expanded()).toBe(true);
        expect(collapsible.state()).toBe('open');
        collapsible.toggle();
        render();
        expect(collapsible.expanded()).toBe(false);
        collapsible.toggle();
        collapsible.close();
        render();
        expect(collapsible.state()).toBe('closed');
    });

    it('gives focus back to the trigger last pressed as it closes over it', () => {
        setup(Basic);
        click(query('#second'));
        query('#field').focus();
        click(query('#second'));
        expect(document.activeElement).toBe(query('#second'));

        click(query('#trigger'));
        query('#lazy').focus();
        click(query('#trigger'));
        expect(document.activeElement).toBe(query('#trigger'));
    });

    it('gives focus to its first trigger when closed by its binding with focus in it', () => {
        const host = setup(Basic);
        host.open.set(true);
        render();
        query('#field').focus();
        host.open.set(false);
        render();
        expect(document.activeElement).toBe(query('#trigger'));
    });

    it('forgets a trigger that is gone', () => {
        const host = setup(Basic);
        click(query('#second'));
        host.second.set(false);
        render();
        query('#field').focus();
        click(query('#trigger'));
        expect(document.activeElement).toBe(query('#trigger'));
    });

    it('is not opened by its triggers when disabled, which say so; its binding still opens it', () => {
        const host = setup(Basic);
        host.disabled.set(true);
        render();
        expect(query('#trigger').getAttribute('aria-disabled')).toBe('true');
        click(query('#trigger'));
        expect(host.open()).toBe(false);
        host.open.set(true);
        render();
        expect(query('durusu-collapsible').getAttribute('data-state')).toBe('open');
        host.disabled.set(false);
        render();
        expect(query('#trigger').hasAttribute('aria-disabled')).toBe(false);
    });

    it('opens as find in page reaches its text', () => {
        const host = setup(Basic);
        query('.duc-collapsible__body').dispatchEvent(new Event('beforematch'));
        render();
        expect(host.open()).toBe(true);
        expect(host.events[0]).toBe('change:true');
    });

    it('is out of find in page’s reach with hiddenMode="hidden"', () => {
        const host = setup(Basic);
        host.hiddenMode.set('hidden');
        render();
        expect(query('.duc-collapsible__body').getAttribute('hidden')).toBe('hidden');
        expect(COLLAPSIBLE_HIDDEN_MODES).toEqual(['until-found', 'hidden']);
    });

    it('takes an id of yours, which its triggers name', () => {
        const host = setup(Basic);
        host.id.set('shipping-options');
        render();
        expect(query('durusu-collapsible').id).toBe('shipping-options');
        expect(query('#trigger').getAttribute('aria-controls')).toBe('shipping-options');
        host.id.set(undefined);
        render();
        expect(query('durusu-collapsible').id).toMatch(/^duc-collapsible-/);
    });

    it('hides a trigger’s icon from assistive technology', () => {
        setup(Basic);
        const icon = query('[collapsibleIcon]');
        expect(icon.getAttribute('aria-hidden')).toBe('true');
        expect(icon.classList).toContain('duc-collapsible-trigger__icon');
    });
});

describe('lazy content in a nested collapsible', () => {
    @Component({
        imports: [CollapsibleModule],
        template: `
            <durusu-collapsible expanded>
                <span class="outer">outer</span>
                <durusu-collapsible>
                    <ng-template collapsibleContent><span class="inner">inner</span></ng-template>
                </durusu-collapsible>
            </durusu-collapsible>
        `
    })
    class NestedLazy {}

    it('is the nested collapsible’s own, not the one around it', () => {
        setup(NestedLazy);
        expect(root().querySelectorAll('.outer').length).toBe(1);
        expect(root().querySelector('.inner')).toBeNull();
    });
});

describe('a collapsible open at first', () => {
    it('is drawn open, with nothing moving and no event, then moves as it changes', () => {
        const host = setup(OpenAtFirst);
        const panel = query('durusu-collapsible');
        expect(panel.getAttribute('data-state')).toBe('open');
        expect(panel.hasAttribute('inert')).toBe(false);
        expect(query('#trigger').getAttribute('aria-expanded')).toBe('true');
        expect(host.events).toEqual([]);
        // Laid out: from now on it animates.
        expect(panel.classList).not.toContain('duc-collapsible--static');
        expect(query('#trigger').classList).not.toContain('duc-collapsible-trigger--static');
    });
});

describe('a collapsible trigger', () => {
    it('is a plain button, so that it does not submit its form, and keeps a type of yours', () => {
        const host = setup(InAForm);
        expect(query('#plain').getAttribute('type')).toBe('button');
        expect(query('#submit').getAttribute('type')).toBe('submit');
        click(query('#plain'));
        expect(host.submitted).toBe(0);
    });

    it('moves to another collapsible when bound to one', () => {
        const host = setup(Retargeted);
        expect(query('#trigger').getAttribute('aria-controls')).toBe('a');
        host.target.set('b');
        render();
        expect(query('#trigger').getAttribute('aria-controls')).toBe('b');
        click(query('#trigger'));
        expect(query('#b').getAttribute('data-state')).toBe('open');
        expect(query('#a').getAttribute('data-state')).toBe('closed');
        query('#b').setAttribute('tabindex', '-1');
        query('#b').focus();
        click(query('#trigger'));
        expect(document.activeElement).toBe(query('#trigger'));
    });

    it('opens its own collapsible only, nested in another', () => {
        setup(Nested);
        click(query('#outer'));
        click(query('#inner'));
        const inner = query('#inner').nextElementSibling as HTMLElement;
        expect(inner.getAttribute('data-state')).toBe('open');
        click(query('#outer'));
        expect(query('#inner').closest('durusu-collapsible')?.getAttribute('data-state')).toBe(
            'closed'
        );
        expect(inner.getAttribute('data-state')).toBe('open');
        expect(warn).not.toHaveBeenCalled();
    });

    it('warns in development when it is not on a button, or an icon is outside one', () => {
        setup(Misused);
        const messages = warn.mock.calls.map((call: unknown[]) => String(call[0]));
        expect(messages.some((message: string) => message.includes('is not on a <button>'))).toBe(
            true
        );
        expect(
            messages.some((message: string) =>
                message.includes('is not inside a [collapsibleTriggerFor]')
            )
        ).toBe(true);
        // It still works.
        click(query('#div'));
        expect(query('durusu-collapsible').getAttribute('data-state')).toBe('open');
    });

    it('comes in one module, each part standalone too', () => {
        expect(CollapsibleModule).toBeDefined();
        for (const part of [Collapsible, CollapsibleTrigger, CollapsibleContent, CollapsibleIcon]) {
            expect(part).toBeDefined();
        }
    });
});

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the collapsible stylesheet', () => {
    let css = '';
    const warnings: string[] = [];

    beforeAll(() => {
        css = compile(here('./collapsible.scss'), {
            ...options,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('reads only tokens it defines, by the design’s names and values', () => {
        expect(css).not.toMatch(/var\(--duc-collapsible-[a-z0-9-]+\)/);
        for (const reference of [
            'var(--duc-collapsible-expand-duration, var(--durusu-sys-duration-250))',
            'var(--duc-collapsible-collapse-duration, var(--durusu-sys-duration-200))',
            'var(--duc-collapsible-easing, var(--durusu-sys-easing-move))',
            'var(--duc-collapsible-content-fade-duration, var(--durusu-sys-duration-150))'
        ]) {
            expect(css, reference).toContain(reference);
        }
    });

    it('opens by its grid row at the expand duration, and closes at the collapse duration', () => {
        expect(css).toMatch(
            /\.duc-collapsible \{[^}]*grid-template-rows: 0fr;[^}]*transition: grid-template-rows var\(--duc-collapsible-collapse-duration/
        );
        expect(css).toMatch(
            /\.duc-collapsible\.duc-collapsible--expanded \{\s*grid-template-rows: 1fr;\s*transition-duration: var\(--duc-collapsible-expand-duration/
        );
        expect(css).toMatch(/\.duc-collapsible\.duc-collapsible--static \{\s*transition: none/);
    });

    it('fades its content in while it opens, and not at first', () => {
        expect(css).toMatch(/\.duc-collapsible__body \{[^}]*opacity: 0;[^}]*transition: opacity/);
        expect(css).toMatch(
            /\.duc-collapsible--expanded > \.duc-collapsible__body \{\s*opacity: 1/
        );
        expect(css).toMatch(
            /\.duc-collapsible--static > \.duc-collapsible__body \{\s*transition: none/
        );
    });

    it('turns a trigger’s icon while open, and not at first', () => {
        expect(css).toMatch(
            /\.duc-collapsible-trigger\[data-state=open\] \.duc-collapsible-trigger__icon \{\s*rotate: 180deg/
        );
        expect(css).toMatch(
            /\.duc-collapsible-trigger--static \.duc-collapsible-trigger__icon \{\s*transition: none/
        );
    });

    it('draws nothing of its own', () => {
        for (const look of ['color:', 'background', 'border', 'padding', 'margin']) {
            expect(css, look).not.toContain(look);
        }
    });
});

describe('collapsible overrides', () => {
    const themed = (body: string) => compileString(`@use 'index' as durusu;\n${body}`, options).css;

    it('writes a known token as its hook', () => {
        expect(
            themed(
                '.sidebar { @include durusu.collapsible-overrides((expand-duration: durusu.token(duration-150))); }'
            )
        ).toContain('--duc-collapsible-expand-duration:');
    });

    it('fails the build on an old or unknown token', () => {
        for (const name of ['transition-duration', 'transition-easing', 'color']) {
            expect(
                () => themed(`.x { @include durusu.collapsible-overrides((${name}: 1s)); }`),
                name
            ).toThrow();
        }
    });
});

@Component({
    imports: [CollapsibleModule],
    template: `
        <button id="trigger" [collapsibleTriggerFor]="filters">Filters</button>
        <durusu-collapsible #filters>
            <button id="second" [collapsibleTriggerFor]="filters">Done</button>
        </durusu-collapsible>
    `
})
class DoneInside {}

describe('a trigger inside its collapsible', () => {
    it('hands focus to a trigger outside, as its own region goes inert', () => {
        setup(DoneInside);
        query('#trigger').click();
        render();
        query('#second').focus();
        query('#second').click();
        render();
        expect(document.activeElement).toBe(query('#trigger'));
    });
});

it('cancels the presses a held Enter repeats on a trigger', () => {
    setup(DoneInside);
    const press = (repeat: boolean) => {
        const event = new KeyboardEvent('keydown', { key: 'Enter', repeat, cancelable: true });
        query('#trigger').dispatchEvent(event);
        return event.defaultPrevented;
    };
    expect([press(false), press(true)]).toEqual([false, true]);
});
