import { DestroyRef, ErrorHandler, Service, inject } from '@angular/core';
import { Listeners } from '@durusu/base/utils';

/** Event emitted when a control is selected. */
export interface UniqueSelection {
    /** The id of the control that was selected. */
    id: string;
    /** The name of the control's group, or null for a control with no name, which has none. */
    name: string | null;
}

/** Service that tells controls when another control in their group is selected. */
@Service()
export class UniqueSelectionDispatcher {
    private readonly _selections = new Listeners<UniqueSelection>();
    private readonly _errorHandler = inject(ErrorHandler);

    constructor() {
        inject(DestroyRef).onDestroy(() => this._selections.clear());
    }

    /** Tells every listener that the control `id`, in the group `name`, was selected. */
    notify(id: string, name: string | null): void {
        this._selections.emit({ id, name });
    }

    /** Registers a listener. */
    listen(listener: (selection: UniqueSelection) => void): () => void {
        return this._selections.listen(selection => {
            try {
                listener(selection);
            } catch (error) {
                this._errorHandler.handleError(error);
            }
        });
    }
}
