import { Directive, inject, TemplateRef } from '@angular/core';
import { CalendarDayContext } from './calendar-types';

/** Template that draws each day of a calendar, in place of the day's number alone. */
@Directive({ selector: 'ng-template[calendarDay]' })
export class CalendarDay {
    /** @docs-private */
    readonly template = inject<TemplateRef<CalendarDayContext>>(TemplateRef);

    /** Types the template's context for strict templates. */
    static ngTemplateContextGuard(
        _directive: CalendarDay,
        _context: unknown
    ): _context is CalendarDayContext {
        return true;
    }
}
