/** A deterministic source of random values, so that a randomized spec replays from its seed. */
export interface SeededRandom {
    /** The seed the source started from, for a failure message. */
    readonly seed: number;
    /** Gets a number from 0 up to but not including 1. */
    next(): number;
    /** Gets a whole number from `min` up to and including `max`. */
    int(min: number, max: number): number;
    /** Gets a number from `min` up to but not including `max`. */
    float(min: number, max: number): number;
    /** Gets true with the given chance, a half by default. */
    chance(probability?: number): boolean;
    /** Gets one entry of a list that is not empty. */
    pick<T>(list: readonly T[]): T;
    /** Gets a shuffled copy of a list. */
    shuffle<T>(list: readonly T[]): T[];
}

/** Creates a deterministic source of random values from a seed, by the mulberry32 generator. */
export function seededRandom(seed: number): SeededRandom {
    let state = seed >>> 0;
    const next = (): number => {
        state = (state + 0x6d2b79f5) >>> 0;
        let mixed = state;
        mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1);
        mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
        return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
    };
    const int = (min: number, max: number): number => min + Math.floor(next() * (max - min + 1));
    return {
        seed,
        next,
        int,
        float: (min, max) => min + next() * (max - min),
        chance: (probability = 0.5) => next() < probability,
        pick: list => {
            if (list.length === 0) throw Error('[durusu-testing] Cannot pick from an empty list.');
            return list[int(0, list.length - 1)] as (typeof list)[number];
        },
        shuffle: list => {
            const copy = [...list];
            for (let index = copy.length - 1; index > 0; index--) {
                const other = int(0, index);
                [copy[index], copy[other]] = [
                    copy[other] as (typeof copy)[number],
                    copy[index] as (typeof copy)[number]
                ];
            }
            return copy;
        }
    };
}
