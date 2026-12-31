import {
    emulateCssSupports,
    installResizeObserverMock,
    ResizeObserverControl,
    nextFrame,
    uninstallResizeObserverMock
} from '@durusu/base/testing';
import { setRect, setViewport } from '../testing/harness';
import {
    AnchoredPlacement,
    getPlacementAlreadyAttachedError,
    getPlacementWithoutPositionsError
} from './anchored-placement';
import { ConnectedPosition } from './connected-position';
import { PlacementHost } from './placement';

const BELOW: ConnectedPosition = {
    originX: 'start',
    originY: 'bottom',
    overlayX: 'start',
    overlayY: 'top'
};
const ABOVE: ConnectedPosition = {
    originX: 'start',
    originY: 'top',
    overlayX: 'start',
    overlayY: 'bottom'
};

interface Rig {
    strategy: AnchoredPlacement;
    panel: HTMLElement;
    origin: HTMLElement;
    ref: PlacementHost;
    changes: ConnectedPosition[];
}

/**
 * Sets up a placement for a panel against an anchor, in a viewport of 1000×800.
 *
 * The panel is 200×100 and the anchor an 80×30 box at (100, 100),
 * unless the options say otherwise.
 */
function rig(
    options: {
        positions?: ConnectedPosition[];
        originBox?: { left: number; top: number; width: number; height: number };
        panelSize?: { width: number; height: number };
        direction?: 'ltr' | 'rtl';
        configure?: (strategy: AnchoredPlacement) => void;
        origin?: { x: number; y: number };
    } = {}
): Rig {
    setViewport(1000, 800);

    const panel = document.createElement('div');
    document.body.append(panel);

    const size = options.panelSize ?? { width: 200, height: 100 };
    setRect(panel, { left: 0, top: 0, ...size });

    const origin = document.createElement('button');
    document.body.append(origin);
    setRect(origin, options.originBox ?? { left: 100, top: 100, width: 80, height: 30 });

    const ref: PlacementHost = {
        element: panel,
        getDirection: () => options.direction ?? 'ltr',
        size: {},
        hasAttached: () => true
    };

    const anchor = options.origin ?? origin;

    const strategy = new AnchoredPlacement(anchor, document).withPositions(
        options.positions ?? [BELOW, ABOVE]
    );
    options.configure?.(strategy);

    const changes: ConnectedPosition[] = [];
    strategy.positionChanges.listen(position => changes.push(position));
    strategy.attach(ref);

    return { strategy, panel, origin, ref, changes };
}

describe('AnchoredPlacement, in viewport pixels', () => {
    const rigs: Rig[] = [];
    const track = (tracked: Rig) => (rigs.push(tracked), tracked);
    // These specs cover the pixel path, which a DOM with CSS anchor positioning would skip.
    let restore: () => void = () => undefined;
    beforeEach(() => (restore = emulateCssSupports(() => false)));

    afterEach(() => {
        for (const tracked of rigs.splice(0)) tracked.strategy.dispose();
        restore();
        document.body.replaceChildren();
    });

    describe('attach', () => {
        it('requires at least one position', () => {
            const strategy = new AnchoredPlacement(document.body, document);

            expect(() => strategy.attach({} as PlacementHost)).toThrow(
                getPlacementWithoutPositionsError().message
            );
        });

        it('refuses a second overlay', () => {
            const { strategy } = track(rig());

            expect(() =>
                strategy.attach({ element: document.body } as unknown as PlacementHost)
            ).toThrow(getPlacementAlreadyAttachedError().message);
        });

        it('rejects an invalid position up front', () => {
            const strategy = new AnchoredPlacement(document.body, document);

            expect(() =>
                strategy.withPositions([{ ...BELOW, originX: 'left' as never }])
            ).toThrow();
        });
    });

    describe('selection', () => {
        it('places the panel below its origin when it fits', () => {
            const { strategy, panel, changes } = track(rig());

            strategy.apply();

            expect(panel.style.top).toBe('130px');
            expect(panel.style.left).toBe('100px');
            expect(changes).toEqual([BELOW]);
        });

        it('flips above when below would overflow', () => {
            const { strategy, panel, changes } = track(
                rig({ originBox: { left: 100, top: 700, width: 80, height: 30 } })
            );

            strategy.apply();

            expect(changes).toEqual([ABOVE]);
            // Bottom-pinned so content growth extends upward.
            expect(panel.style.top).toBe('');
            expect(panel.style.bottom).toBe('100px');
        });

        it('takes the first position that fits, not the best one', () => {
            const { strategy, changes } = track(rig({ positions: [ABOVE, BELOW] }));

            strategy.apply();

            expect(changes).toEqual([ABOVE]);
        });

        it('narrows the fit test by the viewport margin', () => {
            const box = { left: 100, top: 640, width: 80, height: 30 };
            const loose = track(rig({ originBox: box }));
            loose.strategy.apply();
            const tight = track(
                rig({ originBox: box, configure: strategy => strategy.withViewportMargin(50) })
            );
            tight.strategy.apply();

            expect(loose.changes).toEqual([BELOW]);
            expect(tight.changes).toEqual([ABOVE]);
        });

        it('narrows the top edge by the margin', () => {
            const box = { left: 100, top: 130, width: 80, height: 30 };
            const loose = track(rig({ positions: [ABOVE, BELOW], originBox: box }));
            loose.strategy.apply();
            const tight = track(
                rig({
                    positions: [ABOVE, BELOW],
                    originBox: box,
                    configure: strategy => strategy.withViewportMargin(50)
                })
            );
            tight.strategy.apply();

            expect(loose.changes).toEqual([ABOVE]);
            expect(tight.changes).toEqual([BELOW]);
        });

        // `start`/`end` margins are logical: in RTL, `end` guards the left edge.
        // Origin spans 130..280; start-aligned lands at 130 in LTR, 80 in RTL.
        it('maps logical side margins through the direction', () => {
            const END: ConnectedPosition = {
                originX: 'end',
                originY: 'bottom',
                overlayX: 'end',
                overlayY: 'top'
            };
            const box = { left: 130, top: 100, width: 150, height: 30 };
            const ltr = track(
                rig({
                    positions: [END, BELOW],
                    originBox: box,
                    configure: strategy => strategy.withViewportMargin({ start: 120 })
                })
            );
            ltr.strategy.apply();
            const rtl = track(
                rig({
                    direction: 'rtl',
                    positions: [BELOW, END],
                    originBox: box,
                    configure: strategy => strategy.withViewportMargin({ end: 120 })
                })
            );
            rtl.strategy.apply();

            expect(ltr.changes).toEqual([BELOW]);
            expect(rtl.changes).toEqual([END]);
        });

        it('accepts a per-side viewport margin', () => {
            const { strategy, changes } = track(
                rig({
                    originBox: { left: 100, top: 640, width: 80, height: 30 },
                    configure: strategy => strategy.withViewportMargin({ bottom: 50 })
                })
            );

            strategy.apply();

            expect(changes).toEqual([ABOVE]);
        });
    });

    describe('fallback', () => {
        it('pushes the most visible position on-screen', () => {
            const { strategy, panel } = track(
                rig({
                    positions: [BELOW],
                    originBox: { left: 950, top: 100, width: 40, height: 30 }
                })
            );

            strategy.apply();

            expect(panel.style.left).toBe('800px');
        });

        it('pins an oversized panel to the leading edge', () => {
            const { strategy, panel } = track(
                rig({ positions: [BELOW], panelSize: { width: 1400, height: 100 } })
            );

            strategy.apply();

            expect(panel.style.left).toBe('0px');
        });

        it('keeps the edge an oversized panel is pinned by inside, and the room to shrink to', () => {
            const { strategy, panel } = track(
                rig({
                    positions: [
                        { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom' }
                    ],
                    panelSize: { width: 1400, height: 900 },
                    configure: strategy => strategy.withViewportMargin(8)
                })
            );

            strategy.apply();

            expect(panel.style.right).toBe('8px');
            expect(panel.style.bottom).toBe('8px');
            expect(panel.style.getPropertyValue('--dub-overlay-available-width')).toBe('984px');
            expect(panel.style.getPropertyValue('--dub-overlay-available-height')).toBe('784px');
        });

        // A panel taller than the room on either side would be pushed over its anchor.
        it('keeps a shrinking panel beside its anchor, on the side with most room', () => {
            const { strategy, panel } = track(
                rig({
                    panelSize: { width: 200, height: 900 },
                    originBox: { left: 950, top: 300, width: 40, height: 30 },
                    configure: strategy => strategy.withShrinkToFit()
                })
            );

            strategy.apply();

            expect(panel.style.top).toBe('330px');
            expect(panel.style.left).toBe('800px');
            expect(panel.style.getPropertyValue('--dub-overlay-available-height')).toBe('470px');
        });

        it('shrinks a panel above its anchor upward from the anchor', () => {
            const { strategy, panel } = track(
                rig({
                    panelSize: { width: 200, height: 900 },
                    originBox: { left: 100, top: 600, width: 40, height: 30 },
                    configure: strategy => strategy.withShrinkToFit()
                })
            );

            strategy.apply();

            expect(panel.style.bottom).toBe('200px');
            expect(panel.style.getPropertyValue('--dub-overlay-available-height')).toBe('600px');
        });

        it('pushes a panel that does not shrink over its anchor', () => {
            const { strategy, panel } = track(
                rig({
                    panelSize: { width: 200, height: 700 },
                    originBox: { left: 100, top: 300, width: 40, height: 30 }
                })
            );

            strategy.apply();

            expect(panel.style.top).toBe('100px');
        });

        // A zero-size panel satisfies `0 === 0` for every position; it must not
        // be treated as fitting, or an off-screen origin would pin it there.
        it('never treats a zero-size panel as fitting', () => {
            const { strategy, panel } = track(
                rig({
                    positions: [BELOW],
                    panelSize: { width: 0, height: 0 },
                    originBox: { left: -500, top: 100, width: 80, height: 30 }
                })
            );

            strategy.apply();

            expect(panel.style.left).toBe('0px');
        });
    });

    describe('alignment', () => {
        it('centers on the origin using its left edge', () => {
            const centred: ConnectedPosition = {
                originX: 'center',
                originY: 'bottom',
                overlayX: 'center',
                overlayY: 'top'
            };
            const { strategy, panel } = track(rig({ positions: [centred] }));

            strategy.apply();

            expect(panel.style.left).toBe('40px');
        });

        it('applies offsets', () => {
            const { strategy, panel } = track(
                rig({ positions: [{ ...BELOW, offsetX: 5, offsetY: 8 }] })
            );

            strategy.apply();

            expect(panel.style.left).toBe('105px');
            expect(panel.style.top).toBe('138px');
        });

        // Safari's pinch-zoom moves the fixed layout off the client rects: a
        // panel reset to its corner then lands at negative coordinates.
        it('adds back a negative shift of the fixed layout', () => {
            const { strategy, panel } = track(rig());
            setRect(panel, { left: -30, top: -20, width: 200, height: 100 });

            strategy.apply();

            expect(panel.style.left).toBe('130px');
            expect(panel.style.top).toBe('150px');
        });
    });

    // A panel off the device pixel grid renders blurred, and shifts when a
    // transform animation on it ends and its layer is flattened.
    describe('pixel grid', () => {
        const CENTRED: ConnectedPosition = {
            originX: 'center',
            originY: 'center',
            overlayX: 'center',
            overlayY: 'center'
        };
        // An 81×31 origin at (100, 100): its centre, and so a 200×100 panel
        // centred on it, falls on half pixels.
        const ODD = { left: 100, top: 100, width: 81, height: 31 };
        const realRatio = window.devicePixelRatio;

        afterEach(() => {
            Object.defineProperty(window, 'devicePixelRatio', {
                configurable: true,
                value: realRatio
            });
        });

        function withRatio(ratio: number): void {
            Object.defineProperty(window, 'devicePixelRatio', { configurable: true, value: ratio });
        }

        it('snaps a half-pixel position to whole pixels', () => {
            withRatio(1);
            const { strategy, panel } = track(rig({ positions: [CENTRED], originBox: ODD }));

            strategy.apply();

            expect(panel.style.left).toBe('41px');
            expect(panel.style.top).toBe('66px');
        });

        it('keeps half pixels where they are device pixels', () => {
            withRatio(2);
            const { strategy, panel } = track(rig({ positions: [CENTRED], originBox: ODD }));

            strategy.apply();

            expect(panel.style.left).toBe('40.5px');
            expect(panel.style.top).toBe('65.5px');
        });

        it('snaps the pinned edges too', () => {
            withRatio(1);
            const { strategy, panel } = track(
                rig({
                    direction: 'rtl',
                    positions: [{ ...CENTRED, overlayY: 'bottom' }],
                    originBox: ODD
                })
            );

            strategy.apply();

            // Right-pinned in RTL; bottom-pinned for a bottom position.
            expect(panel.style.right).toBe('759px');
            expect(panel.style.bottom).toBe('684px');
        });
    });

    // Text lays out from the inline-start edge, so that is the one kept on
    // the grid when the panel is pinned by its other side.
    describe('a fractional panel width', () => {
        const END: ConnectedPosition = {
            originX: 'end',
            originY: 'bottom',
            overlayX: 'end',
            overlayY: 'top'
        };
        const box = { left: 500, top: 100, width: 80, height: 30 };

        it('keeps the left edge whole when pinned right in LTR', () => {
            const { strategy, panel } = track(rig({ positions: [END], originBox: box }));
            setRect(panel, { left: 0, top: 0, width: 200.5, height: 100 });

            strategy.apply();

            // Left edge at 380: 1000 - (380 + 200.5).
            expect(panel.style.right).toBe('419.5px');
        });

        it('keeps the right edge whole when pinned left in RTL', () => {
            const { strategy, panel } = track(
                rig({ direction: 'rtl', positions: [END], originBox: box })
            );
            setRect(panel, { left: 0, top: 0, width: 200.5, height: 100 });

            strategy.apply();

            // Right edge at 700: 700 - 200.5.
            expect(panel.style.left).toBe('499.5px');
        });
    });

    describe('RTL', () => {
        it('aligns start to the origin right edge and pins the right side', () => {
            const { strategy, panel } = track(
                rig({
                    direction: 'rtl',
                    originBox: { left: 500, top: 100, width: 100, height: 30 }
                })
            );

            strategy.apply();

            expect(panel.style.left).toBe('');
            expect(panel.style.right).toBe('400px');
        });

        it('mirrors a logical horizontal offset', () => {
            const { strategy, panel } = track(
                rig({
                    direction: 'rtl',
                    positions: [{ ...BELOW, offsetX: 10 }],
                    originBox: { left: 500, top: 100, width: 100, height: 30 }
                })
            );

            strategy.apply();

            expect(panel.style.right).toBe('410px');
        });
    });

    describe('origins', () => {
        it('accepts a viewport point', () => {
            const { strategy, panel } = track(rig({ origin: { x: 300, y: 200 } }));

            strategy.apply();

            expect(panel.style.left).toBe('300px');
            expect(panel.style.top).toBe('200px');
        });

        it('follows a replaced origin', () => {
            const { strategy, panel } = track(rig());

            strategy.setOrigin({ x: 50, y: 60 });
            strategy.apply();

            expect(panel.style.left).toBe('50px');
            expect(strategy.getOrigin()).toEqual({ x: 50, y: 60 });
        });

        it('floors sub-pixel origin boxes', () => {
            const { strategy, panel, origin } = track(rig());
            setRect(origin, { left: 100.7, top: 100.4, width: 80.9, height: 30.6 });

            strategy.apply();

            expect(panel.style.left).toBe('100px');
            // The anchor ends at 131, which two rounded parts would put at 130.
            expect(panel.style.top).toBe('131px');
        });

        it('keeps a panel at the end of a sub-pixel anchor within a pixel of its edge', () => {
            const { strategy, panel, origin } = track(
                rig({
                    positions: [
                        { originX: 'end', originY: 'top', overlayX: 'start', overlayY: 'top' }
                    ]
                })
            );
            setRect(origin, { left: 378.59, top: 100, width: 39.72, height: 21 });

            strategy.apply();

            expect(panel.style.left).toBe('418px');
        });
    });

    describe('position changes', () => {
        it('emits once per change, not per apply', () => {
            const { strategy, changes } = track(rig());

            strategy.apply();
            strategy.apply();

            expect(changes).toEqual([BELOW]);
        });

        // An arrow aims from this event: a panel that slides along its anchor,
        // as a push does, has to report it even though the position is the same.
        it('emits again when the panel slides along its anchor', () => {
            const { strategy, origin, changes } = track(
                rig({
                    positions: [BELOW],
                    originBox: { left: 900, top: 100, width: 40, height: 30 }
                })
            );
            strategy.apply();

            setRect(origin, { left: 850, top: 100, width: 40, height: 30 });
            strategy.apply();

            expect(changes).toEqual([BELOW, BELOW]);
        });

        it('emits again when the panel changes size', () => {
            const { strategy, panel, changes } = track(rig());
            strategy.apply();

            setRect(panel, { left: 0, top: 0, width: 260, height: 100 });
            strategy.apply();

            expect(changes).toEqual([BELOW, BELOW]);
        });

        // A plain scroll moves both; nothing about the arrow changes.
        it('stays quiet when panel and anchor move together', () => {
            const { strategy, origin, changes } = track(rig());
            strategy.apply();

            setRect(origin, { left: 100, top: 200, width: 80, height: 30 });
            strategy.apply();

            expect(changes).toEqual([BELOW]);
        });

        it('swaps the per-position panel class', () => {
            const below = { ...BELOW, panelClass: 'is-below' };
            const above = { ...ABOVE, panelClass: ['is-above', 'flipped'] };
            const { strategy, panel, origin } = track(rig({ positions: [below, above] }));

            strategy.apply();
            expect(panel.classList.contains('is-below')).toBe(true);

            setRect(origin, { left: 100, top: 700, width: 80, height: 30 });
            strategy.apply();

            expect(panel.classList.contains('is-below')).toBe(false);
            expect(panel.classList.contains('is-above')).toBe(true);
            expect(panel.classList.contains('flipped')).toBe(true);
        });
    });

    describe('available space', () => {
        it('exposes the space toward the expanding edges', () => {
            const { strategy, panel } = track(rig());

            strategy.apply();

            expect(panel.style.getPropertyValue('--dub-overlay-available-height')).toBe('670px');
            expect(panel.style.getPropertyValue('--dub-overlay-available-width')).toBe('900px');
        });

        it('measures upward for a bottom-pinned panel', () => {
            const { strategy, panel } = track(
                rig({ originBox: { left: 100, top: 700, width: 80, height: 30 } })
            );

            strategy.apply();

            expect(panel.style.getPropertyValue('--dub-overlay-available-height')).toBe('700px');
        });

        // A panel that opened cramped must not swell as the page scrolls away
        // from the edge that cramped it. At top 400 the rig leaves 370px of
        // room below the origin; at top 100 it leaves 670px.
        it('holds the opening room when growth is off', () => {
            const { strategy, panel, origin } = track(
                rig({
                    originBox: { left: 100, top: 400, width: 80, height: 30 },
                    configure: strategy => strategy.withGrowAfterOpen(false)
                })
            );
            const room = () => panel.style.getPropertyValue('--dub-overlay-available-height');
            strategy.apply();
            expect(room()).toBe('370px');

            setRect(origin, { left: 100, top: 100, width: 80, height: 30 });
            strategy.apply();
            expect(room()).toBe('370px');
        });

        it('takes the new room when growth is on', () => {
            const { strategy, panel, origin } = track(
                rig({ originBox: { left: 100, top: 400, width: 80, height: 30 } })
            );
            const room = () => panel.style.getPropertyValue('--dub-overlay-available-height');
            strategy.apply();
            expect(room()).toBe('370px');

            setRect(origin, { left: 100, top: 100, width: 80, height: 30 });
            strategy.apply();
            expect(room()).toBe('670px');
        });

        it('still shrinks when room is lost, and measures afresh on re-attach', () => {
            const { strategy, panel, origin, ref } = track(
                rig({ configure: strategy => strategy.withGrowAfterOpen(false) })
            );
            const room = () => panel.style.getPropertyValue('--dub-overlay-available-height');
            strategy.apply();
            expect(room()).toBe('670px');

            setRect(origin, { left: 100, top: 400, width: 80, height: 30 });
            strategy.apply();
            expect(room()).toBe('370px');

            strategy.attach(ref);
            setRect(origin, { left: 100, top: 100, width: 80, height: 30 });
            strategy.apply();
            expect(room()).toBe('670px');
        });
    });

    describe('locking', () => {
        it('keeps the last position even when a better one fits', () => {
            const { strategy, origin, changes } = track(
                rig({
                    positions: [ABOVE, BELOW],
                    configure: strategy => strategy.withLockedPosition()
                })
            );
            setRect(origin, { left: 100, top: 50, width: 80, height: 30 });
            strategy.apply();
            expect(changes).toEqual([BELOW]);

            setRect(origin, { left: 100, top: 400, width: 80, height: 30 });
            strategy.apply();

            expect(changes).toEqual([BELOW]);
        });

        it('keeps a pushed panel in view as it is placed again, and beside its anchor as the page scrolls', () => {
            const { strategy, origin, panel } = track(
                rig({
                    positions: [BELOW],
                    panelSize: { width: 200, height: 300 },
                    originBox: { left: 100, top: 600, width: 80, height: 30 },
                    configure: strategy => strategy.withLockedPosition()
                })
            );
            strategy.apply();
            expect(panel.style.top).toBe('500px');

            // The overlay places the panel again once its size is observed.
            strategy.apply();
            expect(panel.style.top).toBe('500px');

            setRect(origin, { left: 100, top: 550, width: 80, height: 30 });
            strategy.apply();
            expect(panel.style.top).toBe('450px');

            // Another size is placed afresh, and pushed as far as it needs.
            setRect(panel, { left: 0, top: 0, width: 200, height: 100 });
            strategy.apply();
            expect(panel.style.top).toBe('580px');
        });

        it('re-opens selection on viewport resize', async () => {
            const { strategy, origin, changes } = track(
                rig({
                    positions: [ABOVE, BELOW],
                    configure: strategy => strategy.withLockedPosition()
                })
            );
            setRect(origin, { left: 100, top: 50, width: 80, height: 30 });
            strategy.apply();
            setRect(origin, { left: 100, top: 400, width: 80, height: 30 });

            window.dispatchEvent(new Event('resize'));
            await nextFrame();

            expect(changes).toEqual([BELOW, ABOVE]);
        });

        it('forgets a last position that is no longer offered', () => {
            const { strategy, changes } = track(
                rig({ configure: strategy => strategy.withLockedPosition() })
            );
            strategy.apply();

            strategy.withPositions([ABOVE]);
            strategy.apply();

            expect(changes).toEqual([BELOW, ABOVE]);
        });
    });

    describe('following the anchor', () => {
        function countApplies(strategy: AnchoredPlacement): () => number {
            let count = 0;
            const original = strategy.apply.bind(strategy);
            strategy.apply = () => {
                count++;
                original();
            };
            return () => count;
        }

        it('coalesces ancestor scrolls into one apply per frame', async () => {
            const { strategy } = track(rig());
            const applies = countApplies(strategy);

            for (let count = 0; count < 5; count++) document.dispatchEvent(new Event('scroll'));
            await nextFrame();

            expect(applies()).toBe(1);
        });

        it('ignores scrolls inside the panel', async () => {
            const { strategy, panel } = track(rig());
            const inner = document.createElement('div');
            panel.append(inner);
            const applies = countApplies(strategy);

            inner.dispatchEvent(new Event('scroll'));
            await nextFrame();

            expect(applies()).toBe(0);
        });

        it('stays put when auto-reposition is off', async () => {
            const { strategy } = track(
                rig({ configure: strategy => strategy.withAutoReposition(false) })
            );
            const applies = countApplies(strategy);

            document.dispatchEvent(new Event('scroll'));
            await nextFrame();

            expect(applies()).toBe(0);
        });

        it('stops following once detached', async () => {
            const { strategy } = track(rig());
            const applies = countApplies(strategy);

            strategy.detach();
            document.dispatchEvent(new Event('scroll'));
            await nextFrame();

            expect(applies()).toBe(0);
        });

        // A synchronous apply makes the pending frame redundant.
        it('cancels a pending frame when applied synchronously', async () => {
            const { strategy } = track(rig());
            const applies = countApplies(strategy);

            document.dispatchEvent(new Event('scroll'));
            strategy.apply();
            await nextFrame();

            expect(applies()).toBe(1);
        });
    });

    describe('following the panel', () => {
        let observers: ResizeObserverControl;

        beforeEach(() => (observers = installResizeObserverMock()));
        afterEach(() => uninstallResizeObserverMock());

        // Content that grows or shrinks while open, such as a list being
        // cleared, would otherwise leave a centred panel off-centre.
        it('re-centres when the panel resizes', async () => {
            const centred: ConnectedPosition = { ...BELOW, originX: 'center', overlayX: 'center' };
            const { strategy, panel } = track(rig({ positions: [centred] }));
            strategy.apply();
            expect(panel.style.left).toBe('40px');
            setRect(panel, { left: 0, top: 0, width: 240, height: 100 });

            observers.resize(panel);
            await nextFrame();

            expect(panel.style.left).toBe('20px');
        });

        it('applies once per frame however often it resizes', async () => {
            const { strategy, panel } = track(rig());
            let applies = 0;
            const original = strategy.apply.bind(strategy);
            strategy.apply = () => {
                applies++;
                original();
            };

            for (let count = 0; count < 3; count++) observers.resize(panel);
            await nextFrame();

            expect(applies).toBe(1);
        });

        it('stops watching once detached', () => {
            const { strategy, panel } = track(rig());
            expect(observers.isObserved(panel)).toBe(true);

            strategy.detach();

            expect(observers.isObserved(panel)).toBe(false);
        });
    });

    describe('teardown', () => {
        it('clears the per-position classes on detach', () => {
            const { strategy, panel } = track(
                rig({ positions: [{ ...BELOW, panelClass: 'is-below' }] })
            );
            strategy.apply();

            strategy.detach();

            expect(panel.classList.contains('is-below')).toBe(false);
        });

        it('resets the panel styles on dispose', () => {
            const { strategy, panel } = track(rig());
            strategy.apply();

            strategy.dispose();

            expect(panel.style.top).toBe('');
            expect(panel.style.left).toBe('');
            expect(panel.style.getPropertyValue('--dub-overlay-available-height')).toBe('');
        });

        it('stops emitting position changes after dispose', () => {
            const { strategy, changes } = track(rig());

            strategy.dispose();
            strategy.apply();

            expect(changes).toEqual([]);
        });

        it('tolerates a double dispose', () => {
            const { strategy } = track(rig());

            strategy.dispose();

            expect(() => strategy.dispose()).not.toThrow();
        });
    });
});

/**
 * Whether a `calc()` is an offset from an anchor's side.
 *
 * Its terms may come in either order, since CSSOMs reorder them.
 */
function anchoredAt(value: string, side: string, offset: string): boolean {
    return value.includes(`anchor(${side})`) && value.includes(offset);
}

describe('AnchoredPlacement, anchored natively', () => {
    let restore: () => void = () => undefined;
    const placements: AnchoredPlacement[] = [];

    beforeEach(() => {
        restore = emulateCssSupports(condition => condition.startsWith('anchor-name'));
        setViewport(1000, 800);
    });

    afterEach(() => {
        for (const placement of placements.splice(0)) placement.dispose();
        restore();
        document.body.replaceChildren();
    });

    function setup(
        options: {
            positions?: ConnectedPosition[];
            originBox?: { left: number; top: number; width: number; height: number };
            origin?: Element | { x: number; y: number };
            configure?: (placement: AnchoredPlacement) => void;
        } = {}
    ) {
        const panel = document.createElement('div');
        const origin = document.createElement('button');
        document.body.append(origin, panel);
        setRect(panel, { left: 0, top: 0, width: 200, height: 100 });
        setRect(origin, options.originBox ?? { left: 100, top: 100, width: 80, height: 30 });
        const host: PlacementHost = {
            element: panel,
            getDirection: () => 'ltr',
            size: {},
            hasAttached: () => true
        };
        const placement = new AnchoredPlacement(options.origin ?? origin, document).withPositions(
            options.positions ?? [BELOW, ABOVE]
        );
        options.configure?.(placement);
        const changes: ConnectedPosition[] = [];
        placement.positionChanges.listen(position => changes.push(position));
        placement.attach(host);
        placements.push(placement);
        return { placement, panel, origin, host, changes };
    }

    const scroll = async () => {
        document.dispatchEvent(new Event('scroll'));
        await nextFrame();
    };

    it('names its origin as an anchor and writes offsets from it', () => {
        const { placement, panel, origin } = setup();
        placement.apply();

        const name = panel.style.getPropertyValue('position-anchor');
        expect(name).toMatch(/^--dub-anchor-\d+$/);
        expect(origin.style.getPropertyValue('anchor-name')).toBe(name);
        expect(anchoredAt(panel.style.top, 'top', '30px')).toBe(true);
        expect(anchoredAt(panel.style.left, 'left', '0px')).toBe(true);
        expect(placement.anchoredNatively).toBe(true);
    });

    it('pins a panel above its anchor by its bottom, from the anchor top', () => {
        const { placement, panel } = setup({
            originBox: { left: 100, top: 700, width: 80, height: 30 }
        });
        placement.apply();

        expect(panel.style.top).toBe('');
        expect(anchoredAt(panel.style.bottom, 'top', '0px')).toBe(true);
    });

    it('pins an end-aligned panel by its right, from the anchor right', () => {
        const endAligned: ConnectedPosition = {
            originX: 'end',
            originY: 'bottom',
            overlayX: 'end',
            overlayY: 'top'
        };
        const { placement, panel } = setup({ positions: [endAligned] });
        placement.apply();

        expect(panel.style.left).toBe('');
        expect(anchoredAt(panel.style.right, 'right', '0px')).toBe(true);
    });

    it('keeps a push as an offset from the anchor', () => {
        const { placement, panel } = setup({
            positions: [BELOW],
            originBox: { left: 950, top: 100, width: 40, height: 30 }
        });
        placement.apply();

        // Pushed to 800, 150 short of the anchor's left edge.
        expect(anchoredAt(panel.style.left, 'left', '-150px')).toBe(true);
    });

    it('follows a scroll without writing a thing while its choice stands', async () => {
        const { placement, panel, origin, changes } = setup();
        placement.apply();
        const written = panel.style.cssText;

        setRect(origin, { left: 100, top: 160, width: 80, height: 30 });
        await scroll();

        expect(panel.style.cssText).toBe(written);
        expect(changes).toEqual([BELOW]);
    });

    it('flips on a scroll that leaves no room below', async () => {
        const { placement, panel, origin, changes } = setup();
        placement.apply();

        setRect(origin, { left: 100, top: 700, width: 80, height: 30 });
        await scroll();

        expect(panel.style.top).toBe('');
        expect(anchoredAt(panel.style.bottom, 'top', '0px')).toBe(true);
        expect(changes).toEqual([BELOW, ABOVE]);
    });

    it('writes the room on a scroll only once it constrains the panel', async () => {
        const { placement, panel, origin } = setup({ positions: [BELOW] });
        const room = () => panel.style.getPropertyValue('--dub-overlay-available-height');
        placement.apply();
        expect(room()).toBe('670px');

        // 620px left: still more than the panel's 100.
        setRect(origin, { left: 100, top: 150, width: 80, height: 30 });
        await scroll();
        expect(room()).toBe('670px');

        // Pushed up by the viewport's bottom, the room is now 100: the panel's own.
        setRect(origin, { left: 100, top: 720, width: 80, height: 30 });
        await scroll();
        expect(room()).toBe('100px');
    });

    it('keeps a name its origin already has, and gives it back', () => {
        const { placement, origin } = setup();
        origin.style.setProperty('anchor-name', '--mine');
        placement.apply();
        expect(origin.style.getPropertyValue('anchor-name')).toMatch(/^--mine, --dub-anchor-\d+$/);

        placement.detach();
        expect(origin.style.getPropertyValue('anchor-name')).toBe('--mine');
    });

    it('lets two panels anchor to one origin', () => {
        const first = setup();
        first.placement.apply();
        const second = new AnchoredPlacement(first.origin, document).withPositions([BELOW]);
        placements.push(second);
        const panel = document.createElement('div');
        document.body.append(panel);
        setRect(panel, { left: 0, top: 0, width: 100, height: 40 });
        second.attach({
            element: panel,
            getDirection: () => 'ltr',
            size: {},
            hasAttached: () => true
        });
        second.apply();

        const names = () => first.origin.style.getPropertyValue('anchor-name');
        expect(names().split(', ')).toHaveLength(2);
        first.placement.detach();
        expect(names()).toBe(panel.style.getPropertyValue('position-anchor'));
        second.detach();
        expect(names()).toBe('');
    });

    it('places a panel at a point in viewport pixels', () => {
        const { placement, panel } = setup({ origin: { x: 300, y: 200 } });
        placement.apply();

        expect(panel.style.getPropertyValue('position-anchor')).toBe('');
        expect(panel.style.top).toBe('200px');
        expect(placement.anchoredNatively).toBe(false);
    });

    it('stays in viewport pixels when it should not follow its anchor', () => {
        const { placement, panel } = setup({
            configure: placement => placement.withAutoReposition(false)
        });
        placement.apply();

        expect(panel.style.top).toBe('130px');
        expect(placement.anchoredNatively).toBe(false);
    });

    it('drops its name from the origin on dispose', () => {
        const { placement, origin, panel } = setup();
        placement.apply();
        placement.dispose();

        expect(origin.style.getPropertyValue('anchor-name')).toBe('');
        expect(panel.style.getPropertyValue('position-anchor')).toBe('');
        expect(panel.style.bottom).toBe('');
    });
});
