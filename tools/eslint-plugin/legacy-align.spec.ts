import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import { afterAll, describe, it } from 'vitest';
import { noLegacyAlign } from './legacy-align.mjs';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester({ languageOptions: { parser: tseslint.parser } });
const host = (bindings: string, member = "readonly align = input('start');") =>
    `@Component({ selector: 'a-b', host: { ${bindings} } }) class A { ${member} }`;

tester.run('no-legacy-align', noLegacyAlign, {
    valid: [
        host("'[class]': '_hostClasses()', '[attr.align]': 'null'"),
        // Another name, and a member that is no input.
        host("'[class]': '_hostClasses()'", "readonly side = input('start');"),
        host("'[class]': '_hostClasses()'", "readonly align = signal('start');"),
        // Read by its parent and never drawn.
        "@Component({ selector: 'a-b' }) class A { readonly align = input('start'); }"
    ],
    invalid: [
        {
            name: 'a component that draws its host',
            code: host("'[class]': '_hostClasses()'"),
            errors: [{ messageId: 'align' }]
        },
        {
            name: 'a typed input',
            code: host(
                "'[class]': '_hostClasses()'",
                'readonly align = input<Align | undefined>(undefined);'
            ),
            errors: [{ messageId: 'align' }]
        }
    ]
});
