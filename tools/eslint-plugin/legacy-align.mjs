// durusu/no-legacy-align: a host that takes an `align` input drops the attribute of that name.
// Browsers still read `align` on any element as its `text-align`, so `align="center"` written in a
// template would also centre the text inside.

/** Whether a property has a name, however it is written. */
const named = (property, name) =>
    property.type === 'Property' && (property.key.value ?? property.key.name) === name;

export const noLegacyAlign = {
    meta: {
        type: 'problem',
        docs: { description: 'A host with an `align` input keeps the HTML attribute off it.' },
        schema: [],
        messages: {
            align: "Browsers read an `align` attribute as `text-align`: add `'[attr.align]': 'null'` to the host."
        }
    },
    create(context) {
        return {
            'PropertyDefinition[key.name="align"]'(node) {
                if (node.value?.type !== 'CallExpression' || node.value.callee.name !== 'input') {
                    return;
                }
                const metadata = (node.parent.parent.decorators ?? [])
                    .flatMap(decorator => decorator.expression.arguments ?? [])
                    .flatMap(argument => argument.properties ?? []);
                // A class on the host marks one that is drawn, and not only read by its parent.
                const host = metadata.find(property => named(property, 'host'))?.value.properties;
                if (!host?.some(each => named(each, '[class]'))) return;
                if (host.some(each => named(each, '[attr.align]'))) return;
                context.report({ node: node.key, messageId: 'align' });
            }
        };
    }
};
