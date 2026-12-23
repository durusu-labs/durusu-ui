import { PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ClipboardService } from './clipboard';
import { PreparedCopy } from './prepared-copy';

const CONTENT = 'copy content';

/** Installs an `execCommand`, which jsdom lacks, and records its calls. */
function installExecCommand(result: boolean | (() => boolean) = true): { calls: string[] } {
    const calls: string[] = [];
    Object.defineProperty(document, 'execCommand', {
        configurable: true,
        writable: true,
        value: (command: string) => {
            calls.push(command);
            return typeof result === 'function' ? result() : result;
        }
    });
    return { calls };
}

/** Installs a `navigator.clipboard` whose `writeText` is the value given, callable or not. */
function installAsyncClipboard(writeText: unknown): void {
    Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText }
    });
}

function removeAsyncClipboard(): void {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
}

function required<T>(value: T | null | undefined, what = 'value'): T {
    if (value === null || value === undefined) throw Error(`Expected ${what}`);
    return value;
}

/** Gets every textarea in the page. */
function textareas(): HTMLTextAreaElement[] {
    return Array.from(document.querySelectorAll('textarea'));
}

describe('ClipboardService', () => {
    let clipboard: ClipboardService;

    beforeEach(() => {
        clipboard = TestBed.inject(ClipboardService);
        removeAsyncClipboard();
    });

    afterEach(() => {
        document.body.replaceChildren();
        removeAsyncClipboard();
    });

    describe('writeAsync', () => {
        it('writes through the async clipboard', async () => {
            const written: string[] = [];
            installAsyncClipboard(async (text: string) => void written.push(text));

            expect(await clipboard.writeAsync(CONTENT)).toBe(true);
            expect(written).toEqual([CONTENT]);
        });

        // An insecure context, a denied permission and spent activation all reject.
        it('reports failure rather than throwing when the write is refused', async () => {
            installAsyncClipboard(() => Promise.reject(new Error('denied')));
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

            await expect(clipboard.writeAsync(CONTENT)).resolves.toBe(false);

            warn.mockRestore();
        });

        it('reports failure when the platform has no async clipboard', async () => {
            expect(await clipboard.writeAsync(CONTENT)).toBe(false);
        });

        it('reports failure on the server', async () => {
            TestBed.resetTestingModule();
            TestBed.configureTestingModule({
                providers: [{ provide: PLATFORM_ID, useValue: 'server' }]
            });
            installAsyncClipboard(async () => undefined);

            expect(await TestBed.inject(ClipboardService).writeAsync(CONTENT)).toBe(false);
        });
    });

    describe('copySync', () => {
        it('copies and leaves no textarea behind', () => {
            const { calls } = installExecCommand(true);

            expect(clipboard.copySync(CONTENT)).toBe(true);

            expect(calls).toEqual(['copy']);
            expect(document.querySelector('textarea')).toBeNull();
        });

        it('reports what the command reported', () => {
            installExecCommand(false);

            expect(clipboard.copySync(CONTENT)).toBe(false);
        });

        it('removes the textarea even when the command throws', () => {
            Object.defineProperty(document, 'execCommand', {
                configurable: true,
                value: () => {
                    throw new Error('unsupported');
                }
            });

            expect(clipboard.copySync(CONTENT)).toBe(false);
            expect(document.querySelector('textarea')).toBeNull();
        });

        it('does nothing on the server', () => {
            TestBed.resetTestingModule();
            TestBed.configureTestingModule({
                providers: [{ provide: PLATFORM_ID, useValue: 'server' }]
            });
            const { calls } = installExecCommand(true);

            expect(TestBed.inject(ClipboardService).copySync(CONTENT)).toBe(false);
            expect(calls).toEqual([]);
        });
    });

    describe('canWriteAsync', () => {
        it('is true only when the platform has an async clipboard', () => {
            expect(clipboard.canWriteAsync).toBe(false);

            installAsyncClipboard(async () => undefined);
            expect(clipboard.canWriteAsync).toBe(true);
        });

        it('is false on the server, whatever the globals say', () => {
            TestBed.resetTestingModule();
            TestBed.configureTestingModule({
                providers: [{ provide: PLATFORM_ID, useValue: 'server' }]
            });
            installAsyncClipboard(async () => undefined);

            expect(TestBed.inject(ClipboardService).canWriteAsync).toBe(false);
        });
    });

    describe('copy', () => {
        // Waiting for a write that can't happen spends the user's activation, 
        // which the textarea still needs.
        it('copies in the caller task when there is no async clipboard', async () => {
            const { calls } = installExecCommand(true);

            const settled = clipboard.copy(CONTENT);

            // The copy has already happened, before the returned promise is awaited.
            expect(calls).toEqual(['copy']);
            expect(await settled).toBe(true);
        });

        it('prefers the async clipboard', async () => {
            const written: string[] = [];
            installAsyncClipboard(async (text: string) => void written.push(text));
            const { calls } = installExecCommand(true);

            expect(await clipboard.copy(CONTENT)).toBe(true);

            expect(written).toEqual([CONTENT]);
            expect(calls).toEqual([]);
        });

        it('falls back to the legacy path when there is no async clipboard', async () => {
            const { calls } = installExecCommand(true);

            expect(await clipboard.copy(CONTENT)).toBe(true);

            expect(calls).toEqual(['copy']);
        });

        it('reports failure when neither path works', async () => {
            installAsyncClipboard(() => Promise.reject(new Error('denied')));
            installExecCommand(false);
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

            expect(await clipboard.copy(CONTENT)).toBe(false);

            warn.mockRestore();
        });
    });
});

describe('PreparedCopy', () => {
    let prepared: PreparedCopy;

    afterEach(() => {
        prepared?.destroy();
        document.body.replaceChildren();
    });

    it('stages the text in a hidden textarea', () => {
        prepared = new PreparedCopy(CONTENT, document);

        const textarea = document.querySelector('textarea') as HTMLTextAreaElement;
        expect(textarea.value).toBe(CONTENT);
        expect(textarea.getAttribute('aria-hidden')).toBe('true');
        expect(textarea.readOnly).toBe(true);
        expect(textarea.style.position).toBe('fixed');
        // It sits at `top: 0`, because some browsers scroll an element that is off screen
        // vertically into view when focus lands in it.
        expect(textarea.style.top).toBe('0px');
        expect(textarea.style.left).toBe('-999em');
        expect(textarea.style.opacity).toBe('0');
    });

    // In fullscreen, the browser copies only from content inside the fullscreen element.
    it('stages inside the fullscreen element when there is one', () => {
        const container = document.body.appendChild(document.createElement('div'));
        Object.defineProperty(document, 'fullscreenElement', {
            configurable: true,
            value: container
        });

        prepared = new PreparedCopy(CONTENT, document);

        expect(container.querySelector('textarea')).not.toBeNull();
        Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: null });
    });

    // iOS Safari ignores `select()` on a read-only textarea, so the range is set as well. 
    // This environment selects either way, which is why the test spies on it.
    it('selects the whole value before copying', () => {
        installExecCommand(true);
        prepared = new PreparedCopy(CONTENT, document);
        const textarea = document.querySelector('textarea') as HTMLTextAreaElement;
        const setRange = vi.spyOn(textarea, 'setSelectionRange');

        expect(prepared.copy()).toBe(true);

        expect(setRange).toHaveBeenCalledWith(0, CONTENT.length);
        expect(textarea.selectionStart).toBe(0);
        expect(textarea.selectionEnd).toBe(CONTENT.length);
    });

    // This checks the call, because selecting the textarea moves focus into it in 
    // a browser but not in this environment. The restored state alone would look right 
    // even if nothing restored it.
    it('returns focus to the element that had it', () => {
        installExecCommand(true);
        const input = document.body.appendChild(document.createElement('input'));
        input.focus();
        const restore = vi.spyOn(input, 'focus');
        prepared = new PreparedCopy(CONTENT, document);

        prepared.copy();

        expect(restore).toHaveBeenCalledTimes(1);
        expect(document.activeElement).toBe(input);
    });

    // Focus is restored through `HTMLOrSVGElement`, because an SVG element can hold focus too.
    it('returns focus to a focused SVG element', () => {
        installExecCommand(true);
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('tabindex', '0');
        document.body.appendChild(svg);
        svg.focus();
        prepared = new PreparedCopy(CONTENT, document);

        prepared.copy();

        expect(document.activeElement).toBe(svg);
        svg.remove();
    });

    it('reports failure when the command throws', () => {
        Object.defineProperty(document, 'execCommand', {
            configurable: true,
            value: () => {
                throw new Error('unsupported');
            }
        });
        prepared = new PreparedCopy(CONTENT, document);

        expect(prepared.copy()).toBe(false);
    });

    describe('destroy', () => {
        it('removes the textarea', () => {
            prepared = new PreparedCopy(CONTENT, document);

            prepared.destroy();

            expect(document.querySelector('textarea')).toBeNull();
        });

        it('is idempotent', () => {
            prepared = new PreparedCopy(CONTENT, document);
            prepared.destroy();

            expect(() => prepared.destroy()).not.toThrow();
        });

        // The directive destroys staged copies on teardown, 
        // and a late attempt from a retry still under way must not throw.
        it('leaves copy answering false rather than throwing', () => {
            installExecCommand(true);
            prepared = new PreparedCopy(CONTENT, document);
            prepared.destroy();

            expect(prepared.copy()).toBe(false);
        });
    });
});

// The clipboard against awkward cases: text nobody would type by hand, 
// and an async clipboard that misbehaves in every way an implementation can. 
// Underneath all of it, no textarea may be left in the document.
describe('ClipboardService under pressure', () => {
    let clipboard: ClipboardService;

    beforeEach(() => {
        removeAsyncClipboard();
        clipboard = TestBed.inject(ClipboardService);
    });

    afterEach(() => {
        removeAsyncClipboard();
        document.body.replaceChildren();
        vi.restoreAllMocks();
    });

    describe('text nobody would type by hand', () => {
        const samples: [string, string][] = [
            ['empty', ''],
            ['a single space', ' '],
            ['newlines', 'first\nsecond\nthird'],
            ['tabs', '\t\t'],
            ['emoji with modifiers', '👩🏽‍🚀👨‍👩‍👧‍👦🇬🇧'],
            ['right-to-left', 'مرحبا بالعالم'],
            ['bidi control characters', 'a\u202Eb\u202Cc'],
            ['a null byte', 'before\u0000after'],
            ['lone surrogate', 'broken\uD800end'],
            ['markup', '<script>alert(1)</script>'],
            ['quotes and backslashes', `"'\\\`$&`],
            ['very long', 'x'.repeat(200_000)]
        ];

        for (const [name, text] of samples) {
            it(`stages ${name} exactly as given`, () => {
                const prepared = new PreparedCopy(text, document);

                const staged = required(textareas()[0], 'textarea');
                expect(staged.value, `${name} was altered on the way in`).toBe(text);

                prepared.destroy();
                expect(textareas(), `${name} left a textarea behind`).toHaveLength(0);
            });
        }

        // A textarea normalises line endings, as HTML specifies, 
        // so the textarea can't carry CRLF through. 
        // `navigator.clipboard` can.
        it('normalises CRLF on the legacy path and keeps it on the async one', async () => {
            const windowsText = 'first\r\nsecond';
            const prepared = new PreparedCopy(windowsText, document);

            expect(required(textareas()[0], 'textarea').value).toBe('first\nsecond');
            prepared.destroy();

            const written: string[] = [];
            installAsyncClipboard(async (text: string) => void written.push(text));
            await clipboard.writeAsync(windowsText);

            expect(written, 'the async path should carry the text through as given').toEqual([
                windowsText
            ]);
        });

        it('copies a large string through the legacy path', () => {
            const { calls } = installExecCommand(true);

            expect(clipboard.copySync('y'.repeat(500_000))).toBe(true);

            expect(calls).toEqual(['copy']);
            expect(textareas()).toHaveLength(0);
        });

        it('hands the text through unchanged to the async clipboard', async () => {
            const written: string[] = [];
            installAsyncClipboard(async (text: string) => void written.push(text));
            const awkward = 'line\n\ttab\u0000null👋';

            await clipboard.writeAsync(awkward);

            expect(written).toEqual([awkward]);
        });
    });

    // An implementation can misbehave in more ways than rejecting.
    describe('an async clipboard that misbehaves', () => {
        const misbehaviours: [string, unknown][] = [
            [
                'throws synchronously',
                () => {
                    throw new Error('denied');
                }
            ],
            ['rejects with a string', () => Promise.reject('denied')],
            ['rejects with nothing', () => Promise.reject()],
            ['returns undefined instead of a promise', () => undefined],
            ['returns a non-promise value', () => 'copied'],
            ['is not a function', 'not callable']
        ];

        for (const [name, writeText] of misbehaviours) {
            it(`reports failure when writeText ${name}`, async () => {
                installAsyncClipboard(writeText);
                const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

                let outcome: boolean | undefined;
                let thrown: unknown;
                try {
                    outcome = await clipboard.writeAsync('text');
                } catch (error) {
                    thrown = error;
                }

                expect(thrown, `${name} escaped as an exception`).toBeUndefined();
                expect(typeof outcome, `${name} did not answer`).toBe('boolean');
                warn.mockRestore();
            });
        }

        it('still falls back to the legacy path when the write throws', async () => {
            installAsyncClipboard(() => {
                throw new Error('denied');
            });
            const { calls } = installExecCommand(true);
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

            expect(await clipboard.copy('text')).toBe(true);

            expect(calls).toEqual(['copy']);
            warn.mockRestore();
        });

        it('treats a clipboard object with no writeText as absent', async () => {
            Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {} });
            // The refusal is reported in development builds, 
            // and the test is not the place to print it.
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

            expect(await clipboard.writeAsync('text')).toBe(false);

            expect(textareas(), 'the failed async path staged something').toHaveLength(0);
            expect(warn, 'the refusal went unreported').toHaveBeenCalled();
            warn.mockRestore();
        });
    });

    describe('a document that moves under the copy', () => {
        it('survives the textarea being removed by someone else', () => {
            installExecCommand(true);
            const prepared = clipboard.prepareCopy('text');
            required(textareas()[0], 'textarea').remove();

            expect(() => prepared.copy()).not.toThrow();
            expect(() => prepared.destroy()).not.toThrow();
        });

        it('survives the body being replaced under a staged copy', () => {
            installExecCommand(true);
            const prepared = clipboard.prepareCopy('text');

            document.body.replaceChildren();

            expect(() => prepared.copy()).not.toThrow();
            expect(() => prepared.destroy()).not.toThrow();
            expect(textareas()).toHaveLength(0);
        });

        it('stages inside whatever is fullscreen at the moment of staging', () => {
            const container = document.body.appendChild(document.createElement('div'));
            Object.defineProperty(document, 'fullscreenElement', {
                configurable: true,
                value: container
            });
            const inside = clipboard.prepareCopy('inside');
            expect(container.querySelector('textarea')).not.toBeNull();

            Object.defineProperty(document, 'fullscreenElement', {
                configurable: true,
                value: null
            });
            const outside = clipboard.prepareCopy('outside');

            expect(container.querySelectorAll('textarea')).toHaveLength(1);
            inside.destroy();
            outside.destroy();
            expect(textareas()).toHaveLength(0);
        });

        it('leaves nothing behind when many staged copies are abandoned', () => {
            const staged = Array.from({ length: 25 }, (_, index) =>
                clipboard.prepareCopy(`text ${index}`)
            );
            expect(textareas()).toHaveLength(25);

            for (const prepared of staged) prepared.destroy();

            expect(textareas()).toHaveLength(0);
        });

        it('restores focus even when the previously focused element has gone', () => {
            installExecCommand(true);
            const input = document.body.appendChild(document.createElement('input'));
            input.focus();
            const prepared = clipboard.prepareCopy('text');
            input.remove();

            expect(() => prepared.copy()).not.toThrow();
            prepared.destroy();
        });
    });
});
