import { DOCUMENT, inject, Service } from '@angular/core';
import { Platform } from '@durusu/base/platform';
import { PreparedCopy } from './prepared-copy';
import { devWarning } from '@durusu/base/utils';

declare const ngDevMode: boolean | undefined;

/** Service that copies text to the clipboard. */
@Service()
export class ClipboardService {
    private readonly _document = inject(DOCUMENT);
    private readonly _platform = inject(Platform);

    /** Whether `navigator.clipboard` is there to try. */
    get canWriteAsync(): boolean {
        return this._platform.isBrowser && !!this._document.defaultView?.navigator?.clipboard;
    }

    /** Copies text through `navigator.clipboard`. */
    async writeAsync(text: string): Promise<boolean> {
        const clipboard = this._document.defaultView?.navigator?.clipboard;
        if (!this._platform.isBrowser || !clipboard) return false;

        try {
            await clipboard.writeText(text);
            return true;
        } catch (error) {
            // An insecure context, a denied permission and spent activation all look the same
            // without the reason, so we report it in development.
            if (typeof ngDevMode === 'undefined' || ngDevMode) {
                devWarning('[durusu/clipboard] navigator.clipboard.writeText failed:', error);
            }
            return false;
        }
    }

    /** Copies text through a hidden textarea, straight away. */
    copySync(text: string): boolean {
        if (!this._platform.isBrowser) return false;

        const pending = this.prepareCopy(text);
        const successful = pending.copy();
        pending.destroy();
        return successful;
    }

    /** Copies text through `navigator.clipboard`, or through a hidden textarea if that fails. */
    async copy(text: string): Promise<boolean> {
        if (!this.canWriteAsync) return this.copySync(text);
        return (await this.writeAsync(text)) || this.copySync(text);
    }

    /** Stages text in a hidden textarea, to copy later. */
    prepareCopy(text: string): PreparedCopy {
        return new PreparedCopy(text, this._document);
    }
}
