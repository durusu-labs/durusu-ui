import { containsPierceShadowDom, getEventTarget } from './shadow-dom';

/** Builds `<host>` with an open shadow root containing `<span>`. */
function createOpenHost(): {
    host: HTMLElement;
    root: ShadowRoot;
    inner: HTMLElement;
} {
    const host = document.createElement('div');
    document.body.append(host);

    const root = host.attachShadow({ mode: 'open' });
    const inner = document.createElement('span');
    root.append(inner);

    return { host, root, inner };
}

describe('getEventTarget', () => {
    afterEach(() => {
        document.body.replaceChildren();
    });

    it('returns the target of an ordinary event', () => {
        const element = document.createElement('div');
        document.body.append(element);

        let seen: EventTarget | null = null;
        element.addEventListener('click', event => {
            seen = getEventTarget(event);
        });
        element.dispatchEvent(new MouseEvent('click'));

        expect(seen).toBe(element);
    });

    // Outside the shadow tree, `event.target` is the host, which is why the helper reads the
    // event's path instead.
    it('returns the inner node rather than the retargeted host', () => {
        const { host, inner } = createOpenHost();

        let target: EventTarget | null = null;
        let retargeted: EventTarget | null = null;
        document.addEventListener(
            'click',
            event => {
                target = getEventTarget(event);
                retargeted = event.target;
            },
            { once: true }
        );
        inner.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));

        expect(retargeted).toBe(host);
        expect(target).toBe(inner);
    });

    // A closed root does not expose its contents in the composed path.
    it('returns the host for an event from a closed shadow root', () => {
        const host = document.createElement('div');
        document.body.append(host);

        const root = host.attachShadow({ mode: 'closed' });
        const inner = document.createElement('span');
        root.append(inner);

        let target: EventTarget | null = null;
        document.addEventListener(
            'click',
            event => {
                target = getEventTarget(event);
            },
            { once: true }
        );
        inner.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));

        expect(target).toBe(host);
    });

    it('falls back to the target when composedPath is missing', () => {
        const element = document.createElement('div');
        const event = new MouseEvent('click');

        Object.defineProperty(event, 'composedPath', { value: undefined, configurable: true });
        Object.defineProperty(event, 'target', { value: element, configurable: true });

        expect(getEventTarget(event)).toBe(element);
    });

    it('falls back to the target when composedPath throws', () => {
        const element = document.createElement('div');
        const event = new MouseEvent('click');

        Object.defineProperty(event, 'composedPath', {
            value: () => {
                throw new Error('replayed');
            },
            configurable: true
        });
        Object.defineProperty(event, 'target', { value: element, configurable: true });

        expect(getEventTarget(event)).toBe(element);
    });

    // This describes current behaviour rather than a requirement. After dispatch the path is
    // empty, so the helper gives the host, the value it exists to avoid. Call it during
    // dispatch.
    it('returns the retargeted target once dispatch has finished', () => {
        const { host, inner } = createOpenHost();

        let captured: Event | null = null;
        document.addEventListener(
            'click',
            event => {
                captured = event;
            },
            { once: true }
        );
        inner.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));

        const event = captured as unknown as Event;

        expect(event.composedPath().length).toBe(0);
        expect(getEventTarget(event)).toBe(host);
    });

    it('returns null when there is neither a path nor a target', () => {
        const event = new MouseEvent('click');

        Object.defineProperty(event, 'composedPath', { value: () => [], configurable: true });
        Object.defineProperty(event, 'target', { value: null, configurable: true });

        expect(getEventTarget(event)).toBe(null);
    });
});

describe('containsPierceShadowDom', () => {
    afterEach(() => {
        document.body.replaceChildren();
    });

    describe('within one tree', () => {
        it('treats a node as containing itself', () => {
            const element = document.createElement('div');

            expect(containsPierceShadowDom(element, element)).toBe(true);
        });

        it('finds a direct child', () => {
            const parent = document.createElement('div');
            const child = document.createElement('span');
            parent.append(child);

            expect(containsPierceShadowDom(parent, child)).toBe(true);
        });

        it('finds a deep descendant', () => {
            const parent = document.createElement('div');
            const middle = document.createElement('section');
            const child = document.createElement('span');

            parent.append(middle);
            middle.append(child);

            expect(containsPierceShadowDom(parent, child)).toBe(true);
        });

        it('finds a text node', () => {
            const parent = document.createElement('div');
            const text = document.createTextNode('x');
            parent.append(text);

            expect(containsPierceShadowDom(parent, text)).toBe(true);
        });

        it('rejects a sibling', () => {
            const first = document.createElement('div');
            const second = document.createElement('div');
            document.body.append(first, second);

            expect(containsPierceShadowDom(first, second)).toBe(false);
        });

        it('rejects an ancestor', () => {
            const parent = document.createElement('div');
            const child = document.createElement('span');
            parent.append(child);

            expect(containsPierceShadowDom(child, parent)).toBe(false);
        });

        it('rejects a detached node', () => {
            const parent = document.createElement('div');
            document.body.append(parent);

            expect(containsPierceShadowDom(parent, document.createElement('span'))).toBe(false);
        });

        it('rejects a null child', () => {
            expect(containsPierceShadowDom(document.createElement('div'), null)).toBe(false);
        });
    });

    describe('across shadow boundaries', () => {
        it('finds a node inside the host shadow root', () => {
            const { host, inner } = createOpenHost();

            expect(containsPierceShadowDom(host, inner)).toBe(true);
        });

        it('finds the shadow root itself', () => {
            const { host, root } = createOpenHost();

            expect(containsPierceShadowDom(host, root)).toBe(true);
        });

        it('hops through nested shadow roots', () => {
            const { host, inner } = createOpenHost();
            const nestedRoot = inner.attachShadow({ mode: 'open' });
            const deepest = document.createElement('b');
            nestedRoot.append(deepest);

            expect(containsPierceShadowDom(host, deepest)).toBe(true);
        });

        it('rejects a node in a different shadow tree', () => {
            const first = createOpenHost();
            const second = createOpenHost();

            expect(containsPierceShadowDom(first.host, second.inner)).toBe(false);
        });

        it('finds a node when the parent is itself inside a shadow tree', () => {
            const { root } = createOpenHost();
            const wrapper = document.createElement('section');
            const child = document.createElement('em');

            wrapper.append(child);
            root.append(wrapper);

            expect(containsPierceShadowDom(wrapper, child)).toBe(true);
        });
    });

    describe('fragments without a host', () => {
        it('terminates on a plain DocumentFragment', () => {
            const fragment = document.createDocumentFragment();
            const child = document.createElement('div');
            fragment.append(child);

            expect(containsPierceShadowDom(document.body, child)).toBe(false);
        });

        it('finds a node within the fragment itself', () => {
            const fragment = document.createDocumentFragment();
            const child = document.createElement('div');
            fragment.append(child);

            expect(containsPierceShadowDom(fragment, child)).toBe(true);
        });

        it('terminates on template content', () => {
            const template = document.createElement('template');
            template.innerHTML = '<div></div>';
            document.body.append(template);

            const child = template.content.firstElementChild as Element;

            expect(containsPierceShadowDom(document.body, child)).toBe(false);
        });
    });

    describe('slotted content', () => {
        function createSlottedHost(): {
            host: HTMLElement;
            wrapper: HTMLElement;
            light: HTMLElement;
        } {
            const host = document.createElement('div');
            const light = document.createElement('p');

            host.append(light);
            document.body.append(host);

            const root = host.attachShadow({ mode: 'open' });
            const wrapper = document.createElement('section');
            wrapper.append(document.createElement('slot'));
            root.append(wrapper);

            return { host, wrapper, light };
        }

        // A slotted node is rendered in its slot, not under its light DOM parent, so it counts as
        // inside the elements around the slot.
        it('treats slotted content as inside the slot ancestor', () => {
            const { wrapper, light } = createSlottedHost();

            expect(light.assignedSlot).not.toBe(null);
            expect(containsPierceShadowDom(wrapper, light)).toBe(true);
        });

        it('finds the slot itself', () => {
            const { light } = createSlottedHost();
            const slot = light.assignedSlot as HTMLSlotElement;

            expect(containsPierceShadowDom(slot, light)).toBe(true);
        });

        it('treats slotted content as inside the host', () => {
            const { host, light } = createSlottedHost();

            expect(containsPierceShadowDom(host, light)).toBe(true);
        });

        // With no slot to go in, the node is not rendered in the shadow tree, and the walk
        // follows its light DOM parent instead.
        it('does not treat unassigned light content as inside the shadow tree', () => {
            const host = document.createElement('div');
            const light = document.createElement('p');

            host.append(light);
            document.body.append(host);

            const root = host.attachShadow({ mode: 'open' });
            const wrapper = document.createElement('section');
            root.append(wrapper);

            expect(light.assignedSlot).toBe(null);
            expect(containsPierceShadowDom(wrapper, light)).toBe(false);
            expect(containsPierceShadowDom(host, light)).toBe(true);
        });

        // Here a slot is itself slotted, as when a component passes its projected content on to a
        // component it renders.
        it('follows a slot assigned to another slot', () => {
            const outerHost = document.createElement('div');
            const light = document.createElement('p');

            outerHost.append(light);
            document.body.append(outerHost);

            const outerRoot = outerHost.attachShadow({ mode: 'open' });
            const innerHost = document.createElement('div');
            const outerSlot = document.createElement('slot');

            innerHost.append(outerSlot);
            outerRoot.append(innerHost);

            const innerRoot = innerHost.attachShadow({ mode: 'open' });
            const innerWrapper = document.createElement('section');
            const innerSlot = document.createElement('slot');

            innerWrapper.append(innerSlot);
            innerRoot.append(innerWrapper);

            expect(outerSlot.assignedNodes()).toContain(light);
            expect(innerSlot.assignedNodes()).toContain(outerSlot);
            expect(containsPierceShadowDom(innerWrapper, light)).toBe(true);
        });

        // Here one component sits in another's light DOM. Its host is slotted into the outer
        // component, and its own content into itself.
        it('follows slots when one component is nested in another', () => {
            const outerHost = document.createElement('div');
            const innerHost = document.createElement('div');
            const light = document.createElement('p');

            innerHost.append(light);
            outerHost.append(innerHost);
            document.body.append(outerHost);

            const outerRoot = outerHost.attachShadow({ mode: 'open' });
            const outerWrapper = document.createElement('section');
            const outerSlot = document.createElement('slot');

            outerWrapper.append(outerSlot);
            outerRoot.append(outerWrapper);

            const innerRoot = innerHost.attachShadow({ mode: 'open' });
            const innerWrapper = document.createElement('section');
            const innerSlot = document.createElement('slot');

            innerWrapper.append(innerSlot);
            innerRoot.append(innerWrapper);

            expect(innerSlot.assignedNodes()).toContain(light);
            expect(outerSlot.assignedNodes()).toContain(innerHost);
            expect(containsPierceShadowDom(innerWrapper, light)).toBe(true);
            expect(containsPierceShadowDom(outerWrapper, light)).toBe(true);
        });
    });
});
