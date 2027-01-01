import { TestBed } from '@angular/core/testing';
import { PLATFORM_FLAGS } from '@durusu/base/platform';
import { InteractivityChecker } from './interactivity-checker';

let container: HTMLElement;

function checker(flags: Record<string, boolean> = {}): InteractivityChecker {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
        providers: [
            {
                provide: PLATFORM_FLAGS,
                useValue: { isBrowser: true, ...flags }
            }
        ]
    });
    return TestBed.inject(InteractivityChecker);
}

/** Builds markup and returns its first element, appended to the container. */
function build<T extends HTMLElement = HTMLElement>(html: string): T {
    const holder = document.createElement('div');
    holder.innerHTML = html;
    const element = holder.firstElementChild as T;
    container.appendChild(element);
    return element;
}

/**
 * Gives an element a box.
 *
 * This environment lays nothing out,
 * so every element would have no boxes and count as invisible.
 */
function lay<T extends HTMLElement>(element: T): T {
    Object.defineProperty(element, 'offsetWidth', { configurable: true, value: 10 });
    Object.defineProperty(element, 'offsetHeight', { configurable: true, value: 10 });
    element.getClientRects = () => [{ width: 10, height: 10 }] as unknown as DOMRectList;
    return element;
}

describe('InteractivityChecker', () => {
    beforeEach(() => {
        container = document.body.appendChild(document.createElement('div'));
    });

    afterEach(() => {
        document.body.replaceChildren();
    });

    describe('isDisabled', () => {
        it('reads the disabled attribute, including on a custom element', () => {
            for (const name of ['input', 'textarea', 'select', 'button', 'durusu-checkbox']) {
                expect(checker().isDisabled(build(`<${name} disabled></${name}>`)), name).toBe(
                    true
                );
            }
        });

        it('reports an enabled control as enabled', () => {
            for (const name of ['input', 'textarea', 'select', 'button', 'durusu-checkbox']) {
                expect(checker().isDisabled(build(`<${name}></${name}>`)), name).toBe(false);
            }
        });

        // The attribute alone would miss this: the fieldset disables the control.
        it('catches a control disabled by an enclosing fieldset', () => {
            const fieldset = build('<fieldset disabled><input></fieldset>');
            const input = fieldset.querySelector('input') as HTMLElement;

            expect(checker().isDisabled(input)).toBe(true);
        });

        it('exempts the first legend of a disabled fieldset', () => {
            const fieldset = build(
                '<fieldset disabled><legend><button></button></legend></fieldset>'
            );
            const button = fieldset.querySelector('button') as HTMLElement;

            expect(checker().isDisabled(button)).toBe(false);
        });
    });

    describe('isVisible', () => {
        it('reports a laid-out element as visible', () => {
            expect(checker().isVisible(lay(build('<input>')))).toBe(true);
        });

        // An element with `display: none` renders no boxes at all.
        it('reports an element with no geometry as hidden', () => {
            expect(checker().isVisible(build('<input style="display: none;">'))).toBe(false);
        });

        it('reports visibility: hidden as hidden, including by inheritance', () => {
            const own = lay(build('<input style="visibility: hidden;">'));
            const parent = build('<div style="visibility: hidden;"><input></div>');
            const inherited = lay(parent.querySelector('input') as HTMLElement);

            expect(checker().isVisible(own)).toBe(false);
            expect(checker().isVisible(inherited)).toBe(false);
        });

        it('respects a closer visibility: visible ancestor', () => {
            const outer = build(
                '<div style="visibility: hidden;"><div style="visibility: visible;"><input></div></div>'
            );
            const input = lay(outer.querySelector('input') as HTMLElement);

            expect(checker().isVisible(input)).toBe(true);
        });

        it('reports nothing as visible on the server', () => {
            expect(checker({ isBrowser: false }).isVisible(lay(build('<input>')))).toBe(false);
        });
    });

    describe('isFocusable', () => {
        const focusable: [string, string][] = [
            ['native form controls', '<input>'],
            ['a textarea', '<textarea></textarea>'],
            ['a select', '<select></select>'],
            ['a button', '<button></button>'],
            ['an anchor with href', '<a href="#"></a>'],
            ['contenteditable', '<div contenteditable=""></div>'],
            ['contenteditable="true"', '<div contenteditable="true"></div>'],
            ['a zero tabindex', '<div tabindex="0"></div>'],
            ['a negative tabindex', '<div tabindex="-1"></div>']
        ];

        for (const [name, html] of focusable) {
            it(`accepts ${name}`, () => {
                expect(checker().isFocusable(lay(build(html)))).toBe(true);
            });
        }

        const rejected: [string, string][] = [
            ['an anchor without href', '<a></a>'],
            ['a hidden input', '<input type="hidden">'],
            ['an empty tabindex', '<div tabindex=""></div>'],
            ['a non-numeric tabindex', '<div tabindex="abba"></div>'],
            ['an inert div', '<div></div>'],
            ['an inert span', '<span></span>'],
            // The attribute is there, but this value turns editing off.
            ['contenteditable="false"', '<div contenteditable="false"></div>']
        ];

        for (const [name, html] of rejected) {
            it(`rejects ${name}`, () => {
                expect(checker().isFocusable(lay(build(html)))).toBe(false);
            });
        }

        it('rejects a disabled control', () => {
            for (const name of ['input', 'textarea', 'select', 'button']) {
                expect(
                    checker().isFocusable(lay(build(`<${name} disabled></${name}>`))),
                    name
                ).toBe(false);
            }
        });

        it('rejects an invisible element, unless visibility is ignored', () => {
            const input = build('<input style="display: none;">');

            expect(checker().isFocusable(input)).toBe(false);
            expect(checker().isFocusable(input, { ignoreVisibility: true })).toBe(true);
        });

        // The focus trap considers these kinds of element too.
        // One rejected here would be skipped by the trap,
        // and content inside a trap could not be reached.
        describe('shapes the trap also considers', () => {
            it('accepts the first summary of a details', () => {
                const details = build(
                    '<details><summary>a</summary><summary>b</summary></details>'
                );
                const [first, second] = Array.from(
                    details.querySelectorAll('summary')
                ) as HTMLElement[];

                expect(checker().isFocusable(lay(first as HTMLElement))).toBe(true);
                expect(checker().isFocusable(lay(second as HTMLElement))).toBe(false);
            });

            it('accepts media with controls and rejects it without', () => {
                expect(checker().isFocusable(lay(build('<video controls></video>')))).toBe(true);
                expect(checker().isFocusable(lay(build('<audio controls></audio>')))).toBe(true);
                expect(checker().isFocusable(lay(build('<video></video>')))).toBe(false);
            });

            it('accepts an area with an href, an iframe and an object', () => {
                expect(checker().isFocusable(lay(build('<area href="#">')))).toBe(true);
                expect(checker().isFocusable(lay(build('<iframe></iframe>')))).toBe(true);
                expect(checker().isFocusable(lay(build('<object></object>')))).toBe(true);
            });
        });
    });

    describe('isTabbable', () => {
        it('reports nothing as tabbable on the server', () => {
            expect(checker({ isBrowser: false }).isTabbable(lay(build('<button></button>')))).toBe(
                false
            );
        });

        it('accepts form controls and anchors with no tabindex', () => {
            for (const html of [
                '<input>',
                '<textarea></textarea>',
                '<select></select>',
                '<button></button>',
                '<a href="#"></a>'
            ]) {
                expect(checker().isTabbable(lay(build(html))), html).toBe(true);
            }
        });

        it('rejects anything with tabindex="-1"', () => {
            for (const name of ['input', 'textarea', 'select', 'button', 'div']) {
                expect(
                    checker().isTabbable(lay(build(`<${name} tabindex="-1"></${name}>`))),
                    name
                ).toBe(false);
            }
        });

        it('accepts a div or span with tabindex="0"', () => {
            expect(checker().isTabbable(lay(build('<div tabindex="0"></div>')))).toBe(true);
            expect(checker().isTabbable(lay(build('<span tabindex="0"></span>')))).toBe(true);
        });

        // `contenteditable="false"` turns editing off, so the element goes by its `tabIndex`, as
        // any other div does.
        it('does not treat contenteditable="false" as an editing host', () => {
            expect(checker().isTabbable(lay(build('<div contenteditable="false"></div>')))).toBe(
                false
            );
        });

        it('follows the tabindex of a contenteditable element', () => {
            const editable = lay(build('<div contenteditable="true"></div>'));

            expect(checker().isTabbable(editable)).toBe(true);

            editable.tabIndex = -1;
            expect(checker().isTabbable(editable)).toBe(false);
        });

        // Their content may be tabbable, but it cannot be inspected reliably.
        it('never accepts an iframe or an object', () => {
            expect(checker().isTabbable(lay(build('<iframe></iframe>')))).toBe(false);
            expect(checker().isTabbable(lay(build('<object></object>')))).toBe(false);
        });

        describe('media', () => {
            it('accepts audio only with controls, whatever the tabindex says', () => {
                const withControls = lay(build('<audio controls></audio>'));
                const without = lay(build('<audio></audio>'));
                without.tabIndex = 0;

                expect(checker().isTabbable(withControls)).toBe(true);
                expect(checker().isTabbable(without)).toBe(false);

                withControls.tabIndex = -1;
                expect(checker().isTabbable(withControls)).toBe(false);
            });

            it('reads an explicit tabindex on a video as the source of truth', () => {
                const video = lay(build('<video tabindex="0"></video>'));

                expect(checker().isTabbable(video)).toBe(true);

                video.tabIndex = -1;
                expect(checker().isTabbable(video)).toBe(false);
            });

            it('falls back to controls, except in Gecko', () => {
                expect(checker().isTabbable(lay(build('<video controls></video>')))).toBe(true);
                expect(checker().isTabbable(lay(build('<video></video>')))).toBe(false);
                expect(checker({ isGecko: true }).isTabbable(lay(build('<video></video>')))).toBe(
                    true
                );
            });
        });

        // iOS puts only a few control types in the tab order unless Full Keyboard Access is on,
        // which cannot be detected.
        describe('on iOS WebKit', () => {
            const ios = () => checker({ isIos: true, isWebKit: true });

            it('rejects elements outside the short list', () => {
                for (const html of [
                    '<div tabindex="0"></div>',
                    '<span tabindex="0"></span>',
                    '<button></button>',
                    '<a href="#"></a>'
                ]) {
                    expect(ios().isTabbable(lay(build(html))), html).toBe(false);
                }
            });

            it('accepts text inputs, passwords, selects and textareas', () => {
                for (const html of [
                    '<input type="text">',
                    '<input type="password">',
                    '<select></select>',
                    '<textarea></textarea>'
                ]) {
                    expect(ios().isTabbable(lay(build(html))), html).toBe(true);
                }
            });

            it('leaves other platforms alone', () => {
                expect(
                    checker({ isWebKit: true }).isTabbable(lay(build('<button></button>')))
                ).toBe(true);
            });
        });

        describe('inside a frame', () => {
            function frameWith(markup: string, prepare?: (frame: HTMLIFrameElement) => void) {
                const frame = lay(build<HTMLIFrameElement>('<iframe></iframe>'));
                prepare?.(frame);
                const body = frame.contentDocument?.body;
                if (!body) throw Error('the frame has no document');
                body.innerHTML = markup;
                return { frame, inner: lay(body.firstElementChild as HTMLElement) };
            }

            it('accepts an element inside a reachable frame', () => {
                const { inner } = frameWith('<button></button>');

                expect(checker().isTabbable(inner)).toBe(true);
            });

            // A frame's `tabindex` applies to everything inside it.
            it('rejects everything inside a frame with tabindex="-1"', () => {
                const { inner } = frameWith('<button></button>', frame =>
                    frame.setAttribute('tabindex', '-1')
                );

                expect(checker().isTabbable(inner)).toBe(false);
            });

            it('rejects everything inside an invisible frame', () => {
                const { inner } = frameWith('<button></button>', frame => {
                    frame.style.visibility = 'hidden';
                });

                expect(checker().isTabbable(inner)).toBe(false);
            });

            // A frame's contents are styled by the frame's own window, not ours.
            it('asks the element own view for its computed style', () => {
                const { frame, inner } = frameWith('<button></button>');
                const ownView = vi.spyOn(frame.contentWindow as Window, 'getComputedStyle');

                checker().isVisible(inner);

                expect(ownView).toHaveBeenCalledWith(inner);
                ownView.mockRestore();
            });

            // Reading `frameElement` across origins throws.
            it('survives a frameElement it may not read', () => {
                const { frame, inner } = frameWith('<button></button>');
                Object.defineProperty(frame.contentWindow, 'frameElement', {
                    get: () => {
                        throw Error('access denied');
                    }
                });

                expect(() => checker().isTabbable(inner)).not.toThrow();
                expect(checker().isTabbable(inner)).toBe(true);
            });
        });
    });

    describe('tabbables', () => {
        it('lists what Tab reaches, in document order', () => {
            const root = build(
                '<div><a href="#">a</a><span>b</span><button>c</button><input tabindex="-1">' +
                    '<div tabindex="0">d</div></div>'
            );

            expect(
                checker()
                    .tabbables(root)
                    .map(element => element.textContent)
            ).toEqual(['a', 'c', 'd']);
        });

        it('skips disabled and hidden controls', () => {
            const root = build('<div><button disabled></button><input type="hidden"></div>');

            expect(checker().tabbables(root)).toEqual([]);
        });

        it('says whether there is one', () => {
            const root = build('<div><button disabled></button><a>no link</a></div>');
            expect(checker().holdsTabbable(root)).toBe(false);
            root.append(build('<textarea></textarea>'));
            expect(checker().holdsTabbable(root)).toBe(true);
        });

        it('leaves out what is inert inside the root, and not for a root that is inert', () => {
            const root = document.createElement('div');
            root.innerHTML = '<section inert><button>A</button></section>';
            document.body.append(root);
            expect(checker().holdsTabbable(root)).toBe(false);
            root.setAttribute('inert', '');
            root.append(document.createElement('button'));
            expect(checker().tabbables(root)).toEqual([root.lastElementChild]);
            root.remove();
        });

        it('leaves out the root itself', () => {
            const root = build('<div tabindex="0"><button></button></div>');

            expect(checker().tabbables(root)).toEqual([root.querySelector('button')]);
        });

        it('applies visibility once the document has layout', () => {
            const root = build('<div><button style="visibility: hidden;"></button></div>');
            const html = document.documentElement;
            html.getClientRects = () => [{}] as unknown as DOMRectList;
            lay(root.querySelector('button') as HTMLElement);

            try {
                expect(checker().tabbables(root)).toEqual([]);
            } finally {
                delete (html as Partial<HTMLElement>).getClientRects;
            }
        });
    });
});
