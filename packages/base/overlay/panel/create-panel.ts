import {
    ComponentRef,
    DOCUMENT,
    Injector,
    TemplateRef,
    Type,
    ViewContainerRef
} from '@angular/core';
import { containsPierceShadowDom } from '@durusu/base/platform';
import { ComponentPortal, TemplatePortal } from '../portal/portal';
import { Listeners, normalizeClasses } from '@durusu/base/utils';
import { BACKDROP_DIM_CLASS, BACKDROP_TRANSPARENT_CLASS } from '../core/backdrop-ref';
import { PanelHost } from '../core/panel-host';
import { AnchoredPlacement } from '../position/anchored-placement';
import { originElement } from '../position/origin';
import { OverlaySizeConfig, Placement } from '../position/placement';
import { ConnectedPosition } from '../position/connected-position';
import { OVERLAY_VIEWPORT_MARGIN } from '../position/position-presets';
import { ViewportPlacement } from '../position/viewport-placement';
import {
    CloseOnScroll,
    CloseWhenAnchorHidden,
    PageScrollLock,
    ScrollPolicy
} from '../scroll/scroll-policy';
import { PanelConfig, PanelRef, resolvePanelConfig } from './panel-config';

/** A panel that is kept and attached again across opens, which `ConnectedPanel` drives. */
export interface CachedPanel {
    /** Whether a `responsive` breakpoint has flipped since the panel was created. */
    modeStale(): boolean;
    /** The handle to the panel that components receive. */
    readonly panelRef: PanelRef;
    /** Attaches a template. */
    attachTemplate(template: TemplateRef<unknown>, viewContainer: ViewContainerRef): void;
    /**
     * Attaches a component, and returns its reference, or `null` while content is already attached.
     */
    attachComponent<T>(
        component: Type<T>,
        options?: { injector?: Injector | null; viewContainerRef?: ViewContainerRef | null }
    ): ComponentRef<T> | null;
    /** Detaches the content, and hides the panel. */
    detach(): void;
    /** Removes the panel for good. */
    dispose(): void;
    /** Changes the panel's width, in pixels. */
    updateWidth(width: number): void;
}

/** Creates a panel that is kept and attached again across opens, from its config. */
export function createCachedPanel(
    injector: Injector,
    isBrowser: boolean,
    config: PanelConfig,
    animationsDisabled?: () => boolean
): CachedPanel {
    const { host, panelRef, cleanup, modeStale } = createPanel(
        injector,
        isBrowser,
        config,
        animationsDisabled
    );
    let templatePortal: TemplatePortal<unknown> | null = null;
    let componentPortal: ComponentPortal<unknown> | null = null;

    return {
        modeStale,
        panelRef,
        attachTemplate: (template, viewContainer) => {
            if (host.hasAttached()) return;
            if (!templatePortal || templatePortal.templateRef !== template) {
                templatePortal = new TemplatePortal(template, viewContainer);
            }
            host.attach(templatePortal);
        },
        attachComponent: (component, options) => {
            if (host.hasAttached()) return null;
            if (!componentPortal || componentPortal.component !== component) {
                componentPortal = new ComponentPortal(
                    component,
                    options?.viewContainerRef ?? null,
                    options?.injector ?? null
                );
            }
            return host.attach(componentPortal) as ComponentRef<never>;
        },
        detach: () => void host.detach(),
        dispose: () => {
            cleanup();
            host.dispose();
        },
        updateWidth: width => host.updateSize({ width })
    };
}

/** Creates the panel host for a config, and the handle components receive. */
function createPanel(
    injector: Injector,
    isBrowser: boolean,
    requested: PanelConfig,
    animationsDisabled?: () => boolean
): {
    host: PanelHost;
    panelRef: PanelRef;
    cleanup: () => void;
    modeStale: () => boolean;
} {
    const document = injector.get(DOCUMENT);

    // The application's defaults go under the panel's own config.
    const base: PanelConfig = { ...resolvePanelConfig(injector), ...requested };

    // The breakpoint is read when the panel is created.
    let modeStale: () => boolean = () => false;
    let config = base;
    if (base.responsive && isBrowser) {
        const { breakpoint, ...overrides } = base.responsive;
        const query = document.defaultView?.matchMedia?.(breakpoint);
        if (query) {
            const matchedAtCreation = query.matches;
            if (matchedAtCreation) config = { ...base, ...overrides };
            modeStale = () => query.matches !== matchedAtCreation;
        }
    }

    const { placement, positionChanges, anchored, size } = buildPlacement(document, config);
    const positioning = config.positioning;

    const host = new PanelHost(injector, {
        placement,
        scroll: scrollPolicyFor(document, isBrowser, config, anchored),
        size: { ...size, ...sizesOf(config) },
        backdropClass: backdropClasses(config),
        animationsDisabled,
        panelClass: config.panelClass,
        properties: config.properties,
        modal: !!config.modal,
        keydownScope: config.keydownScope,
        disposeOnNavigation: config.disposeOnNavigation,
        ...(config.direction ? { direction: config.direction } : {}),
        anchor: () => (anchored ? originElement(anchored.getOrigin()) : null)
    });

    // Wiring that lasts as long as the panel, not until its content is detached.
    const stops: (() => void)[] = [];
    if (anchored && 'connectedTo' in positioning && positioning.transformOriginSelector) {
        stops.push(trackTransformOrigin(host, anchored, positioning.transformOriginSelector));
    }

    const panelRef: PanelRef = {
        get panelElement(): HTMLElement {
            return host.element;
        },
        backdropClicks: host.backdropClicks,
        detachBackdrop: () => host.detachBackdrop(),
        releasePage: () => host.releasePage(),
        outsidePointerEvents: host.outsidePointerEvents,
        keydowns: host.keydownEvents,
        positionChanges,
        detachments: host.detachments,
        contains: node => containsPierceShadowDom(host.element, node),
        updateAnchor: origin => void anchored?.setOrigin(origin),
        updatePositions: positions => void anchored?.withPositions(positions),
        reposition: () => host.updatePosition()
    };

    return { host, panelRef, cleanup: () => stops.forEach(stop => stop()), modeStale };
}

/** Builds the placement a panel's positioning asks for, with the sizes it sets itself. */
function buildPlacement(
    document: Document,
    config: PanelConfig
): {
    placement: Placement;
    positionChanges: Listeners<ConnectedPosition>;
    anchored: AnchoredPlacement | null;
    size: OverlaySizeConfig;
} {
    const positioning = config.positioning;

    // A drawer pinned to an edge fills the axis across it, and is sized along the other one.
    if ('edge' in positioning) {
        const placement = new ViewportPlacement();
        const edge = positioning.edge;
        const inset = positioning.inset ?? '0';
        // An inset panel stops short of the far edge by the same distance.
        const across = positioning.inset === undefined ? '100%' : `calc(100% - 2 * ${inset})`;
        const size: OverlaySizeConfig = {};
        if (edge === 'start' || edge === 'end') {
            placement.top(inset)[edge](inset);
            size.height = across;
            if (positioning.size !== undefined) size.width = positioning.size;
        } else {
            placement.start(inset)[edge](inset);
            size.width = across;
            if (positioning.size !== undefined) size.height = positioning.size;
        }
        return { placement, positionChanges: new Listeners(), anchored: null, size };
    }

    if ('connectedTo' in positioning) {
        const margin = positioning.viewportMargin ?? OVERLAY_VIEWPORT_MARGIN;
        const placement = new AnchoredPlacement(positioning.connectedTo, document)
            .withViewportMargin(margin)
            .withAutoReposition(positioning.autoReposition ?? true)
            .withGrowAfterOpen(positioning.growAfterOpen !== false)
            .withShrinkToFit(!!positioning.shrinkToFit)
            .withLockedPosition(!!positioning.lockPosition);
        // No positions means the caller gives them through `updatePositions` before the first
        // attach, which needs one.
        if (positioning.positions.length) placement.withPositions(positioning.positions);
        return {
            placement,
            positionChanges: placement.positionChanges,
            anchored: placement,
            // A panel as wide as a field that reaches the screen's edges still keeps its margins.
            size: { maxWidth: `calc(100% - ${2 * margin}px)` }
        };
    }

    const placement = new ViewportPlacement();
    if ('offsets' in positioning) {
        const offsets = positioning.offsets;
        if (offsets.top !== undefined) placement.top(offsets.top);
        else if (offsets.bottom !== undefined) placement.bottom(offsets.bottom);
        else placement.centerVertically();
        if (offsets.start !== undefined) placement.start(offsets.start);
        else if (offsets.end !== undefined) placement.end(offsets.end);
        else placement.centerHorizontally();
        return { placement, positionChanges: new Listeners(), anchored: null, size: {} };
    }

    const margin = positioning.margin ?? '0';
    const anchor = positioning.global;
    if (anchor.startsWith('top')) placement.top(margin);
    else if (anchor.startsWith('bottom')) placement.bottom(margin);
    else placement.centerVertically(margin);
    if (anchor.endsWith('start')) placement.start(margin);
    else if (anchor.endsWith('end')) placement.end(margin);
    else placement.centerHorizontally(margin);
    return { placement, positionChanges: new Listeners(), anchored: null, size: {} };
}

/** Gets the scroll policy a panel's `scroll` asks for, or `undefined` for none. */
function scrollPolicyFor(
    document: Document,
    isBrowser: boolean,
    config: PanelConfig,
    anchored: AnchoredPlacement | null
): ScrollPolicy | undefined {
    if (!isBrowser) return undefined;
    switch (config.scroll ?? 'none') {
        case 'reposition':
            // An anchored panel follows its anchor by itself.
            return config.closeWhenAnchorHidden && anchored
                ? new CloseWhenAnchorHidden(document, () => anchored.getOrigin())
                : undefined;
        case 'block':
            return new PageScrollLock(document);
        case 'close':
            return new CloseOnScroll(document);
        default:
            return undefined;
    }
}

/** Keeps the `transform-origin` of an element in the panel on the side the panel opened from. */
function trackTransformOrigin(
    host: PanelHost,
    placement: AnchoredPlacement,
    selector: string
): () => void {
    return placement.positionChanges.listen(position => {
        const target = host.element.querySelector<HTMLElement>(selector);
        if (!target) return;
        // `overlayX` is logical, and `transform-origin` has no logical keywords.
        const horizontal =
            position.overlayX === 'center'
                ? 'center'
                : (position.overlayX === 'start') === (host.getDirection() === 'ltr')
                  ? 'left'
                  : 'right';
        const vertical = position.overlayY === 'center' ? 'center' : position.overlayY;
        target.style.transformOrigin = `${horizontal} ${vertical}`;
    });
}

/** The sizes a panel config can set. */
const SIZES = ['width', 'height', 'minWidth', 'minHeight', 'maxWidth', 'maxHeight'] as const;

/** Gets the sizes a panel's config sets, leaving out those it does not. */
function sizesOf(config: PanelConfig): OverlaySizeConfig {
    const sizes: OverlaySizeConfig = {};
    for (const key of SIZES) {
        const value = config[key];
        if (value !== undefined) sizes[key] = value;
    }
    return sizes;
}

/** Gets the backdrop classes a panel's `backdrop` and `backdropClass` ask for. */
function backdropClasses(config: PanelConfig): string[] {
    const backdrop = config.backdrop ?? 'none';
    if (backdrop === 'none') return [];
    const lookClass =
        backdrop === 'dim'
            ? BACKDROP_DIM_CLASS
            : backdrop === 'transparent'
              ? BACKDROP_TRANSPARENT_CLASS
              : backdrop;
    return [lookClass, ...normalizeClasses(config.backdropClass)];
}
