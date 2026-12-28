import { Directive, inject, TemplateRef } from '@angular/core';
import { TreeviewNodeContext } from './treeview-types';

/** Template for the icon of each treeview row. */
@Directive({ selector: 'ng-template[treeviewIcon]' })
export class TreeviewIcon {
    /** @docs-private */
    readonly template = inject<TemplateRef<TreeviewNodeContext>>(TemplateRef);

    static ngTemplateContextGuard(
        _directive: TreeviewIcon,
        _context: unknown
    ): _context is TreeviewNodeContext {
        return true;
    }
}

/** Template for the label of each treeview row. */
@Directive({ selector: 'ng-template[treeviewLabel]' })
export class TreeviewLabel {
    /** @docs-private */
    readonly template = inject<TemplateRef<TreeviewNodeContext>>(TemplateRef);

    static ngTemplateContextGuard(
        _directive: TreeviewLabel,
        _context: unknown
    ): _context is TreeviewNodeContext {
        return true;
    }
}
