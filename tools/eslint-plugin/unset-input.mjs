// durusu/unset-input-falls-back: an input that is unset gives its default. Angular hands a bound
// null or undefined to the input as it is, as from `users$ | async` before the users arrive, so an
// input with a default, and a type that leaves null out, needs a transform that puts it back.

/** Whether a type, as written, takes null or any value. */
const takesNull = type =>
    !!type &&
    (type.type === 'TSNullKeyword' ||
        type.type === 'TSUnknownKeyword' ||
        type.type === 'TSAnyKeyword' ||
        (type.type === 'TSUnionType' && type.types.some(takesNull)));

/** Whether a default is no value at all. */
const isUnset = value =>
    !value ||
    (value.type === 'Identifier' && value.name === 'undefined') ||
    (value.type === 'Literal' && value.value === null);

/** Whether a class is the library's own, which its docs mark and only its templates bind. */
const isPrivate = (node, { sourceCode }) => {
    const declaration = node.parent.type === 'ExportNamedDeclaration' ? node.parent : node;
    const first = node.decorators?.[0] ?? declaration;
    return [declaration, first].some(each =>
        sourceCode.getCommentsBefore(each).some(comment => comment.value.includes('@docs-private'))
    );
};

export const unsetInputFallsBack = {
    meta: {
        type: 'problem',
        docs: { description: 'An input with a default takes null and undefined as unset.' },
        schema: [],
        messages: {
            unset: '`{{name}}` loses its default when null or undefined is bound. Add `{ transform: valueOr(…) }`, or `textOr(…)` for an id.',
            number: '`numberAttribute` alone gives `{{name}}` NaN for null or text. Use `finiteNumberOr(…)` with the default.'
        }
    },
    create(context) {
        return {
            'PropertyDefinition > CallExpression.value[callee.name="input"]'(node) {
                const [initial, options] = node.arguments;
                const { key } = node.parent;
                const transform = options?.properties?.find(
                    property => property.key?.name === 'transform'
                );
                if (transform?.value.name === 'numberAttribute') {
                    context.report({ node: key, messageId: 'number', data: { name: key.name } });
                }
                if (isUnset(initial) || takesNull(node.typeArguments?.params[0])) return;
                if (transform || isPrivate(node.parent.parent.parent, context)) return;
                context.report({ node: key, messageId: 'unset', data: { name: key.name } });
            }
        };
    }
};
