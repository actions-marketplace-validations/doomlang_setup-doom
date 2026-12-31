// Decides which version of DOOM to install.
import { readFile } from 'node:fs/promises';
import * as core from '@actions/core';
import semver from 'semver';
import { latest, versions } from './releases.ts';

interface Question {
	asked: string;
	file: string;
	token: string;
}

/** The compilers that a doom.toml allows, or null if it does not say. */
export function requirementOf(manifest: string): string | null {
	let isPackage = false;
	for (const line of manifest.split(/\r?\n/)) {
		const table = /^\s*\[+([^\]]*)\]+\s*(#.*)?$/.exec(line)?.[1];
		if (table !== undefined) isPackage = table.trim() === 'package';
		const text = isPackage ? /^\s*doom\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(line) : null;
		if (text) return rangeOf((text[1] ?? text[2])!);
	}
	return null;
}

// A plain version in a manifest means the same as with "^".
const rangeOf = (text: string): string => (/^\s*\d+(\.\d+)*\s*$/.test(text) ? `^${text.trim()}` : text.trim());

export async function findVersion({ asked, file, token }: Question): Promise<string> {
	let wanted = asked.trim().replace(/^v(?=\d)/, '');
	let reason = `version "${wanted}"`;
	if (!wanted) {
		const manifest = await readFile(file, 'utf8').catch((error: NodeJS.ErrnoException) => {
			if (error.code === 'ENOENT') return null;
			throw error;
		});
		const requirement = manifest === null ? null : requirementOf(manifest);
		if (requirement) core.info(`${file} asks for DOOM ${requirement}`);
		wanted = requirement ?? 'latest';
		reason = `"${wanted}" in ${file}`;
	}
	if (wanted === 'latest') return latest();
	const exact = semver.valid(wanted);
	if (exact) return exact;
	const range = semver.validRange(wanted);
	if (range === null) throw new Error(`${reason} is not a version of DOOM. Use something like "0.3.0", "0.3", or "latest"`);
	// Mostly it is the newest one, and nobody has to list them all.
	const newest = await latest();
	if (semver.satisfies(newest, range)) return newest;
	const found = semver.maxSatisfying(await versions(token), range);
	if (!found) throw new Error(`no release of DOOM fits ${reason}. The newest one is ${newest}`);
	return found;
}
