import { TestBed } from '@angular/core/testing';
import { AriaDescriber, DESCRIBEDBY_HOST_ATTRIBUTE } from './aria-describer';
import { getAriaReferenceIds } from './aria-reference';

describe('AriaDescriber', () => {
    let describer: AriaDescriber;
    let host: HTMLElement;

    const container = () => document.querySelector('.dub-describedby-container');
    const messages = () => Array.from(container()?.children ?? []);
    const describedBy = (element: Element) => getAriaReferenceIds(element, 'aria-describedby');
    const registrySize = () =>
        (describer as unknown as { _messages: Map<unknown, unknown> })._messages.size;

    beforeEach(() => {
        describer = TestBed.inject(AriaDescriber);
        host = document.body.appendChild(document.createElement('button'));
    });

    afterEach(() => {
        document.body.replaceChildren();
    });

    describe('describe', () => {
        it('creates a hidden message and references it', () => {
            describer.describe(host, 'Saves the draft');

            const [message] = messages();
            expect(message?.textContent).toBe('Saves the draft');
            expect(describedBy(host)).toEqual([message?.id]);
            expect(container()?.classList.contains('dub-assistive-only')).toBe(true);
            expect((container() as HTMLElement).style.visibility).toBe('hidden');
        });

        it('shares one message between hosts with the same text', () => {
            const other = document.body.appendChild(document.createElement('button'));

            describer.describe(host, 'Shared');
            describer.describe(other, 'Shared');

            expect(messages()).toHaveLength(1);
            expect(describedBy(other)).toEqual(describedBy(host));
        });

        it('keeps messages with the same text but different roles apart', () => {
            describer.describe(host, 'Heads up', 'status');
            describer.describe(host, 'Heads up');

            expect(messages()).toHaveLength(2);
            expect(messages()[0]?.getAttribute('role')).toBe('status');
        });

        it('references a message only once per host', () => {
            describer.describe(host, 'Once');
            describer.describe(host, 'Once');

            expect(describedBy(host)).toHaveLength(1);
        });

        // A description equal to the label would be announced twice.
        it('skips a message equal to the aria-label', () => {
            host.setAttribute('aria-label', 'Close');

            describer.describe(host, '  Close ');

            expect(host.hasAttribute('aria-describedby')).toBe(false);
        });

        // The types allow only text or an element, but a caller outside TypeScript can pass
        // anything.
        it('reads a primitive message as text', () => {
            describer.describe(host, 42 as unknown as string);

            expect(messages()[0]?.textContent).toBe('42');
        });

        it('ignores a message that is neither text nor an element', () => {
            for (const message of [null, undefined, {}, [], document.createTextNode('x')]) {
                expect(() => describer.describe(host, message as unknown as string)).not.toThrow();
            }

            expect(host.hasAttribute('aria-describedby')).toBe(false);
            expect(container()).toBeNull();
        });

        it('ignores a host that is not an element', () => {
            const comment = document.createComment('not an element');

            expect(() =>
                describer.describe(comment as unknown as Element, 'Message')
            ).not.toThrow();
            expect(() => describer.describe(null as unknown as Element, 'Message')).not.toThrow();
            expect(container()).toBeNull();
        });

        it('describes several hosts from one message, counting each', () => {
            const second = document.body.appendChild(document.createElement('button'));
            describer.describe(host, 'Shared');
            describer.describe(second, 'Shared');

            describer.removeDescription(host, 'Shared');

            // The second host still references it.
            expect(messages()).toHaveLength(1);
            expect(describedBy(second)).toHaveLength(1);
        });

        it('skips blank messages', () => {
            describer.describe(host, '   ');

            expect(host.hasAttribute('aria-describedby')).toBe(false);
            expect(container()).toBeNull();
        });

        it('references a supplied element, giving it an id if needed', () => {
            const note = document.body.appendChild(document.createElement('p'));

            describer.describe(host, note);

            expect(note.id).not.toBe('');
            expect(describedBy(host)).toEqual([note.id]);
            expect(container()).toBeNull();
        });

        it('keeps the host existing references', () => {
            host.setAttribute('aria-describedby', 'mine');

            describer.describe(host, 'Extra');

            expect(describedBy(host)[0]).toBe('mine');
            expect(describedBy(host)).toHaveLength(2);
        });
    });

    describe('removeDescription', () => {
        it('removes the message once no host references it', () => {
            const other = document.body.appendChild(document.createElement('button'));
            describer.describe(host, 'Shared');
            describer.describe(other, 'Shared');

            describer.removeDescription(host, 'Shared');
            expect(messages()).toHaveLength(1);

            describer.removeDescription(other, 'Shared');
            expect(messages()).toHaveLength(0);
            expect(container()).toBeNull();
        });

        it('keeps the host marker while another generated description remains', () => {
            describer.describe(host, 'One');
            describer.describe(host, 'Two');

            describer.removeDescription(host, 'One');
            expect(host.hasAttribute(DESCRIBEDBY_HOST_ATTRIBUTE)).toBe(true);

            describer.removeDescription(host, 'Two');
            expect(host.hasAttribute(DESCRIBEDBY_HOST_ATTRIBUTE)).toBe(false);
        });

        it('leaves a supplied element in place', () => {
            const note = document.body.appendChild(document.createElement('p'));
            describer.describe(host, note);

            describer.removeDescription(host, note);

            expect(note.isConnected).toBe(true);
            expect(host.hasAttribute('aria-describedby')).toBe(false);
        });

        // A root service that held on to a consumer's element would keep it in memory for good.
        it('forgets a supplied element once nothing references it', () => {
            const note = document.body.appendChild(document.createElement('p'));
            describer.describe(host, note);

            describer.removeDescription(host, note);

            expect(registrySize()).toBe(0);
        });

        it('can describe with a supplied element again after forgetting it', () => {
            const note = document.body.appendChild(document.createElement('p'));
            describer.describe(host, note);
            describer.removeDescription(host, note);

            describer.describe(host, note);

            expect(describedBy(host)).toEqual([note.id]);
        });

        it('ignores a host or message that is not usable', () => {
            describer.describe(host, 'Message');

            expect(() =>
                describer.removeDescription(null as unknown as Element, 'Message')
            ).not.toThrow();
            expect(() =>
                describer.removeDescription(host, null as unknown as string)
            ).not.toThrow();
            expect(describedBy(host)).toHaveLength(1);
        });

        it('removes a primitive message under the same key it was added', () => {
            describer.describe(host, 42 as unknown as string);

            describer.removeDescription(host, 42 as unknown as string);

            expect(host.hasAttribute('aria-describedby')).toBe(false);
            expect(container()).toBeNull();
        });

        it('ignores a message it never registered', () => {
            host.setAttribute('aria-describedby', 'mine');

            describer.removeDescription(host, 'Never described');

            expect(describedBy(host)).toEqual(['mine']);
        });
    });

    describe('teardown', () => {
        // Only the IDs this describer generated go, and the host's own references stay.
        it('strips its own references and leaves foreign ones', () => {
            host.setAttribute('aria-describedby', 'mine');
            describer.describe(host, 'Generated');

            TestBed.resetTestingModule();

            expect(describedBy(host)).toEqual(['mine']);
            expect(host.hasAttribute(DESCRIBEDBY_HOST_ATTRIBUTE)).toBe(false);
            expect(container()).toBeNull();
        });

        it('removes the attribute when it held only generated ids', () => {
            describer.describe(host, 'Generated');

            TestBed.resetTestingModule();

            expect(host.hasAttribute('aria-describedby')).toBe(false);
        });

        it('replaces a stale server-rendered container', () => {
            const stale = document.body.appendChild(document.createElement('div'));
            stale.className = 'dub-describedby-container';
            stale.setAttribute('data-server', '');

            describer.describe(host, 'Fresh');

            expect(stale.isConnected).toBe(false);
            expect(document.querySelectorAll('.dub-describedby-container')).toHaveLength(1);
        });
    });
});
