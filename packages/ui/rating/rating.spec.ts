import { Component, PLATFORM_ID, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { compile, compileString } from 'sass';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fileURLToPath } from 'node:url';
import { createPointerEvent, required } from '@durusu/base/testing';
import { Field, FieldLabel } from '@durusu/ui/field';
import { Size } from '@durusu/ui/common';
import { Rating, RatingStar } from './rating';
import { provideRatingConfig, provideRatingLabels } from './rating-config';
import { RatingPrecision, RatingStarLabel, RatingValueText } from './rating-types';
import { RatingModule } from './rating-module';

afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
});

@Component({
    imports: [Rating],
    template: `<durusu-rating
        aria-label="Rate this recipe"
        [(value)]="value"
        [max]="max()"
        [size]="size()"
        [precision]="precision()"
        [readonly]="readonly()"
        [disabled]="disabled()"
        [resettable]="resettable()"
        [showValue]="showValue()"
        [errorState]="errorState()"
        [aria-labelledby]="labelledby()"
        [aria-describedby]="describedby()"
        [starLabel]="starLabel()"
        [valueText]="valueText()"
        (previewChange)="previews.push($event)"
    />`
})
class RatingHost {
    readonly value = signal(0);
    readonly max = signal<number | string | undefined>(5);
    readonly size = signal<Size | undefined>(undefined);
    readonly precision = signal<RatingPrecision | undefined>(undefined);
    readonly readonly = signal(false);
    readonly disabled = signal(false);
    readonly resettable = signal<boolean | undefined>(undefined);
    readonly showValue = signal<boolean | undefined>(undefined);
    readonly errorState = signal<boolean | undefined>(undefined);
    readonly labelledby = signal<string | undefined>(undefined);
    readonly describedby = signal<string | undefined>(undefined);
    readonly starLabel = signal<RatingStarLabel | undefined>(undefined);
    readonly valueText = signal<RatingValueText | undefined>(undefined);
    readonly previews: number[] = [];
}

@Component({
    imports: [Rating, ReactiveFormsModule],
    template: `<durusu-rating aria-label="Review" [formControl]="control" [max]="max()" />`
})
class FormHost {
    readonly control = new FormControl<number | string | null>(0, Validators.min(1));
    readonly max = signal(5);
}

@Component({
    imports: [Rating, FormsModule],
    template: `<durusu-rating aria-label="Review" [(ngModel)]="value" />`
})
class ModelHost {
    value = 2;
}

@Component({
    imports: [Rating, RatingStar],
    template: `
        <durusu-rating aria-label="Love" [value]="2.5" [readonly]="readonly()">
            <ng-template><i class="unmarked">ignored</i></ng-template>
            @if (projected()) {
                <ng-template ratingStar let-star>
                    <i class="custom" [attr.data-fill]="star.fill">{{ star.index }}</i>
                </ng-template>
            }
        </durusu-rating>
    `
})
class TemplateHost {
    readonly projected = signal(true);
    readonly readonly = signal(true);
}

@Component({
    imports: [Rating],
    template: `<durusu-rating readonly [value]="1.5" /><durusu-rating readonly [value]="2.5" />`
})
class PairHost {}

@Component({
    imports: [Rating],
    template: `<durusu-rating />`
})
class BareHost {}

@Component({
    imports: [RatingModule],
    template: `<durusu-rating aria-label="Module">
        <ng-template ratingStar let-star
            ><b class="custom">{{ star.index }}</b></ng-template
        >
    </durusu-rating>`
})
class ModuleHost {}

function render<T>(component: new () => T, providers: unknown[] = []) {
    TestBed.configureTestingModule({ providers: providers as never[] });
    const fixture: ComponentFixture<T> = TestBed.createComponent(component);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const rating = (index = 0) =>
        required(root.querySelectorAll<HTMLElement>('durusu-rating')[index], 'rating');
    const items = (index = 0) => [
        ...rating(index).querySelectorAll<HTMLElement>('.duc-rating__item')
    ];
    const item = (position: number, index = 0) =>
        required(items(index)[position], `star ${String(position)}`);
    const stars = (index = 0) => [
        ...rating(index).querySelectorAll<SVGGElement>('.duc-rating__star')
    ];
    const states = (index = 0) =>
        stars(index).map(
            star =>
                /duc-rating__star--(full|partial|empty)/.exec(star.getAttribute('class') ?? '')?.[1]
        );
    const set = (update: (host: T) => void) => {
        update(fixture.componentInstance);
        fixture.detectChanges();
    };
    const apply = () => fixture.detectChanges();
    const key = (name: string, target: HTMLElement = item(0)) => {
        const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
        target.dispatchEvent(event);
        fixture.detectChanges();
        return event;
    };
    const hover = (position: number, pointerType = 'mouse') => {
        item(position).dispatchEvent(createPointerEvent('pointermove', 0, 0, { pointerType }));
        fixture.detectChanges();
    };
    const leave = () => {
        rating().dispatchEvent(createPointerEvent('pointerleave', 0, 0, { bubbles: false }));
        fixture.detectChanges();
    };
    const click = (position: number) => {
        item(position).click();
        fixture.detectChanges();
    };
    return {
        fixture,
        host: fixture.componentInstance,
        rating,
        items,
        item,
        stars,
        states,
        set,
        apply,
        key,
        hover,
        leave,
        click
    };
}

/** Focuses by pointer, since jsdom matches `:focus-visible` for every focus. */
function pointerFocus(element: HTMLElement): void {
    const matches = Object.getOwnPropertyDescriptor(Element.prototype, 'matches')?.value as (
        this: Element,
        selector: string
    ) => boolean;
    vi.spyOn(Element.prototype, 'matches').mockImplementation(function (
        this: Element,
        selector: string
    ) {
        return selector === ':focus-visible' ? false : matches.call(this, selector);
    });
    element.dispatchEvent(createPointerEvent('pointerdown'));
    element.focus();
}

/** Runs `afterNextRender` hooks, which add the pointer listeners and dev checks. */
function settle(fixture: ComponentFixture<unknown>): void {
    TestBed.tick();
    fixture.detectChanges();
}

describe('rendering', () => {
    it('draws one star and one radio per max, in one drawing', () => {
        const { rating, items, stars } = render(RatingHost);
        expect(items().length).toBe(5);
        expect(stars().length).toBe(5);
        expect(rating().querySelectorAll('svg.duc-rating__drawing').length).toBe(1);
        expect(rating().style.getPropertyValue('--_rating-count')).toBe('5');
    });

    it('places each star and radio by its index, from one origin', () => {
        const { items, stars } = render(RatingHost);
        expect(stars().map(star => star.style.getPropertyValue('--_star-index'))).toEqual([
            '0',
            '1',
            '2',
            '3',
            '4'
        ]);
        expect(items().map(item => item.style.getPropertyValue('--_star-index'))).toEqual([
            '0',
            '1',
            '2',
            '3',
            '4'
        ]);
    });

    it('takes the size as a modifier, medium by default', () => {
        const { rating, set } = render(RatingHost);
        expect(rating().classList).toContain('duc-rating--medium');
        set(component => component.size.set('small'));
        expect(rating().classList).toContain('duc-rating--small');
        expect(rating().classList).not.toContain('duc-rating--medium');
        set(component => component.size.set('large'));
        expect(rating().classList).toContain('duc-rating--large');
        expect(rating().classList).not.toContain('duc-rating--small');
    });

    it('fills whole and partial stars from the value', () => {
        const { states, set, rating } = render(RatingHost);
        set(component => {
            component.readonly.set(true);
            component.value.set(2.4);
        });
        expect(states()).toEqual(['full', 'full', 'partial', 'empty', 'empty']);
        // A class selector, since some DOMs match camel-cased SVG tag names by case.
        const stops = [...rating().querySelectorAll('.duc-rating__stop')];
        expect(stops.length).toBe(4);
        expect(stops.every(stop => stop.getAttribute('offset') === '40%')).toBe(true);
    });

    it('draws a partial star with a hard stop, its edge at the fraction of its shape', () => {
        const { rating, set } = render(RatingHost);
        set(component => {
            component.readonly.set(true);
            component.value.set(0.25);
        });
        const [stroke, fill] = [...rating().querySelectorAll('linearGradient')];
        for (const gradient of [stroke, fill]) {
            expect(gradient?.getAttribute('gradientUnits')).toBe('userSpaceOnUse');
            expect(gradient?.getAttribute('x1')).toBe('2.299');
            expect(gradient?.getAttribute('x2')).toBe('21.701');
        }
        const path = required(
            rating().querySelector<SVGPathElement>('.duc-rating__star--partial path')
        );
        expect(path.style.stroke).toContain(`#${String(stroke?.id)}`);
        expect(path.style.fill).toContain(`#${String(fill?.id)}`);
    });

    it('keeps a fill to a hundredth of a percent', () => {
        const { rating, set } = render(RatingHost);
        set(component => {
            component.readonly.set(true);
            component.value.set(1.2345);
        });
        expect(rating().querySelector('stop')?.getAttribute('offset')).toBe('23.45%');
    });

    it('gives every rating its own gradient ids', () => {
        const { fixture } = render(PairHost);
        const ids = [
            ...(fixture.nativeElement as HTMLElement).querySelectorAll('linearGradient')
        ].map(gradient => gradient.id);
        expect(ids.length).toBe(4);
        expect(new Set(ids).size).toBe(4);
    });

    it('shows the value as a number only with showValue, hidden from assistive technology', () => {
        const { rating, set } = render(RatingHost);
        expect(rating().querySelector('.duc-rating__value')).toBeNull();
        set(component => {
            component.showValue.set(true);
            component.value.set(4.25);
        });
        const value = required(rating().querySelector('.duc-rating__value'));
        expect(value.textContent.trim()).toBe('4.25');
        expect(value.getAttribute('aria-hidden')).toBe('true');
    });
});

describe('input mode: a radio group', () => {
    it('is a radio group of one radio a star, each read "3 of 5"', () => {
        const { rating, items } = render(RatingHost);
        expect(rating().getAttribute('role')).toBe('radiogroup');
        expect(rating().getAttribute('aria-label')).toBe('Rate this recipe');
        expect(items().map(item => item.getAttribute('role'))).toEqual(Array(5).fill('radio'));
        expect(items().map(item => item.getAttribute('aria-label'))).toEqual([
            '1 of 5',
            '2 of 5',
            '3 of 5',
            '4 of 5',
            '5 of 5'
        ]);
    });

    it('checks the radio of the value, and makes it the one Tab reaches', () => {
        const { items, set } = render(RatingHost);
        set(component => component.value.set(3));
        expect(items().map(item => item.getAttribute('aria-checked'))).toEqual([
            'false',
            'false',
            'true',
            'false',
            'false'
        ]);
        expect(items().map(item => item.getAttribute('tabindex'))).toEqual([
            '-1',
            '-1',
            '0',
            '-1',
            '-1'
        ]);
    });

    it('lets Tab reach the first star with no score, and the star a fraction is in', () => {
        const { items, set } = render(RatingHost);
        expect(items()[0]?.getAttribute('tabindex')).toBe('0');
        set(component => component.value.set(2.6));
        expect(items().map(item => item.getAttribute('aria-checked'))).not.toContain('true');
        expect(items()[2]?.getAttribute('tabindex')).toBe('0');
    });

    it('takes aria-labelledby over aria-label, and aria-describedby', () => {
        const { rating, set } = render(RatingHost);
        set(component => {
            component.labelledby.set('label');
            component.describedby.set('hint');
        });
        expect(rating().getAttribute('aria-labelledby')).toBe('label');
        expect(rating().hasAttribute('aria-label')).toBe(false);
        expect(rating().getAttribute('aria-describedby')).toBe('hint');
    });

    it('names each star by starLabel', () => {
        const { items, set } = render(RatingHost);
        set(component =>
            component.starLabel.set((star, max) => `${String(star)} étoiles sur ${String(max)}`)
        );
        expect(items()[1]?.getAttribute('aria-label')).toBe('2 étoiles sur 5');
    });

    it('says when it is disabled, and leaves the tab order', () => {
        const { rating, items, set } = render(RatingHost);
        set(component => component.disabled.set(true));
        expect(rating().getAttribute('aria-disabled')).toBe('true');
        expect(items().every(item => !item.hasAttribute('tabindex'))).toBe(true);
        expect(items().every(item => item.getAttribute('aria-disabled') === 'true')).toBe(true);
        expect(rating().classList).toContain('duc-rating--disabled');
    });

    it('focus() focuses the star Tab reaches', () => {
        const { fixture, items, set } = render(RatingHost);
        set(component => component.value.set(4));
        const rating = fixture.debugElement.children[0]?.componentInstance as Rating;
        rating.focus();
        expect(document.activeElement).toBe(items()[3]);
    });
});

describe('inside a field', () => {
    it('is named by the field’s label', () => {
        @Component({
            imports: [Field, FieldLabel, Rating],
            template: `
                <durusu-field>
                    <label fieldLabel>Your rating</label>
                    <durusu-rating [value]="3" />
                </durusu-field>
            `
        })
        class InField {}
        const fixture = TestBed.createComponent(InField);
        fixture.detectChanges();
        const root = fixture.nativeElement as HTMLElement;
        const label = required(root.querySelector('label'), 'label');
        const rating = required(root.querySelector('durusu-rating'), 'rating');
        expect(rating.getAttribute('aria-labelledby')).toBe(label.id);
    });
});

describe('read-only: an image', () => {
    it('is an image whose name is its value, "4.2 out of 5", with no radios', () => {
        const { rating, items, set } = render(RatingHost);
        set(component => {
            component.readonly.set(true);
            component.value.set(4.2);
        });
        expect(rating().getAttribute('role')).toBe('img');
        expect(rating().getAttribute('aria-label')).toBe('Rate this recipe: 4.2 out of 5');
        expect(items().every(item => !item.hasAttribute('role'))).toBe(true);
        expect(items().every(item => !item.hasAttribute('tabindex'))).toBe(true);
        expect(items().every(item => !item.hasAttribute('aria-label'))).toBe(true);
    });

    it('reads the value alone when unnamed, by valueText', () => {
        const { fixture } = render(PairHost);
        const first = required(
            (fixture.nativeElement as HTMLElement).querySelector('durusu-rating')
        );
        expect(first.getAttribute('aria-label')).toBe('1.5 out of 5');
        TestBed.resetTestingModule();
        const { rating, set } = render(RatingHost);
        set(component => {
            component.readonly.set(true);
            component.value.set(3);
            component.valueText.set((value, max) => `${String(value)}/${String(max)}`);
        });
        expect(rating().getAttribute('aria-label')).toBe('Rate this recipe: 3/5');
    });

    it('reads its value after a label it is given by id', () => {
        const { rating, set } = render(RatingHost);
        set(component => {
            component.readonly.set(true);
            component.labelledby.set('label');
            component.value.set(2);
        });
        const words = required(rating().querySelector('.duc-rating__value-words'));
        expect(rating().getAttribute('aria-labelledby')).toBe(`label ${words.id}`);
        expect(words.textContent.trim()).toBe('2 out of 5');
        expect(rating().hasAttribute('aria-label')).toBe(false);
    });

    it('says nothing of disabled or invalid', () => {
        const { rating, set } = render(RatingHost);
        set(component => {
            component.readonly.set(true);
            component.disabled.set(true);
            component.errorState.set(true);
        });
        expect(rating().hasAttribute('aria-disabled')).toBe(false);
        expect(rating().hasAttribute('aria-invalid')).toBe(false);
    });
});

describe('precision', () => {
    it('makes a radio of each half star, named by its score', () => {
        const { items, rating, set } = render(RatingHost);
        set(component => component.precision.set('half'));
        expect(items().length).toBe(10);
        expect(rating().style.getPropertyValue('--_parts')).toBe('2');
        expect(
            items()
                .slice(4, 6)
                .map(item => item.getAttribute('aria-label'))
        ).toEqual(['2.5 of 5', '3 of 5']);
        expect(
            items()
                .slice(4, 6)
                .map(item => item.style.getPropertyValue('--_star-index'))
        ).toEqual(['2', '2']);
        expect(
            items()
                .slice(4, 6)
                .map(item => item.style.getPropertyValue('--_part-index'))
        ).toEqual(['0', '1']);
        expect(items()[4]?.classList).toContain('duc-rating__item--first');
        expect(items()[5]?.classList).toContain('duc-rating__item--last');
    });

    it('chooses the part clicked, and checks its radio', () => {
        const { host, items, click, set, states } = render(RatingHost);
        set(component => component.precision.set('half'));
        click(4);
        expect(host.value()).toBe(2.5);
        expect(items()[4]?.getAttribute('aria-checked')).toBe('true');
        expect(items()[4]?.getAttribute('tabindex')).toBe('0');
        expect(states()).toEqual(['full', 'full', 'partial', 'empty', 'empty']);
    });

    it('clears a part clicked again when resettable, not a nearby one', () => {
        const { host, click, set } = render(RatingHost);
        set(component => {
            component.precision.set('half');
            component.resettable.set(true);
        });
        click(4);
        expect(host.value()).toBe(2.5);
        click(5);
        expect(host.value()).toBe(3);
        click(5);
        expect(host.value()).toBe(0);
    });

    it('previews a part, a partial star drawn in the preview colours', () => {
        const { fixture, host, hover, rating, set } = render(RatingHost);
        settle(fixture);
        set(component => component.precision.set('half'));
        hover(4);
        expect(host.previews).toEqual([2.5]);
        expect(rating().querySelectorAll('.duc-rating__stop--previewed').length).toBe(2);
    });

    it('steps a part at a time, and a star with Page Up and Page Down', () => {
        const { host, key, set, items } = render(RatingHost);
        set(component => component.precision.set('half'));
        key('ArrowRight');
        expect(host.value()).toBe(0.5);
        expect(document.activeElement).toBe(items()[0]);
        key('PageUp', required(items()[0]));
        expect(host.value()).toBe(1.5);
        key('End', required(items()[2]));
        expect(host.value()).toBe(5);
        key('PageDown', required(items()[9]));
        expect(host.value()).toBe(4);
        key('Home', required(items()[7]));
        expect(host.value()).toBe(0.5);
    });

    it('steps from a value between parts to the parts either side', () => {
        const { host, key, set } = render(RatingHost);
        set(component => {
            component.precision.set('half');
            component.value.set(2.3);
        });
        key('ArrowRight');
        expect(host.value()).toBe(2.5);
        set(component => component.value.set(2.3));
        key('ArrowLeft');
        expect(host.value()).toBe(2);
    });

    it('steps cleanly from a value with binary error', () => {
        const { host, key, set } = render(RatingHost);
        set(component => {
            component.precision.set('half');
            component.value.set(2.3 * 1);
        });
        key('ArrowRight');
        expect(host.value()).toBe(2.5);
    });

    it('takes exact input as whole stars, with a warning; read-only, it shows any fraction', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const { fixture, items, set, states } = render(RatingHost);
        set(component => component.precision.set('exact'));
        settle(fixture);
        expect(items().length).toBe(5);
        expect(warn).toHaveBeenCalledWith(
            expect.stringContaining('precision="exact" is for a read-only rating'),
            expect.anything()
        );
        set(component => {
            component.readonly.set(true);
            component.value.set(3.33);
        });
        expect(states()).toEqual(['full', 'full', 'full', 'partial', 'empty']);
    });

    it('takes its default from the config', () => {
        const { items } = render(RatingHost, [provideRatingConfig({ precision: 'half' })]);
        expect(items().length).toBe(10);
    });
});

describe('max', () => {
    it('floors to a whole number of at least 1, with a warning', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const { items, set } = render(RatingHost);
        set(component => component.max.set('3.7'));
        expect(items().length).toBe(3);
        set(component => component.max.set(0));
        expect(items().length).toBe(1);
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('max="0"'));
    });

    it('falls back to the config, 5, when unset', () => {
        const { items, set } = render(RatingHost);
        set(component => component.max.set(undefined));
        expect(items().length).toBe(5);
    });

    it('brings a value over max into range', () => {
        const { host, set } = render(RatingHost);
        set(component => component.value.set(4));
        set(component => component.max.set(3));
        expect(host.value()).toBe(3);
    });
});

describe('the pointer', () => {
    it('chooses the star clicked', () => {
        const { host, click } = render(RatingHost);
        click(3);
        expect(host.value()).toBe(4);
    });

    it('clears the score on a click on it, only when resettable', () => {
        const { host, click, set } = render(RatingHost);
        click(2);
        click(2);
        expect(host.value()).toBe(3);
        set(component => component.resettable.set(true));
        click(2);
        expect(host.value()).toBe(0);
    });

    it('chooses star 3 for a written 2.6, rather than clearing', () => {
        const { host, click, set } = render(RatingHost);
        set(component => {
            component.resettable.set(true);
            component.value.set(2.6);
        });
        click(2);
        expect(host.value()).toBe(3);
    });

    it('does nothing while read-only or disabled', () => {
        const { host, click, set } = render(RatingHost);
        set(component => component.readonly.set(true));
        click(1);
        set(component => {
            component.readonly.set(false);
            component.disabled.set(true);
        });
        click(1);
        expect(host.value()).toBe(0);
    });

    it('previews the score under the pointer, emitting it once per change', () => {
        const { fixture, host, hover, states, rating } = render(RatingHost);
        settle(fixture);
        hover(2);
        hover(2);
        expect(host.previews).toEqual([3]);
        expect(states()).toEqual(['full', 'full', 'full', 'empty', 'empty']);
        expect(rating().classList).toContain('duc-rating--previewing');
        expect(rating().querySelectorAll('.duc-rating__star--previewed').length).toBe(3);
    });

    it('shows the value again when the pointer leaves, emitting 0', () => {
        const { fixture, host, hover, leave, states, set } = render(RatingHost);
        settle(fixture);
        set(component => component.value.set(1));
        hover(3);
        leave();
        expect(host.previews).toEqual([4, 0]);
        expect(states()).toEqual(['full', 'empty', 'empty', 'empty', 'empty']);
        leave();
        expect(host.previews).toEqual([4, 0]);
    });

    it('previews the current score too, so that the look never flips across its parts', () => {
        const { fixture, hover, rating, set } = render(RatingHost);
        settle(fixture);
        set(component => component.value.set(3));
        hover(2);
        expect(rating().classList).toContain('duc-rating--previewing');
        expect(rating().querySelectorAll('.duc-rating__star--previewed').length).toBe(3);
    });

    it('shows the previewed score in the number beside the stars', () => {
        const { fixture, hover, leave, rating, set } = render(RatingHost);
        settle(fixture);
        set(component => {
            component.showValue.set(true);
            component.precision.set('half');
            component.value.set(1);
        });
        hover(4);
        expect(rating().querySelector('.duc-rating__value')?.textContent.trim()).toBe('2.5');
        leave();
        expect(rating().querySelector('.duc-rating__value')?.textContent.trim()).toBe('1');
    });

    it('does not preview the star just clicked until the pointer moves on', () => {
        const { fixture, host, hover, click, rating, set } = render(RatingHost);
        settle(fixture);
        set(component => component.resettable.set(true));
        hover(1);
        click(1);
        hover(1);
        expect(host.value()).toBe(2);
        click(1);
        hover(1);
        expect(host.value()).toBe(0);
        expect(rating().classList).not.toContain('duc-rating--previewing');
        hover(3);
        hover(1);
        expect(rating().classList).toContain('duc-rating--previewing');
    });

    it('has no hover for a finger, but a pen hovers', () => {
        const { fixture, host, hover } = render(RatingHost);
        settle(fixture);
        hover(2, 'touch');
        expect(host.previews).toEqual([]);
        hover(2, 'pen');
        expect(host.previews).toEqual([3]);
    });

    it('drops a preview when it stops taking input, and has none read-only', () => {
        const { fixture, host, hover, set } = render(RatingHost);
        settle(fixture);
        hover(2);
        set(component => component.readonly.set(true));
        expect(host.previews).toEqual([3, 0]);
        hover(4);
        expect(host.previews).toEqual([3, 0]);
    });
});

describe('the keyboard', () => {
    it('moves the score a star at a time with the arrows, focus with it', () => {
        const { host, key, items } = render(RatingHost);
        key('ArrowRight');
        expect(host.value()).toBe(1);
        expect(document.activeElement).toBe(items()[0]);
        key('ArrowDown', required(items()[0]));
        expect(host.value()).toBe(2);
        expect(document.activeElement).toBe(items()[1]);
        key('ArrowLeft', required(items()[1]));
        key('ArrowUp', required(items()[0]));
        expect(host.value()).toBe(1);
    });

    it('stops at the ends, and Home and End jump to them', () => {
        const { host, key, set } = render(RatingHost);
        set(component => component.value.set(5));
        key('ArrowRight');
        expect(host.value()).toBe(5);
        key('Home');
        expect(host.value()).toBe(1);
        key('ArrowLeft');
        expect(host.value()).toBe(1);
        key('End');
        expect(host.value()).toBe(5);
    });

    it('steps from a fraction to the stars either side', () => {
        const { host, key, set } = render(RatingHost);
        set(component => component.value.set(2.6));
        key('ArrowRight');
        expect(host.value()).toBe(3);
        set(component => component.value.set(2.6));
        key('ArrowLeft');
        expect(host.value()).toBe(2);
    });

    it('mirrors left and right under RTL, but not up and down', () => {
        const { host, key, rating, set } = render(RatingHost);
        rating().setAttribute('dir', 'rtl');
        set(component => component.value.set(3));
        key('ArrowLeft');
        expect(host.value()).toBe(4);
        key('ArrowRight');
        expect(host.value()).toBe(3);
        key('ArrowDown');
        expect(host.value()).toBe(4);
    });

    it('chooses the focused star with Space, and clears it when resettable', () => {
        const { host, key, item, set } = render(RatingHost);
        key(' ', item(3));
        expect(host.value()).toBe(4);
        key(' ', item(3));
        expect(host.value()).toBe(4);
        set(component => component.resettable.set(true));
        key(' ', item(3));
        expect(host.value()).toBe(0);
    });

    it('clears with Backspace or Delete only when resettable', () => {
        const { host, key, set } = render(RatingHost);
        set(component => component.value.set(3));
        expect(key('Backspace').defaultPrevented).toBe(false);
        expect(host.value()).toBe(3);
        set(component => component.resettable.set(true));
        key('Delete');
        expect(host.value()).toBe(0);
    });

    it('leaves other keys alone, and does nothing while disabled', () => {
        const { host, key, set } = render(RatingHost);
        expect(key('a').defaultPrevented).toBe(false);
        expect(key('Tab').defaultPrevented).toBe(false);
        set(component => component.disabled.set(true));
        key('ArrowRight');
        expect(host.value()).toBe(0);
    });

    it('shows the ring for keyboard focus, not for a click', () => {
        const { rating, key, item, apply } = render(RatingHost);
        pointerFocus(item(1));
        apply();
        expect(rating().classList).not.toContain('duc-rating--focus-visible');
        key('ArrowRight', item(1));
        expect(rating().classList).toContain('duc-rating--focus-visible');
        expect(
            required(
                rating().querySelector<SVGRectElement>('.duc-rating__focus-ring')
            ).style.getPropertyValue('--_star-index')
        ).toBe('0');
    });

    it('ignores a modifier pressed alone', () => {
        const { rating, key, item, apply } = render(RatingHost);
        pointerFocus(item(1));
        apply();
        key('Shift', item(1));
        expect(rating().classList).not.toContain('duc-rating--focus-visible');
    });
});

describe('keys held, shared or pressed under a pointer', () => {
    const press = (target: HTMLElement, init: KeyboardEventInit) => {
        const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init });
        target.dispatchEvent(event);
        return event;
    };

    it.each(['altKey', 'ctrlKey', 'metaKey'] as const)('leaves arrows with %s alone', modifier => {
        const { host, item, set } = render(RatingHost);
        set(component => component.value.set(3));
        expect(press(item(2), { key: 'ArrowLeft', [modifier]: true }).defaultPrevented).toBe(false);
        expect(host.value()).toBe(3);
    });

    it('chooses once while Space is held, resettable or not', () => {
        const { host, item, set } = render(RatingHost);
        set(component => component.resettable.set(true));
        press(item(2), { key: ' ' });
        expect(press(item(2), { key: ' ', repeat: true }).defaultPrevented).toBe(true);
        expect(host.value()).toBe(3);
    });

    it('shows the score the keys chose, not the one under a resting pointer', () => {
        const { fixture, host, hover, key, items, states } = render(RatingHost);
        settle(fixture);
        hover(4);
        key('ArrowRight', required(items()[0]));
        expect(host.value()).toBe(1);
        expect(states()).toEqual(['full', 'empty', 'empty', 'empty', 'empty']);
        expect(host.previews[host.previews.length - 1]).not.toBe(5);
    });

    it('keeps focus when a smaller max takes the focused star away', () => {
        const { fixture, host, item, items, rating } = render(RatingHost);
        document.body.append(fixture.nativeElement as HTMLElement);
        settle(fixture);
        item(4).focus();
        host.max.set(3);
        fixture.detectChanges();
        settle(fixture);
        expect(items()).toHaveLength(3);
        expect(rating().contains(document.activeElement)).toBe(true);
    });

    it('takes no focus when the stars change under someone elsewhere', () => {
        const { fixture, host, rating } = render(RatingHost);
        document.body.append(fixture.nativeElement as HTMLElement);
        settle(fixture);
        host.max.set(3);
        fixture.detectChanges();
        settle(fixture);
        expect(rating().contains(document.activeElement)).toBe(false);
    });

    it('reads an average to the hundredth', () => {
        const { rating, set } = render(RatingHost);
        set(component => {
            component.readonly.set(true);
            component.value.set(13 / 3);
        });
        expect(rating().getAttribute('aria-label')).toContain('4.33 out of 5');
    });
});

describe('two-way binding and forms', () => {
    it('reflects a bound value, and writes choices back', () => {
        const { host, states, set, click } = render(RatingHost);
        set(component => component.value.set(2));
        expect(states()).toEqual(['full', 'full', 'empty', 'empty', 'empty']);
        click(4);
        expect(host.value()).toBe(5);
    });

    it('shows a form value, and reports choices, marking the control dirty', () => {
        const { host, items, click, apply } = render(FormHost);
        host.control.setValue(3);
        apply();
        expect(items()[2]?.getAttribute('aria-checked')).toBe('true');
        expect(host.control.dirty).toBe(false);
        click(0);
        expect(host.control.value).toBe(1);
        expect(host.control.dirty).toBe(true);
    });

    it('reads an unusable form value as no score', () => {
        const { host, items, apply } = render(FormHost);
        host.control.setValue('lots');
        apply();
        expect(items().map(item => item.getAttribute('aria-checked'))).not.toContain('true');
        host.control.setValue(null);
        apply();
        expect(items()[0]?.getAttribute('tabindex')).toBe('0');
    });

    it('is touched when focus leaves the stars, not when it moves among them', () => {
        const { host, item, apply } = render(FormHost);
        item(0).dispatchEvent(
            new FocusEvent('focusout', { bubbles: true, relatedTarget: item(1) })
        );
        apply();
        expect(host.control.touched).toBe(false);
        item(1).dispatchEvent(
            new FocusEvent('focusout', { bubbles: true, relatedTarget: document.body })
        );
        apply();
        expect(host.control.touched).toBe(true);
    });

    it('shows as invalid once touched, by the forms config', () => {
        const { host, rating, item, apply } = render(FormHost);
        expect(rating().classList).not.toContain('duc-rating--invalid');
        item(0).dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
        apply();
        TestBed.tick();
        apply();
        expect(host.control.invalid).toBe(true);
        expect(rating().classList).toContain('duc-rating--invalid');
        expect(rating().getAttribute('aria-invalid')).toBe('true');
    });

    it('takes errorState by hand, whatever the form says', () => {
        const { rating, set } = render(RatingHost);
        set(component => component.errorState.set(true));
        expect(rating().classList).toContain('duc-rating--invalid');
        set(component => component.errorState.set(false));
        expect(rating().classList).not.toContain('duc-rating--invalid');
    });

    it('disables through the forms API, or its input, either one', () => {
        const { host, rating, apply } = render(FormHost);
        host.control.disable();
        apply();
        expect(rating().classList).toContain('duc-rating--disabled');
        host.control.enable();
        apply();
        expect(rating().classList).not.toContain('duc-rating--disabled');
    });

    it('tells the form when a smaller max brings its value down', () => {
        const { host, apply } = render(FormHost);
        host.control.setValue(5);
        apply();
        host.max.set(3);
        apply();
        expect(host.control.value).toBe(3);
    });

    it('works with ngModel', async () => {
        const { fixture, items } = render(ModelHost);
        await fixture.whenStable();
        fixture.detectChanges();
        expect(items()[1]?.getAttribute('aria-checked')).toBe('true');
        required(items()[3]).click();
        fixture.detectChanges();
        expect(fixture.componentInstance.value).toBe(4);
    });
});

describe('a custom star', () => {
    it('draws a projected ratingStar template in each star, with its context', () => {
        const { rating } = render(TemplateHost);
        const custom = [...rating().querySelectorAll('.custom')];
        expect(custom.map(element => element.textContent.trim())).toEqual([
            '0',
            '1',
            '2',
            '3',
            '4'
        ]);
        expect(custom.map(element => element.getAttribute('data-fill'))).toEqual([
            '100',
            '100',
            '50',
            '0',
            '0'
        ]);
        expect(rating().querySelector('.unmarked')).toBeNull();
        expect(rating().querySelector('.duc-rating__star')).toBeNull();
        expect(rating().classList).toContain('duc-rating--custom-star');
    });

    it('draws the built-in star again when the template goes', () => {
        const { rating, set } = render(TemplateHost);
        set(component => component.projected.set(false));
        expect(rating().querySelector('.custom')).toBeNull();
        expect(rating().querySelectorAll('.duc-rating__star').length).toBe(5);
    });

    it('comes with the module', () => {
        const { rating } = render(ModuleHost);
        expect(rating().querySelectorAll('.custom').length).toBe(5);
    });
});

describe('configuration', () => {
    it('takes defaults from provideRatingConfig(), and its inputs win', () => {
        const { rating, items, host, click, set } = render(RatingHost, [
            provideRatingConfig({
                max: 3,
                size: 'small',
                resettable: true,
                showValue: true
            }),
            provideRatingLabels({ star: star => `Star ${String(star)}` })
        ]);
        set(component => component.max.set(undefined));
        expect(items().length).toBe(3);
        expect(rating().classList).toContain('duc-rating--small');
        expect(rating().querySelector('.duc-rating__value')).not.toBeNull();
        expect(items()[0]?.getAttribute('aria-label')).toBe('Star 1');
        click(1);
        click(1);
        expect(host.value()).toBe(0);
        set(component => {
            component.resettable.set(false);
            component.size.set('medium');
        });
        click(1);
        click(1);
        expect(host.value()).toBe(2);
        expect(rating().classList).toContain('duc-rating--medium');
    });
});

describe('development messages', () => {
    it('warns of a rating that takes input with no name', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        const { fixture } = render(BareHost);
        settle(fixture);
        expect(warn).toHaveBeenCalledWith(
            expect.stringContaining('[durusu-rating] A rating needs a name'),
            expect.anything()
        );
    });

    it('does not warn of a named or read-only rating', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
        settle(render(RatingHost).fixture);
        TestBed.resetTestingModule();
        settle(render(PairHost).fixture);
        expect(warn).not.toHaveBeenCalled();
    });
});

describe('server rendering and teardown', () => {
    it('renders on the server, with no pointer listeners', () => {
        const add = vi.spyOn(HTMLElement.prototype, 'addEventListener');
        const { fixture, items } = render(RatingHost, [
            { provide: PLATFORM_ID, useValue: 'server' }
        ]);
        settle(fixture);
        expect(items().length).toBe(5);
        expect(add.mock.calls.some(([type]) => type === 'pointermove')).toBe(false);
    });

    it('stops listening once destroyed', () => {
        const { fixture, host, item } = render(RatingHost);
        settle(fixture);
        const element = item(2);
        fixture.destroy();
        element.dispatchEvent(createPointerEvent('pointermove'));
        expect(host.previews).toEqual([]);
    });
});

/** Resolves a path relative to this folder. URL pathnames break on Windows. */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const sassOptions = { loadPaths: [here('../../../node_modules'), here('..')] };

describe('the stylesheet', () => {
    const warnings: string[] = [];
    let css = '';

    beforeAll(() => {
        css = compile(here('./rating.scss'), {
            ...sassOptions,
            logger: { warn: message => warnings.push(message) }
        }).css;
    });

    it('compiles without a warning, in the durusu layer', () => {
        expect(warnings).toEqual([]);
        expect(css.trimStart().startsWith('@layer durusu')).toBe(true);
    });

    // A slot that names no token has no fallback, so the property drops.
    it('reads only tokens it defines', () => {
        expect(css).not.toMatch(/var\(--duc-rating-[a-z0-9-]+\)/);
    });

    it('takes its values from the design system spec', () => {
        for (const reference of [
            'var(--duc-rating-medium-item-size, 24px)',
            'var(--duc-rating-small-item-size, 16px)',
            'var(--duc-rating-large-item-size, 32px)',
            'var(--duc-rating-gap, 4px)',
            'var(--duc-rating-empty-color, var(--durusu-sys-outline))',
            'var(--duc-rating-selected-color, var(--durusu-sys-primary))',
            'var(--duc-rating-hover-stroke-color, var(--durusu-sys-primary))',
            'var(--duc-rating-invalid-color, var(--durusu-sys-danger))',
            'var(--duc-rating-label-text-color, var(--durusu-sys-on-surface-muted))',
            'var(--duc-rating-label-font, var(--durusu-sys-font-weight-normal) var(--durusu-sys-body-small-font-size)/var(--durusu-sys-body-small-line-height) var(--durusu-sys-font-family))',
            'var(--duc-rating-touch-target-size, 1.5rem)',
            'var(--duc-rating-coarse-touch-target-size, 2.75rem)',
            'var(--duc-focus-ring-color, var(--durusu-sys-primary))'
        ]) {
            expect(css, reference).toContain(reference);
        }
        expect(css).toContain('var(--duc-rating-hover-color, var(--durusu-sys-primary-container))');
        expect(css).toMatch(
            /--duc-rating-disabled-color,[^;]*--durusu-sys-on-surface[^;]*--durusu-sys-opacity-disabled-content/
        );
    });

    it('dims a disabled rating by colour, never by opacity', () => {
        expect(css).not.toMatch(/[^-]opacity:/);
        expect(css).toMatch(
            /:where\(\.duc-rating--disabled\) \.duc-rating__star--full \.duc-rating__icon \{\s*fill: var\(--duc-rating-disabled-color/
        );
    });

    it('turns every star danger when invalid, filled or outlined', () => {
        for (const [part, paint] of [
            ['\\.duc-rating__icon', 'stroke: var\\(--duc-rating-invalid-color'],
            [
                '\\.duc-rating__star--full \\.duc-rating__icon',
                'fill: var\\(--duc-rating-invalid-color[^;]*;\\s*stroke: var\\(--duc-rating-invalid-color'
            ],
            [
                '\\.duc-rating__star--previewed \\.duc-rating__icon',
                'fill: var\\(--duc-rating-invalid-hover-color[^;]*danger[^;]*;\\s*stroke: var\\(--duc-rating-invalid-color'
            ],
            ['\\.duc-rating__stop--off', 'stop-color: var\\(--duc-rating-invalid-color'],
            ['\\.duc-rating__glyph', 'color: var\\(--duc-rating-invalid-color']
        ]) {
            expect(css).toMatch(
                new RegExp(`:where\\(\\.duc-rating--invalid\\) ${part} \\{\\s*${paint}`)
            );
        }
        expect(css).not.toMatch(/--_(on|off|size|pitch|target):/);
    });

    it('shows focus as a ring alone, in the drawing', () => {
        expect(css).toMatch(
            /\.duc-rating--focus-visible \.duc-rating__focus-ring \{\s*display: block/
        );
        expect(css).toMatch(/\.duc-rating__item \{[^}]*outline: none/);
    });

    it('mirrors the drawing right to left', () => {
        expect(css).toMatch(/\.duc-rating__drawing:dir\(rtl\) \{\s*transform: scaleX\(-1\)/);
    });

    it('keeps system colours in forced colours', () => {
        const forced = css.slice(css.indexOf('@media (forced-colors: active)'));
        expect(forced).toContain('forced-color-adjust: none');
        expect(forced).toMatch(/\.duc-rating__star--full \.duc-rating__icon \{\s*fill: Highlight/);
        expect(forced).toMatch(/\.duc-rating__icon \{\s*stroke: CanvasText/);
        expect(forced).toMatch(
            /--disabled\) \.duc-rating__star--full \.duc-rating__icon \{\s*fill: GrayText/
        );
    });
});

describe('rating overrides', () => {
    const themed = (body: string) =>
        compileString(`@use 'index' as durusu;\n${body}`, sassOptions).css;

    it('writes a known token on the rule it is in', () => {
        expect(
            themed(
                `.t { @include durusu.rating-overrides((medium-item-size: 2rem, selected-color: red)); }`
            )
        ).toMatch(
            /\.t \{\s*--duc-rating-medium-item-size: 2rem;\s*--duc-rating-selected-color: red;/
        );
    });

    it('fails the build on an unknown token', () => {
        for (const old of ['star-size', 'star-filled-color', 'reset-size', 'disabled-opacity']) {
            expect(
                () => themed(`.t { @include durusu.rating-overrides((${old}: 0)); }`),
                old
            ).toThrow(/not one of the component's tokens/);
        }
    });
});
