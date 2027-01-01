import {
    ChangeDetectionStrategy,
    Component,
    computed,
    effect,
    input,
    isDevMode,
    ViewEncapsulation
} from '@angular/core';
import { devWarning, oneOfAttribute, optionalStringAttribute } from '@durusu/base/utils';
import { classMap } from '@durusu/ui/common';
import { injectQrCodeConfig, injectQrCodeLabels } from './qr-code-config';
import { valueTooLongWarning } from './qr-code-errors';
import { encodeQrCode, qrCodePath, QrErrorCorrection, QrMatrix } from './qr-encoder';

/** Light modules round a code in a file of its own, which scanners need to find it. */
const QUIET_ZONE = 4;

/** The levels, for the `errorCorrection` input. */
const ERROR_CORRECTIONS: Readonly<Record<QrErrorCorrection, true>> = {
    low: true,
    medium: true,
    quartile: true,
    high: true
};

/**
 * QR code of a link or any other text, drawn as one crisp SVG. It is dark on light in every
 * colour scheme, since many scanners can't read a light code on a dark ground.
 */
@Component({
    selector: 'durusu-qr-code',
    exportAs: 'durusuQrCode',
    templateUrl: './qr-code.html',
    styleUrl: './qr-code.scss',
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        role: 'img',
        '[class]': '_hostClasses()',
        '[attr.aria-label]': 'ariaLabelledby() ? null : (ariaLabel() ?? _labels.qrCode)',
        '[attr.aria-labelledby]': 'ariaLabelledby()'
    }
})
export class QrCode {
    private readonly _config = injectQrCodeConfig();
    protected readonly _labels = injectQrCodeLabels();

    /** Text that the code holds, such as a link. */
    readonly value = input.required<string>();

    /**
     * How much of the code can be damaged or covered and still be read: about 7%, 15%,
     * 25% or 30% of it. A higher level makes a denser code. Defaults to the config's value.
     */
    readonly errorCorrection = input<
        QrErrorCorrection | undefined,
        QrErrorCorrection | null | undefined
    >(undefined, {
        transform: value => oneOfAttribute(ERROR_CORRECTIONS, value, 'errorCorrection')
    });

    /** Accessible name of the code. Defaults to the labels' `qrCode`. */
    readonly ariaLabel = input<string | undefined, string | null | undefined>(undefined, {
        alias: 'aria-label',
        transform: optionalStringAttribute
    });

    /** Id of the element that names the code. */
    readonly ariaLabelledby = input<string | undefined, string | null | undefined>(undefined, {
        alias: 'aria-labelledby',
        transform: optionalStringAttribute
    });

    private readonly _errorCorrection = computed(
        () => this.errorCorrection() ?? this._config.errorCorrection
    );

    /** The code's modules, or `null` when there is no value or it is too long. */
    readonly matrix = computed<QrMatrix | null>(() => {
        const value = this.value();
        return value ? encodeQrCode(value, this._errorCorrection()) : null;
    });

    protected readonly _viewBox = computed(() => {
        const size = this.matrix()?.size ?? 0;
        return `0 0 ${size} ${size}`;
    });

    protected readonly _path = computed(() => {
        const matrix = this.matrix();
        return matrix ? qrCodePath(matrix) : '';
    });

    protected readonly _hostClasses = computed(() =>
        classMap({ block: 'duc-qr-code', modifiers: [!this.matrix() && 'empty'] })
    );

    constructor() {
        if (isDevMode()) {
            effect(() => {
                const value = this.value();
                if (value && !this.matrix()) {
                    devWarning(valueTooLongWarning(value.length, this._errorCorrection()));
                }
            });
        }
    }

    /**
     * Gets the code as an SVG document, black on white with its quiet zone, to save or print.
     * Empty when there is no code.
     */
    toSvg(): string {
        const matrix = this.matrix();
        if (!matrix) return '';
        const size = matrix.size + QUIET_ZONE * 2;
        return (
            `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" ` +
            `shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${size}v${size}H0z"/>` +
            `<path d="${qrCodePath(matrix, QUIET_ZONE)}"/></svg>`
        );
    }
}
