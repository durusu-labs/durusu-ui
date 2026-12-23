import { PLATFORM_ID, Provider } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
    LIVE_ANNOUNCER_ELEMENT,
    LiveAnnouncer,
    LiveAnnouncerConfig,
    provideLiveAnnouncerConfig
} from './live-announcer';

/** The delay the announcer waits before writing a message. */
const WRITE_DELAY = 100;

/** Gets the live region the announcer created. */
function region(): HTMLElement {
    const element = document.querySelector<HTMLElement>('.dub-live-announcer');
    if (!element) throw Error('There is no live region');
    return element;
}

function announcer(providers: Provider[] = []): LiveAnnouncer {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers });
    return TestBed.inject(LiveAnnouncer);
}

function withOptions(options: Partial<LiveAnnouncerConfig>): LiveAnnouncer {
    return announcer([provideLiveAnnouncerConfig(options)]);
}

/** Adds an open modal to the page. */
function modal(): HTMLElement {
    const element = document.body.appendChild(document.createElement('div'));
    element.setAttribute('aria-modal', 'true');
    return element;
}

describe('LiveAnnouncer', () => {
    beforeEach(() => vi.useFakeTimers());

    afterEach(() => {
        TestBed.resetTestingModule();
        vi.useRealTimers();
        document.body.replaceChildren();
    });

    describe('the live region', () => {
        it('creates a hidden polite region at the end of the body', () => {
            announcer();

            const element = region();
            expect(element.parentElement).toBe(document.body);
            expect(element.classList.contains('dub-assistive-only')).toBe(true);
            expect(element.getAttribute('aria-live')).toBe('polite');
            expect(element.getAttribute('aria-atomic')).toBe('true');
            expect(element.id).toMatch(/^dub-live-announcer-/);
        });

        it('removes its region when destroyed', () => {
            announcer();

            TestBed.resetTestingModule();

            expect(document.querySelector('.dub-live-announcer')).toBeNull();
        });

        it('marks a region created on the server', () => {
            announcer([{ provide: PLATFORM_ID, useValue: 'server' }]);

            expect(region().hasAttribute('data-server')).toBe(true);
        });

        // Nothing references a region rendered on the server, so it would sit beside ours.
        it('replaces a region rendered on the server, and leaves other regions alone', () => {
            const stale = document.body.appendChild(document.createElement('div'));
            stale.className = 'dub-live-announcer';
            stale.setAttribute('data-server', '');
            const other = document.body.appendChild(document.createElement('div'));
            other.className = 'dub-live-announcer';

            announcer();

            expect(stale.isConnected).toBe(false);
            expect(other.isConnected).toBe(true);
        });
    });

    describe('announce', () => {
        it('writes the message after a delay', () => {
            const live = announcer();

            live.announce('Saved');
            expect(region().textContent).toBe('');

            vi.advanceTimersByTime(WRITE_DELAY);
            expect(region().textContent).toBe('Saved');
        });

        it('resolves once the message is written', async () => {
            const live = announcer();
            let resolved = false;

            const done = live.announce('Saved').then(() => (resolved = true));
            await Promise.resolve();
            expect(resolved).toBe(false);

            vi.advanceTimersByTime(WRITE_DELAY);
            await done;
            expect(resolved).toBe(true);
        });

        // A screen reader reads the same text again only after the region was cleared.
        it('clears the region before writing the same message again', () => {
            const live = announcer();
            live.announce('Saved');
            vi.advanceTimersByTime(WRITE_DELAY);

            live.announce('Saved');

            expect(region().textContent).toBe('');
            vi.advanceTimersByTime(WRITE_DELAY);
            expect(region().textContent).toBe('Saved');
        });

        it('writes only the last of several quick messages', () => {
            const live = announcer();

            live.announce('One');
            live.announce('Two');
            live.announce('Three');
            vi.advanceTimersByTime(WRITE_DELAY);

            expect(region().textContent).toBe('Three');
        });

        it('resolves every quick message when the last is written', async () => {
            const live = announcer();
            const resolved: string[] = [];

            const first = live.announce('One').then(() => resolved.push('One'));
            const second = live.announce('Two').then(() => resolved.push('Two'));
            vi.advanceTimersByTime(WRITE_DELAY);
            await Promise.all([first, second]);

            expect(resolved).toEqual(['One', 'Two']);
            expect(region().textContent).toBe('Two');
        });
    });

    describe('politeness', () => {
        it('defaults to polite', () => {
            announcer().announce('Saved');

            expect(region().getAttribute('aria-live')).toBe('polite');
        });

        it('takes the politeness given', () => {
            announcer().announce('Failed', 'assertive');

            expect(region().getAttribute('aria-live')).toBe('assertive');
        });

        it('takes the configured politeness', () => {
            withOptions({ politeness: 'assertive' }).announce('Failed');

            expect(region().getAttribute('aria-live')).toBe('assertive');
        });

        it('prefers the politeness given to the configured one', () => {
            withOptions({ politeness: 'assertive' }).announce('Saved', 'polite');

            expect(region().getAttribute('aria-live')).toBe('polite');
        });
    });

    describe('duration', () => {
        it('keeps a message until the next one by default', () => {
            const live = announcer();

            live.announce('Saved');
            vi.advanceTimersByTime(60_000);

            expect(region().textContent).toBe('Saved');
        });

        it('clears a message after the duration given', () => {
            const live = announcer();

            live.announce('Saved', 'polite', 500);
            vi.advanceTimersByTime(WRITE_DELAY + 499);
            expect(region().textContent).toBe('Saved');

            vi.advanceTimersByTime(1);
            expect(region().textContent).toBe('');
        });

        it('takes a duration in place of the politeness', () => {
            const live = withOptions({ politeness: 'assertive' });

            live.announce('Saved', 500);
            vi.advanceTimersByTime(WRITE_DELAY + 500);

            expect(region().getAttribute('aria-live')).toBe('assertive');
            expect(region().textContent).toBe('');
        });

        it('takes the configured duration', () => {
            const live = withOptions({ duration: 500 });

            live.announce('Saved');
            vi.advanceTimersByTime(WRITE_DELAY + 500);

            expect(region().textContent).toBe('');
        });

        it('does not let an earlier duration clear a later message', () => {
            const live = announcer();
            live.announce('One', 'polite', 500);
            vi.advanceTimersByTime(WRITE_DELAY + 200);

            live.announce('Two');
            vi.advanceTimersByTime(WRITE_DELAY + 500);

            expect(region().textContent).toBe('Two');
        });
    });

    describe('clear', () => {
        it('empties the region', () => {
            const live = announcer();
            live.announce('Saved');
            vi.advanceTimersByTime(WRITE_DELAY);

            live.clear();

            expect(region().textContent).toBe('');
        });
    });

    describe('a supplied element', () => {
        function supplied(id = ''): HTMLElement {
            const element = document.body.appendChild(document.createElement('div'));
            element.id = id;
            return element;
        }

        it('announces through it rather than creating a region', () => {
            const element = supplied('mine');
            const live = announcer([{ provide: LIVE_ANNOUNCER_ELEMENT, useValue: element }]);

            live.announce('Saved');
            vi.advanceTimersByTime(WRITE_DELAY);

            expect(element.textContent).toBe('Saved');
            expect(document.querySelector('.dub-live-announcer')).toBeNull();
        });

        // A modal reaches the region through `aria-owns`, which needs an ID.
        it('gives it an ID if it has none, and keeps one it has', () => {
            const bare = supplied();
            announcer([{ provide: LIVE_ANNOUNCER_ELEMENT, useValue: bare }]);
            const named = supplied('mine');
            announcer([{ provide: LIVE_ANNOUNCER_ELEMENT, useValue: named }]);

            expect(bare.id).toMatch(/^dub-live-announcer-/);
            expect(named.id).toBe('mine');
        });

        it('empties it rather than removing it when destroyed', () => {
            const element = supplied('mine');
            const live = announcer([{ provide: LIVE_ANNOUNCER_ELEMENT, useValue: element }]);
            live.announce('Saved');
            vi.advanceTimersByTime(WRITE_DELAY);

            TestBed.resetTestingModule();

            expect(element.isConnected).toBe(true);
            expect(element.textContent).toBe('');
        });
    });

    // Some screen readers ignore everything outside an element with `aria-modal`.
    describe('open modals', () => {
        it('adds the region to an open modal through aria-owns', () => {
            const live = announcer();
            const dialog = modal();

            live.announce('Saved');

            expect(dialog.getAttribute('aria-owns')).toBe(region().id);
        });

        it('keeps the modal own references, and adds the region once', () => {
            const live = announcer();
            const dialog = modal();
            dialog.setAttribute('aria-owns', 'mine');

            live.announce('One');
            live.announce('Two');

            expect(dialog.getAttribute('aria-owns')).toBe(`mine ${region().id}`);
        });

        it('takes the reference back from open modals when destroyed', () => {
            const live = announcer();
            const dialog = modal();
            dialog.setAttribute('aria-owns', 'mine');
            live.announce('Saved');

            TestBed.resetTestingModule();

            expect(dialog.getAttribute('aria-owns')).toBe('mine');
        });

        it('forgets a modal that has closed', () => {
            const live = announcer();
            const dialog = modal();
            live.announce('One');
            dialog.remove();
            const owned = Array.from(
                (live as unknown as { _owningModals: Set<Element> })._owningModals
            );
            expect(owned).toEqual([dialog]);

            live.announce('Two');

            expect((live as unknown as { _owningModals: Set<Element> })._owningModals.size).toBe(0);
        });
    });

    describe('teardown', () => {
        it('drops a message waiting to be written', () => {
            const live = announcer();
            const element = region();
            live.announce('Saved');

            TestBed.resetTestingModule();
            vi.advanceTimersByTime(WRITE_DELAY);

            expect(element.textContent).toBe('');
        });

        // Nothing should wait for an announcement that will never be made.
        it('resolves a pending announcement', async () => {
            const live = announcer();
            const pending = live.announce('Saved');

            TestBed.resetTestingModule();

            await expect(pending).resolves.toBeUndefined();
        });

        it('resolves straight away once destroyed', async () => {
            const live = announcer();
            TestBed.resetTestingModule();

            await expect(live.announce('Saved')).resolves.toBeUndefined();
        });
    });
});
