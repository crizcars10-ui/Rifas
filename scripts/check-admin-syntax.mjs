import fs from 'node:fs';
import vm from 'node:vm';

const files = ['index.html', 'x7k9m2p4q8w1n5v3.html', 'service-worker.js'];
let failed = false;

for (const file of files) {
  const source = fs.readFileSync(file, 'utf8');
  const blocks = file.endsWith('.html')
    ? [...source.matchAll(/<script(?:\\s[^>]*)?>([\\s\\S]*?)<\\/script>/gi)].map(match => ({
        body: match[1],
        line: (source.slice(0, match.index).match(/\\n/g) || []).length + 1
      }))
    : [{ body: source, line: 1 }];

  for (let index = 0; index < blocks.length; index++) {
    const { body, line } = blocks[index];
    if (!body.trim()) continue;
    try {
      new vm.Script(body, { filename: file, lineOffset: line - 1 });
      console.log('OK', file, 'script', index + 1, 'line', line);
    } catch (error) {
      failed = true;
      console.error('ERROR', file, 'script', index + 1, 'line', line);
      console.error(error.stack || error.message);
    }
  }
}

if (failed) process.exitCode = 1;
