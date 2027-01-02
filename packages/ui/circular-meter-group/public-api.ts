export { CircularMeterGroup } from './circular-meter-group';
export { CircularMeterGroupModule } from './circular-meter-group-module';
export {
    CircularMeterGroupIcon,
    type CircularMeterGroupIconContext
} from './circular-meter-group-slots';
export {
    provideCircularMeterGroupConfig,
    type CircularMeterGroupConfig
} from './circular-meter-group-config';
// The parts, their words and the types a group's inputs take, shared with the meter group and
// re-exported here for one import.
export {
    MeterItem,
    MeterItemIcon,
    provideMeterGroupLabels,
    type MeterFormat,
    type MeterGroupLabelsConfig,
    type MeterGroupLegendPosition,
    type MeterRange
} from '@durusu/ui/meter-group';
export type { CircularMeterLabelPosition } from '@durusu/ui/circular-meter';
