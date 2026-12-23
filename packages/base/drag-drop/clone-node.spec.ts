import { cloneForDrag } from './clone-node';

describe('cloneForDrag', () => {
    afterEach(() => document.body.replaceChildren());

    // Two elements sharing an id breaks `for` and `aria-labelledby`.
    it('strips the id from the clone and its descendants', () => {
        const source = document.createElement('div');
        source.id = 'row';
        source.innerHTML = '<span id="label">Label</span><span>plain</span>';

        const clone = cloneForDrag(source);

        expect(clone.getAttribute('id')).toBeNull();
        expect(clone.querySelectorAll('[id]')).toHaveLength(0);
        expect(clone.textContent).toBe('Labelplain');
    });

    // The value of a control lives outside the markup, so a plain clone is blank.
    it('carries the live value of form controls', () => {
        const source = document.createElement('div');
        source.innerHTML =
            '<input><textarea></textarea><select><option value="a">A</option><option value="b">B</option></select>';
        const input = source.querySelector('input') as HTMLInputElement;
        const textarea = source.querySelector('textarea') as HTMLTextAreaElement;
        const select = source.querySelector('select') as HTMLSelectElement;
        input.value = 'typed';
        textarea.value = 'written';
        select.value = 'b';

        const clone = cloneForDrag(source);

        expect((clone.querySelector('input') as HTMLInputElement).value).toBe('typed');
        expect((clone.querySelector('textarea') as HTMLTextAreaElement).value).toBe('written');
        expect((clone.querySelector('select') as HTMLSelectElement).value).toBe('b');
    });

    // A clone in the same radio group would take the original's checked state.
    it('renames cloned radio groups', () => {
        const source = document.body.appendChild(document.createElement('div'));
        source.innerHTML = '<input type="radio" name="choice" checked>';
        const original = source.querySelector('input') as HTMLInputElement;

        const clone = cloneForDrag(source);
        document.body.appendChild(clone);
        const copied = clone.querySelector('input') as HTMLInputElement;

        expect(copied.name).not.toBe('choice');
        expect(copied.checked).toBe(true);
        expect(original.checked).toBe(true);
    });

    it('clones a bare control, not only descendants', () => {
        const input = document.createElement('input');
        input.value = 'typed';

        expect((cloneForDrag(input) as HTMLInputElement).value).toBe('typed');
    });

    it('leaves a file input alone rather than throwing', () => {
        const source = document.createElement('div');
        source.innerHTML = '<input type="file">';

        expect(() => cloneForDrag(source)).not.toThrow();
    });

    // Some environments report even asking for a context as an error, so an
    // empty canvas must not be asked at all.
    it('does not ask for a context it has no use for', () => {
        const source = document.createElement('div');
        source.innerHTML = '<canvas width="0" height="0"></canvas>';
        // On the prototype: the read belongs to the clone, which does not
        // exist until the copy is made.
        const asked = vi
            .spyOn(HTMLCanvasElement.prototype, 'getContext')
            .mockReturnValue(null as unknown as CanvasRenderingContext2D);

        const clone = cloneForDrag(source);

        expect(asked).not.toHaveBeenCalled();
        expect(clone.querySelector('canvas')).not.toBeNull();
        asked.mockRestore();
    });

    it('copies the drawn content of a canvas that has some', () => {
        const source = document.createElement('div');
        source.innerHTML = '<canvas width="10" height="10"></canvas>';
        const drawn: unknown[] = [];
        // Stubbed on the prototype: the context read belongs to the clone,
        // which does not exist until the copy is made.
        const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
            drawImage: (image: unknown) => drawn.push(image)
        } as unknown as CanvasRenderingContext2D);

        cloneForDrag(source);

        expect(drawn).toHaveLength(1);
        context.mockRestore();
    });

    it('survives a canvas whose context cannot be created', () => {
        const source = document.createElement('div');
        source.innerHTML = '<canvas width="10" height="10"></canvas>';
        const context = vi
            .spyOn(HTMLCanvasElement.prototype, 'getContext')
            .mockImplementation(() => {
                throw new Error('Not implemented');
            });

        expect(() => cloneForDrag(source)).not.toThrow();
        context.mockRestore();
    });
});
