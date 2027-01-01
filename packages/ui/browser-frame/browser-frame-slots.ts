import {
    afterNextRender,
    computed,
    DestroyRef,
    Directive,
    effect,
    ElementRef,
    inject,
    signal
} from '@angular/core';
import { MotionService } from '@durusu/base/motion';

/** Whether an element is a video that shows no controls of its own. */
function isRecording(element: HTMLElement): boolean {
    return element.tagName.toLowerCase() === 'video' && !element.hasAttribute('controls');
}

/**
 * Picture, video or embedded page that fills a browser frame's screen, cropped from the top.
 * A video without `controls` of its own is a recording, which the frame plays without sound,
 * on a loop, while it is in view.
 */
@Directive({
    selector: '[browserFrameMedia]',
    exportAs: 'browserFrameMedia',
    host: {
        class: 'duc-browser-frame__media',
        '(loadstart)': '_onLoadStart()'
    }
})
export class BrowserFrameMedia {
    private readonly _host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    private readonly _motion = inject(MotionService);
    private readonly _destroyRef = inject(DestroyRef);

    private readonly _recording = signal(isRecording(this._host));
    /** What the user last asked for, which outlasts the page's motion preference. */
    private readonly _playRequested = signal<boolean | null>(null);
    /** Whether the browser refused to play it, as for a page that may not play unasked. */
    private readonly _refused = signal(false);
    /** Whether the recording is in view. `null` until the browser has drawn it. */
    private readonly _inView = signal<boolean | null>(null);

    /** Whether the frame plays the media: it is a video that shows no controls of its own. */
    readonly recording = this._recording.asReadonly();

    /** Whether a recording is stopped. One starts stopped where motion is reduced or off. */
    readonly paused = computed(
        () => this._refused() || !(this._playRequested() ?? this._motion.animate())
    );

    /** Whether the recording should be playing now. */
    private readonly _playing = computed(
        () => this._recording() && this._inView() === true && !this.paused()
    );

    constructor() {
        if (this._host.tagName.toLowerCase() !== 'video') return;
        const video = this._host as HTMLVideoElement;

        afterNextRender(() => {
            this._followControls(video);
            this._followView(video);
        });

        effect(() => {
            if (!this._recording()) return;
            // Without sound, or the browser refuses to play it unasked.
            video.muted = true;
            video.loop = true;
            video.playsInline = true;
            if (this._playing()) this._start(video);
            else if (this._inView() !== null) video.pause();
        });
    }

    /** Plays a recording, while it is in view. */
    play(): void {
        this._refused.set(false);
        this._playRequested.set(true);
    }

    /** Stops a recording where it is. */
    pause(): void {
        this._playRequested.set(false);
    }

    /** Goes on playing a recording that is given a new source, which stops a video. */
    protected _onLoadStart(): void {
        if (!this._recording()) return;
        this._refused.set(false);
        if (this._playing()) this._start(this._host as HTMLVideoElement);
    }

    /** Plays the video, and shows it stopped where the browser refuses. */
    private _start(video: HTMLVideoElement): void {
        // A browser with no promise here never refuses.
        void Promise.resolve(video.play()).catch((error: unknown) => {
            // Stopped again, or given another source, before it began.
            if ((error as Partial<DOMException> | null)?.name === 'AbortError') return;
            this._refused.set(true);
        });
    }

    /** Follows the video's `controls`, which a binding sets after the directive is made. */
    private _followControls(video: HTMLVideoElement): void {
        const read = () => this._recording.set(isRecording(video));
        read();
        if (typeof MutationObserver !== 'function') return;
        const observer = new MutationObserver(read);
        observer.observe(video, { attributeFilter: ['controls'] });
        this._destroyRef.onDestroy(() => observer.disconnect());
    }

    /** Follows whether the video is in view. */
    private _followView(video: HTMLVideoElement): void {
        if (typeof IntersectionObserver !== 'function') {
            this._inView.set(true);
            return;
        }
        const watcher = new IntersectionObserver(entries => {
            const entry = entries[entries.length - 1];
            if (entry) this._inView.set(entry.isIntersecting);
        });
        watcher.observe(video);
        this._destroyRef.onDestroy(() => watcher.disconnect());
    }
}

/** Real controls at the end of a browser frame's toolbar, such as a link that opens the page. */
@Directive({
    selector: '[browserFrameActions]',
    host: { class: 'duc-browser-frame__actions' }
})
export class BrowserFrameActions {}
