/** Control points of a cubic Bézier easing: x1, y1, x2, y2. */
export type EasingCurve = readonly [number, number, number, number];

const KEYWORDS: Record<string, EasingCurve> = {
    linear: [0, 0, 1, 1],
    ease: [0.25, 0.1, 0.25, 1],
    'ease-in': [0.42, 0, 1, 1],
    'ease-out': [0, 0, 0.58, 1],
    'ease-in-out': [0.42, 0, 0.58, 1]
};

const EASE_OUT: EasingCurve = [0, 0, 0.58, 1];

/** Slide motion tokens read by the script, written as the stylesheet writes them. */
export const CAROUSEL_MOTION_TOKENS = {
    slideDuration: 'var(--duc-carousel-slide-duration, var(--durusu-sys-duration-600))',
    slideEasing: 'var(--duc-carousel-slide-easing, var(--durusu-sys-easing-enter))'
} as const;

/** Returns the control points of a CSS easing. Unknown values fall back to ease-out. */
export function easingCurve(value: string | null | undefined): EasingCurve {
    const text = (value ?? '').trim().toLowerCase();
    const keyword = KEYWORDS[text];
    if (keyword) return keyword;
    const match = /^cubic-bezier\(\s*([^,]+),\s*([^,]+),\s*([^,]+),\s*([^)]+)\)$/.exec(text);
    const points = match ? match.slice(1, 5).map(Number) : null;
    if (!points || points.some(point => !Number.isFinite(point))) return EASE_OUT;
    const [x1, y1, x2, y2] = points as [number, number, number, number];
    return [Math.min(1, Math.max(0, x1)), y1, Math.min(1, Math.max(0, x2)), y2];
}

/** Returns a function that gives a CSS easing's progress at a time, both from 0 to 1. */
export function easing(value: string | null | undefined): (time: number) => number {
    const [x1, y1, x2, y2] = easingCurve(value);
    return cubicBezier(x1, y1, x2, y2);
}

/** Returns a cubic Bézier from (0, 0) to (1, 1), solved by Newton's method then bisection. */
export function cubicBezier(
    x1: number,
    y1: number,
    x2: number,
    y2: number
): (time: number) => number {
    const solve = bezier(x1, y1, x2, y2);
    return (time: number) => solve(time).y;
}

/** Height and slope of a Bézier at a time. */
interface BezierPoint {
    readonly y: number;
    /** Progress per unit of time; 1 for linear. */
    readonly slope: number;
}

function bezier(x1: number, y1: number, x2: number, y2: number): (time: number) => BezierPoint {
    const linearX = 3 * x1;
    const quadraticX = 3 * (x2 - x1) - linearX;
    const cubicX = 1 - linearX - quadraticX;
    const linearY = 3 * y1;
    const quadraticY = 3 * (y2 - y1) - linearY;
    const cubicY = 1 - linearY - quadraticY;
    const sampleX = (param: number) => ((cubicX * param + quadraticX) * param + linearX) * param;
    const sampleY = (param: number) => ((cubicY * param + quadraticY) * param + linearY) * param;
    const slopeX = (param: number) => (3 * cubicX * param + 2 * quadraticX) * param + linearX;
    const slopeY = (param: number) => (3 * cubicY * param + 2 * quadraticY) * param + linearY;
    const slopeAt = (param: number): number => {
        // A control point on its end point has no slope there; read it a hair further on.
        const at =
            Math.abs(slopeX(param)) < 1e-6
                ? Math.min(1, Math.max(0, param < 0.5 ? param + 1e-4 : param - 1e-4))
                : param;
        const derivativeX = slopeX(at);
        return Math.abs(derivativeX) < 1e-9 ? 0 : slopeY(at) / derivativeX;
    };
    const paramOf = (time: number): number => {
        let param = time;
        for (let iteration = 0; iteration < 8; iteration++) {
            const error = sampleX(param) - time;
            if (Math.abs(error) < 1e-6) return param;
            const slope = slopeX(param);
            if (Math.abs(slope) < 1e-6) break;
            param -= error / slope;
        }
        let low = 0;
        let high = 1;
        param = time;
        for (let iteration = 0; iteration < 30; iteration++) {
            const at = sampleX(param);
            if (Math.abs(at - time) < 1e-6) break;
            if (at < time) low = param;
            else high = param;
            param = (low + high) / 2;
        }
        return param;
    };
    return (time: number) => {
        if (time <= 0) return { y: 0, slope: slopeAt(0) };
        if (time >= 1) return { y: 1, slope: slopeAt(1) };
        const param = paramOf(time);
        return { y: sampleY(param), slope: slopeAt(param) };
    };
}

/** Speed below which a move starts from rest, in pixels per millisecond. */
const AT_REST = 0.02;

/** Fastest start from rest, as a multiple of the average pace, so the first frame doesn't jump. */
const MAX_START_SLOPE = 3;

/** Returns the slope at which a curve leaves (0, 0). */
function startSlope([x1, y1, x2, y2]: EasingCurve): number {
    if (x1 > 0) return y1 / x1;
    if (y1 !== 0) return y1 > 0 ? Infinity : -Infinity;
    if (x2 > 0) return y2 / x2;
    return y2 > 0 ? Infinity : 0;
}

/** Glide from one position to another. */
export interface Glide {
    readonly from: number;
    readonly to: number;
    /** Duration in milliseconds. */
    readonly duration: number;
    /** Returns the position `elapsed` milliseconds in. */
    at(elapsed: number): number;
    /** Returns the speed `elapsed` milliseconds in, in units per millisecond. */
    velocityAt(elapsed: number): number;
}

/** Returns a glide that starts at `velocity` and lands along `curve`, so takeovers don't jolt. */
export function glide(
    from: number,
    to: number,
    duration: number,
    curve: EasingCurve,
    velocity = 0
): Glide {
    const span = to - from;
    if (duration <= 0 || Math.abs(span) < 1e-6) {
        return { from, to, duration: 0, at: () => to, velocityAt: () => 0 };
    }
    let [x1, y1] = curve;
    const [, , x2, y2] = curve;
    const moving = Math.abs(velocity) >= AT_REST;
    const natural = startSlope(curve);
    if (moving || natural > MAX_START_SLOPE) {
        // Starting slope: the speed as a share of the move per duration.
        const slope = moving ? (velocity * duration) / span : MAX_START_SLOPE;
        x1 = Math.max(x1, 0.2);
        y1 = slope * x1;
        if (y1 > 1) {
            x1 = 1 / slope;
            y1 = 1;
        } else if (y1 < -0.5) {
            x1 = 0.5 / -slope;
            y1 = -0.5;
        }
    }
    const solve = bezier(x1, y1, x2, y2);
    return {
        from,
        to,
        duration,
        at: elapsed => from + span * solve(elapsed / duration).y,
        velocityAt: elapsed =>
            elapsed >= duration
                ? 0
                : (span * solve(Math.max(0, elapsed) / duration).slope) / duration
    };
}

/** Returns a move's duration: longer for long jumps, shorter after a flick. */
export function moveDuration(base: number, distance: number, view: number, velocity = 0): number {
    if (base <= 0 || view <= 0) return Math.max(0, base);
    const views = Math.abs(distance) / view;
    const time = base * Math.min(1.5, 1 + Math.max(0, views - 1) * 0.15);
    if (velocity * distance <= 0 || Math.abs(velocity) < AT_REST) return time;
    // Leaves at about three times the average pace.
    return Math.min(time, Math.max(base / 2, (3 * Math.abs(distance)) / Math.abs(velocity)));
}

/** Returns how far content follows a pull past its end, easing off toward `size`. */
export function rubberBand(overshoot: number, size: number): number {
    if (size <= 0 || overshoot === 0) return 0;
    const pulled = Math.abs(overshoot);
    const given = size * (1 - 1 / ((pulled * 0.55) / size + 1));
    return overshoot < 0 ? -given : given;
}

/** Time window over which pointer samples give the speed, in milliseconds. */
const VELOCITY_WINDOW_MS = 100;

/** Tracks the speed of a drag from its recent samples. */
export class VelocityTracker {
    private _samples: { time: number; position: number }[] = [];

    /** Records the drag position at a time in milliseconds. */
    add(time: number, position: number): void {
        this._samples.push({ time, position });
        const since = time - VELOCITY_WINDOW_MS;
        while (this._samples.length > 2 && (this._samples[0]?.time ?? time) < since) {
            this._samples.shift();
        }
    }

    /** Clears the samples. */
    reset(): void {
        this._samples = [];
    }

    /** Returns the speed at `now`, in units per millisecond, from a fitted line. */
    velocity(now: number): number {
        const samples = this._samples.filter(sample => sample.time >= now - VELOCITY_WINDOW_MS);
        const last = samples[samples.length - 1];
        if (samples.length < 2 || !last || now - last.time > 50) return 0;
        const meanTime = samples.reduce((sum, sample) => sum + sample.time, 0) / samples.length;
        const meanPosition =
            samples.reduce((sum, sample) => sum + sample.position, 0) / samples.length;
        let covariance = 0;
        let variance = 0;
        for (const sample of samples) {
            covariance += (sample.time - meanTime) * (sample.position - meanPosition);
            variance += (sample.time - meanTime) ** 2;
        }
        return variance > 0 ? covariance / variance : 0;
    }
}
