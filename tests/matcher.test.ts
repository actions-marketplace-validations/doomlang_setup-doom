import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

test('messages of the compiler are recognized', async () => {
	const file = new URL('../matcher/doom.json', import.meta.url);
	const pattern = JSON.parse(await readFile(file, 'utf8')).problemMatcher[0].pattern[0];
	const match = (line: string) => new RegExp(pattern.regexp).exec(line)?.slice(1);
	assert.deepEqual(match("src/main.dm:3:9: error: unknown name 'greting', did you mean 'greeting'?"), ['src/main.dm', '3', '9', 'error', "unknown name 'greting', did you mean 'greeting'?"]);
	assert.deepEqual(match('C:/a/main.dm:3:9: warning: x is never used'), ['C:/a/main.dm', '3', '9', 'warning', 'x is never used']);
	assert.equal(match('   3 |     const x = 1;'), undefined);
});
