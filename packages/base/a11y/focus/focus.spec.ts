import { afterEach, describe, expect, it } from 'vitest';
import {
    FORCED_FOCUS_CLASS,
    focusVia,
    focusWithIndicator,
    isFocusLeaving,
    isFocusStranded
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
