import { observeContent } from './content-observer';

/** Waits for pending mutation records to be delivered. */
const flush = () => new Promise<void>(resolve => setTimeout(resolve));

describe('observeContent', () => {
    let host: HTMLElement;
    let calls: number;
    let stop: () => void;

    beforeEach(() => {
        host = document.createElement('div');
        host.innerHTML = '<span>Label</span>';
        document.body.append(host);
        calls = 0;
        stop = observeContent(host, () => calls++);
    });

    afterEach(() => {
        stop();
        host.remove();
    });

    it('calls back when text changes', async () => {
        const span = host.firstElementChild as HTMLElement;
        (span.firstChild as Text).data = 'Other';
        await flush();
        expect(calls).toBe(1);
    });

    it('calls back when an element is added or removed', async () => {
        host.append(document.createElement('b'));
        await flush();
        host.lastChild?.remove();
        await flush();
        expect(calls).toBe(2);
    });

    it('ignores comments being added, removed or edited', async () => {
        const comment = document.createComment('container');
        host.append(comment);
        await flush();
        comment.data = 'changed';
        await flush();
        comment.remove();
        await flush();
        expect(calls).toBe(0);
    });

    it('calls back once for a batch that mixes comments and content', async () => {
        host.append(document.createComment('anchor'), document.createTextNode('Count'));
        await flush();
        expect(calls).toBe(1);
    });

    it('ignores attribute changes', async () => {
        host.setAttribute('class', 'changed');
        await flush();
        expect(calls).toBe(0);
    });

    it('stops when the returned function is called, and a second call does nothing', async () => {
        stop();
        stop();
        host.append('More');
        await flush();
        expect(calls).toBe(0);
    });

    it('does nothing where MutationObserver is missing', () => {
        const original = globalThis.MutationObserver;
        // @ts-expect-error The global is removed to stand for a server.
        delete globalThis.MutationObserver;
        try {
            expect(() => observeContent(host, () => undefined)()).not.toThrow();
        } finally {
            globalThis.MutationObserver = original;
        }
    });
});
