import fs from 'node:fs';
import vm from 'node:vm';

const file = 'x7k9m2p4q8w1n5v3.html';
const html = fs.readFileSync(file, 'utf8');
const tags = [...html.matchAll(/<script(?:\\s[^>]*)?>([\\s\\S]*?)<\\/script>/gi)];
let failed = false;

for (let index = 0; index < tags.length; index++) {
  const match = tags[index];
  const body = match[1];
  if (!body.trim()) continue;
  const before = html.slice(0, match.index);
  const startLine = (before.match(/\\n/g) || []).length + 1;
  try {
    new vm.Script(body, { filename: file, lineOffset: startLine - 1 });
    console.log('OK inline script', index, 'starting at line', startLine);
  } catch (error) {
    failed = true;
    console.error('ERROR inline script', index, 'starting at line', startLine);
    console.error(error.stack || error.message);
  }
}

if (failed) process.exitCode = 1;
