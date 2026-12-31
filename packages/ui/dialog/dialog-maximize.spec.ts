// @vitest-environment jsdom
//
// Animations are off, so an open completes at the next render.

import { Component, TemplateRef, viewChild } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { IconButton } from '@durusu/ui/button';
import { MotionService } from '@durusu/base/motion';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { DialogModule } from './dialog-module';
import { DialogContext } from './dialog-ref';
import { DialogService } from './dialog-service';

@Component({
    selector: 'durusu-maximize-host',
    imports: [DialogModule, IconButton],
    template: `
        <ng-template #window>
            <div dialogHeader>
                <h2 dialogTitle>Inspector</h2>
                <!-- It draws its own icon and names itself from the labels. -->
                <!-- eslint-disable-next-line @angular-eslint/template/elements-content -->
                <button id="drawn" durusuIconButton dialogMaximize></button>
                <button id="own" durusuIconButton dialogMaximize #maximize="dialogMaximize">
                    <span class="own-icon" aria-hidden="true">{{
                        maximize.pressed() ? '-' : '+'
                    }}</span>
                </button>
            </div>
        </ng-template>
    `
})
class MaximizeHost {
    readonly window = viewChild.required<TemplateRef<DialogContext>>('window');
}

describe('dialogMaximize', () => {
    let fixture: ComponentFixture<MaximizeHost>;

    const render = () => {
        fixture.detectChanges();
        TestBed.tick();
    };
    const byId = (id: string) => {
        const found = document.getElementById(id);
        if (!found) throw Error(`No #${id}`);
        return found;
    };

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [MaximizeHost],
            providers: [
                {
                    provide: MotionService,
                    useValue: {
                        animate: () => false,
                        state: () => 'disabled',
                        disabled: () => true
                    }
                }
            ]
        });
        fixture = TestBed.createComponent(MaximizeHost);
        render();
        TestBed.inject(DialogService).open(fixture.componentInstance.window());
        render();
    });

    afterEach(() => {
        fixture.destroy();
        document.body.replaceChildren();
    });

    it('goes on an icon button, and draws its icon there when left empty', () => {
        const button = byId('drawn');

        expect(button.classList).toContain('duc-button');
        expect(button.querySelectorAll('svg.duc-dialog__maximize-icon')).toHaveLength(1);
        expect(button.getAttribute('aria-label')).toBe('Maximize');
    });

    it('keeps content of its own, which reads whether it is pressed', () => {
        const button = byId('own');
        expect(button.querySelector('svg')).toBeNull();
        expect(button.textContent?.trim()).toBe('+');

        button.click();
        render();

        expect(button.getAttribute('aria-pressed')).toBe('true');
        expect(button.textContent?.trim()).toBe('-');
        expect(byId('drawn').querySelector('path')?.getAttribute('d')).toMatch(/^M8 4/);
    });
});
