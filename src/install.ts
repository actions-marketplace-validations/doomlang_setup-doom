// Downloads a release and compares its checksum.
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import * as core from '@actions/core';
import * as tools from '@actions/tool-cache';
import { downloads } from './releases.ts';

/** The name of a system in the files of a release, such as "x86_64-linux". */
export function systemName(platform: string = process.platform, arch: string = process.arch): string {
	const system = { linux: 'linux', darwin: 'macos', win32: 'windows' }[platform];
	// Windows on ARM runs programs for x86_64 too.
	const machine = system === 'windows' ? 'x86_64' : { x64: 'x86_64', arm64: 'aarch64' }[arch];
	if (!system || !machine) throw new Error(`there is no DOOM for ${platform} on ${arch}`);
	return `${machine}-${system}`;
}

export async function install(version: string): Promise<string> {
	const system = systemName();
	const known = tools.find('doom', version);
	if (known) {
		core.info(`DOOM ${version} is already there`);
		return known;
	}
	const isWindows = system.endsWith('windows');
	const name = `doom-${version}-${system}`;
	const address = `${downloads()}/download/v${version}/${name}.${isWindows ? 'zip' : 'tar.gz'}`;
	core.info(`Downloading ${address}`);
	const get = (url: string) =>
		tools.downloadTool(url).catch((error: Error & { httpStatusCode?: number }) => {
			if (error.httpStatusCode === 404) throw new Error(`there is no DOOM ${version} for ${system}: ${url} does not exist`);
			throw error;
		});
	const [archive, sum] = await Promise.all([get(address), get(`${address}.sha256`)]);
	const expected = (await readFile(sum, 'utf8')).trim().split(/\s+/)[0]?.toLowerCase();
	const hash = createHash('sha256');
	await pipeline(createReadStream(archive), hash);
	const actual = hash.digest('hex');
	if (actual !== expected) throw new Error(`the download is damaged: its checksum is ${actual} instead of ${expected}`);
	const place = isWindows ? await tools.extractZip(await withEnding(archive)) : await tools.extractTar(archive);
	return tools.cacheDir(join(place, name), 'doom', version);
}

// PowerShell only opens archives with the right ending.
async function withEnding(archive: string): Promise<string> {
	await rename(archive, `${archive}.zip`);
	return `${archive}.zip`;
}
