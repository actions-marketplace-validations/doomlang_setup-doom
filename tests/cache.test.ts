import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import * as glob from '@actions/glob';
import { paths, prefixes } from '../src/cache.ts';
import { age, keepsAccessTimes, list, prune } from '../src/files.ts';
import { systemName } from '../src/install.ts';

async function cache(...names: string[]): Promise<string> {
	const directory = await mkdtemp(join(tmpdir(), 'setup-doom-'));
	for (const name of names) await add(directory, name);
	return directory;
}
async function add(directory: string, name: string): Promise<void> {
	await mkdir(dirname(join(directory, name)), { recursive: true });
	await writeFile(join(directory, name), 'text');
}

test('the list has files and packages, but nothing unfinished', async () => {
	const directory = await cache('objects/a-b.o', 'objects/a-c.o.4711', 'objects/pruned', 'lto/llvmcache-1', 'lto/llvmcache.timestamp', 'programs/x.txt', 'lto-12ab', 'registry/r1/shapes/1.0.0/doom.toml', 'registry/r1/shapes/1.0.0/src/lib.dm', 'registry/r1/tmp-3/doom.toml', 'git/12-34/doom.toml', 'git/tmp-9/a');
	assert.deepEqual(await list(directory), { 'lto-12ab': 4, 'objects/a-b.o': 4, 'lto/llvmcache-1': 4, 'registry/r1/shapes/1.0.0': 8, 'git/12-34': 4 });
	assert.deepEqual(await list(join(directory, 'missing')), {});
});

test('only what a run used or made stays', async (context) => {
	const directory = await cache('objects/used.o', 'objects/old.o', 'registry/r/used/1.0.0/src/lib.dm', 'registry/r/used/1.0.0/README.md', 'registry/r/old/1.0.0/src/lib.dm');
	if (!(await keepsAccessTimes(directory))) return context.skip('this disk does not remember when files are read');
	const before = await list(directory);
	const aged = await age(directory);
	assert.ok(Date.now() - (await stat(join(directory, 'objects/old.o'))).mtimeMs < 60_000, 'DOOM must not delete it for its age');
	await readFile(join(directory, 'objects/used.o'));
	await readFile(join(directory, 'registry/r/used/1.0.0/src/lib.dm'));
	await add(directory, 'objects/new.o');
	const kept = await prune(directory, before, aged);
	assert.deepEqual(Object.keys(kept).sort(), ['objects/new.o', 'objects/used.o', 'registry/r/used/1.0.0']);
	assert.ok(!existsSync(join(directory, 'objects/old.o')) && existsSync(join(directory, 'registry/r/used/1.0.0/README.md')));
	assert.deepEqual(await list(directory), kept);
});

test('without times, a small cache stays as it is', async () => {
	const directory = await cache('objects/a.o', 'objects/b.o');
	const before = await list(directory);
	assert.deepEqual(await prune(directory, before, null), before);
});

// The library for the cache finds files with this one. An update of what is below
// it can break that, and saving only leads to a warning.
test('the places of the cache are found', async () => {
	const directory = await cache('objects/a.o', 'lto-12ab', 'programs/x.txt');
	process.env.DOOM_CACHE = directory;
	const found = await (await glob.create(paths().join('\n'), { implicitDescendants: false })).glob();
	assert.deepEqual(found.map((path) => path.slice(directory.length + 1)).sort(), ['lto-12ab', 'objects']);
});

test('jobs, matrices, and versions have caches of their own', () => {
	const environment = { GITHUB_WORKFLOW: 'ci', GITHUB_JOB: 'test', ImageOS: 'ubuntu24' };
	const [own, shared] = prefixes('0.3.0', environment, '', '{"os":"a"}');
	assert.ok(own.startsWith(shared) && shared.includes('-ubuntu24-0.3.0-'));
	const others = [prefixes('0.3.0', environment, '', '{"os":"b"}'), prefixes('0.3.0', environment, 'x', '{"os":"a"}'), prefixes('0.3.0', { ...environment, GITHUB_JOB: 'lint' }, '', '{"os":"a"}')];
	assert.ok(others.every(([name, group]) => name !== own && group === shared));
	assert.notEqual(prefixes('0.3.1', environment, '', '')[1], shared);
});

test('systems have the names of the releases', () => {
	assert.equal(systemName('linux', 'x64'), 'x86_64-linux');
	assert.equal(systemName('darwin', 'arm64'), 'aarch64-macos');
	assert.equal(systemName('win32', 'arm64'), 'x86_64-windows');
	assert.throws(() => systemName('linux', 's390x'), /there is no DOOM for linux on s390x/);
});
