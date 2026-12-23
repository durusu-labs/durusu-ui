import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { UniqueSelection, UniqueSelectionDispatcher } from './unique-selection-dispatcher';

describe('UniqueSelectionDispatcher', () => {
    let dispatcher: UniqueSelectionDispatcher;
    let reported: unknown[];

    beforeEach(() => {
        reported = [];
        TestBed.configureTestingModule({
            providers: [
                {
                    provide: ErrorHandler,
                    useValue: { handleError: (error: unknown) => reported.push(error) }
                }
            ]
        });
        dispatcher = TestBed.inject(UniqueSelectionDispatcher);
    });

    it('is shared app-wide', () => {
        expect(TestBed.inject(UniqueSelectionDispatcher)).toBe(dispatcher);
    });

    it('broadcasts the id and name to every listener', () => {
        const heard: UniqueSelection[][] = [[], []];
        dispatcher.listen(selection => heard[0]?.push(selection));
        dispatcher.listen(selection => heard[1]?.push(selection));

        dispatcher.notify('radio-1', 'size');

        expect(heard).toEqual([
            [{ id: 'radio-1', name: 'size' }],
            [{ id: 'radio-1', name: 'size' }]
        ]);
    });

    // An empty name is one a consumer can write, so it is not the same as no name.
    it('keeps a null name distinct from an empty one', () => {
        const heard: UniqueSelection[] = [];
        dispatcher.listen(selection => heard.push(selection));

        dispatcher.notify('a', null);
        dispatcher.notify('b', '');

        expect(heard.map(selection => selection.name)).toEqual([null, '']);
    });

    it('stops a listener through its removal function', () => {
        const heard: string[] = [];
        const stop = dispatcher.listen(selection => heard.push(selection.id));

        stop();
        dispatcher.notify('a', 'group');

        expect(heard).toEqual([]);
    });

    // The dispatcher is shared by the whole application, 
    // so one faulty control must not stop the rest hearing.
    it('keeps broadcasting after a listener throws, and reports the error', () => {
        const heard: string[] = [];
        const failure = new Error('faulty radio');
        dispatcher.listen(() => {
            throw failure;
        });
        dispatcher.listen(selection => heard.push(selection.id));

        expect(() => dispatcher.notify('a', 'group')).not.toThrow();

        expect(heard).toEqual(['a']);
        expect(reported).toEqual([failure]);
    });

    it('treats each registration separately, even for one function', () => {
        const heard: string[] = [];
        const listener = (selection: UniqueSelection) => heard.push(selection.id);
        const stopFirst = dispatcher.listen(listener);
        dispatcher.listen(listener);

        dispatcher.notify('a', 'group');
        stopFirst();
        dispatcher.notify('b', 'group');

        expect(heard).toEqual(['a', 'a', 'b']);
    });

    // A radio button may deselect itself, and stop listening, 
    // while a selection is being sent.
    // The rest of the group must still hear it, and a listener already removed must not.
    it('survives a listener that unregisters another mid-broadcast', () => {
        const heard: string[] = [];
        let stopSecond: () => void = () => undefined;
        dispatcher.listen(() => stopSecond());
        stopSecond = dispatcher.listen(selection => heard.push(`second ${selection.id}`));
        dispatcher.listen(selection => heard.push(`third ${selection.id}`));

        expect(() => dispatcher.notify('a', 'group')).not.toThrow();

        expect(heard).toEqual(['third a']);
    });

    it('drops every listener when its injector is destroyed', () => {
        const heard: string[] = [];
        dispatcher.listen(selection => heard.push(selection.id));

        TestBed.resetTestingModule();
        dispatcher.notify('a', 'group');

        expect(heard).toEqual([]);
    });
});
