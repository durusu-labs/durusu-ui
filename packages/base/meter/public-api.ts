export { MeterBase } from './meter-base';
export { type MeterNumberWriter, numberWriter } from './meter-format';
export { injectMeterLabels, type MeterLabelsConfig, provideMeterLabels } from './meter-labels';
export {
    type MeterScale,
    type MeterScaleInput,
    regionOf,
    regionStates,
    resolveScale,
    stateOf
} from './meter-scale';
export type {
    MeterDefaults,
    MeterFormat,
    MeterRange,
    MeterRegion,
    MeterState,
    MeterThreshold
} from './meter-types';
