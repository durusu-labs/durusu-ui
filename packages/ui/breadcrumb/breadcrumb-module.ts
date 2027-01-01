import { NgModule } from '@angular/core';
import { Breadcrumb } from './breadcrumb';
import { BreadcrumbItem } from './breadcrumb-item';
import { BreadcrumbSeparator } from './breadcrumb-slots';

/** Module that exports the breadcrumb, its items and the separator template. */
@NgModule({
    imports: [Breadcrumb, BreadcrumbItem, BreadcrumbSeparator],
    exports: [Breadcrumb, BreadcrumbItem, BreadcrumbSeparator]
})
export class BreadcrumbModule {}
