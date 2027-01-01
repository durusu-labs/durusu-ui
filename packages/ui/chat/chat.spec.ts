// @vitest-environment jsdom

import { Component, Provider, signal, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { compile } from 'sass';
import { fileURLToPath } from 'node:url';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
    installResizeObserverMock,
    required,
    ResizeObserverControl,
    uninstallResizeObserverMock
} from '@durusu/base/testing';
import { provideChatConfig, provideChatLabels } from './chat-config';
import { ChatComposer } from './chat-composer';
import { ChatMessages } from './chat-messages';
import { ChatModule } from './chat-module';
import {
    ChatAlign,
    ChatAttachmentStatus,
    ChatBubbleAppearance,
    ChatMarkerAppearance
} from './chat-types';

afterEach(() => {
    vi.restoreAllMocks();
    TestBed.resetTestingModule();
});

let fixture: ComponentFixture<unknown>;

function setup<T>(component: Type<T>, providers: Provider[] = []): T {
    TestBed.configureTestingModule({ providers });
    fixture = TestBed.createComponent(component);
    fixture.detectChanges();
    TestBed.tick();
    return fixture.componentInstance as T;
}

const render = () => {
    fixture.detectChanges();
    TestBed.tick();
};
const root = () => fixture.nativeElement as HTMLElement;
const one = (selector: string, from: ParentNode = root()) =>
    required(from.querySelector<HTMLElement>(selector), selector);
const all = (selector: string) => [...root().querySelectorAll<HTMLElement>(selector)];
const classes = (element: Element) => [...element.classList].sort();

describe('chat message and bubble', () => {
    @Component({
        imports: [ChatModule],
        template: `
            <durusu-chat-message [align]="align()">
                <span chatMessageAvatar>A</span>
                <span chatMessageHeader>Amina</span>
                <durusu-chat-bubble [appearance]="appearance()">One</durusu-chat-bubble>
                <durusu-chat-bubble align="start">
                    Two
                    <span chatBubbleReactions>+1</span>
                </durusu-chat-bubble>
                <span chatMessageFooter>09:12</span>
            </durusu-chat-message>
            <durusu-chat-bubble id="alone">Alone</durusu-chat-bubble>
        `
    })
    class Host {
        readonly align = signal<ChatAlign>('start');
        readonly appearance = signal<ChatBubbleAppearance | undefined>(undefined);
    }

    const bubble = (index: number) => required(all('durusu-chat-bubble')[index], 'bubble');

    it('lays out the avatar, the header, the bubbles and the footer', () => {
        setup(Host);
        const message = one('durusu-chat-message');
        expect(classes(message)).toEqual(['duc-chat-message']);
        expect([...message.children].map(child => child.className)).toEqual([
            'duc-chat-message__avatar',
            'duc-chat-message__header',
            'duc-chat-message__bubbles',
            'duc-chat-message__footer'
        ]);
        expect(one('.duc-chat-message__bubbles').children.length).toBe(2);
    });

    it('is tonal at the start side and filled at the end side', () => {
        const host = setup(Host);
        expect(classes(bubble(0))).toEqual(['duc-chat-bubble']);

        host.align.set('end');
        render();
        expect(classes(one('durusu-chat-message'))).toEqual([
            'duc-chat-message',
            'duc-chat-message--end'
        ]);
        expect(classes(bubble(0))).toEqual([
            'duc-chat-bubble',
            'duc-chat-bubble--end',
            'duc-chat-bubble--filled'
        ]);
    });

    it('takes the side and the look it is given over the message', () => {
        const host = setup(Host);
        host.align.set('end');
        host.appearance.set('outlined');
        render();
        expect(classes(bubble(0))).toEqual([
            'duc-chat-bubble',
            'duc-chat-bubble--end',
            'duc-chat-bubble--outlined'
        ]);
        // Its own `align="start"` wins over the message's side.
        expect(classes(bubble(1))).toEqual(['duc-chat-bubble']);

        host.appearance.set('text');
        render();
        expect(bubble(0).classList).toContain('duc-chat-bubble--text');
        host.appearance.set('tonal');
        render();
        expect(classes(bubble(0))).toEqual(['duc-chat-bubble', 'duc-chat-bubble--end']);
    });

    it('works outside a message, at the start side', () => {
        setup(Host);
        expect(classes(one('#alone'))).toEqual(['duc-chat-bubble']);
    });

    it('keeps the reactions outside the content', () => {
        setup(Host);
        const reactions = one('.duc-chat-bubble__reactions');
        expect(reactions.parentElement).toBe(bubble(1));
        expect(one('.duc-chat-bubble__content', bubble(1)).textContent.trim()).toBe('Two');
    });
});

describe('chat marker, typing and attachment', () => {
    @Component({
        imports: [ChatModule],
        template: `
            <durusu-chat-marker [appearance]="marker()">
                <svg chatMarkerIcon></svg>
                Today
            </durusu-chat-marker>
            <durusu-chat-typing [label]="typing()" />
            <durusu-chat-attachment [status]="status()" [orientation]="orientation()">
                <span chatAttachmentMedia></span>
                <a chatAttachmentTrigger chatAttachmentTitle href="#file">scores.pdf</a>
                <span chatAttachmentDescription>PDF</span>
                <span chatAttachmentActions><button type="button">x</button></span>
            </durusu-chat-attachment>
            <durusu-chat-attachment-group></durusu-chat-attachment-group>
        `
    })
    class Host {
        readonly marker = signal<ChatMarkerAppearance>('plain');
        readonly typing = signal<string | undefined>(undefined);
        readonly status = signal<ChatAttachmentStatus>('done');
        readonly orientation = signal<'horizontal' | 'vertical' | undefined>(undefined);
    }

    it('draws a marker plain or as a separator, with no role of its own', () => {
        const host = setup(Host);
        const marker = one('durusu-chat-marker');
        expect(classes(marker)).toEqual(['duc-chat-marker']);
        expect(marker.hasAttribute('role')).toBe(false);
        expect(one('.duc-chat-marker__icon').getAttribute('aria-hidden')).toBe('true');
        expect(one('.duc-chat-marker__text').textContent.trim()).toBe('Today');

        host.marker.set('separator');
        render();
        expect(classes(marker)).toEqual(['duc-chat-marker', 'duc-chat-marker--separator']);
    });

    it('names the typing dots, from the labels or the input', () => {
        const host = setup(Host);
        const typing = one('durusu-chat-typing');
        expect(typing.getAttribute('role')).toBe('img');
        expect(typing.getAttribute('aria-label')).toBe('Typing');
        expect(typing.querySelectorAll('.duc-chat-typing__dot').length).toBe(3);

        host.typing.set('Amina is typing');
        render();
        expect(typing.getAttribute('aria-label')).toBe('Amina is typing');
    });

    it('reads the typing name from provided labels', () => {
        setup(Host, [provideChatLabels({ typing: 'Anaandika' })]);
        expect(one('durusu-chat-typing').getAttribute('aria-label')).toBe('Anaandika');
    });

    it('shows where an attachment stands', () => {
        const host = setup(Host);
        const attachment = one('durusu-chat-attachment');
        expect(classes(attachment)).toEqual(['duc-chat-attachment']);
        expect(attachment.hasAttribute('aria-busy')).toBe(false);

        host.status.set('uploading');
        host.orientation.set('vertical');
        render();
        expect(classes(attachment)).toEqual([
            'duc-chat-attachment',
            'duc-chat-attachment--uploading',
            'duc-chat-attachment--vertical'
        ]);
        expect(attachment.getAttribute('aria-busy')).toBe('true');

        host.status.set('error');
        render();
        expect(attachment.classList).toContain('duc-chat-attachment--error');
        expect(attachment.hasAttribute('aria-busy')).toBe(false);
    });

    it('puts the title and the description in the content, between the media and the actions', () => {
        setup(Host);
        const attachment = one('durusu-chat-attachment');
        expect([...attachment.children].map(child => child.className)).toEqual([
            'duc-chat-attachment__media',
            'duc-chat-attachment__content',
            'duc-chat-attachment__actions'
        ]);
        const title = one('.duc-chat-attachment__title');
        expect(title.parentElement).toBe(one('.duc-chat-attachment__content'));
        expect(title.classList).toContain('duc-chat-attachment__trigger');
        expect(one('durusu-chat-attachment-group').className).toBe('duc-chat-attachment-group');
    });
});

describe('chat composer', () => {
    @Component({
        imports: [ChatModule],
        template: `
            <durusu-chat-composer
                [(value)]="value"
                [placeholder]="placeholder()"
                [disabled]="disabled()"
                [allowEmpty]="allowEmpty()"
                [sendOnEnter]="sendOnEnter()"
                [maxRows]="maxRows()"
                [showSendButton]="showSendButton()"
                (send)="sent.push($event)"
            >
                <span chatComposerHeader>Files</span>
                <button chatComposerStart type="button">Attach</button>
                <button chatComposerEnd type="button">Emoji</button>
            </durusu-chat-composer>
        `
    })
    class Host {
        readonly value = signal('');
        readonly placeholder = signal<string | undefined>('Write a message');
        readonly disabled = signal(false);
        readonly allowEmpty = signal(false);
        readonly sendOnEnter = signal<boolean | undefined>(undefined);
        readonly maxRows = signal<number | undefined>(undefined);
        readonly showSendButton = signal<boolean | undefined>(undefined);
        readonly sent: string[] = [];
    }

    const input = () => one('textarea') as HTMLTextAreaElement;
    const sendButton = () => one('.duc-chat-composer__send') as HTMLButtonElement;
    const type = (text: string) => {
        input().value = text;
        input().dispatchEvent(new Event('input'));
        render();
    };
    const press = (init: KeyboardEventInit) => {
        const event = new KeyboardEvent('keydown', { cancelable: true, bubbles: true, ...init });
        input().dispatchEvent(event);
        render();
        return event;
    };

    it('names the text box and the send button from the labels', () => {
        setup(Host);
        expect(input().getAttribute('aria-label')).toBe('Message');
        expect(input().getAttribute('placeholder')).toBe('Write a message');
        expect(input().getAttribute('rows')).toBe('1');
        expect(sendButton().getAttribute('aria-label')).toBe('Send');
        expect(sendButton().getAttribute('type')).toBe('button');
    });

    it('places the header above the row, and the controls around the text', () => {
        setup(Host);
        const composer = one('durusu-chat-composer');
        expect([...composer.children].map(child => child.className)).toEqual([
            'duc-chat-composer__header',
            'duc-chat-composer__row'
        ]);
        expect([...one('.duc-chat-composer__row').children].map(child => child.tagName)).toEqual([
            'BUTTON',
            'TEXTAREA',
            'BUTTON',
            'BUTTON'
        ]);
    });

    it('writes what is typed to the value, and the value to the box', () => {
        const host = setup(Host);
        type('Hello');
        expect(host.value()).toBe('Hello');

        host.value.set('From the app');
        render();
        expect(input().value).toBe('From the app');
    });

    it('sends on Enter, trimmed, and empties the box', () => {
        const host = setup(Host);
        type('  Hello there \n');
        const event = press({ key: 'Enter' });
        expect(event.defaultPrevented).toBe(true);
        expect(host.sent).toEqual(['Hello there']);
        expect(host.value()).toBe('');
        expect(input().value).toBe('');
    });

    it('sends once however long Enter is held', () => {
        const host = setup(Host);
        host.allowEmpty.set(true);
        render();
        press({ key: 'Enter' });
        expect(press({ key: 'Enter', repeat: true }).defaultPrevented).toBe(true);
        expect(host.sent).toEqual(['']);
    });

    it('breaks the line on Shift+Enter, and leaves modified Enter alone', () => {
        const host = setup(Host);
        type('Hello');
        for (const modifier of ['shiftKey', 'altKey', 'ctrlKey', 'metaKey'] as const) {
            expect(press({ key: 'Enter', [modifier]: true }).defaultPrevented).toBe(false);
        }
        expect(host.sent).toEqual([]);
    });

    it('does not send while an IME composition is open', () => {
        const host = setup(Host);
        type('にほん');
        expect(press({ key: 'Enter', isComposing: true }).defaultPrevented).toBe(false);
        expect(host.sent).toEqual([]);
    });

    it('sends nothing when there is only white space', () => {
        const host = setup(Host);
        expect(sendButton().disabled).toBe(true);
        type('   ');
        expect(sendButton().disabled).toBe(true);
        // Enter is still taken, so that it adds no line to an empty message.
        expect(press({ key: 'Enter' }).defaultPrevented).toBe(true);
        expect(host.sent).toEqual([]);
        expect(host.value()).toBe('   ');
    });

    it('sends an empty message when allowed', () => {
        const host = setup(Host);
        host.allowEmpty.set(true);
        render();
        expect(sendButton().disabled).toBe(false);
        sendButton().click();
        expect(host.sent).toEqual(['']);
    });

    it('sends from the button and gives the text box the focus back', () => {
        const host = setup(Host);
        document.body.appendChild(root());
        type('Hello');
        expect(sendButton().disabled).toBe(false);
        sendButton().click();
        render();
        expect(host.sent).toEqual(['Hello']);
        expect(document.activeElement).toBe(input());
        root().remove();
    });

    it('leaves Enter to the text box with sendOnEnter off', () => {
        const host = setup(Host);
        host.sendOnEnter.set(false);
        render();
        type('Hello');
        expect(press({ key: 'Enter' }).defaultPrevented).toBe(false);
        expect(host.sent).toEqual([]);
    });

    it('takes no typing and sends nothing while disabled', () => {
        const host = setup(Host);
        host.value.set('Hello');
        host.disabled.set(true);
        render();
        expect(input().disabled).toBe(true);
        expect(sendButton().disabled).toBe(true);
        expect(one('durusu-chat-composer').classList).toContain('duc-chat-composer--disabled');
        fixture.debugElement.children[0].injector.get(ChatComposer).submit();
        expect(host.sent).toEqual([]);
    });

    it('writes the line cap for the styles, at least one', () => {
        const host = setup(Host);
        const composer = one('durusu-chat-composer');
        expect(composer.style.getPropertyValue('--_max-rows')).toBe('6');
        host.maxRows.set(3);
        render();
        expect(composer.style.getPropertyValue('--_max-rows')).toBe('3');
        host.maxRows.set(0);
        render();
        expect(composer.style.getPropertyValue('--_max-rows')).toBe('1');
    });

    it('sizes the box from its text where the browser cannot', () => {
        const host = setup(Host);
        // jsdom's `CSS.supports()` says yes to everything.
        vi.spyOn(CSS, 'supports').mockReturnValue(false);
        vi.spyOn(input(), 'scrollHeight', 'get').mockReturnValue(72);
        host.value.set('one\ntwo\nthree');
        render();
        expect(input().style.blockSize).toBe('72px');
    });

    it('leaves the height to the browser where it sizes the box itself', () => {
        const host = setup(Host);
        vi.spyOn(CSS, 'supports').mockReturnValue(true);
        host.value.set('one\ntwo\nthree');
        render();
        expect(input().style.blockSize).toBe('');
    });

    it('hides the send button on request, and reads defaults from the config', () => {
        const host = setup(Host);
        host.showSendButton.set(false);
        render();
        expect(root().querySelector('.duc-chat-composer__send')).toBeNull();

        TestBed.resetTestingModule();
        const configured = setup(Host, [
            provideChatConfig({ sendOnEnter: false, maxRows: 2, showSendButton: false }),
            provideChatLabels({ message: 'Ujumbe' })
        ]);
        expect(root().querySelector('.duc-chat-composer__send')).toBeNull();
        expect(one('durusu-chat-composer').style.getPropertyValue('--_max-rows')).toBe('2');
        expect(input().getAttribute('aria-label')).toBe('Ujumbe');
        type('Hello');
        expect(press({ key: 'Enter' }).defaultPrevented).toBe(false);
        expect(configured.sent).toEqual([]);
    });

    it('focuses the text box from a press on its own padding', () => {
        setup(Host);
        document.body.appendChild(root());
        one('durusu-chat-composer').click();
        expect(document.activeElement).toBe(input());
        input().blur();
        // A press on a projected control is that control's.
        one('[chatComposerStart]').click();
        expect(document.activeElement).not.toBe(input());
        root().remove();
    });
});

describe('chat messages', () => {
    @Component({
        imports: [ChatModule],
        template: `
            <durusu-chat-messages
                [label]="label()"
                [autoScroll]="autoScroll()"
                [showScrollButton]="showScrollButton()"
                [busy]="busy()"
                (startReached)="starts = starts + 1"
            >
                @for (row of rows(); track row) {
                    <durusu-chat-message [id]="'m' + row">
                        <durusu-chat-bubble>{{ row }}</durusu-chat-bubble>
                    </durusu-chat-message>
                }
            </durusu-chat-messages>
        `
    })
    class Host {
        readonly label = signal<string | undefined>(undefined);
        readonly autoScroll = signal<boolean | undefined>(undefined);
        readonly showScrollButton = signal<boolean | undefined>(undefined);
        readonly busy = signal(false);
        readonly rows = signal([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
        starts = 0;
    }

    /** Height of every row and of the viewport, in the layout the tests pretend. */
    const ROW = 50;
    const VIEW = 200;

    let observer: ResizeObserverControl;
    let scrollTop = 0;
    /** Rows that take no room, and whether the list shows at all. */
    let hidden: readonly string[] = [];
    let shown = true;

    beforeAll(() => (observer = installResizeObserverMock()));
    afterAll(() => uninstallResizeObserverMock());

    const viewport = () => one('.duc-chat-messages__viewport');
    const content = () => one('.duc-chat-messages__content');
    const jump = () => one('.duc-chat-messages__jump') as HTMLButtonElement;
    const list = () => fixture.debugElement.children[0].injector.get(ChatMessages);
    const rowCount = () => content().children.length;
    const maxScroll = () => Math.max(0, rowCount() * ROW - VIEW);

    /** jsdom lays nothing out, so the rows are stacked by hand: 50px each in a 200px viewport. */
    function installLayout(): void {
        scrollTop = 0;
        hidden = [];
        shown = true;
        const element = viewport();
        vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(function (this: Element) {
            const boxes = shown && this.isConnected && !hidden.includes(this.id) ? 1 : 0;
            return { length: boxes } as DOMRectList;
        });
        Object.defineProperty(element, 'scrollHeight', { get: () => rowCount() * ROW });
        Object.defineProperty(element, 'clientHeight', { get: () => VIEW });
        Object.defineProperty(element, 'scrollTop', {
            get: () => scrollTop,
            set: (value: number) => (scrollTop = Math.min(Math.max(0, value), maxScroll()))
        });
        element.scrollTo = ((options: ScrollToOptions) => {
            element.scrollTop = options.top ?? 0;
            element.dispatchEvent(new Event('scroll'));
        }) as typeof element.scrollTo;
        vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
            this: Element
        ) {
            if (this === element) return new DOMRect(0, 0, 300, VIEW);
            const index = [...content().children].indexOf(this);
            return new DOMRect(0, index * ROW - scrollTop, 300, ROW);
        });
    }

    /** Sets up the list in the pretend layout, and delivers the first size reading. */
    function open(providers: Provider[] = []): Host {
        const host = setup(Host, providers);
        installLayout();
        observer.resize(content());
        render();
        return host;
    }

    /** Scrolls as the reader does. */
    function scrollTo(top: number): void {
        viewport().scrollTop = top;
        viewport().dispatchEvent(new Event('scroll'));
        render();
    }

    /** Changes the rows, then delivers the size change the browser would. */
    function setRows(host: Host, rows: number[]): void {
        host.rows.set(rows);
        render();
        observer.resize(content());
        render();
    }

    it('is a focusable region around a log', () => {
        const host = setup(Host);
        expect(viewport().getAttribute('role')).toBe('region');
        expect(viewport().getAttribute('tabindex')).toBe('0');
        expect(viewport().getAttribute('aria-label')).toBe('Messages');
        expect(content().getAttribute('role')).toBe('log');
        expect(content().getAttribute('aria-relevant')).toBe('additions');
        expect(content().hasAttribute('aria-busy')).toBe(false);

        host.label.set('Order thread');
        host.busy.set(true);
        render();
        expect(viewport().getAttribute('aria-label')).toBe('Order thread');
        expect(content().getAttribute('aria-busy')).toBe('true');
    });

    it('opens at the newest message', () => {
        open();
        expect(scrollTop).toBe(300);
        expect(list().atEnd()).toBe(true);
        expect(list().atStart()).toBe(false);
    });

    it('follows new messages while the reader is at the end', () => {
        const host = open();
        setRows(host, [...host.rows(), 11, 12]);
        expect(scrollTop).toBe(400);
        expect(list().atEnd()).toBe(true);
    });

    it('stays where the reader is once they scroll back', () => {
        const host = open();
        scrollTo(120);
        expect(list().atEnd()).toBe(false);
        setRows(host, [...host.rows(), 11, 12]);
        expect(scrollTop).toBe(120);
        expect(list().atEnd()).toBe(false);
    });

    it('follows again once the reader is back at the end', () => {
        const host = open();
        scrollTo(120);
        scrollTo(300);
        setRows(host, [...host.rows(), 11]);
        expect(scrollTop).toBe(350);
    });

    it('holds the row being read when older messages are added above', () => {
        const host = open();
        scrollTo(120);
        setRows(host, [-2, -1, 0, ...host.rows()]);
        // Three rows of 50px arrived above, and the view moved with them.
        expect(scrollTop).toBe(270);
    });

    it('says when the reader reaches the oldest message, once per arrival', () => {
        const host = open();
        expect(host.starts).toBe(0);
        scrollTo(120);
        scrollTo(0);
        expect(host.starts).toBe(1);
        expect(list().atStart()).toBe(true);
        scrollTo(2);
        expect(host.starts).toBe(1);
        scrollTo(100);
        scrollTo(0);
        expect(host.starts).toBe(2);
    });

    it('shows the jump button only away from the end, and goes back with it', () => {
        open();
        expect(jump().getAttribute('aria-label')).toBe('Jump to latest');
        expect(jump().hasAttribute('inert')).toBe(true);
        expect(jump().classList).not.toContain('duc-chat-messages__jump--shown');

        scrollTo(100);
        expect(jump().hasAttribute('inert')).toBe(false);
        expect(jump().classList).toContain('duc-chat-messages__jump--shown');

        jump().click();
        render();
        expect(scrollTop).toBe(300);
        expect(jump().hasAttribute('inert')).toBe(true);
    });

    it('scrolls to a message by id or element, and says when it is not in the list', () => {
        const host = open();
        expect(list().scrollToMessage('m3')).toBe(true);
        expect(scrollTop).toBe(100);
        expect(list().scrollToMessage(one('#m5'))).toBe(true);
        expect(scrollTop).toBe(200);
        expect(list().scrollToMessage('nowhere')).toBe(false);
        expect(list().scrollToMessage(document.body)).toBe(false);

        // A jump to a message is a move away, so new messages leave the view there.
        list().scrollToMessage('m3');
        setRows(host, [...host.rows(), 11]);
        expect(scrollTop).toBe(100);
    });

    it('scrolls to either end from code', () => {
        const host = open();
        list().scrollToStart();
        expect(scrollTop).toBe(0);
        list().scrollToEnd();
        expect(scrollTop).toBe(300);
        setRows(host, [...host.rows(), 11]);
        expect(scrollTop).toBe(350);
    });

    it('leaves the view alone with autoScroll off', () => {
        const host = setup(Host);
        host.autoScroll.set(false);
        render();
        installLayout();
        observer.resize(content());
        setRows(host, [...host.rows(), 11]);
        expect(scrollTop).toBe(0);
    });

    it('reads autoScroll and the button from the config, and the label from the labels', () => {
        const host = open([
            provideChatConfig({ autoScroll: false, showScrollButton: false }),
            provideChatLabels({ messages: 'Ujumbe' })
        ]);
        expect(scrollTop).toBe(0);
        expect(root().querySelector('.duc-chat-messages__jump')).toBeNull();
        expect(viewport().getAttribute('aria-label')).toBe('Ujumbe');

        host.showScrollButton.set(true);
        render();
        expect(jump().getAttribute('type')).toBe('button');
    });

    it('asks for more when it opens too short to scroll, and until older messages fill it', () => {
        const host = setup(Host);
        host.rows.set([8, 9]);
        render();
        installLayout();
        observer.resize(content());
        expect(host.starts).toBe(1);
        // A newer message is nothing older.
        setRows(host, [8, 9, 10]);
        expect(host.starts).toBe(1);
        setRows(host, [7, 8, 9, 10]);
        expect(host.starts).toBe(2);
        setRows(host, [3, 4, 5, 6, 7, 8, 9, 10]);
        expect(host.starts).toBe(2);
    });

    it('keeps its place and says nothing while it is hidden', () => {
        const host = open();
        scrollTo(120);
        // A browser drops the scroll offset of what it does not draw.
        shown = false;
        scrollTo(0);
        observer.resize(viewport());
        expect(host.starts).toBe(0);
        shown = true;
        observer.resize(viewport());
        expect(scrollTop).toBe(120);
    });

    it('holds the row being read with autoScroll off, at the end as elsewhere', () => {
        const host = open();
        host.autoScroll.set(false);
        render();
        setRows(host, [-1, 0, ...host.rows()]);
        expect(scrollTop).toBe(400);
        // Turned on again, it follows from the end, where the reader still is.
        host.autoScroll.set(true);
        setRows(host, [...host.rows(), 11]);
        expect(scrollTop).toBe(450);
    });

    it('finds the row being read among hidden ones', () => {
        const host = open();
        scrollTo(120);
        hidden = ['m5', 'm6', 'm7'];
        scrollTo(125);
        setRows(host, [0, ...host.rows()]);
        expect(scrollTop).toBe(175);
    });

    it('moves focus to the list with the jump button, which hides', () => {
        open();
        document.body.append(root());
        scrollTo(100);
        jump().focus();
        jump().click();
        render();
        expect(document.activeElement).toBe(viewport());
        root().remove();
    });

    it('stops watching when it is destroyed', () => {
        open();
        const watched = [viewport(), content()];
        expect(watched.every(element => observer.isObserved(element))).toBe(true);
        fixture.destroy();
        expect(watched.some(element => observer.isObserved(element))).toBe(false);
    });
});

describe('chat styles', () => {
    const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
    const sassWarnings: string[] = [];
    const css: Record<string, string> = {};
    const sheets = ['messages', 'message', 'bubble', 'marker', 'typing', 'attachment', 'composer'];

    beforeAll(() => {
        for (const sheet of sheets) {
            css[sheet] = compile(here(`./chat-${sheet}.scss`), {
                loadPaths: [here('../../../node_modules'), here('..')],
                logger: { warn: message => sassWarnings.push(message) }
            }).css;
        }
    });

    it('compiles every sheet without a warning, in the durusu layer', () => {
        expect(sassWarnings).toEqual([]);
        for (const sheet of sheets) {
            expect(css[sheet].trimStart().startsWith('@layer durusu'), sheet).toBe(true);
        }
    });

    it('holds the reader’s row itself, with the browser’s anchoring off', () => {
        expect(css['messages']).toMatch(
            /\.duc-chat-messages__viewport \{[^}]*overflow-anchor: none/
        );
    });

    it('points the last bubble of a run at its sender, on either side', () => {
        expect(css['bubble']).toMatch(
            /\.duc-chat-bubble:last-child \{\s*border-end-start-radius: var\(--duc-chat-bubble-tail-radius/
        );
        expect(css['bubble']).toMatch(
            /\.duc-chat-bubble--end:last-child \{[^}]*border-end-end-radius: var\(--duc-chat-bubble-tail-radius/
        );
    });

    it('uses logical properties only, so the sides follow the text direction', () => {
        for (const sheet of sheets) {
            expect(css[sheet], sheet).not.toMatch(
                /(margin|padding|border)-(left|right)|[^-](left|right):|text-align: (left|right)/
            );
        }
    });

    it('stills the typing dots and the upload beat under reduced motion', () => {
        expect(css['typing']).toMatch(/\.duc-chat-typing__dot[^{]*\{\s*animation: none/);
        expect(css['attachment']).toMatch(
            /\.duc-chat-attachment--uploading[^{]*\{\s*animation: none/
        );
    });

    it('grows the text box with its lines up to the cap', () => {
        const input = required(
            /\.duc-chat-composer__input \{[^}]*\}/.exec(css['composer']),
            'input rule'
        )[0];
        expect(input).toContain('field-sizing: content');
        expect(input).toContain('var(--_max-rows, 6) * 1lh');
        expect(input).toContain('resize: none');
    });

    it('keeps an attachment’s actions above its trigger', () => {
        expect(css['attachment']).toMatch(/\.duc-chat-attachment__actions \{[^}]*z-index: 1/);
        expect(css['attachment']).toMatch(/\.duc-chat-attachment__trigger::after \{[^}]*inset:/);
    });

    it('draws edges in forced colours', () => {
        for (const sheet of ['bubble', 'marker', 'typing', 'composer']) {
            expect(css[sheet], sheet).toContain('@media (forced-colors: active)');
        }
    });
});
