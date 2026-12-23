import { describe, expect, it } from 'vitest';
import { resolveCssVars } from './token-resolution';

describe('resolveCssVars', () => {
    it('takes the nearest inline value, else the fallback, as a browser would', () => {
        const parent = document.body.appendChild(document.createElement('div'));
        const child = parent.appendChild(document.createElement('span'));
        const token = 'var(--duc-x-duration, var(--durusu-sys-duration-200, 200ms))';
        expect(resolveCssVars(child, token)).toBe('200ms');
        parent.style.setProperty('--durusu-sys-duration-200', '180ms');
        expect(resolveCssVars(child, token)).toBe('180ms');
        child.style.setProperty('--duc-x-duration', '90ms');
        expect(resolveCssVars(child, token)).toBe('90ms');
        parent.remove();
    });

    it('leaves a reference nothing sets, without a fallback, as written', () => {
        const element = document.createElement('div');
        expect(resolveCssVars(element, 'var(--missing)')).toBe('var(--missing)');
        expect(resolveCssVars(element, 'ease-out')).toBe('ease-out');
    });
});
