import { readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
// Import into one runner so individual nested assertions are reported, not just file totals.
for(const file of (await readdir('tests')).filter(name=>name.endsWith('.test.ts')).sort())await import(pathToFileURL(resolve('tests',file)).href);
