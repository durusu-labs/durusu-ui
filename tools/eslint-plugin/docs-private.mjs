// durusu/docs-private-own-line: `@docs-private` sits on a line of its own, the last of its comment.
// In front of a sentence it takes the sentence as the tag's own text, away from the description.

const TAG = '@docs-private';

/** The tag itself, not a mention of it in backticks. */
const tagPattern = /(?<![\w`])@docs-private(?![\w`-])/;
const tagsPattern = new RegExp(tagPattern, 'g');

/** The text lines of a doc comment, without its stars and the blank lines around them. */
function textLines(comment) {
    const lines = comment.value
        .slice(1)
        .split(/\r?\n/)
        .map((line, index) => (index ? line.replace(/^\s*\*? ?/, '') : line.trimStart()).trimEnd());
    return trimBlank(lines);
}

const trimBlank = lines =>
    lines.slice(
        lines.findIndex(line => line),
        lines.findLastIndex(line => line) + 1
    );

/** The lines with the tag moved to the end. A line that held nothing else goes. */
function withTagLast(lines) {
    const text = lines.flatMap(line => {
        if (!tagPattern.test(line)) return [line];
        const rest = line
            .split(tagsPattern)
            .map(part => part.trim())
            .filter(Boolean)
            .join(' ');
        return rest ? [rest] : [];
    });
    return [...trimBlank(text), TAG];
}

export const docsPrivateOwnLine = {
    meta: {
        type: 'layout',
        docs: {
            description: '`@docs-private` has a line of its own, the last of its doc comment.'
        },
        fixable: 'code',
        schema: [],
        messages: {
            ownLine: '@docs-private takes a line of its own, the last of the comment.'
        }
    },
    create(context) {
        const { sourceCode } = context;
        return {
            Program() {
                for (const comment of sourceCode.getAllComments()) {
                    if (comment.type !== 'Block' || !comment.value.startsWith('*')) continue;
                    const lines = textLines(comment);
                    const first = lines.findIndex(line => tagPattern.test(line));
                    if (first < 0 || (first === lines.length - 1 && lines[first] === TAG)) continue;
                    context.report({
                        loc: comment.loc,
                        messageId: 'ownLine',
                        fix(fixer) {
                            const indent = /^\s*/.exec(
                                sourceCode.lines[comment.loc.start.line - 1]
                            )[0];
                            const newline = sourceCode.text.includes('\r\n') ? '\r\n' : '\n';
                            const body = withTagLast(lines).map(line =>
                                `${indent} * ${line}`.trimEnd()
                            );
                            return fixer.replaceText(
                                comment,
                                ['/**', ...body, `${indent} */`].join(newline)
                            );
                        }
                    });
                }
            }
        };
    }
};
