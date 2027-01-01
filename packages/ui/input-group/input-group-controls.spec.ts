// @vitest-environment jsdom
// Every control that sits in an input group's box, laid out by the group in the same way.
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { compileString } from 'sass';
import { afterEach, describe, expect, it } from 'vitest';
import { ChipsModule } from '@durusu/ui/chips';
import { ComboboxModule } from '@durusu/ui/combobox';
import { FieldModule } from '@durusu/ui/field';
import { InputModule } from '@durusu/ui/input';
import { SelectModule } from '@durusu/ui/select';
import { TreeselectModule } from '@durusu/ui/treeselect';
import { InputGroupModule } from './input-group-module';

const CONTROL = 'duc-input-group__control';

@Component({
    imports: [
        ChipsModule,
        ComboboxModule,
        FieldModule,
        InputGroupModule,
        InputModule,
        SelectModule,
        TreeselectModule
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <durusu-input-group><label fieldLabel>A</label><input durusuInput /></durusu-input-group>
        <durusu-input-group
            ><label fieldLabel>B</label><textarea durusuInput></textarea>
        </durusu-input-group>
        <durusu-input-group
            ><label fieldLabel>C</label
            ><select nativeSelect></select>
        </durusu-input-group>
        <durusu-input-group><label fieldLabel>D</label><durusu-select /></durusu-input-group>
        <durusu-input-group
            ><label fieldLabel>E</label><durusu-combobox [options]="[]"
        /></durusu-input-group>
        <durusu-input-group
            ><label fieldLabel>F</label><durusu-treeselect [nodes]="[]"
        /></durusu-input-group>
        <durusu-input-group
            ><label fieldLabel>G</label><durusu-chip-grid><input chipInput /></durusu-chip-grid>
        </durusu-input-group>
        <input id="alone" durusuInput />
    `
})
class Controls {}

afterEach(() => {
    for (const element of Array.from(document.body.children)) element.remove();
});

describe('the controls of an input group', () => {
    it('all carry the class the group lays them out by, and only in a group', () => {
        const fixture = TestBed.createComponent(Controls);
        fixture.detectChanges();
        const root = fixture.nativeElement as HTMLElement;
        const groups = Array.from(root.querySelectorAll('durusu-input-group'));
        const marked = groups.map(group => group.querySelector(`:scope > .${CONTROL}`)?.localName);
        expect(marked).toEqual([
            'input',
            'textarea',
            'select',
            'durusu-select',
            'durusu-combobox',
            'durusu-treeselect',
            'durusu-chip-grid'
        ]);
        expect(root.querySelector('#alone')?.classList).not.toContain(CONTROL);
    });
});

describe('the stylesheets of an input group and its controls', () => {
    const compile = (path: string) =>
        compileString(`@use "${path}";`, {
            url: new URL(`file://${__dirname}/spec.scss`),
            loadPaths: [`${__dirname}/../../../node_modules`]
        }).css;
    const group = compile('./input-group');

    it('lay out every control alike, none by a class of its own', () => {
        expect(group).not.toMatch(/\.duc-input(?![\w-])/);
        expect(group).toMatch(
            /--label-inside > \.duc-input-group__control \{[^}]*padding-block:[^}]*line-height:/
        );
        expect(group).toMatch(/--dividers-full > \.duc-input-group__control,/);
    });

    it('space the row with a gap, which an element a browser extension adds cannot move', () => {
        expect(group).toMatch(/column-gap: var\(--_duc-input-group-gap\)/);
        // No rule counts just any sibling, as `* + *` does.
        expect(group).not.toMatch(/\* [+~]|[+~] \*/);
    });

    it('hold the space round a textarea’s text in its edge, so text never scrolls into it', () => {
        const input = compile('../input/input');
        expect(input).toMatch(
            /textarea\.duc-input--bare \{\s*border-block: [^;]* solid transparent;\s*\}/
        );
        // Forced colours paint a transparent edge.
        expect(input).toMatch(/textarea\.duc-input--bare \{\s*border-block-color: Canvas/);
        const rules = [...group.matchAll(/[^{}]*> textarea\.duc-input-group__control \{([^}]*)\}/g)]
            .map(([, body]) => body ?? '')
            .filter(body => body.includes('padding'));
        // One for each size, for a label inside the box.
        expect(rules).toHaveLength(3);
        for (const rule of rules) {
            expect(rule).toMatch(/padding-block: 0;/);
            expect(rule).toMatch(/border-block-start-width:/);
        }
    });

    it.each([
        ['../select/select', 'duc-select', ['icon', 'clear']],
        ['../combobox/combobox', 'duc-combobox', ['toggle', 'clear']],
        ['../treeselect/treeselect', 'duc-treeselect', ['icon', 'clear']]
    ])('centre the icons of %s in the box', (path, block, icons) => {
        const css = compile(path);
        for (const icon of icons) {
            expect(css).toMatch(
                new RegExp(
                    `\\.${block}__${icon}[^{}]*\\{[^}]*translate: 0 var\\(--_duc-field-box-shift`
                )
            );
        }
    });
});
