import { nextFrame } from '@durusu/base/testing';
import { setRect, setViewport } from '../testing/harness';
import {
    AnchorVisibility,
    CloseOnScroll,
    CloseWhenAnchorHidden,
    PageScrollLock,
    SCROLL_BLOCKED_CLASS,
    ScrollPolicyHost
} from './scroll-policy';

/** Makes the page taller than the window, as a page that scrolls is. */
function scrollablePage(scrollable = true): void {
    Object.defineProperty(document.documentElement, 'scrollHeight', {
        value: scrollable ? 5000 : 0,
        configurable: true
    });
}

function target(): ScrollPolicyHost & { detached: number } {
    const element = document.body.appendChild(document.createElement('div'));
    const host = {
        element,
        detached: 0,
        attached: true,
        hasAttached: () => host.attached,
        detach: () => {
            host.detached++;
            host.attached = false;
        }
    };
    return host;
}

afterEach(() => {
    document.body.replaceChildren();
    document.documentElement.removeAttribute('class');
    scrollablePage(false);
});

describe('PageScrollLock', () => {
    const locked = () => document.documentElement.classList.contains(SCROLL_BLOCKED_CLASS);

    it('locks a page that scrolls, touching nothing else', () => {
        scrollablePage();
        const lock = new PageScrollLock(document);

        lock.enable();

        expect(locked()).toBe(true);
        expect(document.documentElement.getAttribute('style')).toBeNull();
        lock.disable();
        expect(document.documentElement.hasAttribute('class')).toBe(false);
    });

    it('pads the root in its scrollbar’s place, and puts its own padding back', () => {
        scrollablePage();
        const root = document.documentElement;
        Object.defineProperty(root, 'clientWidth', {
            value: window.innerWidth - 15,
            configurable: true
        });
        root.style.paddingRight = '10px';
        // The window's scrollbar is on the right here too.
        root.dir = 'rtl';
        const lock = new PageScrollLock(document);

        lock.enable();
        expect(root.style.paddingRight).toBe('25px');
        expect(root.style.getPropertyValue('--dub-scrollbar-width')).toBe('15px');

        lock.disable();
        expect(root.style.paddingRight).toBe('10px');
        expect(root.style.getPropertyValue('--dub-scrollbar-width')).toBe('');
        root.removeAttribute('style');
        root.removeAttribute('dir');
        delete (root as { clientWidth?: number }).clientWidth;
    });

    it('adds no padding to a page that keeps its scrollbar gutter', () => {
        scrollablePage();
        const root = document.documentElement;
        Object.defineProperty(root, 'clientWidth', {
            value: window.innerWidth - 15,
            configurable: true
        });
        // The gutter stays under the lock: padding too would shift the page by its width.
        root.style.setProperty('scrollbar-gutter', 'stable');
        const lock = new PageScrollLock(document);

        lock.enable();
        expect(locked()).toBe(true);
        expect(root.style.paddingRight).toBe('');

        lock.disable();
        root.removeAttribute('style');
        root.removeAttribute('dir');
        delete (root as { clientWidth?: number }).clientWidth;
    });

    it('locks a page that fits the window, which may grow while the panel is open', () => {
        const lock = new PageScrollLock(document);

        lock.enable();

        expect(locked()).toBe(true);
        expect(document.documentElement.getAttribute('style')).toBeNull();
        lock.disable();
        expect(locked()).toBe(false);
    });

    it('shares the lock: the last one out unlocks', () => {
        scrollablePage();
        const first = new PageScrollLock(document);
        const second = new PageScrollLock(document);

        first.enable();
        second.enable();
        first.disable();
        expect(locked()).toBe(true);

        second.disable();
        expect(locked()).toBe(false);
    });

    it('counts one lock once, however often enabled', () => {
        scrollablePage();
        const lock = new PageScrollLock(document);

        lock.enable();
        lock.enable();
        lock.disable();

        expect(locked()).toBe(false);
    });

    it('ignores a disable that was never enabled', () => {
        scrollablePage();
        const holder = new PageScrollLock(document);
        holder.enable();

        new PageScrollLock(document).disable();

        expect(locked()).toBe(true);
        holder.disable();
    });

    it('starts afresh when the lock was undone from outside', () => {
        scrollablePage();
        const stale = new PageScrollLock(document);
        stale.enable();
        document.documentElement.classList.remove(SCROLL_BLOCKED_CLASS);

        const fresh = new PageScrollLock(document);
        fresh.enable();
        stale.disable();

        expect(locked()).toBe(true);
        fresh.disable();
        expect(locked()).toBe(false);
    });
});

describe('CloseOnScroll', () => {
    it('detaches on the first scroll outside the panel, once', () => {
        const host = target();
        const policy = new CloseOnScroll(document);
        policy.enable(host);

        document.dispatchEvent(new Event('scroll'));
        document.dispatchEvent(new Event('scroll'));

        expect(host.detached).toBe(1);
    });

    it('ignores scrolls inside the panel', () => {
        const host = target();
        const inner = host.element.appendChild(document.createElement('div'));
        const policy = new CloseOnScroll(document);
        policy.enable(host);

        inner.dispatchEvent(new Event('scroll', { bubbles: false }));

        expect(host.detached).toBe(0);
        policy.disable();
    });

    it('stops listening once disabled', () => {
        const host = target();
        const policy = new CloseOnScroll(document);
        policy.enable(host);
        policy.disable();

        document.dispatchEvent(new Event('scroll'));

        expect(host.detached).toBe(0);
    });
});

describe('CloseWhenAnchorHidden', () => {
    beforeEach(() => setViewport(1000, 800));

    it('detaches once its anchor scrolls out of view', async () => {
        const host = target();
        const anchor = document.body.appendChild(document.createElement('button'));
        setRect(anchor, { left: 100, top: 100, width: 80, height: 30 });
        const policy = new CloseWhenAnchorHidden(document, () => anchor);
        policy.enable(host);

        document.dispatchEvent(new Event('scroll'));
        await nextFrame();
        expect(host.detached).toBe(0);

        setRect(anchor, { left: 100, top: -100, width: 80, height: 30 });
        document.dispatchEvent(new Event('scroll'));
        await nextFrame();
        expect(host.detached).toBe(1);
        policy.disable();
    });
});

describe('AnchorVisibility', () => {
    beforeEach(() => setViewport(1000, 800));

    it('sees an anchor in the viewport, and one outside it', () => {
        const anchor = document.body.appendChild(document.createElement('button'));
        setRect(anchor, { left: 10, top: 10, width: 10, height: 10 });
        const visibility = new AnchorVisibility(anchor, document);
        expect(visibility.isOutOfView()).toBe(false);

        setRect(anchor, { left: 10, top: 900, width: 10, height: 10 });
        expect(visibility.isOutOfView()).toBe(true);
    });

    it('counts an anchor gone from the page as out of view', () => {
        const anchor = document.createElement('button');

        expect(new AnchorVisibility(anchor, document).isOutOfView()).toBe(true);
    });

    it('sees an anchor scrolled away inside a clipping container', () => {
        const container = document.body.appendChild(document.createElement('div'));
        container.style.overflowY = 'auto';
        const anchor = container.appendChild(document.createElement('button'));
        setRect(container, { left: 0, top: 0, width: 300, height: 300 });
        setRect(anchor, { left: 10, top: 400, width: 10, height: 10 });

        expect(new AnchorVisibility(anchor, document).isOutOfView()).toBe(true);
    });

    it('tests a point against the viewport alone', () => {
        expect(new AnchorVisibility({ x: 10, y: 10 }, document).isOutOfView()).toBe(false);
        expect(new AnchorVisibility({ x: 10, y: -1 }, document).isOutOfView()).toBe(true);
    });
});
