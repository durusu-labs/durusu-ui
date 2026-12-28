import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, TemplateRef } from '@angular/core';

/**
 * Draws a `durusuBadge`'s template inside the badge. A component of its own rather than a view in
 * the host's container, which would put the template's nodes where hydration doesn't expect them.
 * @docs-private
 */
@Component({
    selector: 'durusu-badge-template',
    imports: [NgTemplateOutlet],
    template: '<ng-container [ngTemplateOutlet]="template()" />',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { class: 'duc-badge__template' }
})
export class _BadgeTemplate {
    /** Template to draw. */
    readonly template = input.required<TemplateRef<unknown>>();
}
