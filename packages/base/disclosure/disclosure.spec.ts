import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Disclosure } from './disclosure';
import { DisclosureHidden } from './disclosure-state';

@Component({
    imports: [Disclosure],
    template: `
        <div
            id="region"
            durusuDisclosure
            [(expanded)]="open"
            [hiddenMode]="mode()"
            (afterExpand)="events.push('after-expand')"
            (afterCollapse)="events.push('after-collapse')"
            #panel="durusuDisclosure"
            [style.transition-duration]="duration()"
        >
            <div
                id="body"
                [attr.hidden]="panel.state.hidden()"
                (beforematch)="panel.state.onBeforeMatch()"
            >
                <button id="inside" type="button">Inside</button>
            </div>
        </div>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush
})
class Host {
    readonly open = signal(false);
    readonly mode = signal<DisclosureHidden>('until-found');
    readonly duration = signal('0s');
    readonly events: string[] = [];
}

let fixture: ComponentFixture<Host>;
const $ = (id: string) => {
    const found = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>(`#${id}`);
    if (!found) throw new Error(`No #${id}.`);
    return found;
};
const render = () => {
    fixture.detectChanges();
    TestBed.tick();
};

function setup(): Host {
    fixture = TestBed.createComponent(Host);
    render();
    return fixture.componentInstance;
}

/** Dispatches a `transitionend`. jsdom has no `TransitionEvent`, so a plain event stands in. */
function transitionEnd(target: Element, propertyName: string): void {
    const event = new Event('transitionend', { bubbles: true });
    Object.defineProperty(event, 'propertyName', { value: propertyName });
    target.dispatchEvent(event);
}

afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
});

describe('a disclosure', () => {
    it('starts settled as bound: closed, inert and hidden until found, with no events', () => {
        const host = setup();
        expect($('region').hasAttribute('inert')).toBe(true);
        expect($('body').getAttribute('hidden')).toBe('until-found');
        expect($('region').classList).not.toContain('dub-disclosure--open');
        expect(host.events).toEqual([]);
    });

    it('opens at once when nothing transitions, shown and not inert', () => {
        const host = setup();
        host.open.set(true);
        render();
        expect($('region').classList).toContain('dub-disclosure--open');
        expect($('region').hasAttribute('inert')).toBe(false);
        expect($('body').hasAttribute('hidden')).toBe(false);
        expect(host.events).toEqual(['after-expand']);
    });

    it('is inert as soon as it closes, and hidden only once its transition ends', () => {
        const host = setup();
        host.open.set(true);
        render();
        host.duration.set('200ms');
        render();
        host.open.set(false);
        render();
        expect($('region').hasAttribute('inert')).toBe(true);
        expect($('body').hasAttribute('hidden')).toBe(false);
        // The end of another property's transition, or of a child's, settles nothing.
        transitionEnd($('region'), 'opacity');
        transitionEnd($('body'), 'grid-template-rows');
        render();
        expect($('body').hasAttribute('hidden')).toBe(false);
        transitionEnd($('region'), 'grid-template-rows');
        render();
        expect($('body').getAttribute('hidden')).toBe('until-found');
        expect(host.events).toEqual(['after-expand', 'after-collapse']);
    });

    it('settles by a timer when no transitionend comes', () => {
        vi.useFakeTimers();
        const host = setup();
        host.duration.set('200ms');
        render();
        host.open.set(true);
        render();
        expect(host.events).toEqual([]);
        vi.advanceTimersByTime(250);
        expect(host.events).toEqual([]);
        vi.advanceTimersByTime(100);
        render();
        expect(host.events).toEqual(['after-expand']);
    });

    it('is settled only while open and at rest', () => {
        const host = setup();
        const settled = () => $('region').classList.contains('dub-disclosure--settled');
        expect(settled()).toBe(false);
        host.duration.set('200ms');
        host.open.set(true);
        render();
        expect(settled()).toBe(false);
        transitionEnd($('region'), 'grid-template-rows');
        render();
        expect(settled()).toBe(true);
        host.open.set(false);
        render();
        expect(settled()).toBe(false);
    });

    it('opens when find in page reaches it, and says so', () => {
        const host = setup();
        $('body').dispatchEvent(new Event('beforematch'));
        render();
        expect(host.open()).toBe(true);
        expect($('body').hasAttribute('hidden')).toBe(false);
    });

    it('hides a closed body out of reach when asked', () => {
        const host = setup();
        host.mode.set('hidden');
        render();
        expect($('body').getAttribute('hidden')).toBe('hidden');
    });
});
