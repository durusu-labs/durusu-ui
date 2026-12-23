import { DOCUMENT, inject, OnDestroy, PLATFORM_ID, Service } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { rootNodeOf } from '@durusu/base/platform';
import { StylesRegistry } from '@durusu/base/utils';
import { _A11yStylesLoader } from '../a11y-styles-loader';
import { IdGenerator } from '../id-generator/id-generator';
import { addAriaReferencedId, getAriaReferenceIds, removeAriaReferencedId } from './aria-reference';

/** Prefix of the IDs of generated message elements. */
const MESSAGE_ID_PREFIX = 'dub-describedby-message';

/** Attribute that marks an element described with a generated message. */
export const DESCRIBEDBY_HOST_ATTRIBUTE = 'dub-describedby-host';

/** Class of the hidden element that holds the generated messages. */
const CONTAINER_CLASS = 'dub-describedby-container';

/** Value of `Node.DOCUMENT_FRAGMENT_NODE`, the node type of a shadow root. */
const DOCUMENT_FRAGMENT_NODE = 11;

/**
 * Inline styles that keep a container out of sight where the `dub-assistive-only` rule does not
 * reach.
 */
const ASSISTIVE_ONLY_STYLE =
    'position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;overflow:hidden;' +
    'clip-path:inset(50%);white-space:nowrap;';

/** A registered message, and the number of elements it describes. */
interface MessageEntry {
    /** Element that holds the message. */
    element: Element;

    /** Number of elements the message describes. */
    referenceCount: number;

    /** Whether the describer created the element, and so may remove it. */
    owned: boolean;
}

/**
 * Service that describes elements with text that assistive technology reads but the page doesn't
 * show.
 */
@Service()
export class AriaDescriber implements OnDestroy {
    private readonly _document = inject(DOCUMENT);
    private readonly _isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
    private readonly _idGenerator = inject(IdGenerator);

    /** ID of this describer, written on every element it describes. */
    private readonly _id = this._idGenerator.nextId(DESCRIBEDBY_HOST_ATTRIBUTE);

    /**
     * Registered messages of each root, by the key `_createRegistryKey` gives them, since an ID
     * reference only resolves inside its own document or shadow root.
     */
    private readonly _messages = new Map<
        Document | ShadowRoot,
        Map<string | Element, MessageEntry>
    >();

    /** Hidden element of each root that holds its generated messages, once it has been created. */
    private readonly _containers = new Map<Document | ShadowRoot, HTMLElement>();

    constructor() {
        inject(StylesRegistry).register(_A11yStylesLoader);
    }

    /** Describes an element with text. */
    describe(host: Element, message: string, role?: string): void;
    /** Describes an element with the content of an existing element. */
    describe(host: Element, message: HTMLElement): void;
    describe(host: Element, message: string | HTMLElement, role?: string): void {
        const readMessage = _readMessage(message);
        if (readMessage === null || !this._isDescribable(host, readMessage)) return;
        const registryKey = _createRegistryKey(readMessage, role);
        const root = this._rootOf(host);
        let messages = this._messages.get(root);
        if (!messages) {
            messages = new Map();
            this._messages.set(root, messages);
        }

        let messageEntry = messages.get(registryKey);
        if (!messageEntry) {
            messageEntry =
                typeof readMessage === 'string'
                    ? this._createMessage(root, readMessage, role)
                    : { element: this._ensureId(readMessage), referenceCount: 0, owned: false };
            messages.set(registryKey, messageEntry);
        }

        if (!getAriaReferenceIds(host, 'aria-describedby').includes(messageEntry.element.id)) {
            addAriaReferencedId(host, 'aria-describedby', messageEntry.element.id);
            host.setAttribute(DESCRIBEDBY_HOST_ATTRIBUTE, this._id);
            messageEntry.referenceCount++;
        }
    }

    /** Removes a text description from an element. */
    removeDescription(host: Element, message: string, role?: string): void;
    /** Removes an element's content from an element's description. The element stays in place. */
    removeDescription(host: Element, message: HTMLElement): void;
    removeDescription(host: Element, message: string | HTMLElement, role?: string): void {
        const readMessage = _readMessage(message);
        if (readMessage === null || !this._isElementNode(host)) return;
        const registryKey = _createRegistryKey(readMessage, role);
        const root = this._rootOf(host);
        const messages = this._messages.get(root);
        const messageEntry = messages?.get(registryKey);
        if (!messages || !messageEntry) return;

        if (getAriaReferenceIds(host, 'aria-describedby').includes(messageEntry.element.id)) {
            removeAriaReferencedId(host, 'aria-describedby', messageEntry.element.id);
            messageEntry.referenceCount--;
            // Teardown finds the elements to clean up by their marker, so it stays while any
            // generated description remains on the element.
            const hasRemainingGeneratedDescriptions = getAriaReferenceIds(
                host,
                'aria-describedby'
            ).some(id => id.startsWith(MESSAGE_ID_PREFIX));
            if (!hasRemainingGeneratedDescriptions) {
                host.removeAttribute(DESCRIBEDBY_HOST_ATTRIBUTE);
            }
        }

        // We forget a message once nothing references it, even an element the consumer supplied,
        // since a root service that held on to it would keep it in memory after it leaves the page.
        if (messageEntry.referenceCount <= 0) {
            if (messageEntry.owned) messageEntry.element.remove();
            messages.delete(registryKey);
            if (messages.size === 0) this._messages.delete(root);
        }
        const container = this._containers.get(root);
        if (container && container.childNodes.length === 0) {
            container.remove();
            this._containers.delete(root);
        }
    }

    ngOnDestroy(): void {
        // We clean up only the elements this describer described, 
        // and keep the references they had of their own.
        const roots = new Set<Document | ShadowRoot>([this._document, ...this._messages.keys()]);
        for (const root of roots) {
            const hosts = root.querySelectorAll(`[${DESCRIBEDBY_HOST_ATTRIBUTE}="${this._id}"]`);
            for (const host of Array.from(hosts)) {
                const foreign = getAriaReferenceIds(host, 'aria-describedby').filter(
                    id => !id.startsWith(MESSAGE_ID_PREFIX)
                );
                if (foreign.length) host.setAttribute('aria-describedby', foreign.join(' '));
                else host.removeAttribute('aria-describedby');
                host.removeAttribute(DESCRIBEDBY_HOST_ATTRIBUTE);
            }
        }
        for (const container of this._containers.values()) container.remove();
        this._containers.clear();
        this._messages.clear();
    }

    /** Gets the document or shadow root an element's ID references resolve in. */
    private _rootOf(host: Element): Document | ShadowRoot {
        const root = rootNodeOf(host);
        return root.nodeType === DOCUMENT_FRAGMENT_NODE && (root as ShadowRoot).host
            ? (root as ShadowRoot)
            : this._document;
    }

    /** Creates an element for a text message, in the hidden container of a root. */
    private _createMessage(root: Document | ShadowRoot, text: string, role?: string): MessageEntry {
        const element = this._document.createElement('div');
        this._ensureId(element);
        element.textContent = text;
        if (role) element.setAttribute('role', role);
        this._ensureContainer(root).appendChild(element);
        return { element, referenceCount: 0, owned: true };
    }

    /** Gets the hidden container of a root, creating it on first use. */
    private _ensureContainer(root: Document | ShadowRoot): HTMLElement {
        const existing = this._containers.get(root);
        if (existing) return existing;
        const inShadow = root !== this._document;

        // We hold no reference to a container rendered on the server, so its messages would stay in
        // the page beside ours.
        if (!inShadow) {
            for (const stale of Array.from(
                this._document.querySelectorAll(`.${CONTAINER_CLASS}[data-server]`)
            )) {
                stale.remove();
            }
        }

        const container = this._document.createElement('div');
        // `visibility: hidden` keeps the messages out of find in page and text selection.
        container.classList.add(CONTAINER_CLASS, 'dub-assistive-only');
        container.style.visibility = 'hidden';
        // The page's stylesheet does not reach into a shadow root, 
        // so the container hides itself there.
        if (inShadow) container.style.cssText += ASSISTIVE_ONLY_STYLE;
        if (!this._isBrowser) container.setAttribute('data-server', '');
        if (inShadow) (root as ShadowRoot).appendChild(container);
        else this._document.body.appendChild(container);
        this._containers.set(root, container);
        return container;
    }

    /** Whether a value is an element, for callers the types do not constrain. */
    private _isElementNode(host: Element | null | undefined): boolean {
        return !!host && host.nodeType === this._document.ELEMENT_NODE;
    }

    /** Gives an element a generated ID if it has none, and returns it. */
    private _ensureId(element: Element): Element {
        if (!element.id) element.id = this._idGenerator.nextId(MESSAGE_ID_PREFIX);
        return element;
    }

    /** Whether a message should be added to an element's description. */
    private _isDescribable(host: Element, message: string | HTMLElement): boolean {
        if (!this._isElementNode(host)) return false;
        // We take an element the consumer supplied as it is.
        if (typeof message !== 'string') return true;
        const trimmedMessageText = message.trim();
        if (!trimmedMessageText) return false;
        // A description equal to the element's label would be announced twice.
        const ariaLabel = host.getAttribute('aria-label');
        return !ariaLabel || ariaLabel.trim() !== trimmedMessageText;
    }
}

/** Reads a message from a caller the types may not constrain. */
function _readMessage(message: string | HTMLElement): string | HTMLElement | null {
    if (message && (message as Node).nodeType === 1) return message as HTMLElement;
    if (message === null || message === undefined || typeof message === 'object') return null;
    // Blank text is turned away by `_isDescribable`, which decides that for every text message.
    return `${message as string}`;
}

/** Creates the key a message is registered under. */
function _createRegistryKey(message: string | Element, role?: string): string | Element {
    return typeof message === 'string' ? `${role ?? ''}/${message}` : message;
}
