// The examples page checks the drawing in a browser.
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { MeterFormat } from '@durusu/base/meter';
import { Orientation } from '@durusu/ui/common';
import { Tooltip } from '@durusu/ui/tooltip';
import { MeterGroup } from './meter-group';
import { provideMeterGroupConfig, provideMeterGroupLabels } from './meter-group-config';
import { MeterGroupModule } from './meter-group-module';
import { MeterGroupLegendPosition } from './meter-group-types';
import { MeterItem, MeterItemIcon } from './meter-item';

/** Returns `value`, or fails the test naming what was missing. */
function present<T>(value: T | null | undefined, what: string): T {
    if (value === null || value === undefined) throw new Error(`Expected ${what}, found none.`);
    return value;
}

/** Silences `console.warn`; the result reads what dev mode has said so far. */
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
    selector: 'durusu-meter-group-test-host',
    imports: [MeterGroup, MeterItem, MeterItemIcon],
    template: `
        <durusu-meter-group
            [min]="min()"
            [max]="max()"
            [format]="format()"
            [label]="label()"
            [aria-label]="ariaLabel()"
            [aria-labelledby]="ariaLabelledby()"
            [showValue]="showValue()"
            [orientation]="orientation()"
            [legend]="legend()"
            [legendOrientation]="legendOrientation()"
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
        </durusu-meter-group>
    `
})
class MeterGroupTestHost {
    readonly min = signal(0);
    readonly max = signal(100);
    readonly format = signal<MeterFormat | undefined>(undefined);
    readonly label = signal<string | undefined>('Storage');
    readonly ariaLabel = signal<string | undefined>(undefined);
    readonly ariaLabelledby = signal<string | undefined>(undefined);
    readonly showValue = signal<boolean | undefined>(undefined);
    readonly orientation = signal<Orientation | undefined>(undefined);
    readonly legend = signal<MeterGroupLegendPosition | undefined>(undefined);
    readonly legendOrientation = signal<Orientation | undefined>(undefined);
    readonly parts = signal<Part[]>([
        { label: 'Photos', value: 40 },
        { label: 'Videos', value: 25 },
        { label: 'Apps', value: 10 }
    ]);
}

const groupOf = (root: HTMLElement) =>
    present(root.querySelector<HTMLElement>('durusu-meter-group'), 'group');
const segmentsOf = (root: HTMLElement) =>
    Array.from(root.querySelectorAll<HTMLElement>('.duc-meter-group__segment'));
const entriesOf = (root: HTMLElement) =>
    Array.from(root.querySelectorAll<HTMLElement>('.duc-meter-group__entry'));
const restOf = (root: HTMLElement) => root.querySelector<HTMLElement>('.duc-meter-group__rest');
const text = (element: Element | null | undefined) => element?.textContent?.trim() ?? '';

describe('MeterGroup', () => {
    it('is a group named by its label, described by its total', () => {
        const { root } = render(MeterGroupTestHost);
        const group = groupOf(root);
        expect(group.getAttribute('role')).toBe('group');
        const labelledBy = present(group.getAttribute('aria-labelledby'), 'aria-labelledby');
        expect(text(root.querySelector(`#${labelledBy}`))).toBe('Storage');
        const describedBy = present(group.getAttribute('aria-describedby'), 'aria-describedby');
        expect(text(root.querySelector(`#${describedBy}`))).toBe('75');
        expect(root.querySelector('.duc-meter-group__header')?.getAttribute('aria-hidden')).toBe(
            'true'
        );
    });

    it('draws a meter per part, named by its label, saying its value', () => {
        const { root } = render(MeterGroupTestHost);
        const segments = segmentsOf(root);
        expect(segments.map(segment => segment.getAttribute('role'))).toEqual([
            'meter',
            'meter',
            'meter'
        ]);
        const [photos] = segments;
        expect(photos?.getAttribute('aria-label')).toBe('Photos');
        expect(photos?.getAttribute('aria-valuemin')).toBe('0');
        expect(photos?.getAttribute('aria-valuemax')).toBe('100');
        expect(photos?.getAttribute('aria-valuenow')).toBe('40');
        expect(photos?.getAttribute('aria-valuetext')).toBe('40');
        // The tooltip is a template, so it adds no description to what the meter says.
        expect(photos?.hasAttribute('aria-describedby')).toBe(false);
    });

    it('grows each segment by its share of the range, and the rest by what is left', () => {
        const { root } = render(MeterGroupTestHost);
        expect(segmentsOf(root).map(segment => segment.style.flexGrow)).toEqual([
            '0.4',
            '0.25',
            '0.1'
        ]);
        expect(restOf(root)?.style.flexGrow).toBe('0.25');
    });

    it('measures from min to max', () => {
        const { root, update } = render(MeterGroupTestHost);
        update(host => {
            host.min.set(100);
            host.max.set(300);
        });
        expect(segmentsOf(root).map(segment => segment.style.flexGrow)).toEqual([
            '0.2',
            '0.125',
            '0.05'
        ]);
        expect(segmentsOf(root)[0]?.getAttribute('aria-valuemax')).toBe('200');
    });

    it('writes lengths, whatever the range starts at', () => {
        const { root, update } = render(MeterGroupTestHost);
        update(host => {
            host.min.set(100);
            host.max.set(300);
        });
        expect(text(root.querySelector('.duc-meter-group__value'))).toBe('75');
        expect(segmentsOf(root)[0]?.getAttribute('aria-valuetext')).toBe('40');
        update(host => host.format.set({ style: 'percent' }));
        expect(segmentsOf(root)[0]?.getAttribute('aria-valuetext')).toBe('20%');
        update(host => host.format.set((value, range) => `${value} of ${range.min}-${range.max}`));
        expect(segmentsOf(root)[0]?.getAttribute('aria-valuetext')).toBe('40 of 0-200');
    });

    it('keeps float error out of the total and the lengths', () => {
        const warnings = captureWarnings();
        const { root, update } = render(MeterGroupTestHost);
        update(host => {
            host.max.set(0.3);
            host.format.set(value => String(value));
            host.parts.set([
                { label: 'A', value: 0.1 },
                { label: 'B', value: 0.2 }
            ]);
        });
        expect(text(root.querySelector('.duc-meter-group__value'))).toBe('0.3');
        expect(segmentsOf(root).map(segment => segment.getAttribute('aria-valuenow'))).toEqual([
            '0.1',
            '0.2'
        ]);
        expect(restOf(root)).toBeNull();
        // Large lengths, whose float error is large too, fill the range without a warning.
        update(host => {
            host.max.set(3e15 / 7);
            host.parts.set([
                { label: 'A', value: 1e15 / 7 },
                { label: 'B', value: 2e15 / 7 }
            ]);
        });
        expect(warnings().filter(warning => warning.includes('add up'))).toEqual([]);
    });

    it('takes an end of the range that is not finite as unset', () => {
        const { root, update } = render(MeterGroupTestHost);
        update(host => {
            host.min.set(-Infinity);
            host.max.set(Infinity);
        });
        expect(segmentsOf(root)[0]?.style.flexGrow).toBe('0.4');
        expect(segmentsOf(root)[0]?.getAttribute('aria-valuemax')).toBe('100');
    });

    it('colours parts by place, and an "Other" part in its own colour wherever it is', () => {
        const { root, update } = render(MeterGroupTestHost);
        update(host =>
            host.parts.set([
                { label: 'A', value: 10 },
                { label: 'Other', value: 5, other: true },
                { label: 'B', value: 10 },
                { label: 'C', value: 10 }
            ])
        );
        const colorOf = (element: HTMLElement) =>
            Array.from(element.classList).find(name => /--(\d|other)$/.test(name));
        expect(segmentsOf(root).map(colorOf)).toEqual([
            'duc-meter-group__segment--1',
            'duc-meter-group__segment--other',
            'duc-meter-group__segment--2',
            'duc-meter-group__segment--3'
        ]);
        expect(entriesOf(root).map(colorOf)).toEqual([
            'duc-meter-group__entry--1',
            'duc-meter-group__entry--other',
            'duc-meter-group__entry--2',
            'duc-meter-group__entry--3'
        ]);
    });

    it('takes a colour for each of eight parts without a warning', () => {
        const warnings = captureWarnings();
        const { root, update } = render(MeterGroupTestHost);
        update(host =>
            host.parts.set([1, 2, 3, 4, 5, 6, 7, 8].map(value => ({ label: `P${value}`, value })))
        );
        expect(segmentsOf(root)[7]?.classList).toContain('duc-meter-group__segment--8');
        expect(warnings().filter(warning => warning.includes('Fold the small parts'))).toHaveLength(
            0
        );
    });

    it('warns past eight parts, and colours come round again after eight', () => {
        const warnings = captureWarnings();
        const { root, update } = render(MeterGroupTestHost);
        update(host =>
            host.parts.set(
                [1, 2, 3, 4, 5, 6, 7, 8, 9].map(value => ({ label: `P${value}`, value }))
            )
        );
        expect(segmentsOf(root)[7]?.classList).toContain('duc-meter-group__segment--8');
        expect(segmentsOf(root)[8]?.classList).toContain('duc-meter-group__segment--1');
        expect(warnings().filter(warning => warning.includes('Fold the small parts'))).toHaveLength(
            1
        );
    });

    it('lists each part with its value, and an icon in place of a swatch', () => {
        const { root } = render(MeterGroupTestHost);
        const legend = present(root.querySelector('.duc-meter-group__legend'), 'legend');
        expect(legend.getAttribute('aria-hidden')).toBe('true');
        const entries = entriesOf(root);
        expect(
            entries.map(entry => text(entry.querySelector('.duc-meter-group__entry-label')))
        ).toEqual(['Photos', 'Videos', 'Apps']);
        expect(
            entries.map(entry => text(entry.querySelector('.duc-meter-group__entry-value')))
        ).toEqual(['40', '25', '10']);
        expect(entries[0]?.querySelector('.duc-meter-group__icon .photo-icon')).not.toBeNull();
        expect(entries[0]?.querySelector('.duc-meter-group__swatch')).toBeNull();
        expect(entries[1]?.querySelector('.duc-meter-group__swatch')).not.toBeNull();
    });

    it('writes a percentage as each part’s share, whatever the range', () => {
        const { root, update } = render(MeterGroupTestHost);
        update(host => {
            host.min.set(200);
            host.max.set(400);
            host.format.set({ style: 'percent' });
        });
        expect(
            entriesOf(root).map(entry => text(entry.querySelector('.duc-meter-group__entry-value')))
        ).toEqual(['20%', '13%', '5%']);
        expect(text(root.querySelector('.duc-meter-group__value'))).toBe('38%');
    });

    it('writes with a function', () => {
        const { root, update } = render(MeterGroupTestHost);
        update(host => host.format.set(value => `${value} GB`));
        expect(segmentsOf(root)[0]?.getAttribute('aria-valuetext')).toBe('40 GB');
        expect(text(root.querySelector('.duc-meter-group__value'))).toBe('75 GB');
    });

    it('cuts the bar at max, says the drawn length, and warns once', () => {
        const warnings = captureWarnings();
        const { root, update } = render(MeterGroupTestHost);
        update(host =>
            host.parts.set([
                { label: 'A', value: 70 },
                { label: 'B', value: 50 }
            ])
        );
        expect(segmentsOf(root).map(segment => segment.style.flexGrow)).toEqual(['0.7', '0.3']);
        expect(segmentsOf(root)[1]?.getAttribute('aria-valuenow')).toBe('30');
        expect(restOf(root)).toBeNull();
        expect(text(root.querySelector('.duc-meter-group__value'))).toBe('120');
        update(host =>
            host.parts.set([
                { label: 'A', value: 80 },
                { label: 'B', value: 50 }
            ])
        );
        expect(warnings().filter(warning => warning.includes('more than the range'))).toHaveLength(
            1
        );
    });

    it('draws no place for an empty or negative part, but keeps its meter and entry', () => {
        const { root, update } = render(MeterGroupTestHost);
        update(host =>
            host.parts.set([
                { label: 'A', value: 50 },
                { label: 'B', value: 0 },
                { label: 'C', value: -5 }
            ])
        );
        const [, empty, negative] = segmentsOf(root);
        expect(empty?.classList).toContain('duc-meter-group__segment--empty');
        expect(negative?.classList).toContain('duc-meter-group__segment--empty');
        expect(negative?.getAttribute('aria-valuenow')).toBe('0');
        expect(entriesOf(root)).toHaveLength(3);
        expect(restOf(root)?.style.flexGrow).toBe('0.5');
    });

    it('draws only the rest with no parts, and no legend', () => {
        const { root, update } = render(MeterGroupTestHost);
        update(host => host.parts.set([]));
        expect(segmentsOf(root)).toHaveLength(0);
        expect(restOf(root)?.style.flexGrow).toBe('1');
        expect(root.querySelector('.duc-meter-group__legend')).toBeNull();
    });

    it('follows parts added, removed and changed', () => {
        const { root, update } = render(MeterGroupTestHost);
        update(host => host.parts.update(parts => [...parts, { label: 'Mail', value: 5 }]));
        expect(segmentsOf(root)).toHaveLength(4);
        update(host => host.parts.set([{ label: 'Photos', value: 60 }]));
        expect(segmentsOf(root).map(segment => segment.style.flexGrow)).toEqual(['0.6']);
        expect(text(root.querySelector('.duc-meter-group__value'))).toBe('60');
    });

    it('dims the other parts while one is hovered, on its segment or its entry', () => {
        const { root, fixture } = render(MeterGroupTestHost);
        const group = groupOf(root);
        const [first] = segmentsOf(root);
        first?.dispatchEvent(new MouseEvent('mouseenter'));
        fixture.detectChanges();
        expect(group.classList).toContain('duc-meter-group--hovering');
        expect(first?.classList).toContain('duc-meter-group__segment--active');
        expect(entriesOf(root)[0]?.classList).toContain('duc-meter-group__entry--active');
        expect(segmentsOf(root)[1]?.classList).not.toContain('duc-meter-group__segment--active');
        first?.dispatchEvent(new MouseEvent('mouseleave'));
        fixture.detectChanges();
        expect(group.classList).not.toContain('duc-meter-group--hovering');

        const show = vi.spyOn(Tooltip.prototype, 'show');
        const hide = vi.spyOn(Tooltip.prototype, 'hide');
        entriesOf(root)[1]?.dispatchEvent(new MouseEvent('mouseenter'));
        fixture.detectChanges();
        expect(segmentsOf(root)[1]?.classList).toContain('duc-meter-group__segment--active');
        expect(show).toHaveBeenCalledTimes(1);
        entriesOf(root)[1]?.dispatchEvent(new MouseEvent('mouseleave'));
        fixture.detectChanges();
        expect(hide).toHaveBeenCalled();
        expect(group.classList).not.toContain('duc-meter-group--hovering');
    });

    it('stops dimming when the hovered part is taken away', () => {
        const { root, fixture, update } = render(MeterGroupTestHost);
        entriesOf(root)[0]?.dispatchEvent(new MouseEvent('mouseenter'));
        fixture.detectChanges();
        // Another part going leaves the hovered one as it is.
        update(host => host.parts.update(parts => parts.slice(0, 2)));
        expect(groupOf(root).classList).toContain('duc-meter-group--hovering');
        update(host => host.parts.update(parts => parts.slice(1)));
        expect(groupOf(root).classList).not.toContain('duc-meter-group--hovering');
    });

    it('lets the pointer through its tooltips, which may lie over the legend', () => {
        const { fixture } = render(MeterGroupTestHost);
        const tooltips = fixture.debugElement
            .queryAll(node => node.classes['duc-meter-group__segment'] ?? false)
            .map(node => node.injector.get(Tooltip).tooltipHoverable());
        expect(tooltips).toEqual([false, false, false]);
    });

    it('says an item’s own value text', () => {
        const { root, update } = render(MeterGroupTestHost);
        update(host => host.parts.set([{ label: 'Photos', value: 40, valueText: '40 of 100 GB' }]));
        expect(segmentsOf(root)[0]?.getAttribute('aria-valuetext')).toBe('40 of 100 GB');
        expect(text(entriesOf(root)[0]?.querySelector('.duc-meter-group__entry-value'))).toBe('40');
    });

    it('takes an aria-label or aria-labelledby in place of its label', () => {
        const { root, update } = render(MeterGroupTestHost);
        update(host => {
            host.label.set(undefined);
            host.ariaLabel.set('Disk');
        });
        expect(groupOf(root).getAttribute('aria-label')).toBe('Disk');
        expect(groupOf(root).hasAttribute('aria-labelledby')).toBe(false);
        update(host => host.ariaLabelledby.set('heading'));
        expect(groupOf(root).getAttribute('aria-labelledby')).toBe('heading');
    });

    it('drops the header with no label and no total', () => {
        const { root, update } = render(MeterGroupTestHost);
        update(host => {
            host.label.set(undefined);
            host.ariaLabel.set('Disk');
            host.showValue.set(false);
        });
        expect(root.querySelector('.duc-meter-group__header')).toBeNull();
        expect(groupOf(root).hasAttribute('aria-describedby')).toBe(false);
    });

    it('places and turns the legend, hides it, and runs vertically', () => {
        const { root, update } = render(MeterGroupTestHost);
        const group = groupOf(root);
        update(host => {
            host.legend.set('start');
            host.legendOrientation.set('vertical');
            host.orientation.set('vertical');
        });
        expect(group.classList).toContain('duc-meter-group--legend-start');
        expect(group.classList).toContain('duc-meter-group--legend-vertical');
        expect(group.classList).toContain('duc-meter-group--vertical');
        update(host => host.legend.set('none'));
        expect(root.querySelector('.duc-meter-group__legend')).toBeNull();
        expect(segmentsOf(root)).toHaveLength(3);
    });

    it('raises a max below min to it, and warns', () => {
        const warnings = captureWarnings();
        const { root, update } = render(MeterGroupTestHost);
        update(host => host.max.set(-10));
        expect(segmentsOf(root)[0]?.getAttribute('aria-valuemax')).toBe('0');
        expect(warnings().some(warning => warning.includes('raised to `min`'))).toBe(true);
    });

    it('warns of no accessible name', async () => {
        @Component({
            selector: 'durusu-unnamed-host',
            imports: [MeterGroup, MeterItem],
            template: `<durusu-meter-group
                ><durusu-meter-item label="A" value="1"
            /></durusu-meter-group>`
        })
        class UnnamedHost {}

        const warnings = captureWarnings();
        const { fixture } = render(UnnamedHost);
        await fixture.whenStable();
        expect(warnings().some(warning => warning.includes('no accessible name'))).toBe(true);
    });

    it('exposes its total and range', () => {
        const { fixture } = render(MeterGroupTestHost);
        const group = fixture.debugElement.children[0]?.injector.get(MeterGroup);
        expect(group?.total()).toBe(75);
        expect(group?.range()).toEqual({ min: 0, max: 100 });
    });
});

describe('MeterGroup config', () => {
    it('takes its defaults from the config', () => {
        const { root } = render(MeterGroupTestHost, [
            provideMeterGroupConfig({
                showValue: false,
                legend: 'start',
                legendOrientation: 'vertical',
                orientation: 'vertical',
                format: { style: 'percent' }
            })
        ]);
        const group = groupOf(root);
        expect(root.querySelector('.duc-meter-group__value')).toBeNull();
        expect(group.classList).toContain('duc-meter-group--legend-start');
        expect(group.classList).toContain('duc-meter-group--legend-vertical');
        expect(group.classList).toContain('duc-meter-group--vertical');
        expect(segmentsOf(root)[0]?.getAttribute('aria-valuetext')).toBe('40%');
    });

    it('writes the tooltip in the labels’ words', () => {
        const show = vi.spyOn(Tooltip.prototype, 'show').mockImplementation(() => undefined);
        const { fixture } = render(MeterGroupTestHost, [
            provideMeterGroupLabels({
                tooltipText: (label, value) => `${label} — ${value} Go`
            })
        ]);
        const tooltip = fixture.debugElement
            .queryAll(node => node.classes['duc-meter-group__segment'] ?? false)[0]
            ?.injector.get(Tooltip);
        expect(tooltip?.tooltipData()).toBe('Photos — 40 Go');
        expect(show).not.toHaveBeenCalled();
    });
});

describe('MeterGroupModule', () => {
    @Component({
        selector: 'durusu-module-host',
        imports: [MeterGroupModule],
        template: `
            <durusu-meter-group aria-label="Budget">
                <durusu-meter-item label="Rent" value="5" />
            </durusu-meter-group>
        `
    })
    class ModuleHost {}

    it('brings the group and its items', () => {
        const { root } = render(ModuleHost);
        expect(root.querySelector('.duc-meter-group__segment')?.getAttribute('aria-valuenow')).toBe(
            '5'
        );
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const sassOptions = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the meter-group stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./meter-group.scss'), {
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
        expect(css).toContain('[data-durusu-motion=disabled] .duc-meter-group__segment');
    });

    it('colours eight places in the data colours, and "Other" through its token', () => {
        for (const index of [1, 2, 3, 4, 5, 6, 7, 8]) {
            expect(css).toContain(`var(--durusu-sys-data-${String(index)})`);
        }
        expect(css).not.toContain('data-9');
        expect(css).toContain('--duc-meter-group-other-color');
    });

    it('reads the spec’s system tokens', () => {
        for (const token of [
            'radius-full',
            'surface-strong',
            'data-1',
            'data-8',
            'outline',
            'on-surface-muted',
            'label-small-font-size',
            'opacity-disabled-content'
        ]) {
            expect(css, token).toContain(`--durusu-sys-${token}`);
        }
    });
});

describe('meter-group overrides', () => {
    const themed = (body: string) =>
        compileString(`@use 'meter-group/meter-group-theme' as meter-group;\n${body}`, sassOptions)
            .css;

    it('writes a known token as its property', () => {
        expect(themed(`.t { @include meter-group.overrides((other-color: teal)); }`)).toContain(
            '--duc-meter-group-other-color: teal'
        );
    });

    it('fails the build on an unknown token', () => {
        for (const unknown of [
            'segment-1-color',
            'segment-1-background-color',
            'segment-gap',
            'segment-border-radius',
            'medium-track-height',
            'separator-color',
            'track-background-color'
        ]) {
            expect(
                () => themed(`.t { @include meter-group.overrides((${unknown}: 0)); }`),
                unknown
            ).toThrow();
        }
    });
});
