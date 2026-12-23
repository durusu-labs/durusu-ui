import { describe, expect, it } from 'vitest';
import { resolveStyle } from './resolve-style';

describe('resolveStyle', () => {
    it('gives the computed value, and puts the element’s own inline value back', () => {
        const element = document.body.appendChild(document.createElement('div'));
        element.style.setProperty('flex-grow', '2', 'important');
        expect(resolveStyle(element, 'flex-grow', '270')).toBe('270');
        expect(element.style.getPropertyValue('flex-grow')).toBe('2');
        expect(element.style.getPropertyPriority('flex-grow')).toBe('important');
        element.remove();
    });

    it('gives nothing for a value the property refuses, and leaves no inline value', () => {
        const element = document.body.appendChild(document.createElement('div'));
        expect(resolveStyle(element, 'flex-grow', 'wide')).toBe('');
        expect(element.hasAttribute('style')).toBe(false);
        element.remove();
    });
});
