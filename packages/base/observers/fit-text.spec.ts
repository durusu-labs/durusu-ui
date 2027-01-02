import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
    installResizeObserverMock,
    ResizeObserverControl,
    uninstallResizeObserverMock
} from '@durusu/base/testing';
import { FitText } from './fit-text';

@Component({ imports: [FitText], template: `<div><span durusuFitText>480 ms</span></div>` })
class FitTextHost {}

describe('FitText', () => {
    let observers: ResizeObserverControl;
    beforeEach(() => {
        observers = installResizeObserverMock();
    });
    afterEach(() => uninstallResizeObserverMock());

    /** Renders a line in a room, each of a width the test sets. */
    async function render() {
        const fixture = TestBed.createComponent(FitTextHost);
        fixture.autoDetectChanges();
        await fixture.whenStable();
        const line = (fixture.nativeElement as HTMLElement).querySelector('span') as HTMLElement;
        const room = line.parentElement as HTMLElement;
        const width = { room: 36, line: 48 };
        Object.defineProperty(room, 'clientWidth', { get: () => width.room });
        Object.defineProperty(line, 'offsetWidth', { get: () => width.line });
        return { fixture, line, room, width };
    }

    it('scales a line wider than its room, and never grows one', async () => {
        const { line, room, width } = await render();
        observers.resize(line);
        expect(line.style.scale).toBe('0.75');
        width.line = 20;
        observers.resize(line);
        expect(line.style.scale).toBe('');
        width.room = 10;
        observers.resize(room);
        expect(line.style.scale).toBe('0.5');
    });

    it('leaves a line that is not laid out as it is', async () => {
        const { line, width } = await render();
        width.room = width.line = 0;
        observers.resize(line);
        expect(line.style.scale).toBe('');
    });

    it('stops watching when it is destroyed', async () => {
        const { fixture, line, room } = await render();
        expect(observers.isObserved(line) && observers.isObserved(room)).toBe(true);
        fixture.destroy();
        expect(observers.isObserved(line) || observers.isObserved(room)).toBe(false);
    });
});
