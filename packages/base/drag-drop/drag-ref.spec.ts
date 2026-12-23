import { cssValue, movePointerTo, pressOn, releasePointer } from '@durusu/base/testing';
import { DragRef, DRAGGING_CLASS, DRAG_PLACEHOLDER_CLASS, DRAG_PREVIEW_CLASS } from './drag-ref';
import { DropContainerRef } from './drop-container-ref';

/** Gets the entry at an index, and fails the test when there is none. */
function at<T>(list: readonly T[], index: number): T {
    const found = list[index];
    if (found === undefined) throw Error(`Nothing at index ${index}`);
    return found;
}

/** Gives an element a fixed box, since jsdom lays nothing out. */
function box(element: HTMLElement, rect: Partial<DOMRect>): void {
    const full = { x: 0, y: 0, top: 0, left: 0, width: 100, height: 20, ...rect } as DOMRect;
    const resolved = {
        ...full,
        right: full.left + full.width,
        bottom: full.top + full.height,
        toJSON: () => full
    } as DOMRect;
    element.getBoundingClientRect = () => resolved;
}

function press(element: HTMLElement, x: number, y: number): void {
    pressOn(element, { clientX: x, clientY: y });
}

function movePointer(x: number, y: number): void {
    movePointerTo({ clientX: x, clientY: y });
}

function release(x: number, y: number): void {
    releasePointer({ clientX: x, clientY: y });
}

/** A vertical list of rows, each 20px tall starting at y=0. */
function buildList(count = 3, options: { horizontal?: boolean } = {}) {
    const host = document.body.appendChild(document.createElement('div'));
    box(host, { left: 0, top: 0, width: 200, height: 20 * count });
    const items: DragRef[] = [];
    for (let index = 0; index < count; index++) {
        const element = host.appendChild(document.createElement('div'));
        box(
            element,
            options.horizontal
                ? { left: index * 40, top: 0, width: 40, height: 20 }
                : { left: 0, top: index * 20, width: 200, height: 20 }
        );
        const ref = new DragRef(element, { threshold: 1, data: index });
        items.push(ref);
    }
    const container = new DropContainerRef(host, {
        orientation: options.horizontal ? 'horizontal' : 'vertical'
    }).withItems(items);
    return { host, items, container };
}

describe('DragRef', () => {
    afterEach(() => document.body.replaceChildren());

    describe('free dragging', () => {
        it('translates the element by the travelled distance', () => {
            const element = document.body.appendChild(document.createElement('div'));
            box(element, {});
            const ref = new DragRef(element, { threshold: 1 });

            press(element, 50, 50);
            movePointer(70, 90);

            expect(element.style.transform).toBe(
                cssValue('transform', 'translate3d(20px, 40px, 0)')
            );
            ref.destroy();
        });

        it('keeps its place across drags', () => {
            const element = document.body.appendChild(document.createElement('div'));
            box(element, {});
            const ref = new DragRef(element, { threshold: 1 });

            press(element, 0, 0);
            movePointer(10, 10);
            release(10, 10);
            press(element, 0, 0);
            movePointer(5, 5);

            expect(ref.getFreePosition()).toEqual({ x: 15, y: 15 });
            ref.destroy();
        });

        it('goes back where it started when cancelled', () => {
            const element = document.body.appendChild(document.createElement('div'));
            box(element, {});
            const ref = new DragRef(element, { threshold: 1 });
            press(element, 0, 0);
            movePointer(30, 30);

            ref.cancel();

            expect(ref.getFreePosition()).toEqual({ x: 0, y: 0 });
            expect(element.style.transform).toBe(cssValue('transform', 'translate3d(0px, 0px, 0)'));
            ref.destroy();
        });

        const axes: [string, 'x' | 'y', string][] = [
            ['x', 'x', 'translate3d(20px, 0px, 0)'],
            ['y', 'y', 'translate3d(0px, 40px, 0)']
        ];
        for (const [name, axis, expected] of axes) {
            it(`locks to the ${name} axis`, () => {
                const element = document.body.appendChild(document.createElement('div'));
                box(element, {});
                const ref = new DragRef(element, { threshold: 1, axis });

                press(element, 0, 0);
                movePointer(20, 40);

                expect(element.style.transform).toBe(cssValue('transform', expected));
                ref.destroy();
            });
        }

        it('stays inside its boundary', () => {
            const boundary = document.body.appendChild(document.createElement('div'));
            box(boundary, { left: 0, top: 0, width: 100, height: 100 });
            const element = boundary.appendChild(document.createElement('div'));
            box(element, { left: 10, top: 10, width: 20, height: 20 });
            const ref = new DragRef(element, { threshold: 1, boundary });

            press(element, 15, 15);
            movePointer(500, 500);

            // Right edge at 30 can travel 70 before meeting the boundary's 100.
            expect(element.style.transform).toBe(
                cssValue('transform', 'translate3d(70px, 70px, 0)')
            );
            ref.destroy();
        });

        it('settles in the middle when the boundary is smaller than the element', () => {
            const boundary = document.body.appendChild(document.createElement('div'));
            box(boundary, { left: 0, top: 0, width: 10, height: 10 });
            const element = boundary.appendChild(document.createElement('div'));
            box(element, { left: 0, top: 0, width: 50, height: 50 });
            const ref = new DragRef(element, { threshold: 1, boundary });

            press(element, 0, 0);

            expect(() => movePointer(100, 100)).not.toThrow();
            expect(element.style.transform).toBe(
                cssValue('transform', 'translate3d(-20px, -20px, 0)')
            );
            ref.destroy();
        });
    });

    describe('inside a container', () => {
        it('leaves a placeholder and follows the pointer with a preview', () => {
            const { items, host } = buildList();
            const first = at(items, 0);

            press(first.rootElement, 10, 5);
            movePointer(10, 30);

            expect(first.previewElement?.classList.contains(DRAG_PREVIEW_CLASS)).toBe(true);
            const preview = first.previewElement;
            expect(preview && document.body.contains(preview)).toBe(true);
            expect(host.querySelector(`.${DRAG_PLACEHOLDER_CLASS}`)).not.toBeNull();
            expect(first.rootElement.style.display).toBe('none');
            for (const item of items) item.destroy();
        });

        it('puts the element back when the drag ends', () => {
            const { items, host } = buildList();
            const first = at(items, 0);
            press(first.rootElement, 10, 5);
            movePointer(10, 30);

            release(10, 30);

            expect(first.previewElement).toBeUndefined();
            expect(host.querySelector(`.${DRAG_PLACEHOLDER_CLASS}`)).toBeNull();
            expect(first.rootElement.style.display).toBe('');
            expect(first.rootElement.classList.contains(DRAGGING_CLASS)).toBe(false);
            for (const item of items) item.destroy();
        });

        it('offers a custom preview and placeholder', () => {
            const host = document.body.appendChild(document.createElement('div'));
            const element = host.appendChild(document.createElement('div'));
            box(element, {});
            const preview = document.createElement('span');
            const placeholder = document.createElement('b');
            const ref = new DragRef(element, {
                threshold: 1,
                preview: () => preview,
                placeholder: () => placeholder
            });
            new DropContainerRef(host).withItems([ref]);

            press(element, 0, 0);
            movePointer(0, 30);

            expect(ref.previewElement).toBe(preview);
            expect(ref.placeholderElement).toBe(placeholder);
            ref.destroy();
        });

        it('cleans up even when destroyed mid-drag', () => {
            const { items, host } = buildList();
            const first = at(items, 0);
            press(first.rootElement, 10, 5);
            movePointer(10, 30);

            first.destroy();

            expect(host.querySelector(`.${DRAG_PLACEHOLDER_CLASS}`)).toBeNull();
            expect(document.querySelector(`.${DRAG_PREVIEW_CLASS}`)).toBeNull();
            for (const item of items.slice(1)) item.destroy();
        });
    });
});
