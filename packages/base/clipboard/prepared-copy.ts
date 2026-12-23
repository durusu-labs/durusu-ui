/** The document, with `execCommand` declared again without its `@deprecated` tag. */
interface LegacyCommandDocument extends Document {
    execCommand(commandId: string): boolean;
}

/** Text staged in a hidden textarea, ready to copy. */
export class PreparedCopy {
    /** Textarea that holds the text, until it is destroyed. */
    private _textarea: HTMLTextAreaElement | undefined;

    /** Stages text in a new textarea. */
    constructor(
        text: string,
        private readonly _document: Document
    ) {
        const textarea = (this._textarea = this._document.createElement('textarea'));
        const styles = textarea.style;
        // We place it off screen to the side but at `top: 0`.
        styles.position = 'fixed';
        styles.top = styles.opacity = '0';
        styles.left = '-999em';
        textarea.setAttribute('aria-hidden', 'true');
        textarea.value = text;
        // A read only textarea keeps iOS Safari from moving the viewport.
        textarea.readOnly = true;
        // In fullscreen, the browser copies only from content inside the fullscreen element.
        (this._document.fullscreenElement || this._document.body).appendChild(textarea);
    }

    /** Copies the staged text, and gives focus back to the element that had it. */
    copy(): boolean {
        const textarea = this._textarea;
        let successful = false;
        try {
            if (textarea) {
                const document = this._document as LegacyCommandDocument;
                const previousFocus = document.activeElement as HTMLOrSVGElement | null;
                textarea.select();
                textarea.setSelectionRange(0, textarea.value.length);
                successful = document.execCommand('copy');
                previousFocus?.focus();
            }
        } catch {
            // A browser that doesn't support the command throws, and `false` already says so.
        }
        return successful;
    }

    /** Removes the textarea. Calling it again does nothing. */
    destroy(): void {
        this._textarea?.remove();
        this._textarea = undefined;
    }
}
