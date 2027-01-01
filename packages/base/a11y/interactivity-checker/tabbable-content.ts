import { afterNextRender, computed, DestroyRef, inject, Signal, signal } from '@angular/core';
import { observeContent, SharedResizeObserver } from '@durusu/base/observers';
import { cancelFrame, requestFrame } from '@durusu/base/utils';
import { InteractivityChecker } from './interactivity-checker';

/** Attributes that put an element in the tab order or take it out. */
const TABBING_ATTRIBUTES = [
    'contenteditable',
    'controls',
    'disabled',
    'hidden',
    'href',
    'inert',
    'tabindex'
];

/**
 * Tracks whether an element holds anything Tab can reach, as its content,
 * its attributes and its size change. A scroller that holds nothing makes itself a tab stop,
 * so the keyboard can scroll it. Call from an injection context.
 * @param element Returns the element. It is read once rendered.
 */
export function trackTabbableContent(element: () => HTMLElement): Signal<boolean> {
    const checker = inject(InteractivityChecker);
    const resizes = inject(SharedResizeObserver);
    const destroyRef = inject(DestroyRef);
    const holdsTabbable = signal(false);

    afterNextRender(() => {
        const root = element();
        const view = root.ownerDocument.defaultView;
        const check = () => holdsTabbable.set(checker.holdsTabbable(root));
        let frame = 0;
        const schedule = () => {
            frame ||= requestFrame(view, () => {
                frame = 0;
                check();
            });
        };
        const stops = [
            observeTabbing(root, schedule),
            resizes.observe(root, schedule),
            () => cancelFrame(view, frame)
        ];
        check();
        destroyRef.onDestroy(() => stops.forEach(stop => stop()));
    });

    return holdsTabbable.asReadonly();
}

/**
 * Tracks whether a scroller should be a tab stop: its content overflows it,
 * and holds nothing that Tab can reach. Follows the scroller, its content and its children's sizes.
 * Call from an injection context.
 * @param element Returns the scroller. It is read once rendered.
 */
export function trackScrollerTabStop(element: () => HTMLElement): Signal<boolean> {
    const resizes = inject(SharedResizeObserver);
    const destroyRef = inject(DestroyRef);
    const holdsTabbable = trackTabbableContent(element);
    const overflows = signal(false);

    afterNextRender(() => {
        const scroller = element();
        const view = scroller.ownerDocument.defaultView;
        const children = new Map<Element, () => void>();
        let frame = 0;
        const measure = () => {
            frame = 0;
            for (const [child, stop] of children) {
                if (child.parentElement === scroller) continue;
                stop();
                children.delete(child);
            }
            for (const child of Array.from(scroller.children)) {
                if (!children.has(child)) children.set(child, resizes.observe(child, schedule));
            }
            overflows.set(
                scroller.scrollHeight > scroller.clientHeight + 1 ||
                    scroller.scrollWidth > scroller.clientWidth + 1
            );
        };
        // Once on the next frame, however many changes ask.
        const schedule = () => {
            frame ||= requestFrame(view, measure);
        };
        const stops = [resizes.observe(scroller, schedule), observeContent(scroller, schedule)];
        measure();
        destroyRef.onDestroy(() => {
            stops.forEach(stop => stop());
            children.forEach(stop => stop());
            cancelFrame(view, frame);
        });
    });

    return computed(() => overflows() && !holdsTabbable());
}

/**
 * Calls back when what Tab reaches inside an element may have changed: its content,
 * or an attribute that puts a descendant in the tab order or takes it out.
 * Returns a function that stops watching.
 */
export function observeTabbing(root: HTMLElement, callback: () => void): () => void {
    const stopContent = observeContent(root, callback);
    const stopAttributes = observeAttributes(root, callback);
    return () => {
        stopContent();
        stopAttributes();
    };
}

/** Calls back when an attribute that decides tabbing changes on an element inside the root. */
function observeAttributes(root: HTMLElement, callback: () => void): () => void {
    if (typeof MutationObserver === 'undefined') return () => undefined;
    const observer = new MutationObserver(records => {
        if (records.some(record => record.target !== root)) callback();
    });
    observer.observe(root, { attributeFilter: TABBING_ATTRIBUTES, subtree: true });
    return () => observer.disconnect();
}
