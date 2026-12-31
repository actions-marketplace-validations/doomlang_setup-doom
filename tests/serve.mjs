// Offers archives in a directory like the releases on GitHub do, for tests before
// a version is released: node tests/serve.mjs DIRECTORY [PORT]
import { createReadStream, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export function serve(directory, port = 0) {
	const version = /^doom-(\d+\.\d+\.\d+)-/.exec(readdirSync(directory).find((name) => name.startsWith('doom-')) ?? '')?.[1];
	const server = createServer((request, response) => {
		const path = new URL(request.url, 'http://localhost').pathname;
		if (path === '/latest') response.writeHead(302, { location: `/tag/v${version}` }).end();
		else if (path === `/tag/v${version}`) response.end('a release');
		else if (path.startsWith(`/download/v${version}/`)) {
			createReadStream(join(directory, basename(path))).on('error', () => response.writeHead(404).end()).pipe(response);
		} else response.writeHead(404).end();
	});
	return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({ address: `http://127.0.0.1:${server.address().port}`, close: () => server.close() })));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log((await serve(process.argv[2], Number(process.argv[3] ?? 8080))).address);
