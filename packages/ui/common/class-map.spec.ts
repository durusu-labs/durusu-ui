import { describe, expect, it } from 'vitest';
import { classMap } from './class-map';

describe('classMap', () => {
    it('gives the block alone when nothing else is passed', () => {
        expect(classMap({ block: 'duc-button' })).toEqual({ 'duc-button': true });
    });

    it('names an element of the block, and the block itself for a blank element', () => {
        expect(classMap({ block: 'duc-button', element: 'label' })).toEqual({
            'duc-button__label': true
        });
        expect(classMap({ block: 'duc-button', element: null })).toEqual({ 'duc-button': true });
        expect(classMap({ block: 'duc-button', element: '' })).toEqual({ 'duc-button': true });
    });

    it('adds a modifier named alone or paired with a truthy flag', () => {
        expect(classMap({ block: 'duc-chip', modifiers: ['small', ['selected', true]] })).toEqual({
            'duc-chip': true,
            'duc-chip--small': true,
            'duc-chip--selected': true
        });
    });

    it('leaves out a modifier that is off, unset or blank', () => {
        expect(
            classMap({
                block: 'duc-chip',
                modifiers: [
                    ['selected', false],
                    ['disabled', null],
                    ['removable', undefined],
                    false,
                    null,
                    undefined,
                    ''
                ]
            })
        ).toEqual({ 'duc-chip': true });
    });

    it('hangs the modifiers on the element when one is named', () => {
        expect(
            classMap({ block: 'duc-tabs', element: 'tab', modifiers: [['active', true]] })
        ).toEqual({ 'duc-tabs__tab': true, 'duc-tabs__tab--active': true });
    });

    it('keeps one class for a modifier that is named twice', () => {
        expect(classMap({ block: 'duc-chip', modifiers: ['small', ['small', true]] })).toEqual({
            'duc-chip': true,
            'duc-chip--small': true
        });
    });

    it('binds to [class] as an object of class names', () => {
        const host = document.createElement('div');
        const classes = classMap({ block: 'duc-meter', modifiers: [['vertical', true]] });
        host.className = Object.keys(classes).join(' ');
        expect(host.classList.contains('duc-meter')).toBe(true);
        expect(host.classList.contains('duc-meter--vertical')).toBe(true);
    });
});
