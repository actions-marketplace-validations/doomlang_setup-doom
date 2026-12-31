// The files in DOOM's cache that are worth keeping.
import { readdir, readFile, rm, stat, utimes, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

// Compiled files, those of the linker, and packages. `programs` is missing on
// purpose: it compares times of source files, which are new after a checkout.
export const PARTS = ['objects', 'lto', 'registry', 'git'];
// What DOOM found out about the linker. Without it, every run tries again.
export const MARKERS = 'lto-*';
const markers = async (directory: string): Promise<string[]> => (await names(directory)).filter((name) => name.startsWith('lto-'));
// How far below a part its entries are: registry/ADDRESS/NAME/VERSION.
const DEPTH: Record<string, number> = { registry: 3 };
// Notes of DOOM and LLVM about when they cleaned up.
const NOTES = new Set(['pruned', 'llvmcache.timestamp']);
const LIMIT = 500e6;
const HOUR = 3_600_000;

/** Entries with their size in bytes. */
export type Listing = Record<string, number>;

const names = (directory: string): Promise<string[]> => readdir(directory).catch(() => []);

async function filesBelow(path: string): Promise<{ path: string; size: number; read: number }[]> {
	const info = await stat(path).catch(() => null);
	if (!info) return [];
	if (!info.isDirectory()) return [{ path, size: info.size, read: info.atimeMs }];
	return (await Promise.all((await names(path)).map((name) => filesBelow(join(path, name))))).flat();
}

async function entries(directory: string): Promise<string[]> {
	const found = await markers(directory);
	for (const part of PARTS) {
		let level = [part];
		for (let depth = DEPTH[part] ?? 1; depth > 0; depth -= 1) {
			level = (await Promise.all(level.map(async (parent) => (await names(join(directory, parent))).map((name) => `${parent}/${name}`)))).flat();
		}
		// Unfinished files have the number of their process at the end or in the name.
		found.push(...level.filter((name) => !NOTES.has(name.slice(name.lastIndexOf('/') + 1)) && !/\/tmp-|\.o\.\d+$/.test(name)));
	}
	return found;
}

export async function list(directory: string): Promise<Listing> {
	const found = await entries(directory);
	const sizes = await Promise.all(found.map(async (name) => (await filesBelow(join(directory, name))).reduce((sum, { size }) => sum + size, 0)));
	return Object.fromEntries(found.map((name, index) => [name, sizes[index]!]));
}

/** Whether reading a file leaves a trace here. Some systems turn that off. */
export async function keepsAccessTimes(directory: string): Promise<boolean> {
	const file = join(directory, `setup-doom-${process.pid}`);
	try {
		await writeFile(file, 'read me');
		const old = new Date(Date.now() - HOUR);
		await utimes(file, old, new Date());
		await readFile(file);
		return (await stat(file)).atimeMs > old.getTime() + 1000;
	} finally {
		await rm(file, { force: true });
	}
}

// Files look as if nobody has read them for an hour. They also look new, because
// DOOM deletes what is older than a month. Returns the time that they got.
export async function age(directory: string): Promise<number> {
	const [read, written] = [new Date(Date.now() - HOUR), new Date()];
	for (const part of [...PARTS, ...(await markers(directory))]) await Promise.all((await filesBelow(join(directory, part))).map(({ path }) => utimes(path, read, written)));
	return read.getTime();
}

/** Delete what this run did not use, and return the rest. `aged` comes from `age`. */
export async function prune(directory: string, before: Listing, aged: number | null): Promise<Listing> {
	const now = await list(directory);
	const size = Object.values(now).reduce((sum, bytes) => sum + bytes, 0);
	// Without times nobody knows what is in use, so a large cache starts again.
	if (aged === null && size <= LIMIT) return now;
	const kept: Listing = {};
	for (const [name, bytes] of Object.entries(now)) {
		const path = join(directory, name);
		const isUsed = !(name in before) || (aged !== null && (await filesBelow(path)).some(({ read }) => read > aged + 1000));
		if (isUsed) kept[name] = bytes;
		else await rm(path, { recursive: true, force: true });
	}
	return kept;
}
