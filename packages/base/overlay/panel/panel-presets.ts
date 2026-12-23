import { ConnectedPosition } from '../position/connected-position';
import { OverlaySide } from '../position/position-presets';
import { PanelConfig, OverlayOrigin } from './panel-config';

/** Every option of a panel's config but the one the preset decides. */
type PresetOverrides = Partial<Omit<PanelConfig, 'positioning'>>;

/** Gets the config of an anchored surface, such as a tooltip, a popover or a menu. */
export function anchoredPanel(
    origin: OverlayOrigin,
    positions: readonly ConnectedPosition[],
    overrides: PresetOverrides = {}
): PanelConfig {
    return {
        positioning: { connectedTo: origin, positions },
        scroll: 'reposition',
        backdrop: 'none',
        ...overrides
    };
}

/** Gets the config of a centred modal surface, such as a dialog. */
export function modalPanel(overrides: PresetOverrides = {}): PanelConfig {
    return {
        positioning: { global: 'center', margin: '1rem' },
        scroll: 'block',
        backdrop: 'dim',
        modal: true,
        ...overrides
    };
}

/** Gets the config of a surface pinned to an edge of the viewport, such as a drawer or a sheet. */
export function drawerPanel(
    edge: OverlaySide,
    overrides: PresetOverrides & { size?: string; inset?: string } = {}
): PanelConfig {
    const { size, inset, ...rest } = overrides;
    return {
        positioning: {
            edge,
            ...(size !== undefined ? { size } : {}),
            ...(inset !== undefined ? { inset } : {})
        },
        scroll: 'block',
        backdrop: 'dim',
        modal: true,
        ...rest
    };
}
