import { addAriaReferencedId, getAriaReferenceIds, removeAriaReferencedId } from './aria-reference';

describe('aria-reference', () => {
    let element: HTMLElement;

    beforeEach(() => {
        element = document.createElement('div');
    });

    it('reads a whitespace-separated list, ignoring stray whitespace', () => {
        element.setAttribute('aria-describedby', '  a \n b\tc  ');

        expect(getAriaReferenceIds(element, 'aria-describedby')).toEqual(['a', 'b', 'c']);
    });

    it('reads an absent attribute as an empty list', () => {
        expect(getAriaReferenceIds(element, 'aria-describedby')).toEqual([]);
    });

    it('appends an id once', () => {
        addAriaReferencedId(element, 'aria-describedby', 'a');
        addAriaReferencedId(element, 'aria-describedby', 'b');
        addAriaReferencedId(element, 'aria-describedby', 'a');

        expect(element.getAttribute('aria-describedby')).toBe('a b');
    });

    it('ignores a blank id and trims a padded one', () => {
        addAriaReferencedId(element, 'aria-describedby', '   ');
        addAriaReferencedId(element, 'aria-describedby', ' x ');

        expect(element.getAttribute('aria-describedby')).toBe('x');
    });

    it('removes an id and drops the attribute once empty', () => {
        element.setAttribute('aria-describedby', 'a b');

        removeAriaReferencedId(element, 'aria-describedby', 'a');
        expect(element.getAttribute('aria-describedby')).toBe('b');

        removeAriaReferencedId(element, 'aria-describedby', 'b');
        expect(element.hasAttribute('aria-describedby')).toBe(false);
    });

    // Rewriting the attribute when nothing changed would notify attribute observers for nothing.
    it('leaves the attribute untouched when the id is absent', () => {
        element.setAttribute('aria-describedby', 'a   b');

        removeAriaReferencedId(element, 'aria-describedby', 'zzz');

        expect(element.getAttribute('aria-describedby')).toBe('a   b');
    });
});
