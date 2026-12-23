import { EASINGS } from '../reference/motion.ts';
import { ELEVATION_LAYERS, RADIUS } from '../reference/scales.ts';
import { FONT_WEIGHT_NAMES, TYPE_SCALE } from '../reference/typography.ts';
import { systemReference, tokenCatalog } from '../theme/registry.ts';

/** Options that shape the Tailwind adapter. */
interface TailwindOptions {
    /**
     * Whether to write the strict file instead, which is imported after Tailwind and clears
     * Tailwind's own theme values. Defaults to `false`.
     */
    readonly strict?: boolean;
    /** Text of the comment the file opens with. */
    readonly banner?: string;
}

/** A Tailwind theme variable and the system token it reads. */
type TailwindMapping = readonly [variable: string, value: string];

/**
 * The radius stops Tailwind has no fixed utility for, 
 * since `rounded-none` and `rounded-full` are built in.
 */
const MAPPED_RADII = (Object.keys(RADIUS) as Array<keyof typeof RADIUS>).filter(
    stop => stop !== 'full'
);

/**
 * Returns every Tailwind theme variable the adapter maps, 
 * each to a system token and never to a value of its own.
 */
export function tailwindMappings(): TailwindMapping[] {
    const mappings: TailwindMapping[] = [];
    for (const entry of tokenCatalog())
        if (entry.group === 'color')
            mappings.push([`--color-${entry.name}`, systemReference(entry.name)]);
    mappings.push(['--font-sans', systemReference('font-family')]);
    for (const weight of FONT_WEIGHT_NAMES)
        mappings.push([`--font-weight-${weight}`, systemReference(`font-weight-${weight}`)]);
    for (const style of Object.keys(TYPE_SCALE)) {
        mappings.push(
            [`--text-${style}`, systemReference(`${style}-font-size`)],
            [`--text-${style}--line-height`, systemReference(`${style}-line-height`)],
            [`--text-${style}--letter-spacing`, systemReference(`${style}-letter-spacing`)]
        );
    }
    for (const stop of MAPPED_RADII)
        mappings.push([`--radius-${stop}`, systemReference(`radius-${stop}`)]);
    for (const level of Object.keys(ELEVATION_LAYERS))
        mappings.push([`--shadow-elevation-${level}`, systemReference(`elevation-${level}`)]);
    for (const easing of Object.keys(EASINGS))
        if (easing !== 'linear')
            mappings.push([`--ease-${easing}`, systemReference(`easing-${easing}`)]);
    return mappings;
}

/** Selector of the dark variant, which follows `data-color-scheme` and then the user's setting. */
const DARK_SCOPE = "[data-color-scheme='dark']";
/** Selector that keeps the user's dark setting out of a light scope. */
const LIGHT_SCOPE = "[data-color-scheme='light']";

/** The Tailwind theme namespaces the strict file clears, the ones the adapter maps. */
const STRICT_NAMESPACES = ['color', 'font', 'font-weight', 'text', 'radius', 'shadow', 'ease'];

/**
 * Writes the Tailwind 4 adapter, imported before Tailwind, 
 * which maps every theme variable to a system token, 
 * or the strict file, imported after Tailwind, 
 * which clears Tailwind's own values first.
 */
export function emitTailwindCss(options: TailwindOptions = {}): string {
    const lines: string[] = [];
    if (options.banner) lines.push(`/* ${options.banner} */`);
    if (options.strict) {
        lines.push(
            "/* Import after Tailwind, with the adapter before it: Tailwind's own theme loads with Tailwind. */",
            '@theme inline {'
        );
        for (const namespace of STRICT_NAMESPACES) lines.push(`  --${namespace}-*: initial;`);
        for (const [variable, value] of tailwindMappings()) lines.push(`  ${variable}: ${value};`);
        lines.push('}');
        return `${lines.join('\n')}\n`;
    }
    lines.push('@layer theme, base, durusu, components, utilities;', '');
    lines.push('@theme inline {');
    for (const [variable, value] of tailwindMappings()) lines.push(`  ${variable}: ${value};`);
    lines.push('}', '');
    lines.push(
        '@custom-variant dark {',
        `  &:where(${DARK_SCOPE}, ${DARK_SCOPE} *) {`,
        '    @slot;',
        '  }',
        '  @media (prefers-color-scheme: dark) {',
        `    &:where(:not(${LIGHT_SCOPE}, ${LIGHT_SCOPE} *, ${DARK_SCOPE}, ${DARK_SCOPE} *)) {`,
        '      @slot;',
        '    }',
        '  }',
        '}'
    );
    return `${lines.join('\n')}\n`;
}
