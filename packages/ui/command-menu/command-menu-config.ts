import { defineConfig } from '@durusu/base/config';
import { CommandMenuFilter } from './command-menu-types';

/** Object that can be used to configure the default options for command menus. */
export interface CommandMenuConfig {
    /** How items are matched to the typed text. Defaults to `'contains'`. */
    filter: CommandMenuFilter;

    /** Placeholder of the search field. Defaults to `'Type a command or search…'`. */
    placeholder: string;

    /** Whether choosing an item closes the dialog the menu is in. Defaults to `true`. */
    closeOnSelect: boolean;

    /**
     * The key that opens a `<durusu-command-menu-dialog>` when pressed with Ctrl or ⌘,
     * or `null` for none. Defaults to `'k'`.
     */
    shortcut: string | null;
}

/** Config definition for the command menu. */
const commandMenuConfig = defineConfig<CommandMenuConfig>('CommandMenuConfig', {
    filter: 'contains',
    placeholder: 'Type a command or search…',
    closeOnSelect: true,
    shortcut: 'k'
});

/** Provides the default options for command menus. Nested providers merge with their parents. */
export const provideCommandMenuConfig = commandMenuConfig.provide;

/**
 * Injects the current command menu config.
 * @docs-private
 */
export const injectCommandMenuConfig = commandMenuConfig.inject;
