import { ChangeDetectionStrategy, Component, Provider, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { Accordion } from './accordion';
import { provideAccordionConfig } from './accordion-config';
import { AccordionItem } from './accordion-item';
import { AccordionModule } from './accordion-module';
import { AccordionTogglePosition } from './accordion-types';

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

let fixture: ComponentFixture<unknown>;

function setup<T>(component: Type<T>, providers: Provider[] = []): T {
    TestBed.configureTestingModule({ providers });
    fixture = TestBed.createComponent(component);
    fixture.autoDetectChanges();
    fixture.detectChanges();
    return fixture.componentInstance as T;
}

const render = () => fixture.detectChanges();
const root = () => fixture.nativeElement as HTMLElement;
const one = <E extends Element = HTMLElement>(selector: string, from: ParentNode = root()) => {
    const found = from.querySelector<E>(selector);
    if (!found) throw new Error(`Expected ${selector}, found none.`);
    return found as unknown as E;
};
const all = (selector: string) => Array.from(root().querySelectorAll<HTMLElement>(selector));
const item = (label: string) => {
    const found = all('durusu-accordion-item').find(
        each => one('.duc-accordion-item__title', each).textContent?.trim() === label
    );
    if (!found) throw new Error(`Expected an item "${label}".`);
    return found;
};
const header = (label: string) =>
    one<HTMLButtonElement>('.duc-accordion-item__header', item(label));
const body = (label: string) => one('.duc-accordion-item__region', item(label));
const open = () =>
    all('durusu-accordion-item')
        .filter(each => each.classList.contains('duc-accordion-item--expanded'))
        .map(each => one('.duc-accordion-item__title', each).textContent?.trim());

function click(element: HTMLElement) {
    element.click();
    render();
}

function key(name: string, target: Element | null = document.activeElement) {
    if (!target) throw new Error('Nothing is focused.');
    target.dispatchEvent(
        new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })
    );
    render();
}

@Component({
    imports: [AccordionModule],
    template: `
        <durusu-accordion [multiple]="multiple()" [collapsible]="collapsible()" [(value)]="value">
            <durusu-accordion-item label="Profile" value="profile">P</durusu-accordion-item>
            <durusu-accordion-item label="Security" value="security">S</durusu-accordion-item>
            <durusu-accordion-item label="Billing">B</durusu-accordion-item>
        </durusu-accordion>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Valued {
    readonly multiple = signal(false);
    readonly collapsible = signal(true);
    readonly value = signal<unknown>('security');
}

@Component({
    imports: [AccordionModule],
    template: `
        <durusu-accordion
            #accordion="durusuAccordion"
            [multiple]="multiple()"
            [togglePosition]="toggle()"
            [headingLevel]="level()"
            [showToggle]="showToggle()"
            [disabled]="allDisabled()"
        >
            <durusu-accordion-item
                label="Shipping"
                description="3–5 working days"
                [(expanded)]="shipping"
                (opened)="log.push('opened Shipping')"
                (closed)="log.push('closed Shipping')"
                (afterExpand)="log.push('afterExpand Shipping')"
                (afterCollapse)="log.push('afterCollapse Shipping')"
            >
                <p>We ship from Nairobi on weekdays.</p>
                <button type="button" class="inside">Track a parcel</button>
            </durusu-accordion-item>
            <durusu-accordion-item label="Returns" [disabled]="returnsDisabled()">
                Thirty days, unworn.
            </durusu-accordion-item>
            <durusu-accordion-item label="Warranty">
                Two years.
                <durusu-accordion-actions
                    ><button type="button">Claim</button></durusu-accordion-actions
                >
            </durusu-accordion-item>
        </durusu-accordion>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Faq {
    readonly multiple = signal<boolean | undefined>(undefined);
    readonly toggle = signal<AccordionTogglePosition | undefined>(undefined);
    readonly level = signal<number | undefined>(undefined);
    readonly showToggle = signal<boolean | undefined>(undefined);
    readonly allDisabled = signal(false);
    readonly returnsDisabled = signal(false);
    readonly shipping = signal(false);
    readonly log: string[] = [];
}

describe('an accordion item', () => {
    it('is a button in a heading, controlling a region labelled by it', () => {
        setup(Faq);
        const button = header('Shipping');
        const heading = button.parentElement as HTMLElement;
        expect(heading.getAttribute('role')).toBe('heading');
        expect(heading.getAttribute('aria-level')).toBe('3');
        expect(button.type).toBe('button');
        expect(button.getAttribute('aria-expanded')).toBe('false');
        const region = body('Shipping');
        expect(button.getAttribute('aria-controls')).toBe(region.id);
        expect(region.getAttribute('role')).toBe('region');
        expect(region.getAttribute('aria-labelledby')).toBe(button.id);
    });

    it('reads its title and description in its header', () => {
        setup(Faq);
        expect(header('Shipping').textContent).toContain('Shipping');
        expect(one('.duc-accordion-item__description', item('Shipping')).textContent?.trim()).toBe(
            '3–5 working days'
        );
    });

    it('keeps a closed body inert, then hidden until found', () => {
        setup(Faq);
        expect(body('Shipping').hasAttribute('inert')).toBe(true);
        expect(one('.duc-accordion-item__body', item('Shipping')).getAttribute('hidden')).toBe(
            'until-found'
        );
    });

    it('opens on a click, two-way, and shows its body', () => {
        const host = setup(Faq);
        click(header('Shipping'));
        expect(host.shipping()).toBe(true);
        expect(header('Shipping').getAttribute('aria-expanded')).toBe('true');
        expect(body('Shipping').hasAttribute('inert')).toBe(false);
        expect(one('.duc-accordion-item__body', item('Shipping')).hasAttribute('hidden')).toBe(
            false
        );
    });

    it('opens from a binding', () => {
        const host = setup(Faq);
        host.shipping.set(true);
        render();
        expect(open()).toEqual(['Shipping']);
    });

    it('opens when find in page reaches its text', () => {
        setup(Faq);
        one('.duc-accordion-item__body', item('Warranty')).dispatchEvent(new Event('beforematch'));
        render();
        expect(open()).toEqual(['Warranty']);
    });

    it('puts its actions under its content, apart', () => {
        setup(Faq);
        const actions = one('durusu-accordion-actions', item('Warranty'));
        expect(actions.classList).toContain('duc-accordion-item__actions');
        expect(actions.parentElement?.classList).toContain('duc-accordion-item__body');
        expect(actions.previousElementSibling?.classList).toContain('duc-accordion-item__content');
    });

    it('tells of each change at once, and of its end once drawn', () => {
        const host = setup(Faq);
        click(header('Shipping'));
        click(header('Shipping'));
        // jsdom has no transitions, so each settles at once.
        expect(host.log).toEqual([
            'opened Shipping',
            'afterExpand Shipping',
            'closed Shipping',
            'afterCollapse Shipping'
        ]);
    });

    it('starts open without telling of a change', () => {
        @Component({
            imports: [AccordionModule],
            template: `<durusu-accordion-item label="Open" expanded (opened)="opened = true"
                >x</durusu-accordion-item
            >`
        })
        class Starts {
            opened = false;
        }
        const host = setup(Starts);
        expect(open()).toEqual(['Open']);
        expect(host.opened).toBe(false);
        expect(one('.duc-accordion-item__body').hasAttribute('hidden')).toBe(false);
    });

    it('waits for the body to finish moving: its transition’s end, or a timer', () => {
        vi.useFakeTimers();
        const host = setup(Faq);
        // The body takes a quarter second.
        const real = window.getComputedStyle.bind(window);
        vi.spyOn(window, 'getComputedStyle').mockImplementation(element => {
            const style = real(element);
            if (!(element as Element).classList?.contains('duc-accordion-item__region'))
                return style;
            return {
                ...style,
                transitionDuration: '0.25s',
                transitionDelay: '0s'
            } as CSSStyleDeclaration;
        });
        click(header('Shipping'));
        expect(host.log).toEqual(['opened Shipping']);
        // Transitions of other properties or descendants don't count.
        body('Shipping').dispatchEvent(
            Object.assign(new Event('transitionend'), { propertyName: 'opacity' })
        );
        expect(host.log).toEqual(['opened Shipping']);
        body('Shipping').dispatchEvent(
            Object.assign(new Event('transitionend'), { propertyName: 'grid-template-rows' })
        );
        expect(host.log).toEqual(['opened Shipping', 'afterExpand Shipping']);
        // The fallback timer firing afterwards does nothing.
        vi.advanceTimersByTime(1000);
        expect(host.log).toHaveLength(2);

        // Without a transitionend, the fallback timer settles it.
        click(header('Shipping'));
        const inner = one('.duc-accordion-item__body', item('Shipping'));
        expect(inner.hasAttribute('hidden')).toBe(false);
        vi.advanceTimersByTime(349);
        render();
        expect(inner.hasAttribute('hidden')).toBe(false);
        // A quarter second, plus the 100ms grace for a missing transitionend.
        vi.advanceTimersByTime(1);
        render();
        expect(inner.hasAttribute('hidden')).toBe(true);
        expect(host.log.slice(-1)[0]).toBe('afterCollapse Shipping');
    });

    it('returns focus from its body to its header as it closes', () => {
        const host = setup(Faq);
        click(header('Shipping'));
        const inside = one<HTMLButtonElement>('.inside');
        inside.focus();
        expect(document.activeElement).toBe(inside);
        host.shipping.set(false);
        render();
        expect(document.activeElement).toBe(header('Shipping'));
    });

    it('works alone, as a disclosure, its body a region', () => {
        @Component({
            imports: [AccordionModule],
            template: `<durusu-accordion-item label="Advanced options">x</durusu-accordion-item>`
        })
        class Alone {}
        setup(Alone);
        click(header('Advanced options'));
        expect(open()).toEqual(['Advanced options']);
        expect(body('Advanced options').getAttribute('role')).toBe('region');
        // Standalone items use the accordion class so the overrides mixin reaches them.
        expect(item('Advanced options').classList).toContain('duc-accordion');
    });

    it('is no accordion of its own inside one', () => {
        setup(Faq);
        expect(item('Shipping').classList).not.toContain('duc-accordion');
    });
});

describe('a disabled item', () => {
    it('stays focusable, aria-disabled, and does not open', () => {
        const host = setup(Faq);
        host.returnsDisabled.set(true);
        render();
        const button = header('Returns');
        expect(button.disabled).toBe(false);
        expect(button.getAttribute('aria-disabled')).toBe('true');
        expect(item('Returns').classList).toContain('duc-accordion-item--disabled');
        click(button);
        expect(open()).toEqual([]);
    });

    it('can be closed by code, not by the user', () => {
        @Component({
            imports: [AccordionModule],
            template: `<durusu-accordion-item
                #it="durusuAccordionItem"
                label="Locked"
                expanded
                disabled
                >x</durusu-accordion-item
            >`
        })
        class Locked {}
        setup(Locked);
        click(header('Locked'));
        expect(open()).toEqual(['Locked']);
    });

    it('comes from the accordion, for every item', () => {
        const host = setup(Faq);
        host.allDisabled.set(true);
        render();
        for (const label of ['Shipping', 'Returns', 'Warranty']) {
            expect(header(label).getAttribute('aria-disabled')).toBe('true');
        }
        click(header('Warranty'));
        expect(open()).toEqual([]);
    });
});

describe('an accordion', () => {
    it('keeps one open: opening another closes the first', () => {
        const host = setup(Faq);
        click(header('Shipping'));
        click(header('Warranty'));
        expect(open()).toEqual(['Warranty']);
        expect(host.shipping()).toBe(false);
    });

    it('closes a disabled item as another opens: one at a time, whatever the lock', () => {
        @Component({
            imports: [AccordionModule],
            template: `<durusu-accordion>
                <durusu-accordion-item label="A" expanded disabled>a</durusu-accordion-item>
                <durusu-accordion-item label="B">b</durusu-accordion-item>
            </durusu-accordion>`
        })
        class Locked {}
        setup(Locked);
        click(header('B'));
        expect(open()).toEqual(['B']);
    });

    it('keeps several open with multiple', () => {
        const host = setup(Faq);
        host.multiple.set(true);
        render();
        click(header('Shipping'));
        click(header('Warranty'));
        expect(open()).toEqual(['Shipping', 'Warranty']);
    });

    it('opens every item that can be with openAll, in a multiple accordion only', () => {
        const host = setup(Faq);
        const accordion = fixture.debugElement.children[0]?.componentInstance as Accordion;
        host.returnsDisabled.set(true);
        render();
        accordion.openAll();
        render();
        expect(open()).toEqual([]);
        host.multiple.set(true);
        render();
        accordion.openAll();
        render();
        expect(open()).toEqual(['Shipping', 'Warranty']);
        expect(accordion.expandedItems()).toHaveLength(2);
        accordion.closeAll();
        render();
        expect(open()).toEqual([]);
    });

    it('settles several items open at first to one, unless multiple', () => {
        @Component({
            imports: [AccordionModule],
            template: `<durusu-accordion>
                <durusu-accordion-item label="A" expanded>a</durusu-accordion-item>
                <durusu-accordion-item label="B" expanded>b</durusu-accordion-item>
            </durusu-accordion>`
        })
        class Both {}
        setup(Both);
        // The first stays open and collapses the later ones before they settle.
        expect(open()).toEqual(['A']);
    });

    it('moves between headers by the arrows, wrapping, and by Home and End', () => {
        setup(Faq);
        header('Shipping').focus();
        key('ArrowDown');
        expect(document.activeElement).toBe(header('Returns'));
        key('ArrowDown');
        key('ArrowDown');
        expect(document.activeElement).toBe(header('Shipping'));
        key('ArrowUp');
        expect(document.activeElement).toBe(header('Warranty'));
        key('Home');
        expect(document.activeElement).toBe(header('Shipping'));
        key('End');
        expect(document.activeElement).toBe(header('Warranty'));
    });

    it('reaches a disabled header with the arrows, so it can be found', () => {
        const host = setup(Faq);
        host.returnsDisabled.set(true);
        render();
        header('Shipping').focus();
        key('ArrowDown');
        expect(document.activeElement).toBe(header('Returns'));
    });

    it('leaves the arrows alone in a body', () => {
        const host = setup(Faq);
        host.shipping.set(true);
        render();
        const inside = one<HTMLButtonElement>('.inside');
        inside.focus();
        const event = new KeyboardEvent('keydown', {
            key: 'ArrowDown',
            bubbles: true,
            cancelable: true
        });
        inside.dispatchEvent(event);
        expect(event.defaultPrevented).toBe(false);
        expect(document.activeElement).toBe(inside);
    });

    it('sets the heading level, the toggle’s side and whether it shows', () => {
        const host = setup(Faq);
        host.level.set(2);
        host.toggle.set('before');
        render();
        expect(header('Shipping').parentElement?.getAttribute('aria-level')).toBe('2');
        expect(item('Shipping').classList).toContain('duc-accordion-item--toggle-before');
        expect(one('.duc-accordion-item__toggle', item('Shipping'))).toBeTruthy();
        host.showToggle.set(false);
        render();
        expect(item('Shipping').querySelector('.duc-accordion-item__toggle')).toBeNull();
    });

    it('keeps a heading level within 1 to 6, with a warning', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const host = setup(Faq);
        host.level.set(9);
        render();
        expect(warn).toHaveBeenCalledWith(
            expect.stringContaining('[durusu-accordion] headingLevel 9')
        );
        expect(header('Shipping').parentElement?.getAttribute('aria-level')).toBe('6');
    });

    it('marks itself multiple on its host, and has no appearance', () => {
        const host = setup(Faq);
        const accordion = one('durusu-accordion');
        expect(accordion.className).toBe('duc-accordion');
        host.multiple.set(true);
        render();
        expect(accordion.classList).toContain('duc-accordion--multiple');
    });

    it('takes its defaults from the config', () => {
        setup(Faq, [
            provideAccordionConfig({
                multiple: true,
                headingLevel: 4,
                showToggle: false
            })
        ]);
        click(header('Shipping'));
        click(header('Warranty'));
        expect(open()).toEqual(['Shipping', 'Warranty']);
        expect(header('Shipping').parentElement?.getAttribute('aria-level')).toBe('4');
        expect(root().querySelector('.duc-accordion-item__toggle')).toBeNull();
    });

    it('drops the region role when its items are many, so landmarks stay few', () => {
        @Component({
            imports: [AccordionModule],
            template: `<durusu-accordion>
                @for (n of items(); track n) {
                    <durusu-accordion-item [label]="'Item ' + n">{{ n }}</durusu-accordion-item>
                }
            </durusu-accordion>`
        })
        class Many {
            readonly items = signal([1, 2, 3, 4, 5, 6]);
        }
        const host = setup(Many);
        expect(body('Item 1').getAttribute('role')).toBe('region');
        host.items.set([1, 2, 3, 4, 5, 6, 7]);
        render();
        expect(body('Item 1').hasAttribute('role')).toBe(false);
        // Still labelled by its header.
        expect(body('Item 1').getAttribute('aria-labelledby')).toBe(header('Item 1').id);
    });
});

describe('nesting', () => {
    @Component({
        imports: [AccordionModule],
        template: `<durusu-accordion>
            <durusu-accordion-item label="Outer A" expanded>
                <durusu-accordion multiple>
                    <durusu-accordion-item label="Inner 1">1</durusu-accordion-item>
                    <durusu-accordion-item label="Inner 2">2</durusu-accordion-item>
                </durusu-accordion>
                <durusu-accordion-item label="Loose">l</durusu-accordion-item>
            </durusu-accordion-item>
            <durusu-accordion-item label="Outer B">b</durusu-accordion-item>
        </durusu-accordion>`
    })
    class Nested {}

    it('keeps each accordion’s items its own', () => {
        setup(Nested);
        const [outer, inner] = fixture.debugElement
            .queryAll(node => node.componentInstance instanceof Accordion)
            .map(node => node.componentInstance as Accordion);
        expect(outer?.items().map(each => each.label())).toEqual(['Outer A', 'Outer B']);
        expect(inner?.items().map(each => each.label())).toEqual(['Inner 1', 'Inner 2']);
    });

    it('lets an inner one keep several open, and an outer one close its own alone', () => {
        setup(Nested);
        click(header('Inner 1'));
        click(header('Inner 2'));
        expect(open()).toEqual(['Outer A', 'Inner 1', 'Inner 2']);
        // An item in a body, outside any nested accordion, joins none.
        click(header('Loose'));
        expect(open()).toContain('Outer A');
    });

    it('moves the arrows among its own headers only', () => {
        setup(Nested);
        header('Inner 1').focus();
        key('ArrowDown');
        expect(document.activeElement).toBe(header('Inner 2'));
        key('ArrowDown');
        expect(document.activeElement).toBe(header('Inner 1'));
    });
});

describe('lazy content', () => {
    @Component({
        imports: [AccordionModule],
        template: `<durusu-accordion multiple>
            <durusu-accordion-item label="Orders">
                <ng-template accordionContent><span class="made">made</span></ng-template>
            </durusu-accordion-item>
        </durusu-accordion>`
    })
    class Lazy {}

    it('is made on first opening, and kept once closed', () => {
        setup(Lazy);
        expect(root().querySelector('.made')).toBeNull();
        click(header('Orders'));
        expect(root().querySelector('.made')).not.toBeNull();
        click(header('Orders'));
        expect(open()).toEqual([]);
        expect(root().querySelector('.made')).not.toBeNull();
    });

    @Component({
        imports: [AccordionModule],
        template: `<durusu-accordion>
            <durusu-accordion-item label="Outer" expanded>
                <span class="outer">outer</span>
                <durusu-accordion>
                    <durusu-accordion-item label="Inner">
                        <ng-template accordionContent><span class="inner">inner</span></ng-template>
                    </durusu-accordion-item>
                </durusu-accordion>
            </durusu-accordion-item>
        </durusu-accordion>`
    })
    class NestedLazy {}

    it('is a nested item’s own, not the item around it', () => {
        setup(NestedLazy);
        expect(all('.outer').length).toBe(1);
        expect(all('.inner')).toEqual([]);
        click(header('Inner'));
        expect(all('.inner').length).toBe(1);
    });
});

describe('a custom toggle', () => {
    @Component({
        imports: [AccordionModule],
        template: `<durusu-accordion [togglePosition]="position()">
            <ng-template accordionToggle let-open let-disabled="disabled">
                <span class="sign" [class.off]="disabled">{{ open ? 'minus' : 'plus' }}</span>
            </ng-template>
            <durusu-accordion-item label="A">a</durusu-accordion-item>
            <durusu-accordion-item label="B" [disabled]="true">b</durusu-accordion-item>
            <durusu-accordion-item label="C">
                <ng-template accordionToggle let-expanded="expanded">
                    <span class="own">{{ expanded ? 'open' : 'shut' }}</span>
                </ng-template>
                <durusu-accordion>
                    <durusu-accordion-item label="Inner">i</durusu-accordion-item>
                </durusu-accordion>
            </durusu-accordion-item>
            <durusu-accordion-item label="D" [showToggle]="false">d</durusu-accordion-item>
        </durusu-accordion>`
    })
    class Signs {
        readonly position = signal<AccordionTogglePosition>('after');
    }

    const toggleOf = (label: string) =>
        item(label).querySelector<HTMLElement>(
            ':scope > .duc-accordion-item__heading .duc-accordion-item__toggle'
        );

    it('replaces the chevron for every item, from the accordion, with its state', () => {
        setup(Signs);
        const toggle = toggleOf('A');
        expect(toggle?.classList).toContain('duc-accordion-item__toggle--custom');
        expect(toggle?.getAttribute('aria-hidden')).toBe('true');
        expect(toggle?.querySelector('svg')).toBeNull();
        expect(toggle?.textContent?.trim()).toBe('plus');
        click(header('A'));
        expect(toggleOf('A')?.textContent?.trim()).toBe('minus');
        expect(toggleOf('B')?.querySelector('.sign')?.classList).toContain('off');
    });

    it('takes an item’s own over the accordion’s', () => {
        setup(Signs);
        expect(toggleOf('C')?.textContent?.trim()).toBe('shut');
        click(header('C'));
        expect(toggleOf('C')?.textContent?.trim()).toBe('open');
    });

    it('is not taken by a nested accordion, which keeps its chevron', () => {
        setup(Signs);
        expect(toggleOf('Inner')?.classList).toContain('duc-accordion-item__toggle--chevron');
        expect(toggleOf('Inner')?.querySelector('svg')).not.toBeNull();
    });

    it('draws none with showToggle off, and moves with togglePosition', () => {
        const host = setup(Signs);
        expect(toggleOf('D')).toBeNull();
        host.position.set('before');
        render();
        expect(item('A').classList).toContain('duc-accordion-item--toggle-before');
        expect(toggleOf('A')?.textContent?.trim()).toBe('plus');
    });
});

describe('header parts', () => {
    it('places a rich title, description, icon and meta', () => {
        @Component({
            imports: [AccordionModule],
            template: `<durusu-accordion-item>
                <span accordionIcon>★</span>
                <span accordionTitle>Billing <em>beta</em></span>
                <span accordionDescription>Visa ending 4242</span>
                <span accordionMeta>2 issues</span>
                Body
            </durusu-accordion-item>`
        })
        class Rich {}
        setup(Rich);
        const button = one('.duc-accordion-item__header');
        const parts = Array.from(button.children).map(each => each.className.split(' ')[0]);
        expect(parts).toEqual([
            'duc-accordion-item__icon',
            'duc-accordion-item__text',
            'duc-accordion-item__meta',
            'duc-accordion-item__toggle'
        ]);
        expect(one('.duc-accordion-item__icon').getAttribute('aria-hidden')).toBe('true');
        expect(one('.duc-accordion-item__text').textContent).toContain('Visa ending 4242');
        expect(one('.duc-accordion-item__content').textContent?.trim()).toBe('Body');
    });

    it('comes in one module', () => {
        expect(AccordionModule).toBeDefined();
        expect(AccordionItem).toBeDefined();
    });
});

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the accordion stylesheet', () => {
    let css = '';
    const warnings: string[] = [];

    beforeAll(() => {
        css = compile(here('./accordion.scss'), {
            ...options,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('reads only tokens it defines', () => {
        expect(css).not.toMatch(/var\(--duc-accordion-[a-z0-9-]+\)/);
    });

    it('names tokens after the CSS properties they set', () => {
        for (const reference of [
            'var(--duc-accordion-divider-width, 1px)',
            'var(--duc-accordion-divider-color, var(--durusu-sys-outline-subtle))',
            'var(--duc-accordion-background-color, transparent)',
            'var(--duc-accordion-header-padding-inline, 16px)',
            'var(--duc-accordion-title-text-color, var(--durusu-sys-on-surface))',
            'var(--duc-accordion-title-font, var(--durusu-sys-font-weight-semibold) var(--durusu-sys-title-medium-font-size)/var(--durusu-sys-title-medium-line-height) var(--durusu-sys-font-family))',
            'var(--duc-accordion-description-text-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-accordion-toggle-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-accordion-content-text-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-accordion-content-padding-inline, 16px)',
            'var(--duc-accordion-content-padding-block-end, 16px)',
            'var(--durusu-sys-opacity-hover)',
            'var(--duc-accordion-disabled-opacity, var(--durusu-sys-opacity-disabled-content))',
            'var(--duc-focus-ring-color, var(--durusu-sys-primary))',
            'var(--duc-accordion-transition-duration, var(--durusu-sys-duration-250))',
            'var(--duc-accordion-transition-easing, var(--durusu-sys-easing-move))',
            'var(--duc-accordion-content-fade-duration, var(--durusu-sys-duration-150))'
        ]) {
            expect(css, reference).toContain(reference);
        }
    });

    it('opens the body by its grid row, and draws nothing moving at first', () => {
        expect(css).toMatch(/\.duc-accordion-item__region \{[^}]*grid-template-rows: 0fr/);
        expect(css).toMatch(
            /--expanded > \.duc-accordion-item__region \{\s*grid-template-rows: 1fr/
        );
        expect(css).toMatch(/\.duc-accordion-item--static > \.duc-accordion-item__region/);
    });

    it('sizes the header at 3rem', () => {
        expect(css).toContain('min-block-size: var(--duc-accordion-header-height, 3rem)');
    });

    it('fades the content in while the panel opens, and not at first', () => {
        expect(css).toMatch(
            /\.duc-accordion-item__body \{[^}]*opacity: 0;[^}]*transition: opacity/
        );
        expect(css).toMatch(
            /--expanded > \.duc-accordion-item__region > \.duc-accordion-item__body \{\s*opacity: 1/
        );
        expect(css).toMatch(
            /--static > \.duc-accordion-item__region > \.duc-accordion-item__body \{\s*transition: none/
        );
    });

    it('turns only the chevron, never a custom toggle', () => {
        expect(css).toMatch(
            /--expanded\s*> \.duc-accordion-item__heading\s*\.duc-accordion-item__toggle--chevron \{\s*rotate: 180deg/
        );
        expect(css).not.toMatch(/\.duc-accordion-item__toggle \{[^}]*rotate/);
        expect(css).not.toMatch(/__toggle--custom[^{]*\{[^}]*rotate/);
    });

    it('parts only its own items by lines, and draws no frame', () => {
        expect(css).toContain('.duc-accordion > .duc-accordion-item + .duc-accordion-item');
        for (const gone of ['--default', '--separated', '--flush', 'border-radius: var(']) {
            expect(css, gone).not.toContain(gone);
        }
    });

    it('fades a disabled header’s parts, not its focus ring', () => {
        expect(css).toMatch(
            /--disabled > \.duc-accordion-item__heading > \.duc-accordion-item__header > \* \{\s*opacity/
        );
    });

    it('keeps the system’s colours in forced colours', () => {
        expect(css).toMatch(/forced-colors: active[\s\S]*outline-color: Highlight/);
    });
});

describe('accordion overrides', () => {
    const themed = (body: string) => compileString(`@use 'index' as durusu;\n${body}`, options).css;

    it('writes a known token as its hook', () => {
        expect(
            themed('.faq { @include durusu.accordion-overrides((divider-color: red)); }')
        ).toContain('--duc-accordion-divider-color: red');
    });

    it('fails the build on an old or unknown token', () => {
        for (const name of [
            'border-radius',
            'border-color',
            'item-gap',
            'radius',
            'header-hover',
            'on-surface',
            'chevron-size',
            'panel-color',
            'nonsense'
        ]) {
            expect(() =>
                themed(`.x { @include durusu.accordion-overrides((${name}: 1px)); }`)
            ).toThrow();
        }
    });
});

describe('an accordion’s value', () => {
    it('opens the item its value names, and follows it', () => {
        const host = setup(Valued);
        expect(open()).toEqual(['Security']);
        host.value.set('profile');
        render();
        expect(open()).toEqual(['Profile']);
        host.value.set(null);
        render();
        expect(open()).toEqual([]);
    });

    it('is written back as the user opens and closes, by value or by place', () => {
        const host = setup(Valued);
        click(header('Profile'));
        expect(host.value()).toBe('profile');
        // Falls back to its index.
        click(header('Billing'));
        expect(host.value()).toBe(2);
        click(header('Billing'));
        expect(host.value()).toBeNull();
    });

    it('is a list with multiple, in the items’ order', () => {
        const host = setup(Valued);
        host.multiple.set(true);
        host.value.set(['security', 2]);
        render();
        expect(open()).toEqual(['Security', 'Billing']);
        click(header('Profile'));
        expect(host.value()).toEqual(['profile', 'security', 2]);
    });

    it('keeps a key no item has yet, until the user opens or closes an item', () => {
        const host = setup(Valued);
        host.value.set('nowhere');
        render();
        expect(open()).toEqual([]);
        expect(host.value()).toBe('nowhere');
        click(header('Profile'));
        expect(host.value()).toBe('profile');
    });
});

describe('an accordion not collapsible', () => {
    it('keeps its last open item open', () => {
        const host = setup(Valued);
        host.collapsible.set(false);
        render();
        click(header('Security'));
        expect(open()).toEqual(['Security']);
        // The header that can't close says so, and only that one.
        expect(header('Security').getAttribute('aria-disabled')).toBe('true');
        expect(header('Profile').hasAttribute('aria-disabled')).toBe(false);
        // Expanding another still collapses it, as long as one stays open.
        click(header('Profile'));
        expect(open()).toEqual(['Profile']);
        expect(host.value()).toBe('profile');
    });

    it('in a multiple accordion, keeps the last of them', () => {
        const host = setup(Valued);
        host.collapsible.set(false);
        host.multiple.set(true);
        host.value.set(['profile', 'security']);
        render();
        click(header('Profile'));
        click(header('Security'));
        expect(open()).toEqual(['Security']);
    });
});

@Component({
    imports: [AccordionModule],
    template: `
        <durusu-accordion [multiple]="multiple()" [(value)]="value">
            @for (name of names(); track name) {
                <durusu-accordion-item [label]="name" [value]="keyed() ? name : undefined">
                    {{ name }}
                </durusu-accordion-item>
            }
        </durusu-accordion>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Loaded {
    readonly names = signal<readonly string[]>([]);
    readonly keyed = signal(true);
    readonly multiple = signal(false);
    readonly value = signal<unknown>('b');
}

@Component({
    imports: [AccordionModule],
    template: `
        <durusu-accordion [multiple]="multiple()">
            <durusu-accordion-item label="A" [(expanded)]="a">A</durusu-accordion-item>
            <durusu-accordion-item label="B" [(expanded)]="b">B</durusu-accordion-item>
            @if (late()) {
                <durusu-accordion-item label="C" expanded>C</durusu-accordion-item>
            }
        </durusu-accordion>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class BoundItems {
    readonly multiple = signal(false);
    readonly a = signal(true);
    readonly b = signal(false);
    readonly late = signal(false);
}

describe('an accordion whose items come and go', () => {
    it('opens the item its value names once that item loads', () => {
        const host = setup(Loaded);
        host.names.set(['a']);
        render();
        expect(host.value()).toBe('b');
        host.names.set(['a', 'b']);
        render();
        expect(open()).toEqual(['b']);
        expect(host.value()).toBe('b');
    });

    it('follows an item with no value as its index changes', () => {
        const host = setup(Loaded);
        host.keyed.set(false);
        host.names.set(['a', 'b', 'c']);
        host.value.set(1);
        render();
        expect(open()).toEqual(['b']);
        host.names.set(['b', 'c']);
        render();
        expect(open()).toEqual(['b']);
        expect(host.value()).toBe(0);
        // Gone, it leaves none open rather than the one that took its place.
        host.names.set(['c']);
        render();
        expect(open()).toEqual([]);
        expect(host.value()).toBeNull();
    });

    it('keeps the shape of its value in step with multiple', () => {
        const host = setup(Loaded);
        host.names.set(['a', 'b']);
        host.multiple.set(true);
        host.value.set(['a', 'b']);
        render();
        host.multiple.set(false);
        render();
        expect([open(), host.value()]).toEqual([['a'], 'a']);
        host.multiple.set(true);
        render();
        expect([open(), host.value()]).toEqual([['a'], ['a']]);
    });
});

describe('one item open at a time', () => {
    it('holds when an item is opened by its own binding', () => {
        const host = setup(BoundItems);
        host.b.set(true);
        render();
        expect(open()).toEqual(['B']);
        expect(host.a()).toBe(false);
    });

    it('holds when an open item is added', () => {
        const host = setup(BoundItems);
        host.late.set(true);
        render();
        expect(open()).toEqual(['C']);
    });

    it('holds when multiple is turned off', () => {
        const host = setup(BoundItems);
        host.multiple.set(true);
        host.b.set(true);
        render();
        expect(open()).toEqual(['A', 'B']);
        host.multiple.set(false);
        render();
        expect(open()).toEqual(['A']);
    });
});

it('cancels the presses a held Enter repeats on a header', () => {
    setup(BoundItems);
    const press = (repeat: boolean) => {
        const event = new KeyboardEvent('keydown', { key: 'Enter', repeat, cancelable: true });
        header('A').dispatchEvent(event);
        return event.defaultPrevented;
    };
    expect([press(false), press(true)]).toEqual([false, true]);
});
