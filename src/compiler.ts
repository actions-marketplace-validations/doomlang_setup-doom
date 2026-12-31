// DOOM needs a C compiler. Linux and macOS runners have Clang. The one on
// Windows belongs to the Microsoft tools, which DOOM does not support.
import { existsSync } from 'node:fs';
import * as core from '@actions/core';
import { exec } from '@actions/exec';

const MSYS = 'C:/msys64';
const CLANG = `${MSYS}/clang64/bin/clang.exe`;

/** The value for DOOM_CC, or null to leave it as it is. */
export async function findCompiler(asked: string): Promise<string | null> {
	if (asked.trim()) return asked.trim();
	if (process.platform !== 'win32' || process.env.DOOM_CC) return null;
	if (!existsSync(CLANG)) {
		const pacman = `${MSYS}/usr/bin/pacman.exe`;
		if (!existsSync(pacman)) {
			core.warning('DOOM needs MinGW Clang on Windows, and there is no MSYS2 to install it with. Set the input c-compiler, for example to "zig cc"');
			return null;
		}
		await core.group('Installing Clang with MSYS2', () => exec(pacman, ['-Sy', '--noconfirm', '--needed', '--noprogressbar', 'mingw-w64-clang-x86_64-clang']));
	}
	// Finished programs may need libraries from there. At the end of the path it
	// hides no other tool.
	core.exportVariable('PATH', `${process.env.PATH};${MSYS.replaceAll('/', '\\')}\\clang64\\bin`);
	return CLANG;
}
