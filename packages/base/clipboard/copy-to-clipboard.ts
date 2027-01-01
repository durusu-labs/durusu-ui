import { DestroyRef, Directive, inject, input, output } from '@angular/core';
import { defineConfig } from '@durusu/base/config';
import { clamp, ManagedTimeout, valueOr, finiteNumberOr } from '@durusu/base/utils';
import { ClipboardService } from './clipboard';
import { PreparedCopy } from './prepared-copy';

/** Object that can be used to configure the defaults of every `CopyToClipboard`. */
export interface CopyToClipboardConfig {
    /** Default number of times to try copying through the textarea. Defaults to 1. */
    attempts: number;
}

/** The configuration of every `CopyToClipboard`, with its defaults. */
const copyToClipboardConfig = defineConfig<CopyToClipboardConfig>('CopyToClipboardConfig', {
    attempts: 1
});

/** Configures the defaults of every `CopyToClipboard` in this injector and below. */
export const provideCopyToClipboardConfig = copyToClipboardConfig.provide;

/**
 * Gets the defaults of `CopyToClipboard` for the current injection context.
 * @docs-private
 */
export const injectCopyToClipboardConfig = copyToClipboardConfig.inject;

/** Most times the textarea copy is tried, whatever `attempts` says. */
const MAX_ATTEMPTS = 50;

/** Gets a number of attempts between 1 and the maximum. */
function clampAttempts(value: number): number {
    if (!Number.isFinite(value)) return 1;
    return clamp(Math.floor(value), 1, MAX_ATTEMPTS);
}

/** Directive that copies text to the clipboard when its element is clicked. */
@Directive({
    selector: '[durusuCopyToClipboard]',
    host: {
        '(click)': 'copy()'
    }
})
export class CopyToClipboard {
    private readonly _clipboard = inject(ClipboardService);
    private readonly _config = injectCopyToClipboardConfig();

    /** Text to copy. */
    readonly text = input('', { transform: valueOr(''), alias: 'durusuCopyToClipboard' });

    /** Number of times to try copying through the textarea, at most 50. */
    readonly copyToClipboardAttempts = input(this._config.attempts, {
        transform: finiteNumberOr(this._config.attempts)
    });

    /** Emits whether the text was copied, once the copy has finished. */
    readonly copiedToClipboard = output<boolean>();

    /** Copies staged and not yet finished. */
    private readonly _pending = new Set<PreparedCopy>();

    /** Timers for the next attempt of each copy still being retried. */
    private readonly _timers = new Set<ManagedTimeout>();

    /** Whether the directive has been destroyed, after which it reports nothing. */
    private _destroyed = false;

    constructor() {
        inject(DestroyRef).onDestroy(() => {
            this._destroyed = true;
            for (const timer of this._timers) timer.cancel();
            this._timers.clear();
            for (const pending of this._pending) pending.destroy();
            this._pending.clear();
        });
    }

    /** Copies the text, as a click does. */
    async copy(attempts: number = this.copyToClipboardAttempts()): Promise<void> {
        const text = this.text();
        const pending = this._clipboard.prepareCopy(text);
        this._pending.add(pending);

        // We wait only when there is something to wait for.
        if (this._clipboard.canWriteAsync) {
            if (await this._clipboard.writeAsync(text)) {
                this._finish(pending, true);
                return;
            }
            if (this._destroyed) return;
        }

        let remaining = clampAttempts(attempts);
        const attempt = (): void => {
            const successful = pending.copy();
            if (!successful && --remaining > 0 && !this._destroyed) {
                const timer = new ManagedTimeout();
                this._timers.add(timer);
                timer.schedule(() => {
                    this._timers.delete(timer);
                    attempt();
                }, 1);
                return;
            }
            this._finish(pending, successful);
        };
        attempt();
    }

    /** Releases a staged copy, and reports the result unless the directive is destroyed. */
    private _finish(pending: PreparedCopy, successful: boolean): void {
        this._pending.delete(pending);
        pending.destroy();
        if (!this._destroyed) this.copiedToClipboard.emit(successful);
    }
}
