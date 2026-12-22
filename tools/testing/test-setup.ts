// Vitest setup shared by the Angular packages: zoneless TestBed, reset after each spec.
import '@angular/compiler';
import '@analogjs/vitest-angular/setup-snapshots';
import { setupTestBed } from '@analogjs/vitest-angular/setup-testbed';
import { TestBed } from '@angular/core/testing';
import { afterEach } from 'vitest';

setupTestBed({ zoneless: true });
afterEach(() => TestBed.resetTestingModule());

// jsdom has no CSS namespace; specs that need CSS.supports pin it with emulateCssSupports().
if (typeof (globalThis as { CSS?: unknown }).CSS === 'undefined') {
    (globalThis as { CSS?: unknown }).CSS = { supports: () => false, escape: (s: string) => s };
}
