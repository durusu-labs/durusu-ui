import { Directive, input } from '@angular/core';
import { durationAttribute, optionalBooleanAttribute } from '@durusu/base/utils';
import { Size, sizeAttribute } from '@durusu/ui/common';
import { injectScrollAnimationConfig } from './scroll-animation-config';
import {
    DURUSU_SCROLL_ANIMATION_GROUP,
    _ScrollAnimationGroupHost,
    _ScrollAnimationMember
} from './scroll-animation-group-token';
import { _effectAttribute } from './scroll-animation-transforms';
import {
    BooleanInput,
    ScrollAnimationEffect,
    ScrollAnimationEffectAttribute
} from './scroll-animation-types';
import { _batchStyles } from './scroll-watcher';

/** Longest spread of a staggered entrance, in milliseconds. */
const MAX_SPREAD = 600;

/** `Node.DOCUMENT_POSITION_FOLLOWING`, without the global, for the server. */
const FOLLOWING = 4;

/** Directive that staggers the scroll animations inside it, and gives them shared options. */
@Directive({
    selector: '[scrollAnimationGroup]',
    exportAs: 'scrollAnimationGroup',
    providers: [{ provide: DURUSU_SCROLL_ANIMATION_GROUP, useExisting: ScrollAnimationGroup }]
})
export class ScrollAnimationGroup implements _ScrollAnimationGroupHost {
    private readonly _config = injectScrollAnimationConfig();

    /** Effect of the members, unless they set their own. Defaults to the config's. */
    readonly effect = input<ScrollAnimationEffect | undefined, ScrollAnimationEffectAttribute>(
        undefined,
        { transform: _effectAttribute }
    );

    /** Distance of the members, unless they set their own. Defaults to the config's. */
    readonly distance = input<Size | undefined, Size | null | undefined>(undefined, {
        transform: sizeAttribute
    });

    /** Whether the members are revealed once only, unless they set their own. */
    readonly once = input<boolean | undefined, BooleanInput>(undefined, {
        transform: optionalBooleanAttribute
    });

    /** Delay between members that arrive together, in ms or as text. Defaults to the config's. */
    readonly stagger = input<number | undefined, number | string | null | undefined>(undefined, {
        transform: durationAttribute
    });

    /** Members waiting for this turn's batch. */
    private readonly _batch = new Set<_ScrollAnimationMember>();
    private _flushQueued = false;

    /** @docs-private */
    _queue(member: _ScrollAnimationMember): void {
        this._batch.add(member);
        if (this._flushQueued) return;
        this._flushQueued = true;
        // Everything one observer callback reports lands in the same batch.
        queueMicrotask(() => this._flush());
    }

    /** @docs-private */
    _forget(member: _ScrollAnimationMember): void {
        this._batch.delete(member);
    }

    /** Lets the batch arrive in document order, `stagger` apart. */
    private _flush(): void {
        this._flushQueued = false;
        const members = [...this._batch].sort((first, second) =>
            first._host.compareDocumentPosition(second._host) & FOLLOWING ? -1 : 1
        );
        this._batch.clear();
        const stagger = this.stagger() ?? this._config.stagger;
        const step = members.length > 1 ? Math.min(stagger, MAX_SPREAD / (members.length - 1)) : 0;
        _batchStyles(() =>
            members.forEach((member, index) =>
                member._arrive(member._ownDelay() + Math.round(index * step))
            )
        );
    }
}
