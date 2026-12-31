// Where releases of DOOM are. DOOM_DOWNLOADS replaces the address for mirrors,
// the same as in the installers.
export const REPOSITORY = 'doomlang/doom';
export const downloads = (): string => (process.env.DOOM_DOWNLOADS || `https://github.com/${REPOSITORY}/releases`).replace(/\/+$/, '');

// Networks fail for a moment now and then, so this tries three times.
async function ask(url: string, options: RequestInit): Promise<Response> {
	for (let attempt = 1; ; attempt += 1) {
		try {
			const response = await fetch(url, { ...options, signal: AbortSignal.timeout(30_000) });
			if (response.status < 500 || attempt === 3) return response;
		} catch (error) {
			// The reason is inside: "fetch failed" alone helps nobody.
			const { message, cause } = error as Error;
			const reason = cause instanceof Error ? cause.message || (cause as NodeJS.ErrnoException).code : '';
			if (attempt === 3) throw new Error(`cannot reach ${url}: ${reason || message}`);
		}
		await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
	}
}

/** The newest release. Its address ends with the tag, so this needs no API. */
export async function latest(): Promise<string> {
	const response = await ask(`${downloads()}/latest`, { method: 'HEAD' });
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
		const response = await ask(`${api}/repos/${REPOSITORY}/releases?per_page=100&page=${page}`, {
			headers: { accept: 'application/vnd.github+json', 'user-agent': 'setup-doom', ...(token ? { authorization: `Bearer ${token}` } : {}) }
		});
		// A server of a company has tokens that github.com does not know.
		if (response.status === 401 && token) return versions('');
		if (!response.ok) throw new Error(`GitHub did not list the versions of DOOM: ${response.status} ${response.statusText}`);
		const list = (await response.json()) as { tag_name: string; draft: boolean }[];
		found.push(...list.filter(({ tag_name, draft }) => !draft && /^v\d/.test(tag_name)).map(({ tag_name }) => tag_name.slice(1)));
		if (list.length < 100) return found;
	}
}
