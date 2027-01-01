import {
    AnimationCallbackEvent,
    ChangeDetectionStrategy,
    Component,
    computed,
    contentChild,
    ElementRef,
    forwardRef,
    inject,
    input,
    output,
    ViewEncapsulation
} from '@angular/core';
import { optionalBooleanAttribute } from '@durusu/base/utils';
import { IconButton } from '@durusu/ui/button';
import { classMap } from '@durusu/ui/common';
import { injectAlertConfig, injectAlertLabels } from './alert-config';
import { enterAlert, leaveAlert } from './alert-motion';
import { _AlertHost, DURUSU_EMBEDDED_ALERT, AlertIcon } from './alert-slots';
import { AlertAppearance, AlertColor, AlertLive } from './alert-types';

/** Possible glyphs of the default icon. */
type AlertGlyph = 'info' | 'success' | 'warning' | 'danger';

/** Inline message about the state of a task or section. */
@Component({
    selector: 'durusu-alert',
    exportAs: 'durusuAlert',
    templateUrl: './alert.html',
    styleUrl: './alert.scss',
    imports: [IconButton],
    providers: [{ provide: _AlertHost, useExisting: forwardRef(() => Alert) }],
    host: {
        '[class]': '_hostClasses()',
        '[attr.role]': '_role()',
        // Durations come from motion tokens, so reduced motion shortens or skips them.
        '(animate.enter)': '_onEnter()',
        '(animate.leave)': '_onLeave($event)'
    },
    encapsulation: ViewEncapsulation.None,
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class Alert extends _AlertHost {
    private readonly _config = injectAlertConfig();
    private readonly _labels = injectAlertLabels();
    private readonly _embedded = inject(DURUSU_EMBEDDED_ALERT);
    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

    /** Color of the alert. Defaults to the config's value. */
    readonly color = input<AlertColor>();

    /** Appearance of the alert. Defaults to the config's value. */
    readonly appearance = input<AlertAppearance>();

    /** Whether to show the icon. Defaults to the config's value. */
    readonly icon = input<boolean | undefined, boolean | string | null | undefined>(undefined, {
        transform: optionalBooleanAttribute
    });

    /** Whether to show a dismiss button. Defaults to the config's value. */
    readonly dismissible = input<boolean | undefined, boolean | string | null | undefined>(
        undefined,
        { transform: optionalBooleanAttribute }
    );

    /** Accessible label of the dismiss button. Defaults to the config's value. */
    readonly dismissLabel = input<string>();

    /** Politeness of the announcement. `auto` makes `danger` assertive. */
    readonly live = input<AlertLive>();

    /** Emits when the user dismisses the alert. */
    readonly dismissed = output<void>();

    /** Projected custom icon. */
    protected readonly _customIcon = contentChild(AlertIcon);

    /** Color in effect. */
    protected readonly _color = computed(() => this.color() ?? this._config.color);

    protected readonly _showIcon = computed(() => this.icon() ?? this._config.icon);

    protected readonly _dismissible = computed(
        () => this.dismissible() ?? this._config.dismissible
    );

    protected readonly _dismissLabel = computed(() => this.dismissLabel() || this._labels.dismiss);

    /** Default icon for the color. `neutral` uses the info glyph. */
    protected readonly _glyph = computed<AlertGlyph>(() => {
        const color = this._color();
        return color === 'neutral' ? 'info' : color;
    });

    protected readonly _role = computed(() => {
        // The embedding surface announces the alert.
        const live = this.live() ?? (this._embedded ? 'off' : 'auto');
        if (live === 'off') return null;
        if (live === 'polite') return 'status';
        if (live === 'assertive') return 'alert';
        return this._color() === 'danger' ? 'alert' : 'status';
    });

    protected readonly _hostClasses = computed(() => {
        const color = this._color();
        return classMap({
            block: 'duc-alert',
            modifiers: [color, this.appearance() ?? this._config.appearance]
        });
    });

    /** Requests that the alert be removed. */
    dismiss(): void {
        this.dismissed.emit();
    }

    // The embedding surface animates the alert.
    protected _onEnter(): void {
        if (!this._embedded) enterAlert(this._host);
    }

    protected _onLeave(event: AnimationCallbackEvent): void {
        if (this._embedded) {
            event.animationComplete();
        } else {
            leaveAlert(this._host, event.animationComplete);
        }
    }
}
