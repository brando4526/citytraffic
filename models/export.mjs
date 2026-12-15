import { connect } from 'node:net';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const directory = new URL('../public/', import.meta.url);
await mkdir(directory, { recursive: true });
const output = fileURLToPath(new URL('fleet.glb', directory));
const script = await readFile(new URL('fleet.py', import.meta.url), 'utf8');
const code = `output = ${JSON.stringify(output)}\n${script}`;

// Blender's official MCP extension accepts NUL-terminated JSON on its local socket.
const connection = connect(9876, '127.0.0.1');
connection.setEncoding('utf8');
connection.setTimeout(90000, () => connection.destroy(new Error('Blender MCP timed out')));
connection.write(JSON.stringify({ type: 'execute', code, strict_json: true }) + '\0');
let data = '';
for await (const chunk of connection) {
  data += chunk;
  if (data.includes('\0')) break;
}
const response = JSON.parse(data.split('\0')[0]);
if (response.status !== 'ok') throw new Error(JSON.stringify(response));
if (!(await stat(output)).size) throw new Error('Empty Blender export');
console.log('Blender MCP:', response.result);
