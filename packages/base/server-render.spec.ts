// @vitest-environment node
// Renders a page that uses every base entry point on the server, with no DOM globals at all, as
// server side rendering does. Anything that reaches for `window`, `document` or a browser API
// without asking the platform first fails here.

import {
    AfterViewInit,
    getPlatform,
    ChangeDetectionStrategy,
    Component,
    ElementRef,
    inject,
    Injector,
    provideZonelessChangeDetection,
    signal,
    TemplateRef,
    viewChild,
    ViewContainerRef
} from '@angular/core';
import { bootstrapApplication, provideClientHydration } from '@angular/platform-browser';
import { provideServerRendering, renderApplication } from '@angular/platform-server';
import {
    AriaDescriber,
    FocusTrapFactory,
    IdGenerator,
    InteractivityChecker,
    KeyManager,
    LiveAnnouncer
} from '@durusu/base/a11y';
import { getDirection } from '@durusu/base/bidi';
import { SelectionModel } from '@durusu/base/collections';
import { Disclosure } from '@durusu/base/disclosure';
import {
    DragRef,
    DropContainerRef,
    DropGridRef,
    GridKeyboardDrag,
    ResizeRef
} from '@durusu/base/drag-drop';
import { Pressable } from '@durusu/base/interaction';
import { ModalContainer, ModalRef, ModalService } from '@durusu/base/modal';
import { MotionService, provideMotionConfig } from '@durusu/base/motion';
import { SharedResizeObserver } from '@durusu/base/observers';
import {
    AnchoredPlacement,
    anchoredPanel,
    ArrowTracker,
    ConnectedPanel,
    modalPanel,
    PanelHost,
    TopLayer
} from '@durusu/base/overlay';
import { Platform } from '@durusu/base/platform';
import { FixedSizeVirtualScroll, VirtualFor, VirtualScrollViewport } from '@durusu/base/scrolling';
import { ClipboardService, CopyToClipboard } from '@durusu/base/clipboard';
import { NgComponentOutlet } from '@angular/common';

@Component({
    selector: 'durusu-server-modal',
    imports: [NgComponentOutlet],
    template: `<div class="server-modal__surface">
        @if (_component(); as component) {
            <ng-container [ngComponentOutlet]="component" />
        }
    </div>`,
    providers: [{ provide: ModalContainer, useExisting: ServerModal }]
})
class ServerModal extends ModalContainer {
    readonly _block = 'server-modal';
    readonly _refKey = 'serverRef';
}

@Component({
    selector: 'durusu-server-dialog-body',
    template: '<p>Dialog body</p><button>OK</button>'
})
class ServerDialogBody {
    readonly ref = inject(ModalRef);
}

@Component({ selector: 'durusu-server-menu', template: '<div class="menu">Menu</div>' })
class ServerMenu {}

@Component({
    selector: 'durusu-server-page',
    imports: [
        Disclosure,
        Pressable,
        VirtualScrollViewport,
        FixedSizeVirtualScroll,
        VirtualFor,
        CopyToClipboard
    ],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        <main dir="rtl">
            <button #trigger durusuPressable aria-label="Open">Open</button>
            <button durusuCopyToClipboard="copied text">Copy</button>
            <div durusuDisclosure [expanded]="open()"><p>Disclosed</p></div>
            <durusu-virtual-scroll-viewport itemSize="20" style="height: 100px">
                <div *durusuVirtualFor="let row of rows">{{ row }}</div>
            </durusu-virtual-scroll-viewport>
            <ng-template #menu><div class="menu">Template menu</div></ng-template>
        </main>
    `
})
class ServerPage implements AfterViewInit {
    private readonly _injector = inject(Injector);
    private readonly _viewContainer = inject(ViewContainerRef);
    private readonly _host = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
    readonly trigger = viewChild.required<ElementRef<HTMLElement>>('trigger');
    readonly menu = viewChild.required<TemplateRef<unknown>>('menu');
    readonly open = signal(true);
    readonly rows = Array.from({ length: 1000 }, (_, index) => `Row ${index}`);
    readonly report: string[] = [];

    constructor() {
        void inject(LiveAnnouncer).announce('Rendered on the server');
        inject(MotionService).scrollBehavior();
        inject(SharedResizeObserver).observe(this._host, () => undefined)();
        inject(IdGenerator).nextId();
        void inject(Platform).hasHover;
        inject(ClipboardService);
        new SelectionModel<number>(true).select(1, 2, 3);
    }

    ngAfterViewInit(): void {
        const trigger = this.trigger().nativeElement;
        this._injector.get(AriaDescriber).describe(trigger, 'Opens the menu');
        this._injector.get(InteractivityChecker).tabbables(this._host);
        this._injector.get(FocusTrapFactory).create(this._host).destroy();
        getDirection(trigger);
        const keys = new KeyManager({ items: signal([1, 2, 3]), onActivate: () => undefined });
        keys.setFirstItemActive();

        // A menu, a template panel, a modal and a raw panel opened while rendering.
        const menu = new ConnectedPanel({
            injector: this._injector,
            panelSelector: '.menu',
            content: { component: () => ServerMenu },
            buildConfig: () =>
                anchoredPanel(trigger, [
                    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top' }
                ])
        });
        menu.open();
        menu.close();
        menu.open();
        const templated = new ConnectedPanel({
            injector: this._injector,
            panelSelector: '.menu',
            content: { template: () => this.menu(), viewContainer: this._viewContainer },
            buildConfig: () => modalPanel()
        });
        templated.open();
        const modal = this._injector.get(ModalService).open(
            ServerDialogBody,
            {
                name: 'server-modal',
                container: ServerModal,
                animated: '.server-modal__surface',
                pane: modalPanel()
            },
            { role: 'dialog', autoFocus: 'first-tabbable', restoreFocus: true }
        );
        modal.close();
        const host = new PanelHost(this._injector, { modal: true, backdropClass: ['dim'] });
        host.dispose();
        const placement = new AnchoredPlacement(trigger, this._host.ownerDocument).withPositions([
            { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top' }
        ]);
        placement.dispose();
        new ArrowTracker(this._host.ownerDocument, '--arrow').update(
            'top',
            trigger,
            this._host,
            this._host
        );
        void this._injector.get(TopLayer).supported;
        const container = new DropContainerRef(this._host, {});
        const drag = new DragRef(trigger, {});
        container.withItems([drag]);
        drag.destroy();
        const grid = new DropGridRef(this._host, { columns: 7, rows: 24 });
        const floating = new DragRef(trigger, { floating: true });
        grid.attach(floating);
        grid.cellAt({ x: 0, y: 0 });
        const keyboard = new GridKeyboardDrag();
        keyboard.grab(floating, grid, { column: 0, row: 0 });
        keyboard.destroy();
        new ResizeRef(trigger, { step: 20 }).destroy();
        floating.destroy();
        grid.destroy();
        this.report.push('done');
    }
}

describe('server side rendering, with no DOM globals', () => {
    it('has no browser globals in this environment', () => {
        expect(typeof window).toBe('undefined');
        expect(typeof document).toBe('undefined');
        expect(typeof requestAnimationFrame).toBe('undefined');
        expect(typeof MutationObserver).toBe('undefined');
    });

    // A test setup that starts TestBed has made a browser platform, which the server render would
    // reuse; run this file with vitest.server.config.ts.
    it.skipIf(getPlatform() !== null)(
        'renders every entry point to HTML without throwing, and leaves no server-only noise',
        async () => {
            const errors: unknown[] = [];
            const originalError = console.error;
            console.error = (...args: unknown[]) => errors.push(args);
            try {
                const html = await renderApplication(
                    context =>
                        bootstrapApplication(
                            ServerPage,
                            {
                                providers: [
                                    provideZonelessChangeDetection(),
                                    provideServerRendering(),
                                    provideClientHydration(),
                                    provideMotionConfig({ animationsDisabled: true })
                                ]
                            },
                            context
                        ),
                    {
                        document:
                            '<!doctype html><html><head></head><body><durusu-server-page></durusu-server-page></body></html>',
                        url: '/'
                    }
                );
                expect(
                    errors.map(entry => String((entry as unknown[])[1] ?? (entry as unknown[])[0]))
                ).toEqual([]);
                expect(html).toContain('Disclosed');
                // Rows wait for a measured viewport, which the server has not got, so the viewport
                // renders empty.
                expect(html).toContain('<durusu-virtual-scroll-viewport');
                expect(html).not.toContain('Row 0');
                expect(html).toContain('data-durusu-motion="disabled"');
                // Server panels are marked, so the browser can clear them.
                if (html.includes('dub-overlay__panel')) expect(html).toContain('data-dub-server');
                // Backdrops are marked too, so the browser clears them with their panels.
                for (const backdrop of html.match(/<div class="dub-overlay__backdrop[^>]*>/g) ??
                    []) {
                    expect(backdrop).toContain('data-dub-server');
                }
                // The touch cursor fix is for browsers only; written here it would stay on
                // desktops.
                expect(html).not.toContain('cursor: pointer');
                // Nothing was made inert on the server.
                expect(html).not.toContain(' inert');
            } finally {
                console.error = originalError;
            }
        }
    );
});
