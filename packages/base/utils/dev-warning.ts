import { isDevMode } from '@angular/core';

/** Warns in development only, prefixed `[durusu]` unless the message has its own prefix. */
export function devWarning(message: string, ...details: unknown[]): void {
    if (!isDevMode()) return;
    console.warn(message.startsWith('[') ? message : `[durusu] ${message}`, ...details);
}
