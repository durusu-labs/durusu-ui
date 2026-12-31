// The modal engine on its own, with a bare surface. Animations run here,
// so each phase waits for its transition: the stubbed style reports one,
// and the spec ends it with a `transitionend`.

import { NgComponentOutlet, NgTemplateOutlet } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    Directive,
    forwardRef,
    inject,
    input,
    signal,
    TemplateRef,
    viewChild,
    ViewEncapsulation
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { InteractivityChecker } from '@durusu/base/a11y';
import { modalPanel, PanelConfig } from '@durusu/base/overlay';

import { ModalContainer } from './modal-container';
import {
    ModalActions,
    ModalClose,
    ModalContent,
    ModalFooter,
    ModalHeader,
    ModalInitialFocus,
    ModalTitle,
    modalCloseResult
} from './modal-content';
import { injectModalData, ModalRef } from './modal-ref';
import { ModalOptions, ModalService, ModalSurface } from './modal-service';

@Component({
    selector: 'durusu-test-modal',
    imports: [NgComponentOutlet, NgTemplateOutlet],
    template: `
        <div class="test-modal__surface" [attr.data-header-closes]="_headerCloses()">
            @if (_template(); as template) {
                <ng-container
                    [ngTemplateOutlet]="template"
                    [ngTemplateOutletContext]="_context()"
                    [ngTemplateOutletInjector]="_injector"
                />
            } @else if (_component(); as component) {
                <ng-container [ngComponentOutlet]="component" />
            }
        </div>
    `,
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    providers: [{ provide: ModalContainer, useExisting: forwardRef(() => TestModal) }],
    host: { class: 'test-modal' }
})
class TestModal extends ModalContainer {
    readonly _block = 'test-modal';
    readonly _refKey = 'testRef';
}

// The slots under a test surface's names, as a surface's entry point declares them.
// In the base they take the `durusu` prefix.
@Directive({ selector: '[durusuTestTitle]' })
class TestTitle extends ModalTitle {}

@Directive({
    selector: '[durusuTestHeader]',
    providers: [{ provide: ModalHeader, useExisting: forwardRef(() => TestHeader) }]
})
class TestHeader extends ModalHeader {}

@Directive({ selector: '[durusuTestContent]' })
class TestContent extends ModalContent {}

@Directive({ selector: '[durusuTestFooter]' })
class TestFooter extends ModalFooter {}

@Directive({ selector: '[durusuTestActions]' })
class TestActions extends ModalActions {}

@Directive({ selector: '[durusuTestClose]' })
class TestClose extends ModalClose {
    readonly durusuTestClose = input<unknown, unknown>(undefined, { transform: modalCloseResult });

    protected _result(): unknown {
        return this.durusuTestClose();
    }
}

@Directive({ selector: '[durusuTestInitialFocus]' })
class TestInitialFocus extends ModalInitialFocus {}

@Component({
    selector: 'durusu-rename',
    imports: [TestTitle, TestContent, TestFooter, TestActions, TestClose],
    template: `
        <h2 durusuTestTitle>Rename</h2>
        <p durusuTestContent>Give the file a new name.</p>
        <output id="data">{{ data }}</output>
        <output id="ref-id">{{ ref.id }}</output>
        <input id="name" />
        <div durusuTestFooter>
            <span id="owner">Ada</span>
            <div durusuTestActions align="start">
                <button id="cancel" durusuTestClose>Cancel</button>
                <button id="save" [durusuTestClose]="'saved'">Save</button>
            </div>
        </div>
    `
})
class Rename {
    readonly data = injectModalData<string>();
    readonly ref = inject(ModalRef);
}

@Component({
    selector: 'durusu-confirm',
    imports: [TestInitialFocus],
    template: `
        <button id="delete">Delete</button>
        <button id="keep" durusuTestInitialFocus>Keep</button>
    `
})
class Confirm {}

@Component({
    selector: 'durusu-menu',
    imports: [TestHeader, TestTitle, TestContent, TestActions, TestClose],
    template: `
        <div durusuTestHeader>
            <h2 durusuTestTitle>Menu</h2>
            @if (closable()) {
                <button id="header-close" durusuTestClose>Close</button>
            }
        </div>
        <div durusuTestContent flush><input id="search" /></div>
        <div durusuTestActions><button durusuTestClose>Done</button></div>
    `
})
class Menu {
    readonly closable = signal(true);
}

@Component({
    selector: 'durusu-template-host',
    template: `
        <ng-template #rename let-name let-ref="testRef">
            <p id="from-template">{{ name }}</p>
            <button id="close-template" (click)="ref.close('from template')">Close</button>
        </ng-template>
    `
})
class TemplateHost {
    readonly template = viewChild.required<TemplateRef<unknown>>('rename');
}

let animationsDisabled = false;

function surface(name = 'test-modal', pane: PanelConfig = modalPanel({})): ModalSurface {
    return {
        name,
        container: TestModal,
        animated: '.test-modal__surface',
        pane,
        animationsDisabled: () => animationsDisabled
    };
}

const OPTIONS: ModalOptions = { role: 'dialog', autoFocus: 'first-tabbable', restoreFocus: true };

let service: ModalService;

function render(): void {
    TestBed.tick();
}

function open<Result = unknown>(
    options: Partial<ModalOptions> = {},
    name?: string,
    content: typeof Rename | typeof Confirm | typeof Menu = Rename
) {
    const ref = service.open<Result>(content, surface(name), { ...OPTIONS, ...options });
    render();
    return ref;
}

function element(selector: string): HTMLElement {
    const found = document.querySelector<HTMLElement>(selector);
    if (!found) throw Error(`No ${selector}`);
    return found;
}

/** Ends the running phase's transition. */
function finishTransition(): void {
    const event = new Event('transitionend', { bubbles: true }) as TransitionEvent;
    Object.defineProperty(event, 'propertyName', { value: 'transform' });
    element('.test-modal__surface').dispatchEvent(event);
    render();
}

function escape(): void {
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
}

beforeEach(() => {
    animationsDisabled = false;
    // jsdom computes no transitions, so the one a surface declares is reported here.
    const real = window.getComputedStyle;
    vi.spyOn(window, 'getComputedStyle').mockImplementation((target, pseudo) => {
        const style = real(target, pseudo);
        if (!(target as Element).matches?.('.test-modal__surface')) return style;
        // A proxy rather than a copy, since jsdom's style getters check what they are called on.
        const transition: Record<string, string> = {
            transitionProperty: 'transform',
            transitionDuration: '0.3s',
            transitionDelay: '0s'
        };
        return new Proxy(style, {
            get: (real, key) => {
                if (typeof key === 'string' && key in transition) return transition[key];
                const value: unknown = Reflect.get(real, key);
                return typeof value === 'function' ? value.bind(real) : value;
            }
        });
    });
    TestBed.resetTestingModule();
    service = TestBed.inject(ModalService);
});

afterEach(() => {
    service.closeAll();
    render();
    vi.restoreAllMocks();
    document.body.replaceChildren();
});

describe('ModalService', () => {
    it('renders the content in its surface, named by its title', () => {
        const ref = open();
        const modal = element('.test-modal');

        expect(modal.getAttribute('id')).toBe(ref.id);
        expect(modal.getAttribute('role')).toBe('dialog');
        expect(modal.getAttribute('aria-modal')).toBe('true');
        expect(modal.getAttribute('aria-labelledby')).toBe(`${ref.id}-title`);
        expect(element('.test-modal__title').textContent).toBe('Rename');
    });

    it('prefixes its IDs with the surface name', () => {
        expect(open({}, 'test-sheet').id).toMatch(/^test-sheet-/);
    });

    it('renders the content with the data and its ref', () => {
        const ref = open({ data: 'Report.pdf' });

        expect(element('#data').textContent).toBe('Report.pdf');
        expect(element('#ref-id').textContent).toBe(ref.id);
    });

    it('gives a template the data and the ref as its context', async () => {
        const host = TestBed.createComponent(TemplateHost);
        host.detectChanges();
        const ref = service.open<string>(host.componentInstance.template(), surface(), {
            ...OPTIONS,
            data: 'Notes.txt'
        });
        render();

        expect(element('#from-template').textContent).toBe('Notes.txt');
        element('#close-template').click();
        finishTransition();
        await expect(ref.closed).resolves.toBe('from template');
    });

    it('closes every surface with closeAll', () => {
        const refs = [open({}, 'one'), open({}, 'two')];

        service.closeAll();

        expect(refs.map(ref => ref.state())).toEqual(['closing', 'closing']);
    });
});

describe('labelling', () => {
    it('takes an aria-label in place of its title', () => {
        open({ ariaLabel: 'Rename file' });
        const modal = element('.test-modal');

        expect(modal.getAttribute('aria-label')).toBe('Rename file');
        expect(modal.hasAttribute('aria-labelledby')).toBe(false);
    });

    it('is described by its content as an alert dialog, and not as a dialog', () => {
        const ref = open({ role: 'alertdialog' });

        expect(element('.test-modal').getAttribute('aria-describedby')).toBe(`${ref.id}-content`);
    });

    it('has no description as a dialog unless given one', () => {
        open();
        expect(element('.test-modal').hasAttribute('aria-describedby')).toBe(false);
    });

    it('takes the label and description it is given', () => {
        open({ role: 'alertdialog', ariaLabelledby: 'heading', ariaDescribedby: 'message' });
        const modal = element('.test-modal');

        expect(modal.getAttribute('aria-labelledby')).toBe('heading');
        expect(modal.getAttribute('aria-describedby')).toBe('message');
    });
});

describe('focus', () => {
    it('moves in as the entrance starts, not after it', () => {
        open();

        // The first element the checker counts as tabbable, which depends on the environment.
        const first = TestBed.inject(InteractivityChecker).tabbables(element('.test-modal'))[0];
        expect(first).toBeDefined();
        expect(document.activeElement).toBe(first);
    });

    it('does not scroll to the surface, which is still moving', () => {
        const focus = vi.spyOn(HTMLElement.prototype, 'focus');
        open();
        expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    });

    it('goes to the element marked for it, in place of the first tabbable one', () => {
        open({}, undefined, Confirm);
        expect(document.activeElement?.id).toBe('keep');
    });

    it('goes to the modal itself when asked', () => {
        open({ autoFocus: 'dialog' });
        expect(document.activeElement).toBe(element('.test-modal'));
    });

    it('stays where it is when asked', () => {
        const trigger = document.body.appendChild(document.createElement('button'));
        trigger.focus();

        open({ autoFocus: false });

        expect(document.activeElement).toBe(trigger);
    });

    it('goes back to where it was when the modal leaves', () => {
        const trigger = document.body.appendChild(document.createElement('button'));
        trigger.focus();
        const ref = open();

        ref.close();
        finishTransition();

        expect(document.activeElement).toBe(trigger);
    });
});

describe('dismissal', () => {
    it('dismisses on Escape', () => {
        const ref = open();

        escape();

        expect(ref.state()).toBe('closing');
    });

    it('dismisses on a backdrop click', () => {
        const ref = open();

        element('.dub-overlay__backdrop').click();

        expect(ref.state()).toBe('closing');
    });

    it('stays open when it may not be dismissed', () => {
        const ref = open({ canDismiss: false });

        escape();

        expect(ref.state()).toBe('open');
    });

    it('waits for a guard that answers later, and asks it once', async () => {
        let answer: (allowed: boolean) => void = () => undefined;
        const guard = vi.fn(() => new Promise<boolean>(resolve => (answer = resolve)));
        const ref = open({ canDismiss: guard });

        escape();
        escape();
        expect(ref.state()).toBe('open');
        expect(guard).toHaveBeenCalledTimes(1);

        answer(true);
        await Promise.resolve();
        expect(ref.state()).toBe('closing');
    });

    it('stays open when its guard fails', async () => {
        const ref = open({ canDismiss: () => Promise.reject(Error('offline')) });

        ref.dismiss();
        await Promise.resolve();
        await Promise.resolve();

        expect(ref.state()).toBe('open');
    });

    it('gives the page back as its exit starts', () => {
        const page = document.body.appendChild(document.createElement('main'));
        const ref = open();
        expect(page.inert).toBe(true);

        ref.close();

        expect(ref.state()).toBe('closing');
        expect(page.inert).toBe(false);
    });

    it('lets Escape pressed during an exit reach the modal beneath', () => {
        const lower = open({}, 'lower');
        const upper = open({}, 'upper');

        escape();
        escape();

        expect(upper.state()).toBe('closing');
        expect(lower.state()).toBe('closing');
    });

    it('closes from close() without asking its guard', () => {
        const guard = vi.fn(() => false);
        const ref = open({ canDismiss: guard });

        ref.close();

        expect(ref.state()).toBe('closing');
        expect(guard).not.toHaveBeenCalled();
    });
});

describe('content slots', () => {
    it('classes the footer under the surface’s block, around what it holds', () => {
        open();
        const footer = element('.test-modal__footer');
        expect(footer.contains(element('#owner'))).toBe(true);
        expect(footer.contains(element('.test-modal__actions'))).toBe(true);
    });

    it('classes a flush content apart', () => {
        open({}, undefined, Menu);
        expect(element('.test-modal__content').className).toBe(
            'test-modal__content test-modal__content--flush'
        );
    });

    it('counts the close controls in the header', () => {
        open({}, undefined, Menu);
        expect(element('.test-modal__surface').dataset['headerCloses']).toBe('1');
    });

    it('leaves out close controls elsewhere', () => {
        open();
        expect(element('.test-modal__content').className).toBe('test-modal__content');
        expect(element('.test-modal__surface').dataset['headerCloses']).toBe('0');
    });

    it('aligns the actions, with no modifier for the end', () => {
        open();
        expect(element('.test-modal__actions').className).toBe(
            'test-modal__actions test-modal__actions--align-start'
        );
    });

    it('closes with the bound result, from a button that never submits', async () => {
        const ref = open<string>();
        const save = element('#save');

        save.click();
        finishTransition();

        expect(save.getAttribute('type')).toBe('button');
        await expect(ref.closed).resolves.toBe('saved');
    });

    it('closes with undefined from a bare close attribute', async () => {
        const ref = open();

        element('#cancel').click();
        finishTransition();

        await expect(ref.closed).resolves.toBeUndefined();
    });
});

describe('ModalRef', () => {
    it('reports each phase', () => {
        const ref = open();
        expect(ref.state()).toBe('open');

        ref.close();
        expect(ref.state()).toBe('closing');

        finishTransition();
        expect(ref.state()).toBe('closed');
    });

    it('starts out opening', () => {
        const ref = service.open(Rename, surface(), OPTIONS);
        expect(ref.state()).toBe('opening');
        render();
    });

    it('resolves opened once the entrance has finished', async () => {
        const ref = open();
        let opened = false;
        void ref.opened.then(() => (opened = true));
        await Promise.resolve();
        expect(opened).toBe(false);

        finishTransition();

        await ref.opened;
        expect(opened).toBe(true);
    });

    it('resolves opened at once without animations', async () => {
        animationsDisabled = true;
        const ref = open();
        await expect(ref.opened).resolves.toBeUndefined();
    });

    it('resolves closed with the first result, once the exit has finished', async () => {
        const ref = open<string>();

        ref.close('renamed');
        ref.close('again');
        finishTransition();

        await expect(ref.closed).resolves.toBe('renamed');
    });
});

describe('not modal', () => {
    /** Opens a surface beside a page that stays in use, with no backdrop and nothing blocked. */
    function openBeside(): ModalRef {
        const pane = modalPanel({ modal: false, backdrop: 'none', scroll: 'none' });
        const ref = service.open(Rename, surface('test-modal', pane), { ...OPTIONS, modal: false });
        render();
        return ref;
    }

    it('is a complementary region named by its title, and puts nothing out of reach', () => {
        openBeside();
        const modal = element('.test-modal');

        expect(modal.getAttribute('role')).toBe('complementary');
        expect(modal.hasAttribute('aria-modal')).toBe(false);
        expect(modal.getAttribute('aria-labelledby')).toBe(element('h2').id);
        expect(document.querySelector('.dub-overlay__backdrop')).toBeNull();
        expect(document.querySelector('[inert]')).toBeNull();
    });

    it('lets Tab leave', () => {
        openBeside();
        const last = element('#save');
        last.focus();
        const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });

        last.dispatchEvent(tab);

        expect(tab.defaultPrevented).toBe(false);
    });

    it('takes Escape only from inside', () => {
        const ref = openBeside();

        escape();
        expect(ref.state()).toBe('open');

        element('#name').dispatchEvent(
            new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })
        );
        expect(ref.state()).toBe('closing');
    });
});
