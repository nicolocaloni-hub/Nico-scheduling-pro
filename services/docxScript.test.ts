import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { docxToScriptLines } from './docxScript.ts';
import { parseScreenplayLines } from './screenplayParser.ts';

test('a .docx screenplay is parsed into scenes and cast', async () => {
  const buf = await readFile(new URL('./__fixtures__/copione.docx', import.meta.url));
  const lines = await docxToScriptLines(new Blob([buf]));
  assert.equal(lines[0].text, '1. INT. APPARTAMENTO MARIO - CUCINA - GIORNO');
  assert.ok(lines.some(l => l.text === 'Parto domani & non torno.'));
  assert.equal(lines.find(l => l.text.startsWith('2.'))?.page, 2);
  const { data } = parseScreenplayLines(lines);
  assert.deepEqual(data.scenes.map(s => s.sceneNumber), ['1', '2']);
  const cast = data.elements.filter(e => e.category === 'Cast').map(e => e.name).sort();
  assert.deepEqual(cast, ['GIULIA', 'MARIO', 'SARA']);
});

test('a non-zip file is rejected with a readable message', async () => {
  await assert.rejects(docxToScriptLines(new Blob(['non è un docx'])), /DOCX valido/);
});
