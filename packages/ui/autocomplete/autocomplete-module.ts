import { NgModule } from '@angular/core';
import { OptionModule } from '@durusu/ui/option';
import { Autocomplete } from './autocomplete';
import { AutocompleteHighlight } from './autocomplete-highlight';
import { AutocompleteOrigin } from './autocomplete-origin';
import { AutocompleteTrigger } from './autocomplete-trigger';

@NgModule({
    imports: [
        Autocomplete,
        AutocompleteTrigger,
        AutocompleteOrigin,
        AutocompleteHighlight,
        OptionModule
    ],
    exports: [
        Autocomplete,
        AutocompleteTrigger,
        AutocompleteOrigin,
        AutocompleteHighlight,
        OptionModule
    ]
})
export class AutocompleteModule {}
