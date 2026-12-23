// @vitest-environment node
// Runs the plain date code in a fresh Node process per time zone, 
// since a test worker cannot change its own zone, and checks that no zone moves a plain value:
// day arithmetic gives the same answers as in UTC, and a `Date` or instant is read on the day
// and at the time the page's clock shows, around every clock change, 
// including midnight changes and a skipped day.

import { execFile } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import ts from 'typescript';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/** Zones with every kind of clock change: hour, half hour, at midnight, and a whole skipped day. */
const ZONES = [
    'UTC',
    'America/New_York',
    'America/Sao_Paulo',
    'America/Santiago',
    'Europe/London',
    'Europe/Chisinau',
    'Asia/Kathmandu',
    'Asia/Tehran',
    'Australia/Lord_Howe',
    'Pacific/Apia',
    'Pacific/Kiritimati',
    'Etc/GMT+12'
];

/** The driver each zone's process runs. It prints what it found as JSON. */
const DRIVER = `
const plain = require('./plain.js');
const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
let arithmetic = '';
const pad = (value, length = 2) => String(value).padStart(length, '0');
for (let day = plain.plainDate(1900, 1, 1); day < '2101'; day = plain.addPlainDays(day, 1)) {
    arithmetic += day + plain.plainDayOfWeek(day) + plain.addPlainMonths(day, 1) + plain.addPlainYears(day, -1);
}
let hash = 0;
for (let index = 0; index < arithmetic.length; index++) hash = (hash * 31 + arithmetic.charCodeAt(index)) | 0;

const mismatches = [];
const check = (label, actual, expected) => { if (actual !== expected) mismatches.push(label + ': ' + actual + ' != ' + expected); };
const shown = date => pad(date.getFullYear(), 4) + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
const clock = date => pad(date.getHours()) + ':' + pad(date.getMinutes()) + ':' + pad(date.getSeconds());
let changes = 0;
// Every hour from 1970 to 2040, and every minute around each clock change.
for (let instant = 0; instant < 2_208_988_800_000; instant += 3_600_000) {
    const date = new Date(instant);
    const next = new Date(instant + 3_600_000);
    const instants = [instant];
    if (next.getTimezoneOffset() !== date.getTimezoneOffset()) {
        changes++;
        for (let minute = -90; minute <= 90; minute++) instants.push(instant + minute * 60_000);
    }
    for (const at of instants) {
        const moment = new Date(at);
        check('date ' + at, plain.toPlainDate(moment), shown(moment));
        check('time ' + at, plain.toPlainTime(moment, true), clock(moment));
        check('date-time ' + at, plain.toPlainDateTime(moment, true), shown(moment) + 'T' + clock(moment));
        check('instant ' + at, plain.toPlainDateTime(moment.toISOString(), true), shown(moment) + 'T' + clock(moment));
    }
}

// A day built at local midnight is that day, unless the zone skipped the whole day.
let skippedDays = 0;
for (let day = '1970-01-01'; day < '2041'; day = plain.addPlainDays(day, 1)) {
    const fields = plain.dateFields(day);
    const noon = new Date(fields.year, fields.month - 1, fields.day, 12);
    if (noon.getDate() !== fields.day) { skippedDays++; continue; }
    check('midnight ' + day, plain.toPlainDate(new Date(fields.year, fields.month - 1, fields.day)), day);
}
console.log(JSON.stringify({ zone, hash, changes, skippedDays, mismatches: mismatches.slice(0, 20), mismatchCount: mismatches.length }));
`;

let directory = '';

/** Transpiles a source file to CommonJS, pointing its base import at the local copy. */
function transpile(source: string, imports: Record<string, string> = {}): string {
    let text = ts.transpileModule(readFileSync(source, 'utf8'), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
    }).outputText;
    for (const [from, to] of Object.entries(imports))
        text = text.split(`"${from}"`).join(`"${to}"`);
    return text;
}

interface ZoneResult {
    zone: string;
    hash: number;
    changes: number;
    skippedDays: number;
    mismatches: string[];
    mismatchCount: number;
}

const results = new Map<string, ZoneResult>();

async function runIn(zone: string): Promise<ZoneResult> {
    const { stdout } = await promisify(execFile)(process.execPath, [join(directory, 'driver.js')], {
        env: { ...process.env, TZ: zone },
        encoding: 'utf8',
        timeout: 240_000
    });
    return JSON.parse(stdout);
}

function resultFor(zone: string): ZoneResult {
    const result = results.get(zone);
    if (!result) throw Error(`No result for ${zone}`);
    return result;
}

/** Whether the process ran in the zone; a Node without the zone's data falls back to UTC. */
function ranIn(zone: string): boolean {
    return resultFor(zone).zone === zone || zone === 'UTC';
}

beforeAll(async () => {
    directory = mkdtempSync(join(tmpdir(), 'durusu-zones-'));
    const plainSource = fileURLToPath(new URL('./plain.ts', import.meta.url));
    writeFileSync(
        join(directory, 'plain.js'),
        transpile(plainSource, { '@durusu/base/utils': './numbers.js' })
    );
    // The one base helper plain dates use, so the process needs nothing from the workspace.
    writeFileSync(
        join(directory, 'numbers.js'),
        'exports.clamp = (value, min, max) => Math.max(min, Math.min(max, value));'
    );
    writeFileSync(join(directory, 'driver.js'), DRIVER);
    // One process per zone, all at once.
    const all = await Promise.all(ZONES.map(runIn));
    ZONES.forEach((zone, index) => {
        const result = all[index];
        if (result) results.set(zone, result);
    });
}, 300_000);

afterAll(() => {
    if (directory) rmSync(directory, { recursive: true, force: true });
});

describe('plain values in every time zone', () => {
    it.each(ZONES)('%s: reads instants and dates as the page clock shows them', zone => {
        if (!ranIn(zone)) return;
        const result = resultFor(zone);
        expect(result.mismatches, `${result.mismatchCount} mismatches`).toEqual([]);
    });

    it.each(ZONES)('%s: does day arithmetic exactly as in UTC', zone => {
        if (!ranIn(zone)) return;
        expect(resultFor(zone).hash).toBe(resultFor('UTC').hash);
    });

    it('covered clock changes, including the day Samoa skipped', () => {
        if (!ranIn('Pacific/Apia') || !ranIn('America/New_York')) return;
        expect(resultFor('Pacific/Apia').skippedDays).toBe(1);
        expect(resultFor('America/New_York').changes).toBeGreaterThan(100);
        expect(resultFor('UTC').changes).toBe(0);
    });
});
