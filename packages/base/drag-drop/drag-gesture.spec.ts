import { createPointerEvent, movePointerTo, pressOn, releasePointer } from '@durusu/base/testing';
import { DragEndReason, DragGesture, DragGestureConfig, DragPoint } from './drag-gesture';

interface Recorded {
    starts: DragPoint[];
    moves: DragPoint[];
    ends: { point: DragPoint; reason: DragEndReason }[];
}

function build(config: Partial<DragGestureConfig> = {}) {
    const root = document.body.appendChild(document.createElement('div'));
    const recorded: Recorded = { starts: [], moves: [], ends: [] };
    const gesture = new DragGesture(root, {
        start: point => recorded.starts.push(point),
        move: point => recorded.moves.push(point),
        end: (point, reason) => recorded.ends.push({ point, reason }),
        ...config
    });
    return { root, gesture, recorded };
}

interface PressOptions {
    target?: Element;
    pointerId?: number;
    isPrimary?: boolean;
    pointerType?: string;
    button?: number;
}

function press(root: HTMLElement, x: number, y: number, options: PressOptions = {}): void {
    const { target = root, ...init } = options;
    pressOn(target, { ...init, clientX: x, clientY: y });
}

function movePointer(x: number, y: number, pointerId = 1): Event {
    return movePointerTo({ clientX: x, clientY: y, pointerId });
}

function release(x: number, y: number, pointerId = 1): void {
    releasePointer({ clientX: x, clientY: y, pointerId });
}

describe('DragGesture', () => {
    let built: ReturnType<typeof build>;

    afterEach(() => {
        built?.gesture.destroy();
        document.body.replaceChildren();
    });

    describe('starting', () => {
        // A press that barely moves is a click. Taking it over would break every draggable
        // element that can also be clicked.
        it('does not start before the threshold is passed', () => {
            built = build({ threshold: 5 });

            press(built.root, 100, 100);
            movePointer(103, 100);

            expect(built.recorded.starts).toEqual([]);
            expect(built.gesture.isDragging).toBe(false);
        });

        it('starts once the pointer has travelled far enough', () => {
            built = build({ threshold: 5 });

            press(built.root, 100, 100);
            movePointer(106, 100);

            expect(built.recorded.starts).toEqual([{ x: 106, y: 100 }]);
            expect(built.gesture.isDragging).toBe(true);
        });

        it('measures the threshold diagonally', () => {
            built = build({ threshold: 5 });

            press(built.root, 0, 0);
            // 4.24 pixels, short of the threshold.
            movePointer(3, 3);
            expect(built.recorded.starts).toEqual([]);

            // 5.66 pixels, past it.
            movePointer(4, 4);
            expect(built.recorded.starts).toHaveLength(1);
        });

        it('reports every move once dragging', () => {
            built = build({ threshold: 1 });

            press(built.root, 0, 0);
            movePointer(10, 0);
            movePointer(20, 5);

            expect(built.recorded.moves).toEqual([
                { x: 10, y: 0 },
                { x: 20, y: 5 }
            ]);
        });

        // Otherwise the browser starts selecting text or dragging an image.
        it('takes the default action away from moves it is handling', () => {
            built = build({ threshold: 1 });
            press(built.root, 0, 0);

            const moved = movePointer(10, 0);

            expect(moved.defaultPrevented).toBe(true);
        });

        it('leaves moves alone before the threshold', () => {
            built = build({ threshold: 20 });
            press(built.root, 0, 0);

            const moved = movePointer(2, 0);

            expect(moved.defaultPrevented).toBe(false);
        });
    });

    describe('which presses count', () => {
        it('ignores a secondary mouse button', () => {
            built = build({ threshold: 1 });

            press(built.root, 0, 0, { button: 2 });
            movePointer(50, 0);

            expect(built.recorded.starts).toEqual([]);
        });

        // A second finger belongs to a pinch, not to this drag.
        it('ignores a non-primary pointer', () => {
            built = build({ threshold: 1 });

            press(built.root, 0, 0, { isPrimary: false, pointerType: 'touch' });
            movePointer(50, 0);

            expect(built.recorded.starts).toEqual([]);
        });

        it('follows only the pointer that started the gesture', () => {
            built = build({ threshold: 1 });
            press(built.root, 0, 0, { pointerId: 7 });

            movePointer(50, 0, 9);
            expect(built.recorded.starts).toEqual([]);

            movePointer(50, 0, 7);
            expect(built.recorded.starts).toHaveLength(1);
        });

        it('starts from a touch press', () => {
            built = build({ threshold: 1 });

            press(built.root, 0, 0, { pointerType: 'touch', button: -1 });
            movePointer(50, 0);

            expect(built.recorded.starts).toHaveLength(1);
        });
    });

    describe('handles', () => {
        it('starts only from a handle when handles are given', () => {
            const root = document.body.appendChild(document.createElement('div'));
            const handle = root.appendChild(document.createElement('span'));
            const elsewhere = root.appendChild(document.createElement('span'));
            const starts: DragPoint[] = [];
            const gesture = new DragGesture(root, {
                threshold: 1,
                handles: [handle],
                start: point => starts.push(point)
            });

            press(root, 0, 0, { target: elsewhere });
            movePointer(50, 0);
            expect(starts).toEqual([]);

            press(root, 0, 0, { target: handle });
            movePointer(50, 0);
            expect(starts).toHaveLength(1);

            gesture.destroy();
        });

        it('accepts a press on something inside a handle', () => {
            const root = document.body.appendChild(document.createElement('div'));
            const handle = root.appendChild(document.createElement('span'));
            const icon = handle.appendChild(document.createElement('i'));
            const starts: DragPoint[] = [];
            const gesture = new DragGesture(root, {
                threshold: 1,
                handles: [handle],
                start: point => starts.push(point)
            });

            press(root, 0, 0, { target: icon });
            movePointer(50, 0);

            expect(starts).toHaveLength(1);
            gesture.destroy();
        });
    });

    describe('ending', () => {
        it('reports the release point on drop', () => {
            built = build({ threshold: 1 });
            press(built.root, 0, 0);
            movePointer(30, 40);

            release(30, 40);

            expect(built.recorded.ends).toEqual([{ point: { x: 30, y: 40 }, reason: 'drop' }]);
            expect(built.gesture.isDragging).toBe(false);
        });

        // A press that did not pass the threshold was never a drag.
        it('says nothing when a press ends without dragging', () => {
            built = build({ threshold: 10 });
            press(built.root, 0, 0);
            movePointer(2, 0);

            release(2, 0);

            expect(built.recorded.ends).toEqual([]);
        });

        const cancellations: [string, () => void][] = [
            [
                'Escape',
                () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
            ],
            [
                'a cancelled pointer',
                () =>
                    document.dispatchEvent(
                        createPointerEvent('pointercancel', 0, 0, { pointerId: 1 })
                    )
            ],
            ['a context menu', () => document.dispatchEvent(new Event('contextmenu'))],
            ['the window losing focus', () => window.dispatchEvent(new Event('blur'))]
        ];

        for (const [name, trigger] of cancellations) {
            it(`cancels on ${name}`, () => {
                built = build({ threshold: 1 });
                press(built.root, 0, 0);
                movePointer(30, 0);

                trigger();

                expect(built.recorded.ends.map(end => end.reason)).toEqual(['cancel']);
                expect(built.gesture.isDragging).toBe(false);
            });
        }

        it('ignores an Escape that is not during a drag', () => {
            built = build({ threshold: 1 });

            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

            expect(built.recorded.ends).toEqual([]);
        });

        it('stops following the pointer once finished', () => {
            built = build({ threshold: 1 });
            press(built.root, 0, 0);
            movePointer(30, 0);
            release(30, 0);

            movePointer(90, 0);

            expect(built.recorded.moves).toEqual([{ x: 30, y: 0 }]);
            expect(built.recorded.ends).toHaveLength(1);
        });

        it('can be cancelled by its owner', () => {
            built = build({ threshold: 1 });
            press(built.root, 0, 0);
            movePointer(30, 0);

            built.gesture.cancel();

            expect(built.recorded.ends.map(end => end.reason)).toEqual(['cancel']);
        });

        it('can run another gesture after one ends', () => {
            built = build({ threshold: 1 });
            press(built.root, 0, 0);
            movePointer(30, 0);
            release(30, 0);

            press(built.root, 0, 0);
            movePointer(30, 0);

            expect(built.recorded.starts).toHaveLength(2);
        });
    });

    describe('disabled', () => {
        it('ignores presses while disabled', () => {
            built = build({ threshold: 1 });
            built.gesture.disabled = true;

            press(built.root, 0, 0);
            movePointer(30, 0);

            expect(built.recorded.starts).toEqual([]);
        });

        it('cancels a drag that is under way', () => {
            built = build({ threshold: 1 });
            press(built.root, 0, 0);
            movePointer(30, 0);

            built.gesture.disabled = true;

            expect(built.recorded.ends.map(end => end.reason)).toEqual(['cancel']);
        });

        it('starts again once enabled', () => {
            built = build({ threshold: 1 });
            built.gesture.disabled = true;
            built.gesture.disabled = false;

            press(built.root, 0, 0);
            movePointer(30, 0);

            expect(built.recorded.starts).toHaveLength(1);
        });
    });

    describe('the element it is attached to', () => {
        // Touch scrolling would otherwise steal the gesture.
        it('takes touch actions off the root and puts them back', () => {
            const root = document.body.appendChild(document.createElement('div'));
            root.style.touchAction = 'pan-x';
            const gesture = new DragGesture(root, {});

            expect(root.style.touchAction).toBe('none');

            gesture.destroy();
            expect(root.style.touchAction).toBe('pan-x');
        });

        // Otherwise a list whose every item is draggable would not scroll on a touch screen: the
        // items cover it, and each one refuses the pan.
        it('leaves touch actions alone when told to', () => {
            const root = document.body.appendChild(document.createElement('div'));
            root.style.touchAction = 'pan-y';
            const gesture = new DragGesture(root, { touchAction: false });

            expect(root.style.touchAction).toBe('pan-y');

            gesture.destroy();
            expect(root.style.touchAction).toBe('pan-y');
            gesture.destroy();
        });

        it('still drags when it has left touch actions alone', () => {
            built = build({ threshold: 1, touchAction: false });

            press(built.root, 0, 0);
            movePointer(30, 0);

            expect(built.recorded.starts).toHaveLength(1);
        });

        // Restoring a value it never changed would write an empty touch action over the one a
        // stylesheet set.
        it('writes nothing back on destroy when it took nothing', () => {
            const root = document.body.appendChild(document.createElement('div'));
            const gesture = new DragGesture(root, { touchAction: false });

            gesture.destroy();

            expect(root.getAttribute('style')).toBe(null);
        });

        it('ignores presses once destroyed', () => {
            built = build({ threshold: 1 });
            built.gesture.destroy();

            press(built.root, 0, 0);
            movePointer(30, 0);

            expect(built.recorded.starts).toEqual([]);
        });

        it('cancels a drag in flight when destroyed', () => {
            built = build({ threshold: 1 });
            press(built.root, 0, 0);
            movePointer(30, 0);

            built.gesture.destroy();

            expect(built.recorded.ends.map(end => end.reason)).toEqual(['cancel']);
        });

        it('leaves no document listeners behind', () => {
            built = build({ threshold: 1 });
            const added = vi.spyOn(document, 'addEventListener');
            const removed = vi.spyOn(document, 'removeEventListener');

            press(built.root, 0, 0);
            movePointer(30, 0);
            release(30, 0);

            expect(added.mock.calls.map(call => call[0]).sort()).toEqual(
                removed.mock.calls.map(call => call[0]).sort()
            );
            added.mockRestore();
            removed.mockRestore();
        });
    });

    describe('pointer capture', () => {
        it('captures the pointer where the platform offers it', () => {
            const root = document.body.appendChild(document.createElement('div'));
            const captured: number[] = [];
            const released: number[] = [];
            Object.assign(root, {
                setPointerCapture: (id: number) => captured.push(id),
                releasePointerCapture: (id: number) => released.push(id)
            });
            const gesture = new DragGesture(root, { threshold: 1 });

            press(root, 0, 0, { pointerId: 4 });
            movePointer(30, 0, 4);
            release(30, 0, 4);

            expect(captured).toEqual([4]);
            expect(released).toEqual([4]);
            gesture.destroy();
        });

        // An Escape has no pointer id of its own, so the capture is released by the press's id.
        it('releases the capture when the drag is cancelled', () => {
            const root = document.body.appendChild(document.createElement('div'));
            const released: unknown[] = [];
            Object.assign(root, {
                setPointerCapture: () => undefined,
                releasePointerCapture: (id: unknown) => released.push(id)
            });
            const gesture = new DragGesture(root, { threshold: 1 });

            press(root, 0, 0, { pointerId: 4 });
            movePointer(30, 0, 4);
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

            expect(released).toEqual([4]);
            gesture.destroy();
        });

        // Not every environment has pointer capture, and it throws when the pointer is gone.
        it('drags on when capture is unavailable or refused', () => {
            const root = document.body.appendChild(document.createElement('div'));
            Object.assign(root, {
                setPointerCapture: () => {
                    throw new Error('gone');
                }
            });
            const starts: DragPoint[] = [];
            const gesture = new DragGesture(root, {
                threshold: 1,
                start: point => starts.push(point)
            });

            expect(() => press(root, 0, 0)).not.toThrow();
            movePointer(30, 0);

            expect(starts).toHaveLength(1);
            gesture.destroy();
        });
    });
});
