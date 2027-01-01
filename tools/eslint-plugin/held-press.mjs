// durusu/act-once-per-press: a method that acts on Space asks whether the key is held down.
// A held key repeats its keydown, which would choose and clear, or pick up and drop, in turn.

/** The names that ask it: `isHeldPress()` from @durusu/base/a11y, or the event's own `repeat`. */
const ASKS = new Set(['isHeldPress', 'repeat']);

/** Whether a method is handed a keyboard event. */
const takesKeyboardEvent = method =>
    method.value.params.some(param => {
        const type = param.typeAnnotation?.typeAnnotation;
        return type?.type === 'TSTypeReference' && type.typeName.name === 'KeyboardEvent';
    });

export const actOncePerPress = {
    meta: {
        type: 'problem',
        docs: { description: 'A key handler that acts on Space acts once per press.' },
        schema: [],
        messages: {
            held: 'A held key repeats, and would act again each time: check `isHeldPress()` from @durusu/base/a11y.'
        }
    },
    create(context) {
        /** The methods being read, the innermost last. */
        const methods = [];
        return {
            MethodDefinition(node) {
                methods.push({ node, acts: false, asks: !takesKeyboardEvent(node) });
            },
            ':matches(BinaryExpression[operator=/^[!=]==$/], SwitchCase) > Literal[value=" "]'() {
                const method = methods[methods.length - 1];
                if (method) method.acts = true;
            },
            Identifier(node) {
                const method = methods[methods.length - 1];
                if (method && ASKS.has(node.name)) method.asks = true;
            },
            'MethodDefinition:exit'() {
                const { node, acts, asks } = methods.pop();
                if (acts && !asks) context.report({ node: node.key, messageId: 'held' });
            }
        };
    }
};
