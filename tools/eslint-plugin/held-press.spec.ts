import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import { afterAll, describe, it } from 'vitest';
import { actOncePerPress } from './held-press.mjs';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester({ languageOptions: { parser: tseslint.parser } });
const errors = [{ messageId: 'held' }];
const method = (body: string, type = 'KeyboardEvent') =>
    `class A { onKeydown(event: ${type}) { ${body} } }`;

tester.run('act-once-per-press', actOncePerPress, {
    valid: [
        method("if (event.key === ' ' && !isHeldPress(event)) this.toggle();"),
        method("if (event.key === ' ' && !event.repeat) this.toggle();"),
        method("if (event.key === 'ArrowDown') this.next();"),
        method("if (event.key === 'Enter') this.findNext();"),
        method("if (event.key === 'Enter' && !isHeldPress(event)) this.toggle(1);"),
        // Not a key handler: the document's events, or text.
        method("if (event.key === ' ') this.release();", 'Event'),
        "class A { words(text: string) { return text === ' '; } }"
    ],
    invalid: [
        {
            name: 'a comparison',
            code: method("if (event.key === 'Enter' || event.key === ' ') this.toggle();"),
            errors
        },
        {
            name: 'a case',
            code: method("switch (event.key) { case ' ': this.toggle(); }"),
            errors
        },
        {
            name: 'a toggle on Enter',
            code: method("if (event.key === 'Enter') { if (this._toggleAt(1)) return; }"),
            errors
        },
        {
            name: 'a key taken from the event',
            code: method("const { key } = event; if (key !== ' ') return; this.toggle();"),
            errors
        }
    ]
});
