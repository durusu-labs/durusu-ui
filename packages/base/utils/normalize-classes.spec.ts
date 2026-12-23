import { normalizeClasses } from './normalize-classes';

describe('normalizeClasses', () => {
    describe('empty input', () => {
        it('returns an empty list for undefined', () => {
            expect(normalizeClasses(undefined)).toEqual([]);
        });

        it('returns an empty list for null', () => {
            expect(normalizeClasses(null)).toEqual([]);
        });

        it('returns an empty list for an empty string', () => {
            expect(normalizeClasses('')).toEqual([]);
        });

        it('returns an empty list for an empty array', () => {
            expect(normalizeClasses([])).toEqual([]);
        });

        it('returns an empty list for a whitespace-only string', () => {
            expect(normalizeClasses('   ')).toEqual([]);
        });

        it('returns an empty list for an array of empty entries', () => {
            expect(normalizeClasses(['', '  ', '\t'])).toEqual([]);
        });
    });

    describe('string input', () => {
        it('wraps a single class', () => {
            expect(normalizeClasses('duc-dialog__panel')).toEqual(['duc-dialog__panel']);
        });

        it('splits a space-separated list', () => {
            expect(normalizeClasses('duc-dialog__panel duc-elevated')).toEqual([
                'duc-dialog__panel',
                'duc-elevated'
            ]);
        });

        it('trims leading and trailing whitespace', () => {
            expect(normalizeClasses('  duc-panel  ')).toEqual(['duc-panel']);
        });

        it('collapses runs of whitespace', () => {
            expect(normalizeClasses('a    b')).toEqual(['a', 'b']);
        });

        it('splits on tabs and newlines', () => {
            expect(normalizeClasses('a\tb\nc')).toEqual(['a', 'b', 'c']);
        });
    });

    describe('array input', () => {
        it('keeps a list of single tokens as-is', () => {
            expect(normalizeClasses(['a', 'b'])).toEqual(['a', 'b']);
        });

        it('splits entries that contain whitespace', () => {
            expect(normalizeClasses(['a b', 'c'])).toEqual(['a', 'b', 'c']);
        });

        it('drops empty and whitespace-only entries', () => {
            expect(normalizeClasses(['a', '', '  ', 'b'])).toEqual(['a', 'b']);
        });

        it('accepts a readonly array', () => {
            const classes: readonly string[] = ['a', 'b'];

            expect(normalizeClasses(classes)).toEqual(['a', 'b']);
        });

        it('does not mutate the input', () => {
            const classes = ['a b', 'c'];

            normalizeClasses(classes);

            expect(classes).toEqual(['a b', 'c']);
        });

        it('returns a fresh array', () => {
            const classes = ['a', 'b'];

            expect(normalizeClasses(classes)).not.toBe(classes);
        });
    });

    describe('token output', () => {
        // Every name must be safe to pass to `classList.add`, which throws an
        // `InvalidCharacterError` on an empty name or one that contains whitespace.
        it('produces tokens accepted by classList.add', () => {
            const element = document.createElement('div');
            const tokens = normalizeClasses(['  duc-panel  duc-elevated ', '', 'duc-open']);

            expect(() => element.classList.add(...tokens)).not.toThrow();
            expect(element.className).toBe('duc-panel duc-elevated duc-open');
        });

        it('preserves duplicates rather than deduplicating', () => {
            expect(normalizeClasses('a a')).toEqual(['a', 'a']);
        });

        it('preserves order across entries', () => {
            expect(normalizeClasses(['b a', 'c'])).toEqual(['b', 'a', 'c']);
        });
    });
});
