import { NgModule } from '@angular/core';
import { FieldError } from './error';
import { Field } from './field';
import { FieldGroup } from './field-group';
import { FieldLegend, FieldSet } from './field-slots';
import { FieldHint } from './hint';
import { FieldLabel } from './label';

@NgModule({
    imports: [
        Field,
        FieldGroup,
        FieldSet,
        FieldLegend,
        FieldLabel,
        FieldHint,
        FieldError
    ],
    exports: [
        Field,
        FieldGroup,
        FieldSet,
        FieldLegend,
        FieldLabel,
        FieldHint,
        FieldError
    ]
})
export class FieldModule {}
