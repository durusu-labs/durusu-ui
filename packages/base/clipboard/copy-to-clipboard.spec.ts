import {
    Component,
    createEnvironmentInjector,
    EnvironmentInjector,
    Provider,
    runInInjectionContext,
    signal
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ClipboardService } from './clipboard';
import {
    CopyToClipboard,
    injectCopyToClipboardConfig,
    provideCopyToClipboardConfig
} from './copy-to-clipboard';
import { PreparedCopy } from './prepared-copy';

const CONTENT = 'copy content';

@Component({
    selector: 'durusu-copy-host',
    template: `<button
        [durusuCopyToClipboard]="content()"
        [copyToClipboardAttempts]="attempts()"
        (copiedToClipboard)="copied.push($event)"
    >
        Copy
    </button>`,
    imports: [CopyToClipboard]
})
class CopyHost {
    readonly content = signal(CONTENT);
    readonly attempts = signal(1);
    readonly copied: boolean[] = [];
}

/** A host with no `attempts` binding, so that the configured default applies. */
@Component({
    selector: 'durusu-unbound-attempts-host',
    template: `<button
        [durusuCopyToClipboard]="content()"
        (copiedToClipboard)="copied.push($event)"
    >
        Copy
    </button>`,
    imports: [CopyToClipboard]
})
class UnboundAttemptsHost {
    readonly content = signal(CONTENT);
    readonly copied: boolean[] = [];
}

/** A stand-in for the staged copy, reporting what the directive did with it. */
function fakePrepared(copyResult: boolean | (() => boolean) = true) {
    const record = { copies: 0, destroys: 0 };
    const prepared = {
        copy: () => {
            record.copies++;
            return typeof copyResult === 'function' ? copyResult() : copyResult;
        },
        destroy: () => void record.destroys++
    } as unknown as PreparedCopy;
    return { prepared, record };
}

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Waits until a condition holds.
 *
 * The retries are a series of 1 millisecond timers, so how long they take depends on how busy the
 * machine is. Polling for the outcome keeps the tests about behaviour rather than speed.
 */
async function reaches(condition: () => boolean, what: string, timeoutMs = 5000): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (!condition()) {
        if (Date.now() > deadline) throw Error(`timed out waiting: ${what}`);
        await wait(5);
    }
}

async function settled(outcomes: boolean[], timeoutMs = 5000): Promise<void> {
    const deadline = Date.now() + timeoutMs;
    while (outcomes.length === 0) {
        if (Date.now() > deadline) throw Error('the copy never settled');
        await wait(5);
    }
}

/** Pretends `navigator.clipboard` exists and answers as given. */
function stubAsyncWrite(clipboard: ClipboardService, outcome: boolean | Promise<boolean>) {
    vi.spyOn(clipboard, 'canWriteAsync', 'get').mockReturnValue(true);
    return vi
        .spyOn(clipboard, 'writeAsync')
        .mockReturnValue(typeof outcome === 'boolean' ? Promise.resolve(outcome) : outcome);
}

function required<T>(value: T | null | undefined, what = 'value'): T {
    if (value === null || value === undefined) throw Error(`Expected ${what}`);
    return value;
}

function seeded(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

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

function removeAsyncClipboard(): void {
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: undefined });
}

/** Gets every textarea in the page. */
function textareas(): HTMLTextAreaElement[] {
    return Array.from(document.querySelectorAll('textarea'));
}

describe('CopyToClipboard', () => {
    let fixture: ComponentFixture<CopyHost>;
    let host: CopyHost;
    let clipboard: ClipboardService;

    function build(providers: unknown[] = []): void {
        if (providers.length) {
            TestBed.resetTestingModule();
            TestBed.configureTestingModule({ providers: providers as never[] });
        }
        fixture = TestBed.createComponent(CopyHost);
        host = fixture.componentInstance;
        clipboard = TestBed.inject(ClipboardService);
        fixture.detectChanges();
    }

    const button = () => fixture.nativeElement.querySelector('button') as HTMLButtonElement;

    beforeEach(() => build());

    describe('copying', () => {
        it('copies the bound text on click', async () => {
            const write = stubAsyncWrite(clipboard, true);

            button().click();
            await fixture.whenStable();

            expect(write).toHaveBeenCalledWith(CONTENT);
        });

        it('reports success once the async clipboard takes it', async () => {
            stubAsyncWrite(clipboard, true);

            button().click();
            await fixture.whenStable();

            expect(host.copied).toEqual([true]);
        });

        it('falls back to the staged copy when the async clipboard refuses', async () => {
            stubAsyncWrite(clipboard, false);
            const { prepared, record } = fakePrepared(true);
            vi.spyOn(clipboard, 'prepareCopy').mockReturnValue(prepared);

            button().click();
            await fixture.whenStable();

            expect(record.copies).toBe(1);
            expect(host.copied).toEqual([true]);
        });

        it('reports failure when neither path works', async () => {
            stubAsyncWrite(clipboard, false);
            const { prepared } = fakePrepared(false);
            vi.spyOn(clipboard, 'prepareCopy').mockReturnValue(prepared);

            button().click();
            await settled(host.copied);

            expect(host.copied).toEqual([false]);
        });

        it('releases the staged copy however it ends', async () => {
            stubAsyncWrite(clipboard, true);
            const { prepared, record } = fakePrepared(true);
            vi.spyOn(clipboard, 'prepareCopy').mockReturnValue(prepared);

            button().click();
            await fixture.whenStable();

            expect(record.destroys).toBe(1);
        });
    });

    describe('user activation', () => {
        // With no `navigator.clipboard` to try, nothing may be awaited before the textarea copy,
        // because after a microtask the activation can be spent.
        it('runs the legacy copy in the click task when there is no async clipboard', () => {
            vi.spyOn(clipboard, 'canWriteAsync', 'get').mockReturnValue(false);
            const write = vi.spyOn(clipboard, 'writeAsync');
            const { prepared, record } = fakePrepared(true);
            vi.spyOn(clipboard, 'prepareCopy').mockReturnValue(prepared);

            button().click();

            // It copied straight away, with no `await` in between.
            expect(record.copies).toBe(1);
            expect(write).not.toHaveBeenCalled();
        });

        // The textarea copy works only while the user's activation holds. Staging has to happen in
        // the click's own task, before anything is awaited, or a large string is laid out too
        // late to be copied.
        it('stages the copy synchronously within the click', () => {
            stubAsyncWrite(clipboard, false);
            const { prepared } = fakePrepared(true);
            const prepare = vi.spyOn(clipboard, 'prepareCopy').mockReturnValue(prepared);

            button().click();

            expect(prepare).toHaveBeenCalledTimes(1);
        });
    });

    describe('attempts', () => {
        it('retries the staged copy until it takes', async () => {
            stubAsyncWrite(clipboard, false);
            let tries = 0;
            const { prepared, record } = fakePrepared(() => ++tries >= 3);
            vi.spyOn(clipboard, 'prepareCopy').mockReturnValue(prepared);
            host.attempts.set(3);
            fixture.detectChanges();

            button().click();
            await settled(host.copied);

            expect(record.copies).toBe(3);
            expect(host.copied).toEqual([true]);
        });

        it('gives up after the last attempt', async () => {
            stubAsyncWrite(clipboard, false);
            const { prepared, record } = fakePrepared(false);
            vi.spyOn(clipboard, 'prepareCopy').mockReturnValue(prepared);
            host.attempts.set(3);
            fixture.detectChanges();

            button().click();
            await settled(host.copied);

            expect(record.copies).toBe(3);
            expect(host.copied).toEqual([false]);
        });

        it('makes one attempt for a value that is not a number', async () => {
            stubAsyncWrite(clipboard, false);
            const { prepared, record } = fakePrepared(false);
            vi.spyOn(clipboard, 'prepareCopy').mockReturnValue(prepared);
            host.attempts.set('nonsense' as unknown as number);
            fixture.detectChanges();

            button().click();
            await settled(host.copied);

            expect(record.copies).toBe(1);
        });

        // Retries with no cap would go on for as long as the value says.
        it('caps the attempt count', async () => {
            stubAsyncWrite(clipboard, false);
            const { prepared, record } = fakePrepared(false);
            vi.spyOn(clipboard, 'prepareCopy').mockReturnValue(prepared);
            host.attempts.set(5000);
            fixture.detectChanges();

            button().click();
            await settled(host.copied);

            expect(record.copies).toBe(50);
        });

        it('takes its default from the injected config', async () => {
            TestBed.resetTestingModule();
            TestBed.configureTestingModule({
                providers: [provideCopyToClipboardConfig({ attempts: 3 })]
            });
            const unbound = TestBed.createComponent(UnboundAttemptsHost);
            unbound.detectChanges();
            const service = TestBed.inject(ClipboardService);
            stubAsyncWrite(service, false);
            const { prepared, record } = fakePrepared(false);
            vi.spyOn(service, 'prepareCopy').mockReturnValue(prepared);

            (unbound.nativeElement.querySelector('button') as HTMLButtonElement).click();
            await settled(unbound.componentInstance.copied);

            expect(record.copies).toBe(3);
        });

        // A binding is the consumer's choice, and outranks the configured default.
        it('lets a bound value override the configured default', async () => {
            build([provideCopyToClipboardConfig({ attempts: 3 })]);
            stubAsyncWrite(clipboard, false);
            const { prepared, record } = fakePrepared(false);
            vi.spyOn(clipboard, 'prepareCopy').mockReturnValue(prepared);
            host.attempts.set(1);
            fixture.detectChanges();

            button().click();
            await settled(host.copied);

            expect(record.copies).toBe(1);
        });
    });

    describe('provideCopyToClipboardConfig', () => {
        function configIn(...levels: Provider[][]): number {
            let injector = TestBed.inject(EnvironmentInjector);
            for (const providers of levels) {
                injector = createEnvironmentInjector(providers, injector);
            }
            return runInInjectionContext(injector, () => injectCopyToClipboardConfig().attempts);
        }

        it('makes one attempt when nothing is configured', () => {
            expect(configIn()).toBe(1);
        });

        it('keeps the options configured above that a lower level leaves out', () => {
            expect(configIn([provideCopyToClipboardConfig({ attempts: 3 })], [])).toBe(3);
            expect(
                configIn(
                    [provideCopyToClipboardConfig({ attempts: 3 })],
                    [provideCopyToClipboardConfig({})]
                )
            ).toBe(3);
        });

        it('lets a lower level replace an option configured above', () => {
            expect(
                configIn(
                    [provideCopyToClipboardConfig({ attempts: 3 })],
                    [provideCopyToClipboardConfig({ attempts: 5 })]
                )
            ).toBe(5);
        });
    });

    describe('teardown', () => {
        it('stops retrying and releases the staged copy', async () => {
            stubAsyncWrite(clipboard, false);
            const { prepared, record } = fakePrepared(false);
            vi.spyOn(clipboard, 'prepareCopy').mockReturnValue(prepared);
            host.attempts.set(50);
            fixture.detectChanges();

            button().click();
            await reaches(() => record.copies > 0, 'the retry loop to start');
            const madeSoFar = record.copies;

            fixture.destroy();
            await wait(50);

            expect(record.copies).toBe(madeSoFar);
            expect(record.destroys).toBe(1);
        });

        it('says nothing once destroyed', async () => {
            stubAsyncWrite(clipboard, false);
            const { prepared, record } = fakePrepared(false);
            vi.spyOn(clipboard, 'prepareCopy').mockReturnValue(prepared);
            host.attempts.set(20);
            fixture.detectChanges();

            button().click();
            await reaches(() => record.copies > 0, 'the retry loop to start');
            fixture.destroy();
            await wait(50);

            expect(host.copied).toEqual([]);
        });

        // The component can go away while the async write is still in flight.
        it('says nothing when the write lands after destroy', async () => {
            let settle: (taken: boolean) => void = () => undefined;
            stubAsyncWrite(clipboard, new Promise<boolean>(resolve => (settle = resolve)));
            const { prepared, record } = fakePrepared(true);
            vi.spyOn(clipboard, 'prepareCopy').mockReturnValue(prepared);
            const directive = fixture.debugElement
                .query(node => !!node.injector.get(CopyToClipboard, null))
                .injector.get(CopyToClipboard);

            // The copy is started directly, so that the test can wait for it to finish. Emitting
            // from a destroyed directive throws, which would show here as an unhandled rejection.
            const finished = directive.copy();
            fixture.destroy();
            settle(true);

            await expect(finished).resolves.toBeUndefined();
            expect(host.copied).toEqual([]);
            // Nothing is tried on a staged copy that teardown has already released.
            expect(record.copies).toBe(0);
        });

        // Torn down during the write, then refused: the textarea retries must not start on a staged
        // copy that teardown has already released.
        it('does not start the legacy loop after destroy', async () => {
            let settle: (taken: boolean) => void = () => undefined;
            stubAsyncWrite(clipboard, new Promise<boolean>(resolve => (settle = resolve)));
            const { prepared, record } = fakePrepared(false);
            vi.spyOn(clipboard, 'prepareCopy').mockReturnValue(prepared);
            host.attempts.set(10);
            fixture.detectChanges();

            button().click();
            fixture.destroy();
            settle(false);
            await wait(40);

            expect(record.copies).toBe(0);
            expect(record.destroys).toBe(1);
            expect(host.copied).toEqual([]);
        });

        it('stops retrying when teardown happens inside an attempt', async () => {
            stubAsyncWrite(clipboard, false);
            const record = { copies: 0, destroys: 0 };
            vi.spyOn(clipboard, 'prepareCopy').mockReturnValue({
                copy: () => {
                    record.copies++;
                    if (record.copies === 2) fixture.destroy();
                    return false;
                },
                destroy: () => void record.destroys++
            } as unknown as PreparedCopy);
            host.attempts.set(20);
            fixture.detectChanges();

            button().click();
            await reaches(() => record.copies >= 2, 'the attempt that tears down');
            await wait(50);

            expect(record.copies).toBe(2);
        });

        // Timers that have fired must not pile up for the life of the directive.
        it('forgets each timer once it has fired', async () => {
            stubAsyncWrite(clipboard, false);
            const { prepared } = fakePrepared(false);
            vi.spyOn(clipboard, 'prepareCopy').mockReturnValue(prepared);
            host.attempts.set(5);
            fixture.detectChanges();
            const directive = fixture.debugElement
                .query(node => !!node.injector.get(CopyToClipboard, null))
                .injector.get(CopyToClipboard) as unknown as { _timers: Set<unknown> };

            button().click();
            await settled(host.copied);

            expect(directive._timers.size).toBe(0);
        });

        // Each click has its own staged copy and its own retries.
        it('handles overlapping clicks without losing a timer', async () => {
            stubAsyncWrite(clipboard, false);
            const staged: { destroys: number }[] = [];
            vi.spyOn(clipboard, 'prepareCopy').mockImplementation(() => {
                const { prepared, record } = fakePrepared(false);
                staged.push(record);
                return prepared;
            });
            host.attempts.set(30);
            fixture.detectChanges();

            button().click();
            button().click();
            await reaches(() => staged.length === 2, 'both clicks to stage a copy');

            fixture.destroy();
            await wait(60);

            expect(staged).toHaveLength(2);
            expect(staged.every(record => record.destroys === 1)).toBe(true);
        });
    });
});

// A button clicked far faster than a copy can finish. No textarea may be left in the document.
describe('CopyToClipboard under pressure', () => {
    beforeEach(() => removeAsyncClipboard());

    afterEach(() => {
        removeAsyncClipboard();
        document.body.replaceChildren();
        vi.restoreAllMocks();
    });

    describe('the button clicked faster than a copy finishes', () => {
        @Component({
            selector: 'durusu-rapid-click-host',
            template: `<button
                [durusuCopyToClipboard]="text()"
                [copyToClipboardAttempts]="attempts()"
                (copiedToClipboard)="results.push($event)"
            >
                Copy
            </button>`,
            imports: [CopyToClipboard]
        })
        class RapidClickHost {
            readonly text = signal('first');
            readonly attempts = signal(1);
            readonly results: boolean[] = [];
        }

        let fixture: ComponentFixture<RapidClickHost>;
        let host: RapidClickHost;

        function button(): HTMLButtonElement {
            return required(
                fixture.nativeElement.querySelector('button') as HTMLButtonElement | null,
                'button'
            );
        }

        async function settled(count: number, timeoutMs = 5000): Promise<void> {
            const deadline = Date.now() + timeoutMs;
            while (host.results.length < count) {
                if (Date.now() > deadline) throw Error(`only ${host.results.length} of ${count}`);
                await wait(5);
            }
        }

        beforeEach(() => {
            fixture = TestBed.createComponent(RapidClickHost);
            host = fixture.componentInstance;
            fixture.detectChanges();
        });

        it('answers every click, once each', async () => {
            installExecCommand(true);
            for (let click = 0; click < 10; click++) button().click();

            await settled(10);

            expect(host.results).toHaveLength(10);
            expect(textareas(), 'staged copies left behind').toHaveLength(0);
        });

        // The text staged when the button was pressed is the text to copy, even if the binding
        // changes while the retries run.
        it('copies the text as it was when the click happened', async () => {
            const copied: string[] = [];
            Object.defineProperty(document, 'execCommand', {
                configurable: true,
                value: () => {
                    copied.push(required(textareas()[0], 'textarea').value);
                    return true;
                }
            });

            button().click();
            host.text.set('second');
            fixture.detectChanges();
            await settled(1);

            expect(copied).toEqual(['first']);
        });

        it('leaves nothing behind when every click fails its retries', async () => {
            installExecCommand(false);
            host.attempts.set(5);
            fixture.detectChanges();

            for (let click = 0; click < 5; click++) button().click();
            await settled(5);

            expect(host.results).toEqual([false, false, false, false, false]);
            expect(textareas()).toHaveLength(0);
        });

        it('leaves nothing behind when destroyed mid-retry', async () => {
            installExecCommand(false);
            host.attempts.set(40);
            fixture.detectChanges();
            for (let click = 0; click < 4; click++) button().click();
            await wait(10);

            fixture.destroy();
            await wait(60);

            expect(textareas(), 'teardown left staged copies behind').toHaveLength(0);
            expect(host.results, 'results arrived after teardown').toEqual([]);
        });

        // An unsupported command throws rather than answering false, and that must not stop the
        // retries or the teardown.
        it('answers and cleans up when the command throws', async () => {
            Object.defineProperty(document, 'execCommand', {
                configurable: true,
                value: () => {
                    throw new Error('unsupported');
                }
            });
            host.attempts.set(3);
            fixture.detectChanges();

            button().click();
            await settled(1);

            expect(host.results).toEqual([false]);
            expect(textareas(), 'a throwing command left a textarea behind').toHaveLength(0);
        });

        it('keeps working after a failed run', async () => {
            installExecCommand(false);
            button().click();
            await settled(1);
            expect(host.results).toEqual([false]);

            installExecCommand(true);
            button().click();
            await settled(2);

            expect(host.results).toEqual([false, true]);
            expect(textareas()).toHaveLength(0);
        });

        describe('randomized clicking', () => {
            for (const seed of [3, 17, 271]) {
                it(`leaves nothing behind for seed ${seed}`, async () => {
                    const next = seeded(seed);
                    let succeed = true;
                    Object.defineProperty(document, 'execCommand', {
                        configurable: true,
                        value: () => succeed
                    });
                    let expected = 0;

                    for (let step = 0; step < 20; step++) {
                        succeed = next() < 0.5;
                        host.attempts.set(Math.floor(next() * 4) + 1);
                        host.text.set(`text ${step}`);
                        fixture.detectChanges();

                        const clicks = Math.floor(next() * 3) + 1;
                        for (let click = 0; click < clicks; click++) button().click();
                        expected += clicks;
                        await settled(expected);

                        expect(textareas(), `seed ${seed} step ${step}`).toHaveLength(0);
                    }

                    expect(host.results).toHaveLength(expected);
                });
            }
        });
    });
});
