// Where releases of DOOM are. DOOM_DOWNLOADS replaces the address for mirrors,
// the same as in the installers.
export const REPOSITORY = 'doomlang/doom';
export const downloads = (): string => (process.env.DOOM_DOWNLOADS || `https://github.com/${REPOSITORY}/releases`).replace(/\/+$/, '');

/** The newest release. Its address ends with the tag, so this needs no API. */
export async function latest(): Promise<string> {
	const response = await fetch(`${downloads()}/latest`, { method: 'HEAD', signal: AbortSignal.timeout(30_000) });
	const version = /\/tag\/v([^/]+)$/.exec(response.url)?.[1];
	if (!version) throw new Error(`there is no release of DOOM at ${downloads()}`);
	return version;
}

/** All releases that are finished. The standard library has tags of its own there. */
export async function versions(token: string): Promise<string[]> {
	const found: string[] = [];
	const api = process.env.DOOM_DOWNLOADS ? null : 'https://api.github.com';
	if (!api) return [await latest()];
	for (let page = 1; ; page += 1) {
		const response = await fetch(`${api}/repos/${REPOSITORY}/releases?per_page=100&page=${page}`, {
			headers: { accept: 'application/vnd.github+json', 'user-agent': 'setup-doom', ...(token ? { authorization: `Bearer ${token}` } : {}) },
			signal: AbortSignal.timeout(30_000)
		});
		// A server of a company has tokens that github.com does not know.
		if (response.status === 401 && token) return versions('');
		if (!response.ok) throw new Error(`GitHub did not list the versions of DOOM: ${response.status} ${response.statusText}`);
		const list = (await response.json()) as { tag_name: string; draft: boolean }[];
		found.push(...list.filter(({ tag_name, draft }) => !draft && /^v\d/.test(tag_name)).map(({ tag_name }) => tag_name.slice(1)));
		if (list.length < 100) return found;
	}
}
