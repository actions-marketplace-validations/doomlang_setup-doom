// Bundles the action into one file, because GitHub runs it without installing
// packages. The licenses of the packages inside go next to it.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { build } from 'esbuild';

const { metafile } = await build({
	entryPoints: ['src/index.ts'],
	outfile: 'dist/index.js',
	bundle: true,
	platform: 'node',
	target: 'node24',
	format: 'esm',
	legalComments: 'none',
	metafile: true,
	// Some packages are CommonJS and expect `require`.
	banner: { js: "import { createRequire as makeRequire } from 'node:module';\nconst require = makeRequire(import.meta.url);" }
});

const packages = new Set(Object.keys(metafile.inputs).map((path) => /^(.*node_modules\/(?:@[^/]+\/)?[^/]+)\//.exec(path)?.[1]).filter(Boolean));
const texts = new Map();
for (const directory of [...packages].sort()) {
	const { name, version, license } = JSON.parse(await readFile(join(directory, 'package.json'), 'utf8'));
	const file = (await readdir(directory)).find((entry) => /^licen[cs]e/i.test(entry));
	texts.set(`${name}@${version}`, `${name} ${version} (${license})\n\n${file ? (await readFile(join(directory, file), 'utf8')).trim() : 'The package contains no license file.'}\n`);
}
await writeFile('dist/licenses.txt', [...texts.values()].join(`\n${'-'.repeat(80)}\n\n`).replace(/\r\n/g, '\n'));
console.log(`dist/index.js with ${texts.size} packages`);
