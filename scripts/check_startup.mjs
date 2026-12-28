import fs from 'node:fs';
import assert from 'node:assert/strict';

const read = name => JSON.parse(fs.readFileSync(new URL('../dist/' + name, import.meta.url), 'utf8'));
const index = read('data/reader-assets/index.json');
const restoredLayout = {}, restoredStructure = {};
for (const [id, path] of Object.entries(index)) {
  const asset = read(path);
  if (asset.layout) restoredLayout[id] = asset.layout;
  if (asset.structure) restoredStructure[id] = asset.structure;
}
assert.deepEqual(restoredLayout, read('data/reading-layout.json'), 'lazy layout assets preserve every source mapping');
assert.deepEqual(restoredStructure, read('data/reader-structure.json'), 'lazy structure assets preserve headings, footnotes and repairs');
const argumentsIndex = read('data/reader-assets/arguments.json');
const reconstructed = Object.fromEntries(Object.entries(argumentsIndex).map(([id, record]) => [id, {
  ...record,
  sessions: record.sessions.map(({turnsPath, ...session}) => ({...session, turns: read(turnsPath)})),
}]));
assert.deepEqual(reconstructed, read('data/argument-alignment.json'), 'lazy transcripts preserve every turn and sentence timing');
const html = fs.readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
assert.match(html, /<h1 id="archive-heading">Explore the Supreme Court.s record\.<\/h1>/);
assert.match(html, /<h3><a href="#\/case\/[^"]+">[^<]+<\/a><\/h3>/);
assert.match(html, /<button data-action="global-search" type="button">[\s\S]*?Search the archive<\/button>/);
assert.match(html, /<a href="#\/cases\?view=all">Browse all cases/);
for (const label of ['Decisum home','Latest activity','Recent opinions','Recent oral arguments','More recent opinions','More recent oral arguments','images/court-exterior.jpg','images/courtroom-highsmith.jpg','Read the opinion','Listen to argument','Upcoming arguments','Cases across all terms','Justices','My Docket']) assert(html.includes(label), label);
assert(!html.includes('data-action="feature-step"'), 'recent materials must be directly discoverable, not hidden in a carousel');
assert(!html.includes('Ninefold'));
assert(!html.includes('Loading the court collection'));
console.log('Startup checks passed: complete static homepage and lossless lazy reader assets.');
