import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import { afterAll, describe, it } from 'vitest';
import { docsPrivateOwnLine } from './docs-private.mjs';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester({ languageOptions: { parser: tseslint.parser } });
const errors = [{ messageId: 'ownLine' }];

tester.run('docs-private-own-line', docsPrivateOwnLine, {
    valid: [
        '/** Opens the panel. */\nopen();',
        // Alone in its comment, the tag has the line to itself.
        '/** @docs-private */\nopen();',
        '/**\n * Opens the panel.\n * @docs-private\n */\nopen();',
        '/**\n * Opens the panel.\n * @param index The option.\n * @docs-private\n */\nopen();',
        '/**\n * Opens the panel.\n *\n * @docs-private\n */\nopen();',
        // A mention of the tag, and comments that are not doc comments.
        '/** Leaves out what `@docs-private` marks. */\nopen();',
        '// Not a doc comment. @docs-private\nopen();',
        '/* Not a doc comment. @docs-private */\nopen();',
        "const tag = '/** Text. @docs-private */';"
    ],
    invalid: [
        {
            name: 'after the text',
            code: '/** Opens the panel. @docs-private */\nopen();',
            output: '/**\n * Opens the panel.\n * @docs-private\n */\nopen();',
            errors
        },
        {
            name: 'before the text',
            code: '/** @docs-private Opens the panel. */\nopen();',
            output: '/**\n * Opens the panel.\n * @docs-private\n */\nopen();',
            errors
        },
        {
            name: 'between two sentences',
            code: '/** Opens the panel. @docs-private Then focuses it. */\nopen();',
            output: '/**\n * Opens the panel. Then focuses it.\n * @docs-private\n */\nopen();',
            errors
        },
        {
            name: 'in an indented member',
            code: 'class A {\n    /** Opens it. @docs-private */\n    open() {}\n}',
            output: 'class A {\n    /**\n     * Opens it.\n     * @docs-private\n     */\n    open() {}\n}',
            errors
        },
        {
            name: 'on the last line of a longer comment, with its blank line kept',
            code: '/**\n * Opens the panel.\n *\n * Focuses it too. @docs-private\n */\nopen();',
            output: '/**\n * Opens the panel.\n *\n * Focuses it too.\n * @docs-private\n */\nopen();',
            errors
        },
        {
            name: 'before the text of a longer comment, ahead of other tags',
            code: '/**\n * @docs-private Opens the panel,\n *   indented.\n * @param index The option.\n */\nopen();',
            output: '/**\n * Opens the panel,\n *   indented.\n * @param index The option.\n * @docs-private\n */\nopen();',
            errors
        },
        {
            name: 'on its own line, with another tag after it',
            code: '/**\n * Opens the panel.\n *\n * @docs-private\n * @param index The option.\n */\nopen();',
            output: '/**\n * Opens the panel.\n *\n * @param index The option.\n * @docs-private\n */\nopen();',
            errors
        },
        {
            name: 'on its own line, with text after it',
            code: '/**\n * @docs-private\n * Opens the panel.\n */\nopen();',
            output: '/**\n * Opens the panel.\n * @docs-private\n */\nopen();',
            errors
        },
        {
            name: 'in a file with Windows line endings',
            code: '/** Opens the panel. @docs-private */\r\nopen();',
            output: '/**\r\n * Opens the panel.\r\n * @docs-private\r\n */\r\nopen();',
            errors
        }
    ]
});
