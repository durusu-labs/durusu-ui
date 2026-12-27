import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    ComponentHarness,
    HarnessPredicate,
    matchesText,
    noMatchingElementError,
    noMatchingHarnessError
} from './component-harness';
import {
    clearAndType,
    dispatchFakeEvent,
    dispatchPointerEvent,
    dispatchKeyboardEvent,
    dispatchMouseEvent,
    dispatchTouchEvent,
    patchElementFocus,
    typeInElement
} from './dispatch-events';
import {
    createFakeEvent,
    createKeyboardEvent,
    createMouseEvent,
    createPointerEvent,
    createTouchEvent
} from './event-objects';
import { installFrameMock, uninstallFrameMock } from './frames';
import { movePointerTo, pressOn, releasePointer } from './pointer-gestures';
import { installResizeObserverMock, uninstallResizeObserverMock } from './resize-observer';
import { TestbedHarnessEnvironment } from './testbed-harness-environment';
import { UnitTestElement, visibleText } from './test-element';

// These tests cover the events a test sends, the element a harness works through, and the
// harness classes themselves, which are tested by writing a harness with them.

/** Returns a value that a test needs to be there, and fails the test when it is missing. */
function required<T>(value: T | null | undefined, what = 'value'): T {
    if (value === null || value === undefined) throw Error(`Expected ${what}`);
    return value;
}

describe('building events', () => {
    it('makes a plain event that bubbles', () => {
        const event = createFakeEvent('input');

        expect(event.type).toBe('input');
        expect(event.bubbles).toBe(true);
        expect(event.cancelable).toBe(true);
    });

    it('makes one that does not bubble when asked', () => {
        expect(createFakeEvent('focus', false).bubbles).toBe(false);
    });

    // Code reads whichever coordinate pair it prefers, and a test should not have to know which.
    it('sets every coordinate of a mouse event from the one point', () => {
        const event = createMouseEvent('click', 30, 40);

        expect(event.clientX).toBe(30);
        expect(event.clientY).toBe(40);
        expect(event.screenX).toBe(30);
        expect(event.screenY).toBe(40);
        expect(event.pageX).toBe(30);
        expect(event.pageY).toBe(40);
    });

    it('carries the modifier keys of a mouse event', () => {
        const event = createMouseEvent('click', 0, 0, 0, { shift: true, meta: true });

        expect(event.shiftKey).toBe(true);
        expect(event.metaKey).toBe(true);
        expect(event.ctrlKey).toBe(false);
        expect(event.altKey).toBe(false);
    });

    // Code that checks `buttons` during a press must see the button that is held.
    it('reports the held button in buttons', () => {
        expect(createMouseEvent('mousedown', 0, 0, 0).buttons).toBe(1);
        expect(createMouseEvent('mousedown', 0, 0, 1).buttons).toBe(4);
        expect(createMouseEvent('mousedown', 0, 0, 2).buttons).toBe(2);
    });

    it('counts a double click as two', () => {
        expect(createMouseEvent('dblclick').detail).toBe(2);
        expect(createMouseEvent('click').detail).toBe(1);
    });

    it('makes a pointer event at a point', () => {
        const event = createPointerEvent('pointerdown', 5, 6);

        expect(event.clientX).toBe(5);
        expect(event.clientY).toBe(6);
        expect(event.isPrimary).toBe(true);
    });

    it('makes a touch event carrying one touch', () => {
        const event = createTouchEvent('touchstart', 11, 12) as TouchEvent;

        expect(event.touches).toHaveLength(1);
        expect(required(event.touches[0], 'touch').pageX).toBe(11);
        expect(event.changedTouches).toHaveLength(1);
        expect(event.targetTouches).toHaveLength(1);
    });

    // Code that follows a finger matches the moves to the start by the touch's identifier.
    it('gives every touch of a gesture the same identifier', () => {
        const start = createTouchEvent('touchstart') as TouchEvent;
        const move = createTouchEvent('touchmove', 5, 5) as TouchEvent;

        expect(required(move.touches[0], 'touch').identifier).toBe(
            required(start.touches[0], 'touch').identifier
        );
    });

    // Newer code reads `key` and older code reads `keyCode`. Both are set, so that a test works
    // against either.
    it('makes a keyboard event both ways of reading it understand', () => {
        const event = createKeyboardEvent('keydown', 'Enter', 13);

        expect(event.key).toBe('Enter');
        expect(event.keyCode).toBe(13);
        expect(event.which).toBe(13);
    });

    it('leaves the key code alone when none was given', () => {
        const event = createKeyboardEvent('keydown', 'a');

        expect(event.key).toBe('a');
        expect(event.keyCode).toBe(0);
    });

    it('carries the modifier keys of a keyboard event', () => {
        const event = createKeyboardEvent('keydown', 'a', undefined, { control: true });

        expect(event.ctrlKey).toBe(true);
        expect(event.shiftKey).toBe(false);
    });
});

describe('a pointer event where there is no PointerEvent', () => {
    const real = globalThis.PointerEvent;

    afterEach(() => {
        Object.defineProperty(globalThis, 'PointerEvent', { configurable: true, value: real });
    });

    function withoutPointerEvent(): void {
        Object.defineProperty(globalThis, 'PointerEvent', { configurable: true, value: undefined });
    }

    it('still builds one a listener can read', () => {
        withoutPointerEvent();

        const event = createPointerEvent('pointermove', 7, 8, { pointerType: 'touch' });

        expect(event.type).toBe('pointermove');
        expect(event.clientX).toBe(7);
        expect(event.clientY).toBe(8);
        expect(event.pointerType).toBe('touch');
        expect(event.isPrimary).toBe(true);
    });

    it('still reaches a listener', () => {
        withoutPointerEvent();
        const element = document.createElement('div');
        const seen: string[] = [];
        element.addEventListener('pointermove', event =>
            seen.push((event as PointerEvent).pointerType)
        );

        dispatchPointerEvent(element, 'pointermove', 1, 2, { pointerType: 'pen' });

        expect(seen).toEqual(['pen']);
    });

    it('says the pointer is a mouse unless told otherwise', () => {
        withoutPointerEvent();

        expect(createPointerEvent('pointerdown').pointerType).toBe('mouse');
    });

    // A listener reads the same pointer type whichever way the event was built.
    it('carries the pointer type either way', () => {
        expect(createPointerEvent('pointerdown', 0, 0, { pointerType: 'touch' }).pointerType).toBe(
            'touch'
        );

        withoutPointerEvent();

        expect(createPointerEvent('pointerdown', 0, 0, { pointerType: 'touch' }).pointerType).toBe(
            'touch'
        );
    });

    // This runs only where the DOM has the constructor, which some do not.
    it.runIf(typeof real === 'function')('uses the real constructor when there is one', () => {
        const event = createPointerEvent('pointerdown', 0, 0, { pointerType: 'touch' });

        expect(event).toBeInstanceOf(real);
        expect(event.pointerType).toBe('touch');
    });
});

describe('sending events', () => {
    let element: HTMLInputElement;

    beforeEach(() => {
        element = document.body.appendChild(document.createElement('input'));
    });

    afterEach(() => document.body.replaceChildren());

    it('sends an event and hands it back', () => {
        const seen: Event[] = [];
        element.addEventListener('input', event => seen.push(event));

        const sent = dispatchFakeEvent(element, 'input');

        expect(seen).toEqual([sent]);
    });

    it('sends a mouse event where it was aimed', () => {
        const seen: MouseEvent[] = [];
        element.addEventListener('click', event => seen.push(event as MouseEvent));

        dispatchMouseEvent(element, 'click', 7, 8);

        expect(required(seen[0], 'event').clientX).toBe(7);
    });

    it('sends a keyboard event', () => {
        const keys: string[] = [];
        element.addEventListener('keydown', event => keys.push((event as KeyboardEvent).key));

        dispatchKeyboardEvent(element, 'keydown', 'Escape');

        expect(keys).toEqual(['Escape']);
    });

    it('sends a touch event', () => {
        const seen: Event[] = [];
        element.addEventListener('touchstart', event => seen.push(event));

        dispatchTouchEvent(element, 'touchstart', 3, 4);

        expect(seen).toHaveLength(1);
    });

    describe('typing', () => {
        it('puts the text in and reports each character', () => {
            let count = 0;
            element.addEventListener('input', () => count++);

            typeInElement(element, 'abc');

            expect(element.value).toBe('abc');
            expect(count).toBe(3);
        });

        // A component that listens for keys must see a key down and a key up for each
        // character, as it would from a keyboard.
        it('sends a key down and a key up for every character', () => {
            const downs: string[] = [];
            const ups: string[] = [];
            element.addEventListener('keydown', event => downs.push((event as KeyboardEvent).key));
            element.addEventListener('keyup', event => ups.push((event as KeyboardEvent).key));

            typeInElement(element, 'hi');

            expect(downs).toEqual(['h', 'i']);
            expect(ups).toEqual(['h', 'i']);
        });

        it('adds to what is already there', () => {
            element.value = 'a';

            typeInElement(element, 'bc');

            expect(element.value).toBe('abc');
        });

        it('carries modifier keys through every keystroke', () => {
            const seen: boolean[] = [];
            element.addEventListener('keydown', event =>
                seen.push((event as KeyboardEvent).shiftKey)
            );

            typeInElement(element, 'ab', { shift: true });

            expect(seen).toEqual([true, true]);
        });

        it('empties the field and reports that too', () => {
            element.value = 'something';
            let inputs = 0;
            element.addEventListener('input', () => inputs++);

            clearAndType(element);

            expect(element.value).toBe('');
            expect(inputs).toBe(1);
        });

        it('empties the field and types what follows', () => {
            element.value = 'old';

            clearAndType(element, 'new');

            expect(element.value).toBe('new');
        });
    });

    // A DOM that never renders may focus nothing, so the real methods may fire no event.
    describe('patched focus', () => {
        it('reports focus and blur that a headless DOM would not', () => {
            const seen: string[] = [];
            element.addEventListener('focus', () => seen.push('focus'));
            element.addEventListener('blur', () => seen.push('blur'));
            patchElementFocus(element);

            element.focus();
            element.blur();

            expect(seen).toEqual(['focus', 'blur']);
        });

        it('keeps those events to the element they happened on', () => {
            const outer = document.body.appendChild(document.createElement('div'));
            outer.appendChild(element);
            let bubbled = 0;
            outer.addEventListener('focus', () => bubbled++);
            patchElementFocus(element);

            element.focus();

            expect(bubbled).toBe(0);
        });
    });
});

describe('reading visible text', () => {
    function div(html: string): HTMLElement {
        const element = document.createElement('div');
        element.innerHTML = html;
        return element;
    }

    it('reads what is there, tidied up', () => {
        expect(visibleText(div('  hello   world  '))).toBe('hello world');
    });

    // Decoration and text meant only for assistive technology should not appear in an
    // expectation.
    it('leaves out what a reader would not see', () => {
        expect(visibleText(div('Name<span aria-hidden="true">▲</span>'))).toBe('Name');
        expect(visibleText(div('Name<span hidden>Sort</span>'))).toBe('Name');
    });

    it('leaves out whatever else it is told to', () => {
        expect(visibleText(div('Name<i class="icon">x</i>'), '.icon')).toBe('Name');
    });

    it('leaves the element it read from alone', () => {
        const element = div('Name<span hidden>Sort</span>');

        visibleText(element);

        expect(element.querySelector('span')).not.toBeNull();
    });
});

/** A component with enough going on to write a harness for. */
@Component({
    selector: 'durusu-counter',
    template: `
        <span class="label">{{ label() }}</span>
        <span class="count">{{ count() }}</span>
        <button class="up" (click)="count.set(count() + 1)">Add<span hidden>one</span></button>
        <input class="entry" [value]="entry()" (input)="onEntry($event)" />
    `
})
class Counter {
    readonly label = signal('first');
    readonly count = signal(0);
    readonly entry = signal('');

    onEntry(event: Event): void {
        this.entry.set((event.target as HTMLInputElement).value);
    }
}

/** The harness a consumer would write, using nothing but the package. */
class CounterHarness extends ComponentHarness {
    static hostSelector = 'durusu-counter';

    static with(filters: { label?: string | RegExp; count?: number } = {}) {
        return new HarnessPredicate(CounterHarness)
            .addOption('label', filters.label, (harness, value) =>
                matchesText(harness.label(), value)
            )
            .addOption(
                'count',
                filters.count,
                async (harness, value) => (await harness.count()) === value
            );
    }

    private readonly _label = this.locatorFor('.label');
    private readonly _count = this.locatorFor('.count');
    private readonly _up = this.locatorFor('.up');
    private readonly _entry = this.locatorFor('.entry');
    private readonly _missing = this.locatorForOptional('.nowhere');

    async label(): Promise<string> {
        return (await this._label()).text();
    }

    async count(): Promise<number> {
        return Number(await (await this._count()).text());
    }

    async add(): Promise<void> {
        await (await this._up()).click();
    }

    async type(text: string): Promise<void> {
        await (await this._entry()).sendKeys(text);
    }

    async entry(): Promise<string> {
        return (await (await this._entry()).getProperty<string>('value')) ?? '';
    }

    async buttonText(): Promise<string> {
        return (await this._up()).text();
    }

    async missing(): Promise<unknown> {
        return this._missing();
    }
}

@Component({
    imports: [Counter],
    template: `
        <durusu-counter class="one" />
        @if (second()) {
            <durusu-counter class="two" />
        }
        <div class="outside">outside</div>
    `
})
class Host {
    readonly second = signal(true);
}

describe('the harness infrastructure', () => {
    let fixture: ComponentFixture<Host>;
    let loader: TestbedHarnessEnvironment;

    beforeEach(() => {
        fixture = TestBed.createComponent(Host);
        fixture.detectChanges();
        loader = TestbedHarnessEnvironment.loader(fixture);
    });

    afterEach(() => document.body.replaceChildren());

    describe('finding harnesses', () => {
        it('finds one', async () => {
            const counter = await loader.getHarness(CounterHarness);

            expect(await counter.label()).toBe('first');
        });

        it('finds every one, in document order', async () => {
            const counters = await loader.getAllHarnesses(CounterHarness);
            const hosts = await Promise.all(counters.map(counter => counter.host()));

            expect(await Promise.all(hosts.map(host => host.getAttribute('class')))).toEqual([
                'one',
                'two'
            ]);
        });

        it('counts them', async () => {
            expect(await loader.countHarnesses(CounterHarness)).toBe(2);
        });

        // A lookup settles the fixture first, so it sees a change that has not been rendered yet.
        it('counts what is there now', async () => {
            fixture.componentInstance.second.set(false);

            expect(await loader.countHarnesses(CounterHarness)).toBe(1);
        });

        it('says whether there are any', async () => {
            class Absent extends ComponentHarness {
                static hostSelector = 'durusu-nowhere';
            }

            expect(await loader.hasHarness(CounterHarness)).toBe(true);
            expect(await loader.hasHarness(Absent)).toBe(false);
        });

        it('hands back nothing rather than failing when asked politely', async () => {
            class Absent extends ComponentHarness {
                static hostSelector = 'durusu-nowhere';
            }

            expect(await loader.getHarnessOrNull(Absent)).toBeNull();
        });

        it('says what it was looking for when it finds nothing', async () => {
            class Absent extends ComponentHarness {
                static hostSelector = 'durusu-nowhere';
            }

            await expect(loader.getHarness(Absent)).rejects.toThrow(
                noMatchingHarnessError('Absent').message
            );
        });
    });

    describe('narrowing a search', () => {
        it('keeps only what matches a value', async () => {
            const counters = await loader.getAllHarnesses(CounterHarness.with({ label: 'first' }));

            expect(counters).toHaveLength(2);
        });

        it('keeps only what matches a pattern', async () => {
            const counters = await loader.getAllHarnesses(CounterHarness.with({ label: /^fir/ }));

            expect(counters).toHaveLength(2);
        });

        it('keeps nothing when nothing matches', async () => {
            expect(await loader.getAllHarnesses(CounterHarness.with({ label: 'nowhere' }))).toEqual(
                []
            );
        });

        // A filter object whose fields are all optional must ignore the fields left out.
        it('ignores the conditions that were not asked for', async () => {
            expect(await loader.getAllHarnesses(CounterHarness.with({}))).toHaveLength(2);
        });

        it('applies every condition that was asked for', async () => {
            const counter = await loader.getHarness(CounterHarness);
            await counter.add();

            expect(
                await loader.getAllHarnesses(CounterHarness.with({ label: 'first', count: 1 }))
            ).toHaveLength(1);
            expect(
                await loader.getAllHarnesses(CounterHarness.with({ label: 'first', count: 9 }))
            ).toEqual([]);
        });

        it('says what was asked for when it finds nothing', async () => {
            await expect(
                loader.getHarness(CounterHarness.with({ label: 'nowhere' }))
            ).rejects.toThrow(/label = "nowhere"/);
        });

        it('describes a pattern as a pattern', () => {
            expect(CounterHarness.with({ label: /^fir/ }).getDescription()).toContain('/^fir/');
        });
    });

    describe('using a harness', () => {
        it('reads what the component shows', async () => {
            const counter = await loader.getHarness(CounterHarness);

            expect(await counter.count()).toBe(0);
        });

        // A click through the harness settles the fixture, so that the next read sees the result.
        it('sees the result of its own interaction', async () => {
            const counter = await loader.getHarness(CounterHarness);

            await counter.add();

            expect(await counter.count()).toBe(1);
        });

        it('types into the component', async () => {
            const counter = await loader.getHarness(CounterHarness);

            await counter.type('abc');

            expect(await counter.entry()).toBe('abc');
        });

        it('reads only the text a person would see', async () => {
            const counter = await loader.getHarness(CounterHarness);

            expect(await counter.buttonText()).toBe('Add');
        });

        it('hands back nothing for an optional element that is absent', async () => {
            const counter = await loader.getHarness(CounterHarness);

            expect(await counter.missing()).toBeNull();
        });

        it('keeps one harness to its own element', async () => {
            const [first, second] = await loader.getAllHarnesses(CounterHarness);

            await required(first, 'first').add();
            await required(first, 'first').add();

            expect(await required(first, 'first').count()).toBe(2);
            expect(await required(second, 'second').count()).toBe(0);
        });

        it('offers the element it is for', async () => {
            const counter = await loader.getHarness(CounterHarness);

            expect(await (await counter.host()).hasClass('one')).toBe(true);
        });
    });

    describe('scoping', () => {
        it('looks only inside the part it was given', async () => {
            const inner = await loader.getChildLoader('.two');

            const counters = await inner.getAllHarnesses(CounterHarness);

            expect(counters).toHaveLength(1);
            expect(
                await required(counters[0], 'counter')
                    .host()
                    .then(host => host.hasClass('two'))
            ).toBe(true);
        });

        it('gives one loader per matching part', async () => {
            expect(await loader.getAllChildLoaders('durusu-counter')).toHaveLength(2);
        });

        it('says so when there is no such part', async () => {
            await expect(loader.getChildLoader('.nowhere')).rejects.toThrow(
                noMatchingElementError('.nowhere').message
            );
        });

        it('finds elements as well as harnesses', async () => {
            const outside = await loader.getElement('.outside');

            expect(await outside.text()).toBe('outside');
        });

        it('says so when there is no such element', async () => {
            await expect(loader.getElement('.nowhere')).rejects.toThrow(
                noMatchingElementError('.nowhere').message
            );
        });

        it('makes a harness for the fixture itself', async () => {
            const counterFixture = TestBed.createComponent(Counter);
            counterFixture.detectChanges();

            const harness = await TestbedHarnessEnvironment.harnessForFixture(
                counterFixture,
                CounterHarness
            );

            expect(await harness.label()).toBe('first');
            counterFixture.destroy();
        });

        it('can look at the whole document, for what renders outside', async () => {
            const body = TestbedHarnessEnvironment.documentLoader(fixture);

            expect(await body.countHarnesses(CounterHarness)).toBeGreaterThanOrEqual(2);
        });
    });

    describe('the element a harness works through', () => {
        let element: UnitTestElement;
        let settles: number;

        beforeEach(async () => {
            settles = 0;
            element = new UnitTestElement(
                required((fixture.nativeElement as HTMLElement).querySelector('.up'), 'button'),
                async () => {
                    settles++;
                    fixture.detectChanges();
                }
            );
        });

        it('settles whatever its interaction caused', async () => {
            await element.click();

            expect(settles).toBe(1);
        });

        it('sends a full click, not only the click', async () => {
            const seen: string[] = [];
            for (const type of ['mousedown', 'mouseup', 'click']) {
                element.element.addEventListener(type, () => seen.push(type));
            }

            await element.click();

            expect(seen).toEqual(['mousedown', 'mouseup', 'click']);
        });

        it('hovers and stops hovering', async () => {
            const seen: string[] = [];
            for (const type of ['mouseenter', 'mouseover', 'mouseout', 'mouseleave']) {
                element.element.addEventListener(type, () => seen.push(type));
            }

            await element.hover();
            await element.mouseAway();

            expect(seen).toEqual(['mouseenter', 'mouseover', 'mouseout', 'mouseleave']);
        });

        it('presses a key down and up', async () => {
            const seen: string[] = [];
            element.element.addEventListener('keydown', () => seen.push('down'));
            element.element.addEventListener('keyup', () => seen.push('up'));

            await element.pressKey('Enter');

            expect(seen).toEqual(['down', 'up']);
        });

        it('reads attributes, properties and classes', async () => {
            expect(await element.getAttribute('class')).toBe('up');
            expect(await element.getProperty<string>('tagName')).toBe('BUTTON');
            expect(await element.hasClass('up')).toBe(true);
            expect(await element.hasClass('down')).toBe(false);
        });

        it('hands back nothing for a property that is not there', async () => {
            expect(await element.getProperty('nowhere')).toBeUndefined();
        });

        it('says whether it matches a selector', async () => {
            expect(await element.matchesSelector('button.up')).toBe(true);
            expect(await element.matchesSelector('input')).toBe(false);
        });

        it('reads its size and position', async () => {
            const box = await element.getDimensions();

            expect(typeof box.width).toBe('number');
            expect(typeof box.height).toBe('number');
            expect(typeof box.top).toBe('number');
            expect(typeof box.left).toBe('number');
        });

        it('reads a computed style', async () => {
            expect(typeof (await element.getCssValue('display'))).toBe('string');
        });

        // The data is on the event while listeners run, not only after it was sent.
        it('sends an event of any type, carrying what it was given', async () => {
            const seen: unknown[] = [];
            element.element.addEventListener('custom', event =>
                seen.push((event as Event & { detail: unknown }).detail)
            );

            await element.dispatchEvent('custom', { detail: 'carried' });

            expect(seen).toEqual(['carried']);
        });

        it('says whether it holds focus', async () => {
            const input = required(
                (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('.entry'),
                'input'
            );
            document.body.appendChild(fixture.nativeElement as HTMLElement);
            const entry = new UnitTestElement(input, async () => undefined);

            await entry.focus();

            expect(await entry.isFocused()).toBe(true);
        });

        it('sets a value and reports the change', async () => {
            const input = required(
                (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('.entry'),
                'input'
            );
            const inputs = vi.fn();
            input.addEventListener('input', inputs);
            const entry = new UnitTestElement(input, async () => undefined);

            await entry.setValue('typed');

            expect(input.value).toBe('typed');
            expect(inputs).toHaveBeenCalledTimes(1);
        });
    });
});

describe('pointer gestures', () => {
    let element: HTMLElement;

    beforeEach(() => {
        element = document.body.appendChild(document.createElement('div'));
    });

    afterEach(() => document.body.replaceChildren());

    it('presses on the element', () => {
        const seen: EventTarget[] = [];
        element.addEventListener('pointerdown', event => seen.push(required(event.target)));

        pressOn(element, { clientX: 3, clientY: 4 });

        expect(seen).toEqual([element]);
    });

    // A drag is rarely over the element it started on, so moves and the release follow it on the
    // document.
    it('moves and releases on the document', () => {
        const seen: string[] = [];
        document.addEventListener('pointermove', () => seen.push('move'));
        document.addEventListener('pointerup', () => seen.push('up'));

        movePointerTo({ clientX: 10, clientY: 10 });
        releasePointer({ clientX: 10, clientY: 10 });

        expect(seen).toEqual(['move', 'up']);
    });

    // Code that tracks a gesture matches its events by pointer id.
    it('gives every event of a gesture the same pointer id', () => {
        const ids = [pressOn(element), movePointerTo(), releasePointer()].map(
            event => event.pointerId
        );

        expect(ids).toEqual([1, 1, 1]);
    });

    it('takes another pointer id when given one', () => {
        expect(pressOn(element, { pointerId: 7 }).pointerId).toBe(7);
    });

    it('returns the event, so that a test can see whether its default was prevented', () => {
        element.addEventListener('pointerdown', event => event.preventDefault());

        expect(pressOn(element).defaultPrevented).toBe(true);
    });
});

describe('the ResizeObserver mock', () => {
    const scope = globalThis as { ResizeObserver?: unknown };
    const before = scope.ResizeObserver;

    afterEach(() => {
        uninstallResizeObserverMock();
        if (before === undefined) delete scope.ResizeObserver;
        else scope.ResizeObserver = before;
    });

    // A test in a real browser must not lose the browser's observer to the mock.
    it('restores the observer that was there before', () => {
        const original = class {};
        scope.ResizeObserver = original;

        installResizeObserverMock();
        installResizeObserverMock();
        uninstallResizeObserverMock();

        expect(scope.ResizeObserver).toBe(original);
    });

    it('leaves none where there was none', () => {
        delete scope.ResizeObserver;

        installResizeObserverMock();
        uninstallResizeObserverMock();

        expect('ResizeObserver' in globalThis).toBe(false);
    });
});

describe('the frame mock', () => {
    afterEach(() => {
        uninstallFrameMock();
    });

    it('runs the callbacks asked for before a frame, and later ones in the next', () => {
        const frames = installFrameMock();
        const ran: string[] = [];
        requestAnimationFrame(() => {
            ran.push('first');
            requestAnimationFrame(() => ran.push('second'));
        });

        expect(frames.pending()).toBe(1);
        frames.run();
        expect(ran).toEqual(['first']);
        frames.run();
        expect(ran).toEqual(['first', 'second']);
        expect(frames.pending()).toBe(0);
    });

    it('drops a cancelled callback, and forgets the callbacks of an earlier test', () => {
        installFrameMock();
        const ran: string[] = [];
        cancelAnimationFrame(requestAnimationFrame(() => ran.push('cancelled')));
        requestAnimationFrame(() => ran.push('earlier'));

        installFrameMock().run(2);

        expect(ran).toEqual([]);
    });

    it('restores the window’s own functions', () => {
        const before = window.requestAnimationFrame;

        installFrameMock();
        installFrameMock();
        uninstallFrameMock();

        expect(window.requestAnimationFrame).toBe(before);
    });
});
