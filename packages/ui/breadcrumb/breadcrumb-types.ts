import { InjectionToken, Signal, TemplateRef } from '@angular/core';
import { Menu } from '@durusu/ui/menu';
import { BreadcrumbLabels } from './breadcrumb-config';

/** Possible states of a crumb: shown, holding the overflow button, or collapsed. */
export type BreadcrumbItemState = 'shown' | 'overflow' | 'folded';

/**
 * Breadcrumb API used by its items.
 * @docs-private
 */
export interface BreadcrumbParent {
    readonly _labels: BreadcrumbLabels;
    /** Text separator, or `null` for the chevron. */
    readonly _separator: Signal<string | null>;
    readonly _separatorTemplate: Signal<TemplateRef<unknown> | undefined>;
    /** Whether any crumb is explicitly marked as current. */
    readonly _currentMarked: Signal<boolean>;
    /** Number of crumbs in the overflow menu. */
    readonly _foldedCount: Signal<number>;
    /** Menu opened by the overflow button. */
    readonly _overflowMenu: Signal<Menu | undefined>;
    /** Index of a crumb, or `-1` before it's registered. */
    _indexOf(item: unknown): number;
    /** Whether the crumb is the last one. */
    _isLast(item: unknown): boolean;
    /** State of the crumb at an index. */
    _stateOf(index: number): BreadcrumbItemState;
}

/**
 * Injection token that provides the breadcrumb a crumb belongs to.
 * @docs-private
 */
export const DURUSU_BREADCRUMB = new InjectionToken<BreadcrumbParent>('DURUSU_BREADCRUMB');
