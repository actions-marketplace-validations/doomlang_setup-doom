// GitHub starts this file twice: before the steps of a job, and after them.
import { join } from 'node:path';
import * as core from '@actions/core';
import { restore, save } from './cache.ts';
import { findCompiler } from './compiler.ts';
import { install } from './install.ts';
import { findVersion } from './version.ts';

async function setup(): Promise<void> {
	const version = await findVersion({ asked: core.getInput('version'), file: core.getInput('version-file'), token: core.getInput('token') });
	const directory = await install(version);
	core.addPath(join(directory, 'bin'));
	core.setOutput('version', version);
	core.setOutput('path', directory);

	const compiler = await findCompiler(core.getInput('c-compiler'));
	if (compiler) core.exportVariable('DOOM_CC', compiler);

	if (core.getBooleanInput('problem-matcher')) core.info(`::add-matcher::${join(import.meta.dirname, '../matcher/doom.json')}`);
	core.setOutput('cache-hit', core.getBooleanInput('cache') ? await restore(version) : false);
}

const isAfter = core.getState('started') !== '';
try {
	if (isAfter) await save();
	else {
		core.saveState('started', 'true');
		await setup();
	}
} catch (error) {
	const message = error instanceof Error ? error.message : String(error);
	// The job has done its work already. A cache is not worth failing for.
	if (isAfter) core.warning(message);
	else core.setFailed(message);
}
// Connections that stay open must not keep the job waiting.
process.exit();
