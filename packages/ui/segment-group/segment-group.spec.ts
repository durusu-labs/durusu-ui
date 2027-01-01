// @vitest-environment jsdom

import { ChangeDetectionStrategy, Component, Provider, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormsModule, ReactiveFormsModule } from '@angular/forms';
import { fileURLToPath } from 'node:url';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { MockResizeObserver } from '@durusu/base/testing';
import { Orientation, Size } from '@durusu/ui/common';
import { FieldModule } from '@durusu/ui/field';
import { Segment } from './segment';
import { SegmentGroup } from './segment-group';
import { provideSegmentGroupConfig } from './segment-group-config';
import {
    duplicateSegmentValueWarning,
    segmentCountWarning,
    sharedSegmentNameWarning,
    unmatchedSegmentValueWarning,
    unnamedSegmentGroupWarning,
    unnamedSegmentWarning
} from './segment-group-errors';
import { SegmentGroupModule } from './segment-group-module';
import { SegmentChange } from './segment-group-types';

afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
});

function render<T>(component: Type<T>, providers: Provider[] = []) {
    TestBed.configureTestingModule({ providers });
    const fixture: ComponentFixture<T> = TestBed.createComponent(component);
    document.body.appendChild(fixture.nativeElement as HTMLElement);
    fixture.detectChanges();
    TestBed.tick();
    const root = fixture.nativeElement as HTMLElement;
    const group = () => root.querySelector<HTMLElement>('durusu-segment-group') as HTMLElement;
    const segments = () => [...root.querySelectorAll<HTMLElement>('durusu-segment')];
    const radios = () => [...root.querySelectorAll<HTMLInputElement>('.duc-segment__input')];
    const radio = (name: string) => {
        const found = segments().find(
            item =>
                item.textContent.trim() === name ||
                item.querySelector('input')?.getAttribute('aria-label') === name
        );
        if (!found) throw new Error(`No segment "${name}".`);
        return found.querySelector('input') as HTMLInputElement;
    };
    const set = (update: (host: T) => void) => {
        update(fixture.componentInstance);
        fixture.detectChanges();
        TestBed.tick();
    };
    const choose = (name: string) => {
        radio(name).click();
        fixture.detectChanges();
    };
    return {
        fixture,
        host: fixture.componentInstance,
        root,
        group,
        segments,
        radios,
        radio,
        set,
        choose
    };
}

/** Silences and records development warnings. */
const silence = () => vi.spyOn(console, 'warn').mockImplementation(() => undefined);

@Component({
    imports: [SegmentGroup, Segment],
    template: `
        <durusu-segment-group
            aria-label="View"
            [size]="size()"
            [orientation]="orientation()"
            [fill]="fill()"
            [disabled]="disabled()"
            [name]="name()"
            [(value)]="view"
            (selectionChange)="changes.push($event)"
        >
            @if (shown()) {
                <durusu-segment value="list">List</durusu-segment>
                <durusu-segment value="board" [disabled]="boardDisabled()">Board</durusu-segment>
                <durusu-segment value="calendar">Calendar</durusu-segment>
            }
        </durusu-segment-group>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Views {
    readonly shown = signal(true);
    readonly view = signal<string | null>('board');
    readonly size = signal<Size | undefined>(undefined);
    readonly orientation = signal<Orientation>('horizontal');
    readonly fill = signal(false);
    readonly disabled = signal(false);
    readonly boardDisabled = signal(false);
    readonly name = signal<string | undefined>(undefined);
    readonly changes: SegmentChange<string | null>[] = [];
}

describe('SegmentGroup', () => {
    it('is a radio group of native radios that share one name', () => {
        const { group, radios } = render(Views);
        expect(group().getAttribute('role')).toBe('radiogroup');
        expect(group().getAttribute('aria-orientation')).toBe('horizontal');
        expect(radios().map(item => item.type)).toEqual(['radio', 'radio', 'radio']);
        const names = new Set(radios().map(item => item.name));
        expect(names.size).toBe(1);
        expect([...names][0]).toMatch(/^duc-segment-group/);
        expect(radios().map(item => item.value)).toEqual(['list', 'board', 'calendar']);
    });

    it('checks the segment whose value is the group’s', () => {
        const { radios, segments, set } = render(Views);
        expect(radios().map(item => item.checked)).toEqual([false, true, false]);
        expect(segments()[1]?.classList).toContain('duc-segment--checked');
        set(host => host.view.set('calendar'));
        expect(radios().map(item => item.checked)).toEqual([false, false, true]);
        expect(segments()[1]?.classList).not.toContain('duc-segment--checked');
    });

    it('takes the value of the segment the user chooses, and says so once', () => {
        const { host, choose, radios } = render(Views);
        choose('Calendar');
        expect(host.view()).toBe('calendar');
        expect(host.changes).toHaveLength(1);
        expect(host.changes[0]?.value).toBe('calendar');
        expect(host.changes[0]?.source).toBeInstanceOf(Segment);
        expect(radios().map(item => item.checked)).toEqual([false, false, true]);
        choose('Calendar');
        expect(host.changes).toHaveLength(1);
    });

    it('cannot be emptied: choosing the chosen segment keeps it', () => {
        const { host, choose } = render(Views);
        choose('Board');
        expect(host.view()).toBe('board');
        expect(host.changes).toHaveLength(0);
    });

    it('takes its size from the input, else the config', () => {
        const { group, set } = render(Views, [provideSegmentGroupConfig({ size: 'large' })]);
        expect(group().classList).toContain('duc-segment-group--large');
        set(host => host.size.set('small'));
        expect(group().classList).toContain('duc-segment-group--small');
        expect(group().classList).not.toContain('duc-segment-group--large');
    });

    it('stacks when vertical and stretches with fill', () => {
        const { group, set } = render(Views);
        set(host => {
            host.orientation.set('vertical');
            host.fill.set(true);
        });
        expect(group().classList).toContain('duc-segment-group--vertical');
        expect(group().classList).toContain('duc-segment-group--fill');
        expect(group().getAttribute('aria-orientation')).toBe('vertical');
    });

    it('disables every radio when disabled, and one when its segment is', () => {
        const { group, radios, segments, set } = render(Views);
        set(host => host.boardDisabled.set(true));
        expect(radios().map(item => item.disabled)).toEqual([false, true, false]);
        expect(segments()[1]?.classList).toContain('duc-segment--disabled');
        set(host => host.disabled.set(true));
        expect(radios().every(item => item.disabled)).toBe(true);
        expect(group().getAttribute('aria-disabled')).toBe('true');
        expect(group().classList).toContain('duc-segment-group--disabled');
    });

    it('uses the name it is given', () => {
        const { radios, set } = render(Views);
        set(host => host.name.set('view'));
        expect(radios().every(item => item.name === 'view')).toBe(true);
    });

    it('shows the first segment that can be chosen when the value matches none, and warns', () => {
        const warn = silence();
        const { host, radios, set } = render(Views);
        set(host => {
            host.boardDisabled.set(true);
            host.view.set('gone');
        });
        expect(radios().map(item => item.checked)).toEqual([true, false, false]);
        expect(host.view()).toBe('gone');
        expect(warn).toHaveBeenCalledWith(unmatchedSegmentValueWarning(), expect.anything());
    });

    it('holds an indicator that assistive technology does not see', () => {
        const { group } = render(Views);
        const indicator = group().querySelector('.duc-segment-group__indicator');
        expect(indicator?.getAttribute('aria-hidden')).toBe('true');
        // Nothing is laid out in jsdom, so the chosen segment draws the indicator itself.
        expect(group().classList).not.toContain('duc-segment-group--measured');
    });

    /** Lays an element out at a rectangle of the page, as jsdom lays nothing out. */
    const place = (element: HTMLElement, left: number, top: number, width: number, height = 30) => {
        Object.defineProperties(element, {
            offsetWidth: { value: Math.round(width), configurable: true },
            offsetHeight: { value: height, configurable: true },
            clientWidth: { value: Math.round(width), configurable: true },
            clientLeft: { value: 0, configurable: true },
            clientTop: { value: 0, configurable: true }
        });
        element.getBoundingClientRect = () => new DOMRect(left, top, width, height);
    };
    const indicatorValue = (group: HTMLElement, name: string) =>
        group.style.getPropertyValue(`--_duc-segment-group-indicator-${name}`);

    it('puts the indicator under the chosen segment once its box is known', () => {
        const { group, segments, set } = render(Views);
        const [list, board, calendar] = segments() as [HTMLElement, HTMLElement, HTMLElement];
        place(group(), 100, 40, 210, 34);
        place(list, 102, 42, 50);
        place(board, 152, 42, 64);
        place(calendar, 216, 42, 88);
        set(host => host.view.set('calendar'));
        expect(group().classList).toContain('duc-segment-group--measured');
        expect(indicatorValue(group(), 'x')).toBe('116px');
        expect(indicatorValue(group(), 'y')).toBe('2px');
        expect(indicatorValue(group(), 'width')).toBe('88px');
        set(host => host.view.set('list'));
        expect(indicatorValue(group(), 'x')).toBe('2px');
        expect(indicatorValue(group(), 'height')).toBe('30px');
    });

    it('measures the indicator to a fraction of a pixel', () => {
        const { group, segments, set } = render(Views);
        const [list, board, calendar] = segments() as [HTMLElement, HTMLElement, HTMLElement];
        place(group(), 0, 0, 300, 34);
        place(list, 2, 2, 98.67);
        place(board, 100.67, 2, 98.67);
        place(calendar, 199.33, 2, 98.67);
        set(host => host.view.set('calendar'));
        expect(indicatorValue(group(), 'x')).toBe('199.33px');
        expect(indicatorValue(group(), 'width')).toBe('98.67px');
    });

    it('measures from the start edge where text runs right to left', () => {
        const { group, segments, set } = render(Views);
        const [list, board, calendar] = segments() as [HTMLElement, HTMLElement, HTMLElement];
        group().style.direction = 'rtl';
        place(group(), 0, 0, 206, 34);
        place(calendar, 2, 2, 88);
        place(board, 90, 2, 64);
        place(list, 154, 2, 50);
        set(host => host.view.set('calendar'));
        // 114 pixels lie between the group's right edge and the segment's.
        expect(indicatorValue(group(), 'x')).toBe('116px');
        set(host => host.view.set('list'));
        expect(indicatorValue(group(), 'x')).toBe('2px');
    });

    it('measures through a scaled ancestor', () => {
        const { group, segments, set } = render(Views);
        const [list, board] = segments() as [HTMLElement, HTMLElement];
        place(group(), 0, 0, 200, 34);
        place(list, 2, 2, 50);
        place(board, 52, 2, 64);
        // Half size on screen: every rectangle is halved, the layout sizes are not.
        group().getBoundingClientRect = () => new DOMRect(0, 0, 100, 17);
        board.getBoundingClientRect = () => new DOMRect(26, 1, 32, 15);
        set(host => host.view.set('list'));
        set(host => host.view.set('board'));
        expect(indicatorValue(group(), 'x')).toBe('52px');
        expect(indicatorValue(group(), 'y')).toBe('2px');
        expect(indicatorValue(group(), 'width')).toBe('64px');
        expect(indicatorValue(group(), 'height')).toBe('30px');
    });

    it('drops the indicator when no segment can be chosen', () => {
        silence();
        const { group, segments, set } = render(Views);
        const [, board] = segments() as [HTMLElement, HTMLElement];
        place(group(), 0, 0, 200, 34);
        place(board, 52, 2, 64);
        set(host => host.view.set('list'));
        set(host => host.view.set('board'));
        expect(group().classList).toContain('duc-segment-group--measured');
        set(host => {
            host.shown.set(false);
        });
        expect(group().classList).not.toContain('duc-segment-group--measured');
    });

    it('follows a resize at once, with the slide off for that move', () => {
        MockResizeObserver.instances.length = 0;
        vi.stubGlobal('ResizeObserver', MockResizeObserver);
        const { group, segments, set } = render(Views);
        const [, board] = segments() as [HTMLElement, HTMLElement];
        place(group(), 0, 0, 200, 34);
        place(board, 52, 2, 64);
        set(host => host.view.set('list'));
        set(host => host.view.set('board'));
        expect(indicatorValue(group(), 'x')).toBe('52px');
        const indicator = group().querySelector<HTMLElement>(
            '.duc-segment-group__indicator'
        ) as HTMLElement;
        const transitions: string[] = [];
        const setProperty = group().style.setProperty.bind(group().style);
        vi.spyOn(group().style, 'setProperty').mockImplementation((name, value) => {
            transitions.push(indicator.style.transition);
            setProperty(name, value);
        });
        place(group(), 0, 0, 260, 34);
        place(board, 72, 2, 84);
        for (const observer of MockResizeObserver.instances) observer.deliver(group());
        // Written during the callback, before any render of ours, with the slide off.
        expect(indicatorValue(group(), 'x')).toBe('72px');
        expect(indicatorValue(group(), 'width')).toBe('84px');
        expect(transitions.length).toBeGreaterThan(0);
        expect(new Set(transitions)).toEqual(new Set(['none']));
        expect(indicator.style.transition).toBe('');
        vi.unstubAllGlobals();
    });

    it('slides to another segment, and follows the same one with no slide', () => {
        const { group, segments, set } = render(Views);
        const [list, board] = segments() as [HTMLElement, HTMLElement];
        place(group(), 0, 0, 200, 34);
        place(list, 2, 2, 50);
        place(board, 52, 2, 64);
        set(host => host.view.set('list'));
        const indicator = group().querySelector<HTMLElement>(
            '.duc-segment-group__indicator'
        ) as HTMLElement;
        const writes: string[] = [];
        const setProperty = group().style.setProperty.bind(group().style);
        vi.spyOn(group().style, 'setProperty').mockImplementation((name, value) => {
            writes.push(indicator.style.transition);
            setProperty(name, value);
        });
        set(host => host.view.set('board'));
        expect(writes).not.toContain('none');
        // The size steps, so the chosen segment moves with no choice made.
        place(board, 58, 2, 76);
        set(host => host.size.set('large'));
        expect(writes).toContain('none');
        expect(indicatorValue(group(), 'x')).toBe('58px');
    });

    it('takes no rounding of the layout for a scale', () => {
        const { group, segments, set } = render(Views);
        const [list, board] = segments() as [HTMLElement, HTMLElement];
        group().style.width = '200.4px';
        place(group(), 0, 0, 200.4, 34);
        place(list, 2, 2, 50);
        place(board, 150, 2, 48.4);
        set(host => host.view.set('list'));
        set(host => host.view.set('board'));
        expect(indicatorValue(group(), 'x')).toBe('150px');
        expect(indicatorValue(group(), 'width')).toBe('48.4px');
    });

    it('watches each segment, whose label can change with no resize of the group', () => {
        MockResizeObserver.instances.length = 0;
        vi.stubGlobal('ResizeObserver', MockResizeObserver);
        const { group, segments } = render(Views);
        const watched = MockResizeObserver.instances.flatMap(observer => [
            ...observer.observed.keys()
        ]);
        expect(watched).toContain(group());
        for (const segment of segments()) expect(watched).toContain(segment);
        vi.unstubAllGlobals();
    });
});

describe('a segment group whose value matches no segment', () => {
    it('takes the value of the segment it shows as chosen when the user presses it', () => {
        silence();
        const { host, radios, choose } = render(Views, []);
        host.view.set('gone');
        TestBed.tick();
        expect(radios().map(item => item.checked)).toEqual([true, false, false]);
        // The browser already shows it checked, so the press fires a click and no change.
        choose('List');
        expect(host.view()).toBe('list');
        expect(host.changes.map(event => event.value)).toEqual(['list']);
        choose('List');
        expect(host.changes.length).toBe(1);
        // Space on a checked radio fires no click in every browser.
        host.view.set('gone');
        TestBed.tick();
        radios()[0]?.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true }));
        expect(host.view()).toBe('list');
        expect(host.changes.length).toBe(2);
    });
});

describe('a segment group in a native form', () => {
    @Component({
        imports: [SegmentGroup, Segment],
        template: `
            <form>
                <durusu-segment-group aria-label="View" name="view" [(value)]="view">
                    <durusu-segment value="list">List</durusu-segment>
                    <durusu-segment value="board">Board</durusu-segment>
                </durusu-segment-group>
                <input type="radio" [attr.name]="other()" />
            </form>
        `,
        changeDetection: ChangeDetectionStrategy.OnPush
    })
    class InForm {
        readonly view = signal('board');
        readonly other = signal('else');
    }

    it('keeps the chosen segment through a reset, and posts it', () => {
        const { root, radios, choose } = render(InForm);
        const form = root.querySelector('form') as HTMLFormElement;
        expect(radios().map(item => item.hasAttribute('checked'))).toEqual([false, true]);
        choose('List');
        expect(radios().map(item => item.hasAttribute('checked'))).toEqual([true, false]);
        form.reset();
        expect(radios().map(item => item.checked)).toEqual([true, false]);
        expect(new FormData(form).get('view')).toBe('list');
    });

    it('warns when a radio outside the group shares its name', () => {
        const warn = silence();
        TestBed.configureTestingModule({});
        const fixture = TestBed.createComponent(InForm);
        fixture.componentInstance.other.set('view');
        document.body.appendChild(fixture.nativeElement as HTMLElement);
        fixture.detectChanges();
        TestBed.tick();
        expect(warn).toHaveBeenCalledWith(sharedSegmentNameWarning('view'), expect.anything());
    });
});

describe('a segment group of object values', () => {
    interface Plan {
        readonly id: number;
        readonly name: string;
    }

    @Component({
        imports: [SegmentGroup, Segment],
        template: `
            <durusu-segment-group aria-label="Plan" [compareWith]="sameId" [(value)]="plan">
                @for (each of plans(); track each.id) {
                    <durusu-segment [value]="each">{{ each.name }}</durusu-segment>
                }
            </durusu-segment-group>
        `,
        changeDetection: ChangeDetectionStrategy.OnPush
    })
    class Plans {
        readonly plans = signal<readonly Plan[]>([
            { id: 1, name: 'Free' },
            { id: 2, name: 'Team' }
        ]);
        readonly plan = signal<Plan>({ id: 2, name: 'Team' });
        readonly sameId = (first: Plan | null, second: Plan | null) => first?.id === second?.id;
    }

    it('matches a copy of a value by compareWith, with no warning', () => {
        const warn = silence();
        const { radios, set } = render(Plans);
        expect(radios().map(item => item.checked)).toEqual([false, true]);
        // The list arrives again as new objects.
        set(host => {
            host.plans.set([
                { id: 1, name: 'Free' },
                { id: 2, name: 'Team' }
            ]);
        });
        expect(radios().map(item => item.checked)).toEqual([false, true]);
        expect(warn.mock.calls.map(call => String(call[0]))).toEqual([]);
    });

    it('warns when two segments have the same value, and never takes the second', () => {
        const warn = silence();
        const { host, radios, choose, set } = render(Plans);
        set(each => {
            each.plans.set([
                { id: 2, name: 'Team' },
                { id: 2, name: 'Team again' }
            ]);
        });
        expect(warn).toHaveBeenCalledWith(duplicateSegmentValueWarning(), expect.anything());
        const before = host.plan();
        choose('Team again');
        expect(host.plan()).toBe(before);
        expect(radios().map(item => item.checked)).toEqual([true, false]);
    });
});

@Component({
    imports: [SegmentGroupModule, ReactiveFormsModule, FormsModule, FieldModule],
    template: `
        <durusu-field>
            <label fieldLabel>Billing</label>
            <durusu-segment-group [formControl]="billing">
                <durusu-segment value="monthly">Monthly</durusu-segment>
                <durusu-segment value="yearly">Yearly</durusu-segment>
            </durusu-segment-group>
            <durusu-hint>Yearly saves two months.</durusu-hint>
        </durusu-field>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Billing {
    readonly billing = new FormControl('monthly', { nonNullable: true });
}

describe('a segment group in a form and a field', () => {
    it('writes, reads and disables with its control', () => {
        const { host, radios, choose, set } = render(Billing);
        expect(radios().map(item => item.checked)).toEqual([true, false]);
        choose('Yearly');
        expect(host.billing.value).toBe('yearly');
        expect(host.billing.dirty).toBe(true);
        set(host => host.billing.setValue('monthly'));
        expect(radios().map(item => item.checked)).toEqual([true, false]);
        set(host => host.billing.disable());
        expect(radios().every(item => item.disabled)).toBe(true);
    });

    it('is touched once focus leaves a segment', () => {
        const { host, radio } = render(Billing);
        expect(host.billing.touched).toBe(false);
        radio('Monthly').dispatchEvent(new FocusEvent('blur'));
        expect(host.billing.touched).toBe(true);
    });

    it('is named by the field’s label and described by its hint', () => {
        const { group, root } = render(Billing);
        const label = root.querySelector('label[fieldLabel]') as HTMLElement;
        const hint = root.querySelector('durusu-hint') as HTMLElement;
        expect(group().getAttribute('aria-labelledby')).toBe(label.id);
        expect(group().getAttribute('aria-describedby')).toBe(hint.id);
    });
});

@Component({
    imports: [SegmentGroup, Segment],
    template: `
        <durusu-segment-group value="a">
            <durusu-segment value="a" aria-label="Grid"><svg></svg></durusu-segment>
            @if (extra()) {
                <durusu-segment value="b"><svg></svg></durusu-segment>
            }
        </durusu-segment-group>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Faulty {
    readonly extra = signal(true);
}

describe('development warnings', () => {
    it('names an unnamed group, a nameless segment and a group of one', () => {
        const warn = silence();
        render(Faulty);
        const messages = warn.mock.calls.map(call => String(call[0]));
        expect(messages).toContain(unnamedSegmentGroupWarning());
        expect(messages).toContain(unnamedSegmentWarning());
        expect(messages).not.toContain(segmentCountWarning(2));
    });

    it('counts one segment as too few', () => {
        const warn = silence();
        TestBed.configureTestingModule({});
        const fixture = TestBed.createComponent(Faulty);
        fixture.componentInstance.extra.set(false);
        document.body.appendChild(fixture.nativeElement as HTMLElement);
        fixture.detectChanges();
        TestBed.tick();
        expect(warn.mock.calls.map(call => String(call[0]))).toContain(segmentCountWarning(1));
    });

    it('gives an icon-only segment’s name to its radio', () => {
        silence();
        const { radio, segments } = render(Faulty);
        expect(radio('Grid').getAttribute('aria-label')).toBe('Grid');
        expect(segments()[0]?.hasAttribute('aria-label')).toBe(false);
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const options = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the segment group stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./segment-group.scss'), {
            ...options,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('reads only tokens it defines', () => {
        expect(css).not.toMatch(/var\(--duc-segment-group-[a-z0-9-]+\)/);
    });

    it('takes each size’s height from the control ladder', () => {
        expect(css).toContain('var(--duc-segment-group-small-height, 2rem)');
        expect(css).toContain('var(--duc-segment-group-medium-height, 2.25rem)');
        expect(css).toContain('var(--duc-segment-group-large-height, 2.5rem)');
    });

    it('places the indicator from the measured box and slides it only once placed', () => {
        expect(css).toMatch(
            /\.duc-segment-group__indicator \{[^}]*translate: calc\(var\(--_duc-segment-group-indicator-x\) \* var\(--_duc-segment-group-direction, 1\)\) var\(--_duc-segment-group-indicator-y\);/
        );
        expect(css).toMatch(
            /\.duc-segment-group:dir\(rtl\) \{\s*--_duc-segment-group-direction: -1;/
        );
        expect(css).toMatch(/\.duc-segment-group__indicator \{[^}]*display: none;/);
        expect(css).toMatch(
            /\.duc-segment-group--animated > \.duc-segment-group__indicator \{\s*transition:/
        );
    });

    it('lets the chosen segment draw the indicator until it is placed', () => {
        expect(css).toMatch(
            /\.duc-segment-group:not\(\.duc-segment-group--measured\) > \.duc-segment--checked \{\s*background-color: var\(--duc-segment-group-indicator-color,/
        );
    });

    it('cuts a long label with an ellipsis, whose line has to be a block', () => {
        expect(css).toMatch(/\.duc-segment__content:not\(:has\(> \*\)\) \{\s*display: block;/);
    });

    it('keeps the choice in forced colours', () => {
        expect(css).toMatch(/@media \(forced-colors: active\)/);
        expect(css).toContain('SelectedItem');
    });
});

describe('segment group overrides', () => {
    const themeOnly = (body: string) =>
        compileString(`@use 'segment-group/segment-group-theme' as segment;\n${body}`, options).css;

    it('writes a known token on the rule it is in', () => {
        const css = themeOnly(`.t { @include segment.overrides((track-padding: 2px)); }`);
        expect(css).toMatch(/\.t \{[^}]*--duc-segment-group-track-padding: 2px/);
    });

    it('fails the build on an unknown token', () => {
        expect(() => themeOnly(`@include segment.overrides((divider-color: red));`)).toThrow(
            /is not one of the component's tokens/
        );
    }, 30_000);
});
