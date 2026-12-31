export { MiniCalendar } from './mini-calendar';
export {
    provideMiniCalendarConfig,
    provideMiniCalendarLabels,
    type MiniCalendarConfig,
    type MiniCalendarLabels
} from './mini-calendar-config';
export type { MiniCalendarChange } from './mini-calendar-types';
export { MiniCalendarModule } from './mini-calendar-module';

// The filter's type is the calendar's, so one function serves both.
export type { CalendarDateFilter } from '@durusu/ui/calendar';
