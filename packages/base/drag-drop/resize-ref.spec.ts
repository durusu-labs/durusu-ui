import { movePointerTo, pressOn, releasePointer } from '@durusu/base/testing';
import { DragRef } from './drag-ref';
import { RESIZE_HANDLE_CLASS, RESIZING_CLASS, ResizeRef, ResizeReleaseEvent } from './resize-ref';

function build(config: Partial<ConstructorParameters<typeof ResizeRef>[1]> = {}) {
    const handle = document.body.appendChild(document.createElement('div'));
    const ref = new ResizeRef(handle, { step: 20, ...config });
    const steps: number[] = [];
    const releases: ResizeReleaseEvent[] = [];
    ref.resized.listen(event => steps.push(event.steps));
    ref.released.listen(event => releases.push(event));
    return { handle, ref, steps, releases };
}

describe('ResizeRef', () => {
    afterEach(() => {
        document.body.replaceChildren();
        document.documentElement.removeAttribute('dir');
    });

    it('reports the travel in whole steps', () => {
        const { handle, ref, steps, releases } = build();
        expect(handle.classList).toContain(RESIZE_HANDLE_CLASS);
        pressOn(handle, { clientX: 0, clientY: 100 });
        movePointerTo({ clientX: 0, clientY: 105 });
        expect(handle.classList).toContain(RESIZING_CLASS);
        movePointerTo({ clientX: 0, clientY: 131 });
        movePointerTo({ clientX: 0, clientY: 165 });
        expect(ref.steps).toBe(3);
        releasePointer({ clientX: 0, clientY: 165 });
        expect(steps).toEqual([2, 3]);
        expect(releases[0]).toEqual(expect.objectContaining({ steps: 3, reason: 'drop' }));
        expect(handle.classList).not.toContain(RESIZING_CLASS);
    });

    it('holds the travel inside the limits', () => {
        const { handle, steps } = build({ limits: () => ({ min: -1, max: 2 }) });
        pressOn(handle, { clientX: 0, clientY: 100 });
        movePointerTo({ clientX: 0, clientY: 300 });
        movePointerTo({ clientX: 0, clientY: -300 });
        releasePointer({ clientX: 0, clientY: -300 });
        expect(steps).toEqual([2, -1]);
    });

    it('reads the step length when the resize starts', () => {
        let length = 10;
        const { handle, steps } = build({ step: () => length });
        length = 50;
        pressOn(handle, { clientX: 0, clientY: 0 });
        movePointerTo({ clientX: 0, clientY: 100 });
        releasePointer({ clientX: 0, clientY: 100 });
        expect(steps).toEqual([2]);
    });

    it('counts towards the end edge across a right to left layout', () => {
        document.documentElement.setAttribute('dir', 'rtl');
        const { handle, steps } = build({ axis: 'x' });
        pressOn(handle, { clientX: 300, clientY: 0 });
        movePointerTo({ clientX: 240, clientY: 0 });
        releasePointer({ clientX: 240, clientY: 0 });
        expect(steps).toEqual([3]);
    });

    it('reports no travel when cancelled', () => {
        const { handle, ref, releases } = build();
        pressOn(handle, { clientX: 0, clientY: 0 });
        movePointerTo({ clientX: 0, clientY: 60 });
        ref.cancel();
        expect(releases[0]).toEqual(expect.objectContaining({ steps: 0, reason: 'cancel' }));
    });

    it('keeps a press on the handle from dragging the element around it', () => {
        const outer = document.body.appendChild(document.createElement('div'));
        const handle = outer.appendChild(document.createElement('div'));
        const drag = new DragRef(outer, { threshold: 1 });
        const resize = new ResizeRef(handle, { step: 20 });
        const started = vi.fn();
        drag.started.listen(started);
        pressOn(handle, { clientX: 0, clientY: 0 });
        movePointerTo({ clientX: 0, clientY: 40 });
        releasePointer({ clientX: 0, clientY: 40 });
        expect(started).not.toHaveBeenCalled();
        drag.destroy();
        resize.destroy();
        expect(handle.classList).not.toContain(RESIZE_HANDLE_CLASS);
    });
});
