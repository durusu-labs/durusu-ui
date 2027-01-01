// durusu/act-once-per-press: a method that acts on Space, or toggles something on Enter, asks
// whether the key is held down.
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
        docs: { description: 'A key handler that acts on Space or Enter acts once per press.' },
        schema: [],
        messages: {
            held: 'A held key repeats, and would act again each time: check `isHeldPress()` from @durusu/base/a11y.'
        }
    },
    create(context) {
        /** The methods being read, the innermost last. */
        const methods = [];
        const current = () => methods[methods.length - 1] ?? {};
        return {
            MethodDefinition(node) {
                methods.push({ node, asks: !takesKeyboardEvent(node) });
            },
            ':matches(BinaryExpression[operator=/^[!=]==$/], SwitchCase) > Literal[value=" "]'() {
                current().space = true;
            },
            // Enter may well repeat, as to find the next match, but never to turn a thing on and off.
            ':matches(BinaryExpression[operator=/^[!=]==$/], SwitchCase) > Literal[value="Enter"]'() {
                current().enter = true;
            },
            'CallExpression > MemberExpression.callee > Identifier.property[name=/^_?toggle/]'() {
                current().toggles = true;
            },
            Identifier(node) {
                if (ASKS.has(node.name)) current().asks = true;
            },
            'MethodDefinition:exit'() {
                const { node, space, enter, toggles, asks } = methods.pop();
                if (!asks && (space || (enter && toggles))) {
                    context.report({ node: node.key, messageId: 'held' });
                }
            }
        };
    }
};
