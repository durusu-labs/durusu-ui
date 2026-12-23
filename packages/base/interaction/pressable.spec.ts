import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { hasAccessibleName, isBlocked, Pressable } from './pressable';

@Component({
    imports: [Pressable],
    template: `
        <form (submit)="submits.set(submits() + 1); $event.preventDefault()">
            <button
                durusuPressable
                type="submit"
                [attr.aria-disabled]="disabled()"
                [attr.aria-busy]="busy()"
                (click)="clicks.set(clicks() + 1)"
            >
                Save
            </button>
        </form>
    `
})
class Host {
    readonly disabled = signal<boolean | null>(null);
    readonly busy = signal<boolean | null>(null);
    readonly clicks = signal(0);
    readonly submits = signal(0);
}

function setup() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const button = (fixture.nativeElement as HTMLElement).querySelector(
        'button'
    ) as HTMLButtonElement;
    return { fixture, host: fixture.componentInstance, button };
}

describe('Pressable', () => {
    it('lets a press through when nothing blocks it', () => {
        const { host, button } = setup();
        button.click();
        expect(host.clicks()).toBe(1);
        expect(host.submits()).toBe(1);
    });

    it('swallows a press, and the submit, while aria-disabled is true', () => {
        const { fixture, host, button } = setup();
        host.disabled.set(true);
        fixture.detectChanges();
        button.click();
        expect(host.clicks()).toBe(0);
        expect(host.submits()).toBe(0);
    });

    it('swallows a press while aria-busy is true, and lets it through after', () => {
        const { fixture, host, button } = setup();
        host.busy.set(true);
        fixture.detectChanges();
        button.click();
        expect(host.clicks()).toBe(0);
        host.busy.set(false);
        fixture.detectChanges();
        button.click();
        expect(host.clicks()).toBe(1);
    });

    it('keeps an aria-disabled button focusable', () => {
        const { fixture, host, button } = setup();
        host.disabled.set(true);
        fixture.detectChanges();
        button.focus();
        expect(document.activeElement).toBe(button);
        fixture.destroy();
    });
});

describe('isBlocked', () => {
    it('reads the element’s own ARIA', () => {
        const element = document.createElement('button');
        expect(isBlocked(element)).toBe(false);
        element.setAttribute('aria-disabled', 'true');
        expect(isBlocked(element)).toBe(true);
        element.setAttribute('aria-disabled', 'false');
        element.setAttribute('aria-busy', 'true');
        expect(isBlocked(element)).toBe(true);
    });
});

describe('hasAccessibleName', () => {
    const element = (html: string) => {
        const div = document.createElement('div');
        div.innerHTML = html;
        return div.firstElementChild as Element;
    };

    it('finds text, a label, and ignores hidden content', () => {
        expect(hasAccessibleName(element('<button>Save</button>'))).toBe(true);
        expect(hasAccessibleName(element('<button aria-label="Save"><svg></svg></button>'))).toBe(
            true
        );
        expect(hasAccessibleName(element('<button><svg aria-hidden="true"></svg></button>'))).toBe(
            false
        );
        expect(
            hasAccessibleName(element('<button><span aria-hidden="true">3</span></button>'))
        ).toBe(false);
    });
});
