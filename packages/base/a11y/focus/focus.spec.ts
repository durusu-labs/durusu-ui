import { afterEach, describe, expect, it, vi } from 'vitest';
import {
    FORCED_FOCUS_CLASS,
    focusVia,
    focusWithIndicator,
    isFocusLeaving,
    isFocusStranded,
    moveFocus,
    trackLostFocus
} from './focus';

function button(parent: Element = document.body): HTMLButtonElement {
    return parent.appendChild(document.createElement('button'));
}

describe('focusWithIndicator', () => {
    afterEach(() => document.body.replaceChildren());

    it('focuses the element and shows its ring until it loses focus', () => {
        const element = button();
        focusWithIndicator(element);
        expect(document.activeElement).toBe(element);
        expect(element.classList.contains(FORCED_FOCUS_CLASS)).toBe(true);
        element.blur();
        expect(element.classList.contains(FORCED_FOCUS_CLASS)).toBe(false);
    });

    it('shows no ring on an element that could not take focus', () => {
        const element = button();
        element.disabled = true;
        focusWithIndicator(element);
        expect(element.classList.contains(FORCED_FOCUS_CLASS)).toBe(false);
    });

    it('listens for one blur however often it is called', () => {
        const element = button();
        let listeners = 0;
        const add = element.addEventListener.bind(element);
        element.addEventListener = (...args: Parameters<typeof add>) => {
            if (args[0] === 'blur') listeners++;
            add(...args);
        };
        for (let call = 0; call < 20; call++) focusWithIndicator(element);
        expect(listeners).toBe(1);
        element.blur();
        focusWithIndicator(element);
        expect(listeners).toBe(2);
        expect(element.classList.contains(FORCED_FOCUS_CLASS)).toBe(true);
    });

    it('passes the focus options on', () => {
        const element = button();
        const options: FocusOptions[] = [];
        element.focus = value => options.push(value as FocusOptions);
        focusWithIndicator(element, { preventScroll: true });
        expect(options).toEqual([{ preventScroll: true }]);
    });
});

describe('focusVia', () => {
    afterEach(() => document.body.replaceChildren());

    it('shows the ring for the keyboard alone', () => {
        for (const origin of ['touch', 'mouse', 'program', null] as const) {
            const element = button();
            focusVia(element, origin);
            expect(document.activeElement, String(origin)).toBe(element);
            expect(element.classList.contains(FORCED_FOCUS_CLASS), String(origin)).toBe(false);
        }
        const element = button();
        focusVia(element, 'keyboard');
        expect(element.classList.contains(FORCED_FOCUS_CLASS)).toBe(true);
    });
});

describe('isFocusLeaving', () => {
    afterEach(() => document.body.replaceChildren());

    it('is leaving when focus goes nowhere, or outside the container', () => {
        const container = document.body.appendChild(document.createElement('div'));
        const outside = button();
        expect(isFocusLeaving(new FocusEvent('focusout'), container)).toBe(true);
        expect(
            isFocusLeaving(new FocusEvent('focusout', { relatedTarget: outside }), container)
        ).toBe(true);
    });

    it('is staying when focus goes to the container or anything in it', () => {
        const container = document.body.appendChild(document.createElement('div'));
        const inside = button(container);
        expect(
            isFocusLeaving(new FocusEvent('focusout', { relatedTarget: inside }), container)
        ).toBe(false);
        expect(
            isFocusLeaving(new FocusEvent('focusout', { relatedTarget: container }), container)
        ).toBe(false);
    });
});

describe('isFocusStranded', () => {
    afterEach(() => document.body.replaceChildren());

    it('is stranded on the body, or inside an element that is leaving', () => {
        const leaving = document.createElement('div');
        const inner = document.createElement('button');
        leaving.append(inner);
        document.body.append(leaving);

        expect(isFocusStranded(document, leaving)).toBe(true);
        inner.focus();
        expect(isFocusStranded(document, leaving)).toBe(true);
    });

    it('is not stranded where the user put it', () => {
        const elsewhere = document.createElement('button');
        document.body.append(elsewhere);
        elsewhere.focus();
        expect(isFocusStranded(document, document.createElement('div'), null)).toBe(false);
    });
});

describe('trackLostFocus', () => {
    afterEach(() => document.body.replaceChildren());

    function setUp() {
        const container = document.createElement('div');
        const [first, second] = [
            document.createElement('button'),
            document.createElement('button')
        ];
        container.append(first, second);
        document.body.append(container);
        return { container, first, second, lost: trackLostFocus(container) };
    }

    it('tells of an element removed or moved while it had focus, in browsers that say so and not', async () => {
        for (const says of [true, false]) {
            const { container, first, second, lost } = setUp();
            first.focus();
            expect(lost()).toBe(false);
            if (says) first.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
            first.remove();
            expect(lost()).toBe(true);
            second.focus();
            await Promise.resolve();
            expect(lost()).toBe(false);
            container.remove();
        }
    });

    it('does not tell of a user who left, nor twice', async () => {
        const { first, lost } = setUp();
        first.focus();
        first.blur();
        await Promise.resolve();
        first.remove();
        expect(lost()).toBe(false);

        const again = setUp();
        again.first.focus();
        again.first.remove();
        expect(again.lost()).toBe(true);
        await Promise.resolve();
        expect(again.lost()).toBe(false);
    });
});

describe('moveFocus', () => {
    afterEach(() => document.body.replaceChildren());

    function press(target: Element, key: string, repeat = false): boolean {
        const event = new KeyboardEvent('keydown', {
            key,
            repeat,
            bubbles: true,
            cancelable: true
        });
        return target.dispatchEvent(event);
    }

    it('focuses without scrolling, and says whether focus landed', () => {
        const element = button();
        const focus = vi.spyOn(element, 'focus');
        expect(moveFocus(element)).toBe(true);
        expect(focus).toHaveBeenCalledWith({ preventScroll: true });
        const disabled = button();
        disabled.disabled = true;
        expect(moveFocus(disabled)).toBe(false);
    });

    it('stops a key held since before from pressing the element, until it is let go', () => {
        const element = button();
        moveFocus(element);
        expect(press(element, 'Enter', true)).toBe(false);
        expect(press(element, ' ', true)).toBe(false);
        expect(press(element, 'ArrowDown', true)).toBe(true);
        element.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', bubbles: true }));
        expect(press(element, 'Enter', true)).toBe(true);
    });

    it('lets a fresh press through, and the ones it then repeats', () => {
        const element = button();
        moveFocus(element);
        expect(press(element, 'Enter')).toBe(true);
        expect(press(element, 'Enter', true)).toBe(true);
    });
});
