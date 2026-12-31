// Runs the finished action like GitHub does, with a made-up release.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { systemName } from '../src/install.ts';
// @ts-expect-error plain JavaScript, because CI starts it on its own
import { serve } from './serve.mjs';

const run = promisify(execFile);
const isWindows = process.platform === 'win32';

async function release(directory: string, isDamaged: boolean): Promise<void> {
	const name = `doom-1.2.3-${systemName()}`;
	await mkdir(join(directory, name, 'bin'), { recursive: true });
	await writeFile(join(directory, name, 'bin', 'doom'), '#!/bin/sh\necho doom 1.2.3\n', { mode: 0o755 });
	const archive = join(directory, `${name}.tar.gz`);
	await run('tar', ['-czf', archive, '-C', directory, name]);
	const sum = createHash('sha256').update(await readFile(archive)).digest('hex');
	await writeFile(`${archive}.sha256`, `${isDamaged ? sum.replace(/./g, '0') : sum}  ${name}.tar.gz\n`);
}

async function act(isDamaged = false, version = '') {
	const work = await mkdtemp(join(tmpdir(), 'setup-doom-'));
	await mkdir(join(work, 'release'));
	await release(join(work, 'release'), isDamaged);
	const { address, close } = await serve(join(work, 'release'));
	const files = Object.fromEntries(['ENV', 'PATH', 'OUTPUT', 'STATE'].map((name) => [`GITHUB_${name}`, join(work, name)]));
	for (const file of Object.values(files)) await writeFile(file, '');
	const inputs = { VERSION: version, 'VERSION-FILE': 'doom.toml', CACHE: 'true', 'SAVE-CACHE': 'true', 'PROBLEM-MATCHER': 'true' };
	const environment = { PATH: process.env.PATH, HOME: work, RUNNER_TEMP: join(work, 'temp'), RUNNER_TOOL_CACHE: join(work, 'tools'), DOOM_DOWNLOADS: address, ...files, ...Object.fromEntries(Object.entries(inputs).map(([name, value]) => [`INPUT_${name}`, value])) };
	try {
		const { stdout } = await run(process.execPath, [join(import.meta.dirname, '../dist/index.js')], { env: environment, cwd: work });
		const text = async (name: string) => readFile(join(work, name), 'utf8');
		return { status: 0, stdout, path: (await text('PATH')).trim(), output: await text('OUTPUT'), state: await text('STATE') };
	} catch (error) {
		const { code, stdout } = error as { code: number; stdout: string };
		return { status: code, stdout, path: '', output: '', state: '' };
	} finally {
		close();
	}
}

test('the action installs the newest release', { skip: isWindows }, async () => {
	const { status, stdout, path, output } = await act();
	assert.equal(status, 0, stdout);
	assert.ok(existsSync(join(path, 'doom')));
	assert.equal((await run(join(path, 'doom'))).stdout, 'doom 1.2.3\n');
	assert.match(output, /version<<[^\n]+\n1\.2\.3\n/);
	assert.match(output, /cache-hit<<[^\n]+\nfalse\n/);
	assert.match(stdout, /::add-matcher::.*doom\.json/);
});

test('a damaged download stops the job', { skip: isWindows }, async () => {
	const { status, stdout } = await act(true);
	assert.equal(status, 1);
	assert.match(stdout, /::error::the download is damaged: its checksum is [0-9a-f]{64} instead of 0{64}/);
});

test('a missing version stops the job', { skip: isWindows }, async () => {
	const { status, stdout } = await act(false, '9.9.9');
	assert.equal(status, 1);
	assert.match(stdout, /::error::there is no DOOM 9\.9\.9 for /);
});
