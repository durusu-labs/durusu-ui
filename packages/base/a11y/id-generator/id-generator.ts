import { APP_ID, inject, Service } from '@angular/core';

/** Number of IDs generated so far, by prefix. */
const counters = new Map<string, number>();

/**
 * Generator of element IDs that are unique in the page.
 * @docs-private
 */
@Service()
export class IdGenerator {
    /** ID of the application, which keeps apart the IDs of several applications in one page. */
    private readonly _appId = inject(APP_ID);

    /** Generates an ID that no earlier call has generated. */
    nextId(prefix = 'dub'): string {
        let effectivePrefix = prefix;

        if (this._appId !== 'ng') {
            effectivePrefix += `-${this._appId}`;
        }

        const count = counters.get(effectivePrefix) ?? 0;
        counters.set(effectivePrefix, count + 1);

        return `${effectivePrefix}-${count}`;
    }
}
