import { NgModule } from '@angular/core';
import { FieldError } from './error';
import { Field } from './field';
import { FieldGroup } from './field-group';
import { FieldLegend, FieldSet } from './field-slots';
import { FieldHint } from './hint';
import { FieldLabel } from './label';

const FIELD_DIRECTIVES = [
    Field,
    FieldGroup,
    FieldSet,
    FieldLegend,
    FieldLabel,
    FieldHint,
    FieldError
];

@NgModule({
    imports: FIELD_DIRECTIVES,
    exports: FIELD_DIRECTIVES
})
export class FieldModule {}
