import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, test } from 'node:test';
import { findVersion, requirementOf } from '../src/version.ts';

const original = globalThis.fetch;
let asked: string[] = [];

// GitHub with these releases. The first one is the latest.
function answer(...tags: string[]): void {
	globalThis.fetch = (async (input: string) => {
		asked.push(input);
		if (input.endsWith('/latest')) return { status: 200, url: `https://github.com/doomlang/doom/releases/tag/${tags[0]}` };
		return new Response(JSON.stringify([...tags.map((tag_name) => ({ tag_name, draft: false })), { tag_name: 'v9.0.0', draft: true }, { tag_name: 'std-v0.3.9', draft: false }]));
	}) as typeof fetch;
}

beforeEach(() => {
	asked = [];
	delete process.env.DOOM_DOWNLOADS;
	answer('v0.4.1', 'v0.4.0', 'v0.3.7', 'v0.3.2');
});
afterEach(() => { globalThis.fetch = original; });

const find = (version: string, file = 'missing.toml') => findVersion({ asked: version, file, token: '' });
async function manifest(text: string): Promise<string> {
	const file = join(await mkdtemp(join(tmpdir(), 'setup-doom-')), 'doom.toml');
	await writeFile(file, text);
	return file;
}

test('an exact version needs no question', async () => {
	assert.equal(await find('0.3.0'), '0.3.0');
	assert.equal(await find('v0.3.0'), '0.3.0');
	assert.deepEqual(asked, []);
});

test('ranges get the newest version that fits', async () => {
	assert.equal(await find('latest'), '0.4.1');
	assert.equal(await find('0.4'), '0.4.1');
	assert.equal(asked.length, 2, 'the list is not needed for the newest version');
	assert.equal(await find('0.3'), '0.3.7');
	assert.equal(await find('^0.3.1'), '0.3.7');
	assert.equal(await find('>=0.3 <0.3.5'), '0.3.2');
});

test('without a version, doom.toml decides', async () => {
	assert.equal(await find(''), '0.4.1');
	assert.equal(await find('', await manifest('[package]\nname = "a"\ndoom = "^0.3"\n')), '0.3.7');
	assert.equal(await find('', await manifest('[package]\nname = "a"\n')), '0.4.1');
});

test('the requirement is read from the right table', () => {
	assert.equal(requirementOf('[package]\ndoom = "0.3.1" # why\n'), '^0.3.1');
	assert.equal(requirementOf("[ package ]\r\nname = 'a'\r\ndoom = '~0.3'\r\n"), '~0.3');
	assert.equal(requirementOf('[dependencies]\ndoom = "^1"\n'), null);
	assert.equal(requirementOf('[package]\n# doom = "^1"\n[dependencies]\ndoom = "2"\n'), null);
});

test('a short failure of the network does not matter, and a long one is explained', async () => {
	const works = globalThis.fetch;
	let failures = 1;
	globalThis.fetch = (async (input: string) => {
		if (failures-- > 0) throw new TypeError('fetch failed', { cause: new Error('connect ECONNREFUSED 127.0.0.1:80') });
		return works(input);
	}) as typeof fetch;
	assert.equal(await find('latest'), '0.4.1');
	failures = 9;
	await assert.rejects(find('latest'), /cannot reach https:\/\/github\.com\/doomlang\/doom\/releases\/latest: connect ECONNREFUSED/);
});

test('problems say what to do', async () => {
	await assert.rejects(find('newest'), /"newest" is not a version of DOOM/);
	await assert.rejects(find('^7'), /no release of DOOM fits version "\^7"\. The newest one is 0\.4\.1/);
	globalThis.fetch = (async () => ({ status: 200, url: 'https://github.com/doomlang/doom/releases' })) as unknown as typeof fetch;
	await assert.rejects(find('latest'), /there is no release of DOOM/);
});
