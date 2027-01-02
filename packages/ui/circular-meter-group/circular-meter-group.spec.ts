import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { MeterFormat } from '@durusu/base/meter';
import { Size } from '@durusu/ui/common';
import {
    MeterItem,
    MeterItemIcon,
    MeterGroupLegendPosition,
    provideMeterGroupLabels
} from '@durusu/ui/meter-group';
import { CircularMeterLabelPosition } from '@durusu/ui/circular-meter';
import { Tooltip } from '@durusu/ui/tooltip';
import { CircularMeterGroup } from './circular-meter-group';
import { provideCircularMeterGroupConfig } from './circular-meter-group-config';
import { CircularMeterGroupModule } from './circular-meter-group-module';

/** Returns `value`, or fails the test naming what was missing. */
function present<T>(value: T | null | undefined, what: string): T {
    if (value === null || value === undefined) throw new Error(`Expected ${what}, found none.`);
    return value;
}

/** Silences `console.warn` and returns the warnings so far. */
function captureWarnings(): () => string[] {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    return () => spy.mock.calls.map(call => String(call[0]));
}

afterEach(() => {
    vi.restoreAllMocks();
});

function render<T>(type: new () => T, providers: unknown[] = []) {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: providers as never[] });
    const fixture = TestBed.createComponent(type);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const update = (change: (host: T) => void) => {
        change(fixture.componentInstance);
        fixture.detectChanges();
    };
    return { fixture, root, host: fixture.componentInstance, update };
}

interface Part {
    label: string;
    value: number;
    other?: boolean;
    valueText?: string;
}

@Component({
    selector: 'durusu-circular-meter-group-test-host',
    imports: [CircularMeterGroup, MeterItem, MeterItemIcon],
    template: `
        <durusu-circular-meter-group
            [min]="min()"
            [max]="max()"
            [format]="format()"
            [label]="label()"
            [aria-label]="ariaLabel()"
            [aria-labelledby]="ariaLabelledby()"
            [showValue]="showValue()"
            [legend]="legend()"
            [size]="size()"
            [labelPosition]="labelPosition()"
        >
            @for (part of parts(); track part.label) {
                <durusu-meter-item
                    [label]="part.label"
                    [value]="part.value"
                    [other]="!!part.other"
                    [valueText]="part.valueText"
                >
                    @if (part.label === 'Photos') {
                        <ng-template meterItemIcon><svg class="photo-icon"></svg></ng-template>
                    }
                </durusu-meter-item>
            }
        </durusu-circular-meter-group>
    `
})
class CircularMeterGroupTestHost {
    readonly min = signal(0);
    readonly max = signal(100);
    readonly format = signal<MeterFormat | undefined>(undefined);
    readonly label = signal<string | undefined>('Storage');
    readonly ariaLabel = signal<string | undefined>(undefined);
    readonly ariaLabelledby = signal<string | undefined>(undefined);
    readonly showValue = signal<boolean | undefined>(undefined);
    readonly legend = signal<MeterGroupLegendPosition | undefined>(undefined);
    readonly size = signal<Size | undefined>(undefined);
    readonly labelPosition = signal<CircularMeterLabelPosition | undefined>(undefined);
    readonly parts = signal<Part[]>([
        { label: 'Photos', value: 40 },
        { label: 'Videos', value: 25 },
        { label: 'Apps', value: 10 }
    ]);
}

const groupOf = (root: HTMLElement) =>
    present(root.querySelector<HTMLElement>('durusu-circular-meter-group'), 'group');
const all = (root: HTMLElement, part: string) =>
    Array.from(root.querySelectorAll<HTMLElement>(`.duc-circular-meter-group__${part}`));
const arcsOf = (root: HTMLElement) => all(root, 'arc');
const metersOf = (root: HTMLElement) => all(root, 'meter');
const text = (element: Element | null | undefined) => element?.textContent?.trim() ?? '';
const prop = (element: Element | undefined, name: string) =>
    (element as HTMLElement | undefined)?.style.getPropertyValue(name);

/** Renders the test host and lets the ring appear, so its arcs take their lengths. */
async function renderShown(providers: unknown[] = []) {
    const rendered = render(CircularMeterGroupTestHost, providers);
    await rendered.fixture.whenStable();
    rendered.fixture.detectChanges();
    return rendered;
}

describe('CircularMeterGroup', () => {
    it('is a group named by its label, described by its total', () => {
        const { root } = render(CircularMeterGroupTestHost);
        const group = groupOf(root);
        expect(group.getAttribute('role')).toBe('group');
        const labelledBy = present(group.getAttribute('aria-labelledby'), 'aria-labelledby');
        expect(text(root.querySelector(`#${labelledBy}`))).toBe('Storage');
        const describedBy = present(group.getAttribute('aria-describedby'), 'aria-describedby');
        expect(text(root.querySelector(`#${describedBy}`))).toBe('75');
        expect(
            root.querySelector('.duc-circular-meter-group__drawing')?.getAttribute('aria-hidden')
        ).toBe('true');
        expect(
            root.querySelector('.duc-circular-meter-group__text')?.getAttribute('aria-hidden')
        ).toBe('true');
    });

    it('takes an aria-label without a visible label, and aria-labelledby over both', () => {
        const { root, update } = render(CircularMeterGroupTestHost);
        update(host => {
            host.label.set(undefined);
            host.ariaLabel.set('Disk');
        });
        const group = groupOf(root);
        expect(group.getAttribute('aria-label')).toBe('Disk');
        expect(group.hasAttribute('aria-labelledby')).toBe(false);
        update(host => {
            host.label.set('Storage');
            host.ariaLabelledby.set('heading');
        });
        expect(group.getAttribute('aria-labelledby')).toBe('heading');
    });

    it('is a meter per part, named by its label, with its drawn length', () => {
        const meters = metersOf(render(CircularMeterGroupTestHost).root);
        expect(meters.map(meter => meter.getAttribute('role'))).toEqual([
            'meter',
            'meter',
            'meter'
        ]);
        expect(meters.map(meter => meter.getAttribute('aria-label'))).toEqual([
            'Photos',
            'Videos',
            'Apps'
        ]);
        const first = present(meters[0], 'meter');
        expect(first.getAttribute('aria-valuemin')).toBe('0');
        expect(first.getAttribute('aria-valuemax')).toBe('100');
        expect(first.getAttribute('aria-valuenow')).toBe('40');
        expect(first.getAttribute('aria-valuetext')).toBe('40');
    });

    it('says a part’s own value text', () => {
        const { root, update } = render(CircularMeterGroupTestHost);
        update(host => host.parts.set([{ label: 'Meetings', value: 14, valueText: '14 hours' }]));
        expect(metersOf(root)[0]?.getAttribute('aria-valuetext')).toBe('14 hours');
    });

    it('lays the arcs end to end from the top once the ring appears', async () => {
        const { root } = await renderShown();
        const arcs = arcsOf(root);
        expect(arcs.map(arc => prop(arc, '--_from'))).toEqual(['0', '40', '65']);
        expect(arcs.map(arc => prop(arc, '--_length'))).toEqual(['40', '25', '10']);
        expect(prop(groupOf(root), '--_taken')).toBe('0.75');
    });

    it('colours parts by place, and "Other" in its own colour', async () => {
        const { root, update } = await renderShown();
        update(host =>
            host.parts.set([
                { label: 'A', value: 10 },
                { label: 'Other', value: 5, other: true },
                { label: 'B', value: 10 }
            ])
        );
        expect(
            all(root, 'part').map(
                part => part.getAttribute('class')?.match(/part--(\d|other)\b/)?.[1]
            )
        ).toEqual(['1', 'other', '2']);
        expect(
            all(root, 'entry').map(entry => entry.className.match(/entry--(\d|other)\b/)?.[1])
        ).toEqual(['1', 'other', '2']);
    });

    it('rounds the drawing’s two ends in the first and last parts’ colours', async () => {
        const { root, update } = await renderShown();
        const ends = () =>
            all(root, 'end').map(end => end.parentElement?.getAttribute('class') ?? '');
        expect(ends()).toHaveLength(2);
        expect(ends()[0]).toContain('part--1');
        expect(ends()[1]).toContain('part--3');
        // Under a mask, whose round caps cut them.
        const mask = present(root.querySelector('mask'), 'mask');
        expect(root.querySelector('svg > g')?.getAttribute('mask')).toBe(`url(#${mask.id})`);
        expect(root.querySelector('.duc-circular-meter-group__rest')?.getAttribute('mask')).toBe(
            `url(#${mask.id}-rest)`
        );
        // A ring the parts close has no ends.
        update(host =>
            host.parts.set([
                { label: 'All', value: 60 },
                { label: 'Rest', value: 40 }
            ])
        );
        expect(ends()).toEqual([]);
    });

    it('marks where parts meet, for forced colours, and where a closed ring meets itself', () => {
        const { root, update } = render(CircularMeterGroupTestHost);
        expect(all(root, 'join').map(join => prop(join, '--_at'))).toEqual(['0.4', '0.65']);
        update(host =>
            host.parts.set([
                { label: 'A', value: 60 },
                { label: 'B', value: 40 }
            ])
        );
        expect(all(root, 'join').map(join => prop(join, '--_at'))).toEqual(['0.6', '0']);
    });

    it('cuts the parts at max, and warns once', async () => {
        const warnings = captureWarnings();
        const { root, update, fixture } = await renderShown();
        update(host =>
            host.parts.set([
                { label: 'A', value: 70 },
                { label: 'B', value: 50 }
            ])
        );
        await fixture.whenStable();
        expect(metersOf(root).map(meter => meter.getAttribute('aria-valuenow'))).toEqual([
            '70',
            '30'
        ]);
        expect(arcsOf(root).map(arc => prop(arc, '--_length'))).toEqual(['70', '30']);
        expect(warnings().filter(warning => warning.includes('more than the range'))).toHaveLength(
            1
        );
        expect(warnings()[0]).toContain('[durusu-circular-meter-group]');
    });

    it('keeps the meter of a part with nothing to draw', async () => {
        const { root, update } = await renderShown();
        update(host =>
            host.parts.set([
                { label: 'A', value: 0 },
                { label: 'B', value: 20 }
            ])
        );
        expect(metersOf(root)).toHaveLength(2);
        expect(arcsOf(root)[0]?.getAttribute('class')).toContain('arc--empty');
        expect(arcsOf(root).map(arc => prop(arc, '--_length'))).toEqual(['0', '20']);
    });

    it('writes the total and the label inside a large ring by default', () => {
        const { root } = render(CircularMeterGroupTestHost);
        const group = groupOf(root);
        expect(group.classList).toContain('duc-circular-meter-group--large');
        expect(group.classList).toContain('duc-circular-meter-group--label-inside');
        const middle = present(root.querySelector('.duc-circular-meter-group__text'), 'text');
        expect(text(middle.querySelector('.duc-circular-meter-group__value'))).toBe('75');
        expect(text(middle.querySelector('.duc-circular-meter-group__label'))).toBe('Storage');
    });

    it('writes the label under the ring, or beside a small ring', () => {
        const { root, update } = render(CircularMeterGroupTestHost);
        update(host => {
            host.size.set('medium');
            host.labelPosition.set('below');
        });
        const group = groupOf(root);
        expect(group.classList).toContain('duc-circular-meter-group--medium');
        expect(group.classList).not.toContain('duc-circular-meter-group--label-inside');
        expect(
            root.querySelector(
                '.duc-circular-meter-group__figure > .duc-circular-meter-group__label'
            )
        ).not.toBeNull();
        update(host => host.size.set('small'));
        expect(group.classList).toContain('duc-circular-meter-group--small');
        expect(
            root.querySelector('.duc-circular-meter-group__text .duc-circular-meter-group__label')
        ).toBeNull();
        expect(
            root.querySelector('.duc-circular-meter-group__text .duc-circular-meter-group__value')
        ).not.toBeNull();
    });

    it('draws an icon in the ring, and writes the total with the label outside it', () => {
        @Component({
            imports: [CircularMeterGroupModule],
            template: `
                <durusu-circular-meter-group label="Disk" [showValue]="showValue()">
                    <ng-template circularMeterGroupIcon let-total
                        ><i class="icon">{{ total }}</i></ng-template
                    >
                    <durusu-meter-item label="Photos" value="30" />
                    <durusu-meter-item label="Apps" value="20" />
                </durusu-circular-meter-group>
            `
        })
        class CircularMeterGroupIconHost {
            readonly showValue = signal(true);
        }
        const { root, update } = render(CircularMeterGroupIconHost);
        const group = groupOf(root);
        expect(text(root.querySelector('.duc-circular-meter-group__ring .icon'))).toBe('50');
        expect(group.classList).toContain('duc-circular-meter-group--with-icon');
        expect(group.classList).not.toContain('duc-circular-meter-group--label-inside');
        const outside = '.duc-circular-meter-group__text .duc-circular-meter-group__';
        expect(text(root.querySelector(outside + 'value'))).toBe('50');
        expect(text(root.querySelector(outside + 'label'))).toBe('Disk');
        update(host => host.showValue.set(false));
        expect(root.querySelector(outside + 'value')).toBeNull();
        expect(text(root.querySelector(outside + 'label'))).toBe('Disk');
    });

    it('leaves the middle empty without a total or a label there', () => {
        const { root, update } = render(CircularMeterGroupTestHost);
        update(host => {
            host.showValue.set(false);
            host.label.set(undefined);
            host.ariaLabel.set('Disk');
        });
        expect(root.querySelector('.duc-circular-meter-group__text')).toBeNull();
        expect(groupOf(root).hasAttribute('aria-describedby')).toBe(false);
    });

    it('writes each part in the legend, with its icon in place of the swatch', () => {
        const { root } = render(CircularMeterGroupTestHost);
        const entries = all(root, 'entry');
        expect(
            entries.map(entry =>
                text(entry.querySelector('.duc-circular-meter-group__entry-label'))
            )
        ).toEqual(['Photos', 'Videos', 'Apps']);
        expect(
            entries.map(entry =>
                text(entry.querySelector('.duc-circular-meter-group__entry-value'))
            )
        ).toEqual(['40', '25', '10']);
        expect(entries[0]?.querySelector('.photo-icon')).not.toBeNull();
        expect(entries[0]?.querySelector('.duc-circular-meter-group__swatch')).toBeNull();
        expect(
            root.querySelector('.duc-circular-meter-group__legend')?.getAttribute('aria-hidden')
        ).toBe('true');
    });

    it('places the legend first, or leaves it out', () => {
        const { root, update } = render(CircularMeterGroupTestHost);
        update(host => host.legend.set('start'));
        expect(groupOf(root).classList).toContain('duc-circular-meter-group--legend-start');
        update(host => host.legend.set('none'));
        expect(root.querySelector('.duc-circular-meter-group__legend')).toBeNull();
        expect(metersOf(root)).toHaveLength(3);
    });

    it('writes percentages as each part’s share of the range', () => {
        const { root, update } = render(CircularMeterGroupTestHost);
        update(host => {
            host.max.set(200);
            host.format.set({ style: 'percent' });
        });
        expect(all(root, 'entry-value').map(value => text(value))).toEqual(['20%', '13%', '5%']);
        expect(text(root.querySelector('.duc-circular-meter-group__value'))).toBe('38%');
    });

    it('dims the others while a part is hovered, and shows its tooltip', () => {
        const show = vi.spyOn(Tooltip.prototype, 'show').mockImplementation(() => undefined);
        const hide = vi.spyOn(Tooltip.prototype, 'hide').mockImplementation(() => undefined);
        const { root, fixture } = render(CircularMeterGroupTestHost);
        const arc = present(arcsOf(root)[1], 'arc');
        arc.dispatchEvent(new MouseEvent('mouseenter'));
        fixture.detectChanges();
        const group = groupOf(root);
        expect(group.classList).toContain('duc-circular-meter-group--hovering');
        expect(arc.parentElement?.getAttribute('class')).toContain('part--active');
        expect(all(root, 'entry')[1]?.classList).toContain(
            'duc-circular-meter-group__entry--active'
        );
        expect(show).toHaveBeenCalledTimes(1);
        arc.dispatchEvent(new MouseEvent('mouseleave'));
        fixture.detectChanges();
        expect(group.classList).not.toContain('duc-circular-meter-group--hovering');
        expect(hide).toHaveBeenCalled();
    });

    it('points each tooltip to the side of the ring its arc is on', () => {
        const { fixture, update } = render(CircularMeterGroupTestHost);
        update(host =>
            host.parts.set([
                { label: 'Top', value: 10 },
                { label: 'Right', value: 30 },
                { label: 'Bottom', value: 20 },
                { label: 'Left', value: 30 }
            ])
        );
        const sides = fixture.debugElement
            .queryAll(node => node.classes['duc-circular-meter-group__meter'] ?? false)
            .map(node => node.injector.get(Tooltip).tooltipPosition());
        expect(sides).toEqual(['top', 'end', 'bottom', 'start']);
    });

    it('keeps each tooltip on its side when the direction changes', () => {
        const { root, fixture, update } = render(CircularMeterGroupTestHost);
        update(host => host.parts.set([{ label: 'Right', value: 50 }]));
        const tooltip = present(
            fixture.debugElement.query(
                node => node.classes['duc-circular-meter-group__meter'] ?? false
            ),
            'meter'
        ).injector.get(Tooltip);
        expect(tooltip.tooltipPosition()).toBe('end');
        root.dir = 'rtl';
        groupOf(root).dispatchEvent(new MouseEvent('mouseenter'));
        fixture.detectChanges();
        expect(tooltip.tooltipPosition()).toBe('start');
    });

    it('lets the pointer through its tooltips, which may lie over the legend', () => {
        const { fixture } = render(CircularMeterGroupTestHost);
        const tooltips = fixture.debugElement
            .queryAll(node => node.classes['duc-circular-meter-group__meter'] ?? false)
            .map(node => node.injector.get(Tooltip).tooltipHoverable());
        expect(tooltips).toEqual([false, false, false]);
    });

    it('stops dimming when the hovered part is taken away', () => {
        const { root, fixture, update } = render(CircularMeterGroupTestHost);
        all(root, 'entry')[0]?.dispatchEvent(new MouseEvent('mouseenter'));
        fixture.detectChanges();
        expect(groupOf(root).classList).toContain('duc-circular-meter-group--hovering');
        update(host => host.parts.update(parts => parts.slice(1)));
        expect(groupOf(root).classList).not.toContain('duc-circular-meter-group--hovering');
    });

    it('raises a max below min to it, and warns', () => {
        const warnings = captureWarnings();
        const { update } = render(CircularMeterGroupTestHost);
        update(host => host.max.set(-5));
        expect(warnings().some(warning => warning.includes('raised to `min`'))).toBe(true);
    });

    it('warns of no accessible name', async () => {
        @Component({
            imports: [CircularMeterGroup, MeterItem],
            template: `<durusu-circular-meter-group
                ><durusu-meter-item label="A" value="5"
            /></durusu-circular-meter-group>`
        })
        class UnnamedHost {}

        const warnings = captureWarnings();
        const { fixture } = render(UnnamedHost);
        await fixture.whenStable();
        expect(warnings().some(warning => warning.includes('no accessible name'))).toBe(true);
    });

    it('exposes its total and range', () => {
        const { fixture } = render(CircularMeterGroupTestHost);
        const group = fixture.debugElement.children[0]?.injector.get(CircularMeterGroup);
        expect(group?.total()).toBe(75);
        expect(group?.range()).toEqual({ min: 0, max: 100 });
    });
});

describe('CircularMeterGroup config', () => {
    it('takes its defaults from the config', () => {
        const { root } = render(CircularMeterGroupTestHost, [
            provideCircularMeterGroupConfig({
                showValue: false,
                legend: 'start',
                size: 'medium',
                labelPosition: 'below',
                format: { style: 'percent' }
            })
        ]);
        const group = groupOf(root);
        expect(root.querySelector('.duc-circular-meter-group__value')).toBeNull();
        expect(group.classList).toContain('duc-circular-meter-group--legend-start');
        expect(group.classList).toContain('duc-circular-meter-group--medium');
        expect(group.classList).not.toContain('duc-circular-meter-group--label-inside');
        expect(metersOf(root)[0]?.getAttribute('aria-valuetext')).toBe('40%');
    });

    it('writes the tooltip in the meter group labels’ words', () => {
        const { fixture } = render(CircularMeterGroupTestHost, [
            provideMeterGroupLabels({
                tooltipText: (label, value) => `${label} — ${value} Go`
            })
        ]);
        const tooltip = fixture.debugElement
            .queryAll(node => node.classes['duc-circular-meter-group__meter'] ?? false)[0]
            ?.injector.get(Tooltip);
        expect(tooltip?.tooltipData()).toBe('Photos — 40 Go');
    });
});

describe('CircularMeterGroupModule', () => {
    @Component({
        selector: 'durusu-module-host',
        imports: [CircularMeterGroupModule],
        template: `
            <durusu-circular-meter-group aria-label="Budget">
                <durusu-meter-item label="Rent" value="5" />
            </durusu-circular-meter-group>
        `
    })
    class ModuleHost {}

    it('brings the group and the meter group’s items', () => {
        const { root } = render(ModuleHost);
        expect(metersOf(root)[0]?.getAttribute('aria-valuenow')).toBe('5');
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const sassOptions = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the circular-meter-group stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./circular-meter-group.scss'), {
            ...sassOptions,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    it('holds up in forced colours, and with motion off', () => {
        expect(css).toContain('forced-colors: active');
        expect(css).toContain('[data-durusu-motion=disabled] .duc-circular-meter-group__arc');
    });

    it('colours eight places in the data colours, and "Other" through its token', () => {
        for (const index of [1, 2, 3, 4, 5, 6, 7, 8]) {
            expect(css).toContain(`var(--durusu-sys-data-${String(index)})`);
        }
        expect(css).not.toContain('data-9');
        expect(css).toContain('--duc-circular-meter-group-other-color');
    });

    it('reads the spec’s system tokens', () => {
        for (const token of [
            'surface-strong',
            'data-1',
            'outline',
            'on-surface',
            'on-surface-muted',
            'title-large-font-size',
            'label-small-font-size',
            'opacity-disabled-content'
        ]) {
            expect(css, token).toContain(`--durusu-sys-${token}`);
        }
    });
});

describe('circular-meter-group overrides', () => {
    const themed = (body: string) =>
        compileString(
            `@use 'circular-meter-group/circular-meter-group-theme' as group;\n${body}`,
            sassOptions
        ).css;

    it('writes a known token as its property', () => {
        expect(themed(`.t { @include group.overrides((large-stroke-width: 16px)); }`)).toContain(
            '--duc-circular-meter-group-large-stroke-width: 16px'
        );
    });

    it('fails the build on an unknown token', () => {
        for (const unknown of ['segment-gap', 'height', 'fill-color', 'track-color']) {
            expect(
                () => themed(`.t { @include group.overrides((${unknown}: 0)); }`),
                unknown
            ).toThrow();
        }
    });
});
