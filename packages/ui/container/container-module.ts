import { NgModule } from '@angular/core';
import { Container } from './container';

/** Module that provides the container. */
@NgModule({
    imports: [Container],
    exports: [Container]
})
export class ContainerModule {}
