// Keeps compiled files and downloaded packages between runs.
//
// DOOM names compiled files after everything that affects them, so an old file is
// never wrong, only useless. What a run did not use is not saved again, and the
// cache cannot grow forever. A cache never changes on GitHub. So its key ends with
// a hash of the names in it, and a run that made nothing new has nothing to save.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as store from '@actions/cache';
import * as core from '@actions/core';
import { age, keepsAccessTimes, list, MARKERS, PARTS, prune, type Listing } from './files.ts';
import { systemName } from './install.ts';

// Raise it when old caches must not be used any more.
const FORMAT = 'v1';

export const digest = (text: string): string => createHash('sha256').update(text).digest('hex').slice(0, 16);

// The runner empties its temporary directory after every job. So on a computer of
// your own, nothing deletes files that other programs still want.
const temporary = (): string => process.env.RUNNER_TEMP || tmpdir();
const directory = (): string => (process.env.DOOM_CACHE || join(temporary(), 'doom-cache')).replaceAll('\\', '/');
export const paths = (): string[] => [...PARTS, MARKERS].map((part) => `${directory()}/${part}`);
const record = (): string => join(temporary(), 'setup-doom-cache.json');

/** Beginnings of keys, from this job to all jobs with this version. */
export function prefixes(version: string, environment: NodeJS.ProcessEnv, extra: string, matrix: string): [own: string, shared: string] {
	// Compilers and their libraries differ between images.
	const image = environment.ImageOS || 'own';
	const shared = `doom-${FORMAT}-${systemName()}-${image}-${version}-`;
	const job = [environment.GITHUB_WORKFLOW, environment.GITHUB_JOB, matrix, extra].join('\0');
	return [`${shared}${digest(job)}-`, shared];
}

export async function restore(version: string): Promise<boolean> {
	if (!store.isFeatureAvailable()) {
		core.info('There is no cache on this server');
		return false;
	}
	await mkdir(directory(), { recursive: true });
	core.exportVariable('DOOM_CACHE', directory());
	const [own, shared] = prefixes(version, process.env, core.getInput('cache-key'), core.getInput('matrix'));
	let found: string | undefined;
	try {
		found = await store.restoreCache(paths(), own, [own, shared]);
	} catch (error) {
		core.warning(`The cache could not be loaded: ${error instanceof Error ? error.message : error}`);
	}
	if (found) core.info(`Loaded ${found}`);
	else core.info('There is no cache yet');
	const before = await list(directory());
	const aged = (await keepsAccessTimes(directory())) ? await age(directory()) : null;
	await writeFile(record(), JSON.stringify({ before, aged }));
	core.saveState('own', own);
	core.saveState('found', found ?? '');
	return found !== undefined;
}

export async function save(): Promise<void> {
	const own = core.getState('own');
	if (!own || !core.getBooleanInput('save-cache')) return;
	const { before, aged } = JSON.parse(await readFile(record(), 'utf8')) as { before: Listing; aged: number | null };
	const now = await list(directory());
	const added = Object.keys(now).filter((name) => !(name in before));
	const found = core.getState('found');
	if (!added.length && (found.startsWith(own) || !found)) {
		core.info('Nothing new to save');
		return;
	}
	const kept = await prune(directory(), before, aged);
	const names = Object.keys(kept).sort();
	if (!names.length) return;
	const key = `${own}${digest(names.join('\n'))}`;
	if (key === found) return;
	const size = Object.values(kept).reduce((sum, bytes) => sum + bytes, 0);
	core.info(`Saving ${names.length} entries with ${(size / 1e6).toFixed(1)} MB as ${key}, ${added.length} of them new`);
	await store.saveCache(paths(), key);
}
