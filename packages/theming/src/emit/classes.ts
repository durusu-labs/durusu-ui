import { ELEVATION_LAYERS, RADIUS } from '../reference/scales.ts';
import { FONT_WEIGHT_NAMES, type FontWeightName, TYPE_SCALE } from '../reference/typography.ts';
import { systemReference, tokenCatalog } from '../theme/registry.ts';

/** Prefix of every utility class, kept apart from the components' `duc-` and the base's `dub-`. */
export const CLASS_PREFIX = 'durusu';

/** The class that styles the native text elements inside it with the type scale. */
export const TYPOGRAPHY_SCOPE = `.${CLASS_PREFIX}-typography`;

/** One utility class: its name without the dot and its declarations. */
interface UtilityClass {
    readonly name: string;
    readonly declarations: ReadonlyArray<readonly [property: string, value: string]>;
}

/**
 * Declarations that set a type style: the font family, then its size, line height and letter spacing. 
 * A style has no weight of its own, so whatever sets the style also sets the weight.
 */
function typeStyle(style: string): ReadonlyArray<readonly [string, string]> {
    return [
        ['font-family', systemReference('font-family')],
        ['font-size', systemReference(`${style}-font-size`)],
        ['line-height', systemReference(`${style}-line-height`)],
        ['letter-spacing', systemReference(`${style}-letter-spacing`)]
    ];
}

/**
 * Returns every utility class, named as the Tailwind adapter names its utilities, with the
 * `durusu-` prefix. Each class reads a system token and never holds a value of its own.
 */
export function utilityClasses(): UtilityClass[] {
    const classes: UtilityClass[] = [];
    const colors = tokenCatalog()
        .filter(entry => entry.group === 'color')
        .map(entry => entry.name);
    for (const color of colors)
        classes.push({
            name: `bg-${color}`,
            declarations: [['background-color', systemReference(color)]]
        });
    for (const color of colors)
        classes.push({ name: `text-${color}`, declarations: [['color', systemReference(color)]] });
    classes.push({
        name: 'border',
        declarations: [
            ['border-width', '1px'],
            ['border-style', 'solid'],
            ['border-color', systemReference('outline')]
        ]
    });
    for (const color of colors)
        classes.push({
            name: `border-${color}`,
            declarations: [['border-color', systemReference(color)]]
        });
    for (const style of Object.keys(TYPE_SCALE))
        classes.push({ name: `text-${style}`, declarations: typeStyle(style) });
    for (const weight of FONT_WEIGHT_NAMES)
        classes.push({
            name: `font-${weight}`,
            declarations: [['font-weight', systemReference(`font-weight-${weight}`)]]
        });
    for (const stop of Object.keys(RADIUS))
        classes.push({
            name: `rounded-${stop}`,
            declarations: [['border-radius', systemReference(`radius-${stop}`)]]
        });
    for (const level of Object.keys(ELEVATION_LAYERS))
        classes.push({
            name: `elevation-${level}`,
            declarations: [['box-shadow', systemReference(`elevation-${level}`)]]
        });
    return classes;
}

/**
 * One level of the type hierarchy: the native elements it styles, their weight and the space after them.
 */
interface HierarchyLevel {
    readonly style: string;
    readonly weight: FontWeightName;
    readonly elements: readonly string[];
    readonly margin?: string;
}

/**
 * The native elements the type hierarchy styles, by the job of each category: headlines head
 * pages, titles head sections, body is read. Display is for marketing, so no element takes it.
 */
export const TYPE_HIERARCHY: readonly HierarchyLevel[] = [
    { style: 'headline-large', weight: 'semibold', elements: ['h1'], margin: '0 0 0.5em' },
    { style: 'headline-medium', weight: 'semibold', elements: ['h2'], margin: '0 0 0.5em' },
    { style: 'headline-small', weight: 'semibold', elements: ['h3'], margin: '0 0 0.5em' },
    { style: 'title-large', weight: 'semibold', elements: ['h4'], margin: '0 0 0.5em' },
    { style: 'title-medium', weight: 'semibold', elements: ['h5'], margin: '0 0 0.5em' },
    { style: 'title-small', weight: 'semibold', elements: ['h6'], margin: '0 0 0.5em' },
    { style: 'body-medium', weight: 'normal', elements: ['p'], margin: '0 0 0.75em' },
    { style: 'body-small', weight: 'normal', elements: ['small', 'figcaption'] }
];

/**
 * Returns the rules of the type hierarchy under a scope selector, the scope itself set in body text.
 */
function typeHierarchyRules(
    scope: string
): Array<readonly [selector: string, declarations: ReadonlyArray<readonly [string, string]>]> {
    const rules: Array<readonly [string, ReadonlyArray<readonly [string, string]>]> = [
        [
            scope,
            [
                ...typeStyle('body-medium'),
                ['font-weight', systemReference('font-weight-normal')],
                ['color', systemReference('on-surface')]
            ]
        ]
    ];
    for (const level of TYPE_HIERARCHY) {
        const selector = level.elements.map(element => `${scope} ${element}`).join(', ');
        const declarations: Array<readonly [string, string]> = [
            ...typeStyle(level.style),
            ['font-weight', systemReference(`font-weight-${level.weight}`)]
        ];
        if (level.margin) declarations.push(['margin', level.margin]);
        rules.push([selector, declarations]);
    }
    return rules;
}

/** Writes one rule, indented by a number of spaces. */
function writeRule(
    selector: string,
    declarations: ReadonlyArray<readonly [string, string]>,
    indent: string
): string {
    const body = declarations
        .map(([property, value]) => `${indent}  ${property}: ${value};`)
        .join('\n');
    return `${indent}${selector} {\n${body}\n${indent}}`;
}

/**
 * The layers the classes go in: utilities above the components, 
 * so a class restyles a component, and the type hierarchy below them, 
 * so a component's own text wins.
 */
interface ClassLayers {
    readonly utilities: string;
    readonly hierarchy: string;
}

/** Writes the utility classes and the type hierarchy as plain CSS, each in its cascade layer. */
export function emitClassesCss(options: {
    readonly banner?: string;
    readonly layers: ClassLayers;
    readonly layerOrder: string;
}): string {
    const utilities = utilityClasses().map(utility =>
        writeRule(`.${CLASS_PREFIX}-${utility.name}`, utility.declarations, '  ')
    );
    const hierarchy = typeHierarchyRules(TYPOGRAPHY_SCOPE).map(([selector, declarations]) =>
        writeRule(selector, declarations, '  ')
    );
    const banner = options.banner ? `/* ${options.banner} */\n` : '';
    return `${banner}${options.layerOrder}\n\n@layer ${options.layers.hierarchy} {\n${hierarchy.join('\n')}\n}\n\n@layer ${options.layers.utilities} {\n${utilities.join('\n')}\n}\n`;
}

/**
 * Writes the Sass mixins `utility-classes()` and `type-hierarchy()`, 
 * which print the same rules as the CSS file. Each states the layer order first.
 */
export function emitClassesScss(banner: string, layers: ClassLayers, layerOrder: string): string {
    const utilities = utilityClasses()
        .map(utility => writeRule(`.${CLASS_PREFIX}-${utility.name}`, utility.declarations, '    '))
        .join('\n');
    const hierarchy = typeHierarchyRules('&')
        .map(([selector, declarations]) => writeRule(selector, declarations, '      '))
        .join('\n');
    return [
        `// ${banner}`,
        '',
        `/// Prints the utility classes, such as \`.${CLASS_PREFIX}-bg-primary\`, for apps without Tailwind.`,
        `/// They sit in the \`${layers.utilities}\` layer, above the components and below the app's own styles.`,
        '@mixin utility-classes {',
        `  ${layerOrder}`,
        `  @layer ${layers.utilities} {`,
        utilities,
        '  }',
        '}',
        '',
        `/// Prints the type hierarchy: native headings and paragraphs inside \`$scope\` take the type scale.`,
        `/// It sits in the \`${layers.hierarchy}\` layer, under the components, so their own text keeps its style.`,
        `/// @param {String} $scope [${TYPOGRAPHY_SCOPE}] The selector whose descendants are styled.`,
        `@mixin type-hierarchy($scope: '${TYPOGRAPHY_SCOPE}') {`,
        `  ${layerOrder}`,
        `  @layer ${layers.hierarchy} {`,
        '    #{$scope} {',
        hierarchy,
        '    }',
        '  }',
        '}',
        ''
    ].join('\n');
}
