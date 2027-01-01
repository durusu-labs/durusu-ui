import { Linter } from 'eslint';
import tseslint from 'typescript-eslint';
import { describe, expect, it } from 'vitest';
import { durusuNaming } from './naming.mjs';

/** The messages the naming syntax rule has for some code. */
function messages(code: string): string[] {
    const [{ rules }] = durusuNaming({ layer: 'ui' }) as [{ rules: Linter.RulesRecord }];
    return new Linter()
        .verify(code, {
            languageOptions: { parser: tseslint.parser as Linter.Parser },
            rules: { 'no-restricted-syntax': rules['no-restricted-syntax'] }
        } as Linter.Config)
        .map(({ message }) => message);
}

describe('one behaviour, one name', () => {
    it.each([
        ['trackBy', 'class A { readonly track = input<(index: number) => unknown>(); }'],
        ['dividers', 'class A { readonly divided = input(true); }'],
        ['current', 'class A { readonly active = input(false); }'],
        ['current', "class A { readonly on = input(false, { alias: 'active' }); }"],
        ['top-end', "export type BadgePosition = 'top end' | 'bottom end';"],
        ['below', "export type StepperLabelPosition = 'end' | 'bottom';"],
        [
            'selectionChange',
            'class A { readonly value = model<string>(); readonly change = output<string>(); }'
        ],
        ['opened', 'class A { readonly closed = output<void>(); }'],
        ['opened', 'class A { readonly dialogClosed = output<void>(); }'],
        ['Labels', 'export interface AlertConfig { dismissLabel: string; }'],
        ['Labels', 'export interface RatingConfig { starLabel: (score: number) => string; }']
    ])('asks for %s: %s', (name, code) => {
        const found = messages(code);
        expect(found).not.toEqual([]);
        expect(found[0]).toContain(name);
    });

    it.each([
        'class A { readonly trackBy = input<(item: string) => unknown>(); }',
        "export type DrawerPosition = 'start' | 'end' | 'top' | 'bottom';",
        // An on/off control.
        'class A { readonly checked = model(false); readonly change = output<boolean>(); }',
        'class A { readonly opened = output<void>(); readonly closed = output<void>(); }',
        "export interface CopyButtonConfig { showLabel: boolean; floatLabel: 'auto' | 'always'; }",
        'export interface AlertLabels { dismissLabel: string; }'
    ])('accepts %s', code => {
        expect(messages(code)).toEqual([]);
    });
});
