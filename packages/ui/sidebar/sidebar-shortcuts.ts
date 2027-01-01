import { DestroyRef, DOCUMENT, inject, Service } from '@angular/core';
import { isCommandShortcut } from '@durusu/base/a11y';

/** Sidebar that a shortcut toggles. */
interface ShortcutTarget {
    /** Key that toggles it with Ctrl or Command. */
    readonly key: string;
    /** Whether the shortcut can toggle it now. */
    readonly enabled: () => boolean;
    readonly toggle: () => void;
}

/**
 * Service that toggles sidebars by their shortcuts. One listener serves them all, since a keydown
 * that one sidebar takes would look handled to the next.
 * @docs-private
 */
@Service()
export class SidebarShortcuts {
    private readonly _document = inject(DOCUMENT);
    private readonly _targets = new Set<ShortcutTarget>();

    constructor() {
        inject(DestroyRef).onDestroy(() => this._stop());
    }

    /** Adds a sidebar. Returns a function that removes it. */
    add(target: ShortcutTarget): () => void {
        if (!this._targets.size) this._document.addEventListener('keydown', this._onKeydown);
        this._targets.add(target);
        return () => {
            this._targets.delete(target);
            if (!this._targets.size) this._stop();
        };
    }

    private _stop(): void {
        this._document.removeEventListener('keydown', this._onKeydown);
    }

    private readonly _onKeydown = (event: KeyboardEvent): void => {
        const targets = Array.from(this._targets).filter(
            target => target.enabled() && isCommandShortcut(event, target.key)
        );
        if (!targets.length) return;
        event.preventDefault();
        // Held, the keys act once.
        if (!event.repeat) targets.forEach(target => target.toggle());
    };
}
