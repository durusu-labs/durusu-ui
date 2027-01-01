import { RuleTester } from 'eslint';
import tseslint from 'typescript-eslint';
import { afterAll, describe, it } from 'vitest';
import { unsetInputFallsBack } from './unset-input.mjs';

RuleTester.afterAll = afterAll;
RuleTester.describe = describe;
RuleTester.it = it;

const tester = new RuleTester({ languageOptions: { parser: tseslint.parser } });
const member = (code: string) => `@Component({ selector: 'a-b' }) export class A { ${code} }`;

tester.run('unset-input-falls-back', unsetInputFallsBack, {
    valid: [
        member('readonly size = input<Size | undefined>();'),
        member('readonly size = input(undefined, { transform: sizeAttribute });'),
        // The class reads null itself.
        member('readonly items = input<readonly T[] | null>([]);'),
        member('readonly items = input([], { transform: valueOr<readonly T[]>([]) });'),
        member('readonly value = model([]);'),
        {
            name: 'a class of the library’s own',
            code: `/** Panel. @docs-private */ @Component({}) export class A { readonly gap = input(true); }`
        }
    ],
    invalid: [
        {
            name: 'a collection',
            code: member('readonly items = input<readonly T[]>([]);'),
            errors: [{ messageId: 'unset' }]
        },
        {
            name: 'a function',
            code: member('readonly compareWith = input<CompareFn>(sameValue);'),
            errors: [{ messageId: 'unset' }]
        },
        {
            name: 'a generated ID, with other options',
            code: member("readonly id = input(ids.nextId('a'), { alias: 'name' });"),
            errors: [{ messageId: 'unset' }]
        },
        {
            name: 'a number that turns to NaN',
            code: member('readonly buffer = input(6, { transform: numberAttribute });'),
            errors: [{ messageId: 'number' }]
        }
    ]
});
