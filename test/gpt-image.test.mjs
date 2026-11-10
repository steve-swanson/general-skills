import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm, truncate } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { run } from '../skills/gpt-image/scripts/gpt-image.mjs';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9xkAAAAASUVORK5CYII=', 'base64');
const KEY = 'fake-key-for-isolated-tests';
const resultBody = (data = [{ b64_json: PNG.toString('base64') }], usage) => new Response(JSON.stringify({ data, usage }), { headers: { 'Content-Type': 'application/json' } });

async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'gpt-image-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const home = path.join(root, 'home');
  await mkdir(home);
  const output = path.join(root, 'output');
  const image = path.join(root, 'source.png');
  await writeFile(image, PNG);
  const calls = [];
  const invoke = (args = [], overrides = {}) => run(args, {
    env: { OPENAI_API_KEY: KEY }, home: () => home,
    fetch: async (...call) => { calls.push(call); return resultBody(); },
    sleep: async () => { throw new Error('Unexpected retry'); },
    ...overrides,
  });
  const generate = (args = [], overrides = {}) => invoke(['generate', '--prompt', 'a friendly robot', '--output-dir', output, ...args], overrides);
  return { root, home, output, image, calls, invoke, generate };
}

test('all four model IDs route exactly and version/variant select the same model', async (t) => {
  const f = await fixture(t);
  for (const version of ['2.5', '2.6']) for (const variant of ['flare', 'sunburst']) {
    const model = `gpt-image-${version}-${variant}`;
    assert.equal((await f.generate(['--model', model, '--dry-run'])).settings.model, model);
    assert.equal((await f.generate(['--version', version, '--variant', variant, '--dry-run'])).settings.model, model);
    assert.equal((await f.generate(['--model', model, '--version', version, '--variant', variant])).ok, true);
    assert.equal(JSON.parse(f.calls.at(-1)[1].body).model, model);
  }
  const defaults = await f.generate(['--dry-run']);
  assert.deepEqual(defaults.settings, { model: 'gpt-image-2.6-flare', size: 'auto', quality: 'medium', n: 1, output_format: 'png', background: 'auto' });
});

test('explicit conflicts and invalid options fail before credentials or fetch', async (t) => {
  const f = await fixture(t);
  const invalid = [
    ['--model', 'gpt-image-2.5-flare', '--version', '2.6'],
    ['--model', 'gpt-image-2.6-flare', '--variant', 'sunburst'],
    ['--model', 'gpt-image-future'], ['--version', '3'], ['--variant', 'other'],
    ['--complexity', 'high', '--version', '2.5'], ['--complexity', 'extreme'],
    ['--size', '500x500'], ['--quality', 'ultra'], ['--count', '0'], ['--count', '11'], ['--count', '1.0'],
    ['--format', 'svg'], ['--format', 'gif'], ['--format', 'jpeg', '--background', 'transparent'],
    ['--image', f.image], ['--api-key', KEY], ['--stream'], ['--mask', f.image],
    ['--quality', 'high', '--quality', 'low'], ['--size'], ['unexpected'],
  ];
  for (const flags of invalid) {
    const result = await f.generate(flags, { env: new Proxy({}, { get() { throw new Error('Must not read credentials'); } }) });
    assert.equal(result.ok, false, JSON.stringify(flags));
  }
  assert.equal(f.calls.length, 0);
  assert.deepEqual(await readdir(f.root), ['home', 'source.png']);
});

test('help needs no credentials, inputs, output directory or network', async (t) => {
  const f = await fixture(t);
  const result = await f.invoke(['--help'], { env: new Proxy({}, { get() { throw new Error('Credentials accessed'); } }), home: () => { throw new Error('Home accessed'); } });
  assert.equal(result.ok, true);
  assert.match(result.help, /generate\|edit/);
  assert.equal(f.calls.length, 0);
});

test('prompt sources are exclusive and must be nonempty readable regular files', async (t) => {
  const f = await fixture(t);
  for (const args of [[], ['--prompt', ' '], ['--prompt-file', f.home], ['--prompt-file', path.join(f.root, 'missing')], ['--prompt', 'x', '--prompt-file', f.image]]) {
    assert.equal((await f.invoke(['generate', ...args])).ok, false);
  }
  const promptFile = path.join(f.root, 'prompt.txt');
  await writeFile(promptFile, 'Exact words\nand spacing.');
  const result = await f.invoke(['generate', '--prompt-file', promptFile, '--output-dir', f.output]);
  assert.equal(result.ok, true);
  assert.equal(JSON.parse(f.calls[0][1].body).prompt, 'Exact words\nand spacing.');
});

test('dry-run validates edit inputs with no credential access, network or file writes', async (t) => {
  const f = await fixture(t);
  const before = await readdir(f.root);
  const result = await f.invoke(['edit', '--prompt', 'change sky', '--image', f.image, '--dry-run', '--output-dir', f.output], {
    env: new Proxy({}, { get() { throw new Error('Credentials accessed'); } }),
    home: () => { throw new Error('Home accessed'); },
  });
  assert.deepEqual(result, { ok: true, dryRun: true, command: 'edit', settings: { model: 'gpt-image-2.6-flare', size: 'auto', quality: 'medium', n: 1, output_format: 'png', background: 'auto' }, imageCount: 1 });
  assert.deepEqual(await readdir(f.root), before);
  assert.equal(f.calls.length, 0);
});

test('edit input count, type, size and regular-file constraints validate before calls', async (t) => {
  const f = await fixture(t);
  const invalid = path.join(f.root, 'invalid.png');
  await writeFile(invalid, 'not an image');
  const oversized = path.join(f.root, 'oversized.png');
  await writeFile(oversized, PNG);
  await truncate(oversized, 50 * 1024 * 1024 + 1);
  for (const images of [[], Array(17).fill(f.image), [f.home], [invalid], [oversized], [path.join(f.root, 'missing')]]) {
    const args = images.flatMap((item) => ['--image', item]);
    assert.equal((await f.invoke(['edit', '--prompt', 'fix', ...args, '--dry-run'])).ok, false);
  }
  assert.equal((await f.invoke(['edit', '--prompt', 'fix', ...Array(16).fill(f.image).flatMap((item) => ['--image', item]), '--dry-run'])).ok, true);
  assert.equal(f.calls.length, 0);
});

test('credentials precedence: process, explicit file, then fake home default', async (t) => {
  const f = await fixture(t);
  const explicit = path.join(f.root, 'credentials.env');
  await writeFile(explicit, '# test data\nOPENAI_API_KEY="explicit-fake-key"\nUNRELATED=unchanged\n');
  await mkdir(path.join(f.home, '.config', 'openai'), { recursive: true });
  await writeFile(path.join(f.home, '.config', 'openai', 'credentials.env'), "OPENAI_API_KEY='default-fake-key'\n");
  assert.equal((await f.generate(['--credentials-file', path.join(f.root, 'missing')])).ok, true);
  assert.equal(f.calls.at(-1)[1].headers.Authorization, `Bearer ${KEY}`);
  const env = { OPENAI_API_KEY: '  ', UNRELATED: 'original' };
  assert.equal((await f.generate(['--credentials-file', explicit], { env })).ok, true);
  assert.equal(f.calls.at(-1)[1].headers.Authorization, 'Bearer explicit-fake-key');
  assert.deepEqual(env, { OPENAI_API_KEY: '  ', UNRELATED: 'original' });
  assert.equal((await f.generate([], { env: {} })).ok, true);
  assert.equal(f.calls.at(-1)[1].headers.Authorization, 'Bearer default-fake-key');
  assert.equal((await f.generate(['--credentials-file', path.join(f.root, 'missing')], { env: {} })).ok, false);
});

test('missing and empty credentials fail without network or output writes', async (t) => {
  const f = await fixture(t);
  assert.equal((await f.generate([], { env: {} })).ok, false);
  const credentials = path.join(f.root, 'empty.env');
  await writeFile(credentials, 'OPENAI_API_KEY=""\n');
  assert.equal((await f.generate(['--credentials-file', credentials], { env: {} })).ok, false);
  assert.equal(f.calls.length, 0);
  assert.ok(!(await readdir(f.root)).includes('output'));
});

test('generation JSON has approved settings, fixed origin, POST and redirect:error', async (t) => {
  const f = await fixture(t);
  const result = await f.generate(['--complexity', 'low', '--quality', 'high', '--size', '1536x1024', '--background', 'transparent']);
  assert.equal(result.ok, true);
  const [url, request] = f.calls[0];
  assert.equal(url, 'https://api.openai.com/v1/images/generations');
  assert.equal(request.method, 'POST');
  assert.equal(request.redirect, 'error');
  assert.equal(request.headers['Content-Type'], 'application/json');
  assert.ok(request.signal instanceof AbortSignal);
  assert.deepEqual(JSON.parse(request.body), { model: 'gpt-image-2.6-flare', size: '1536x1024', quality: 'high', n: 1, output_format: 'png', background: 'transparent', complexity: 'low', prompt: 'a friendly robot' });
});

test('edit uses multipart image[] and sanitized source names, without manual content-type', async (t) => {
  const f = await fixture(t);
  const result = await f.invoke(['edit', '--prompt', 'Keep exact lettering', '--image', f.image, '--image', f.image, '--output-dir', f.output]);
  assert.equal(result.ok, true);
  const [url, request] = f.calls[0];
  assert.equal(url, 'https://api.openai.com/v1/images/edits');
  assert.ok(request.body instanceof FormData);
  assert.equal(request.headers['Content-Type'], undefined);
  assert.equal(request.body.get('prompt'), 'Keep exact lettering');
  assert.equal(request.body.get('n'), '1');
  assert.equal(request.body.get('complexity'), null);
  const images = request.body.getAll('image[]');
  assert.equal(images.length, 2);
  assert.equal(images[0].type, 'image/png');
  assert.equal(images[0].name, 'input-1.png');
  assert.deepEqual(Buffer.from(await images[0].arrayBuffer()), PNG);
});

test('exclusive output collision preserves existing data and metadata records approved fields', async (t) => {
  const f = await fixture(t);
  await mkdir(f.output);
  await writeFile(path.join(f.output, 'gpt-image-collision.png'), 'preserve');
  const ids = ['probe', 'collision', 'newimage', 'metadata'];
  const result = await f.generate([], {
    randomUUID: () => ids.shift(),
    fetch: async () => resultBody(undefined, { total_tokens: 9, input_tokens_details: { image_tokens: 3 }, secret: KEY, raw: 'omit' }),
  });
  assert.equal(result.ok, true);
  assert.equal(await readFile(path.join(f.output, 'gpt-image-collision.png'), 'utf8'), 'preserve');
  assert.deepEqual(await readFile(result.files[0]), PNG);
  const metadata = JSON.parse(await readFile(result.metadata, 'utf8'));
  assert.equal(metadata.prompt, 'a friendly robot');
  assert.deepEqual(metadata.files, result.files);
  assert.deepEqual(metadata.usage, { total_tokens: 9, input_tokens_details: { image_tokens: 3 } });
  assert.equal(metadata.model, 'gpt-image-2.6-flare');
  assert.deepEqual((await readdir(f.output)).sort(), ['gpt-image-collision.png', 'gpt-image-metadata.json', 'gpt-image-newimage.png']);
});

test('credentials echoed in prompt, usage or errors never reach results or metadata', async (t) => {
  const f = await fixture(t);
  const secret = 'fake-credential-"with\\special\ncharacters';
  const args = ['generate', '--prompt', `Draw ${secret} twice ${secret} and sk-anotherSecret`, '--output-dir', f.output];
  const result = await f.invoke(args, { env: { OPENAI_API_KEY: secret }, fetch: async () => resultBody(undefined, { secret, total_tokens: 1 }) });
  assert.equal(result.ok, true);
  const metadata = await readFile(result.metadata, 'utf8');
  assert.ok(!metadata.includes('with'));
  assert.ok(!metadata.includes('sk-anotherSecret'));
  assert.equal(JSON.parse(metadata).prompt, 'Draw [REDACTED] twice [REDACTED] and [REDACTED]');
  for (const fetch of [async () => { throw new Error(`Bearer ${secret}`); }, async () => new Response(JSON.stringify({ error: { message: secret } }), { status: 401 }), async () => ({ ok: true, status: 200, json: async () => { throw new Error(secret); } })]) {
    const failure = await f.invoke(args, { env: { OPENAI_API_KEY: secret }, fetch });
    assert.equal(failure.ok, false);
    assert.ok(!JSON.stringify(failure).includes('with'));
    assert.ok(!JSON.stringify(failure).includes('Bearer'));
  }
});

test('429 retries are bounded to two and Retry-After is capped', async (t) => {
  const f = await fixture(t);
  const waits = [];
  let calls = 0;
  const result = await f.generate([], {
    fetch: async () => { calls++; return new Response('secret body', { status: 429, headers: { 'Retry-After': '99999999' } }); },
    sleep: async (ms) => waits.push(ms),
  });
  assert.equal(result.ok, false);
  assert.equal(calls, 3);
  assert.deepEqual(waits, [30_000, 30_000]);
  assert.ok(!JSON.stringify(result).includes('secret body'));
});

test('429 handles date, missing and invalid Retry-After and can then succeed', async (t) => {
  const f = await fixture(t);
  const now = Date.UTC(2026, 0, 1);
  for (const [header, expected] of [[new Date(now + 5000).toUTCString(), 5000], ['invalid', 1000], [null, 1000], ['-2', 0]]) {
    let calls = 0;
    const waits = [];
    const result = await f.generate([], { now: () => now, fetch: async () => ++calls === 1 ? new Response('', { status: 429, headers: header === null ? {} : { 'Retry-After': header } }) : resultBody(), sleep: async (ms) => waits.push(ms) });
    assert.equal(result.ok, true);
    assert.equal(calls, 2);
    assert.deepEqual(waits, [expected]);
  }
});

test('network errors, 5xx, redirects and non-429 failures never retry', async (t) => {
  const f = await fixture(t);
  for (const status of [400, 401, 403, 408, 500, 502, 503, 302, 'network']) {
    let calls = 0;
    const result = await f.generate([], { fetch: async () => { calls++; if (status === 'network') throw new Error(KEY); return new Response(KEY, { status }); } });
    assert.equal(result.ok, false);
    assert.equal(calls, 1);
    assert.ok(!JSON.stringify(result).includes(KEY));
  }
});

test('deadline includes stalled fetch and body read and never retries either', async (t) => {
  const f = await fixture(t);
  for (const stage of ['fetch', 'body']) {
    let calls = 0;
    let signal;
    const result = await f.generate([], { deadlineMs: 15, fetch: async (_url, request) => {
      calls++;
      signal = request.signal;
      if (stage === 'fetch') return new Promise(() => {});
      return { status: 200, ok: true, json: () => new Promise(() => {}) };
    } });
    assert.equal(result.ok, false);
    assert.match(result.error, /deadline/);
    assert.equal(calls, 1);
    assert.equal(signal.aborted, true);
  }
});

test('malformed, missing, empty and wrong-format responses fail honestly', async (t) => {
  const f = await fixture(t);
  for (const data of [undefined, [], [{}], [{ b64_json: '' }], [{ b64_json: '!!!!' }], [{ b64_json: 'aGVsbG8=' }], [{ b64_json: '/9j/AA==' }]]) {
    const result = await f.generate([], { fetch: async () => new Response(JSON.stringify({ data })) });
    assert.equal(result.ok, false);
    assert.deepEqual(result.files, []);
  }
});

test('partial successful image saves are preserved and reported after malformed later output', async (t) => {
  const f = await fixture(t);
  const result = await f.generate(['--count', '2'], { fetch: async () => resultBody([{ b64_json: PNG.toString('base64') }, { b64_json: 'bad' }]) });
  assert.equal(result.ok, false);
  assert.equal(result.files.length, 1);
  assert.deepEqual(await readFile(result.files[0]), PNG);
  assert.deepEqual(await readdir(f.output), [path.basename(result.files[0])]);
});

test('unexpected result count preserves and reports saved files', async (t) => {
  const f = await fixture(t);
  const result = await f.generate(['--count', '2']);
  assert.equal(result.ok, false);
  assert.match(result.error, /count/);
  assert.equal(result.files.length, 1);
});

test('unwritable output directory is detected before network', async (t) => {
  const f = await fixture(t);
  const result = await f.invoke(['generate', '--prompt', 'x', '--output-dir', f.image]);
  assert.equal(result.ok, false);
  assert.equal(f.calls.length, 0);
});

test('metadata collision exhaustion reports the images already saved', async (t) => {
  const f = await fixture(t);
  await mkdir(f.output);
  const existing = path.join(f.output, 'gpt-image-taken.json');
  await writeFile(existing, 'preserved metadata');
  let ids = 0;
  const result = await f.generate([], { randomUUID: () => ['probe', 'image'][ids++] ?? 'taken' });
  assert.equal(result.ok, false);
  assert.equal(result.files.length, 1);
  assert.deepEqual(await readFile(result.files[0]), PNG);
  assert.equal(await readFile(existing, 'utf8'), 'preserved metadata');
  assert.match(result.error, /collision/);
});

test('deadline also bounds injected retry waits and sends no further request', async (t) => {
  const f = await fixture(t);
  let calls = 0;
  const result = await f.generate([], {
    deadlineMs: 15,
    fetch: async () => { calls++; return new Response('', { status: 429 }); },
    sleep: async () => new Promise(() => {}),
  });
  assert.equal(result.ok, false);
  assert.match(result.error, /deadline/);
  assert.equal(calls, 1);
});

test('JPEG and WebP input signatures set correct multipart MIME types', async (t) => {
  const f = await fixture(t);
  const jpeg = path.join(f.root, 'camera.bin');
  const webp = path.join(f.root, 'drawing.bin');
  const jpegBytes = Buffer.from([255, 216, 255, 224]);
  const webpBytes = Buffer.from('RIFF0000WEBP0000');
  await writeFile(jpeg, jpegBytes);
  await writeFile(webp, webpBytes);
  const result = await f.invoke(['edit', '--prompt', 'combine', '--image', jpeg, '--image', webp, '--output-dir', f.output]);
  assert.equal(result.ok, true);
  assert.deepEqual(f.calls[0][1].body.getAll('image[]').map((image) => image.type), ['image/jpeg', 'image/webp']);
});

test('requested JPEG and WebP outputs retain their selected extensions and bytes', async (t) => {
  const f = await fixture(t);
  for (const [format, bytes] of [['jpeg', Buffer.from([255, 216, 255, 224])], ['webp', Buffer.from('RIFF0000WEBP0000')]]) {
    const result = await f.generate(['--format', format], { fetch: async () => resultBody([{ b64_json: bytes.toString('base64') }]) });
    assert.equal(result.ok, true);
    assert.equal(path.extname(result.files[0]), `.${format}`);
    assert.deepEqual(await readFile(result.files[0]), bytes);
  }
});


test('large image responses save without regex stack exhaustion', async (t) => {
  const f = await fixture(t);
  const bytes = Buffer.alloc(6 * 1024 * 1024);
  PNG.copy(bytes);
  const result = await f.generate([], { fetch: async () => resultBody([{ b64_json: bytes.toString('base64') }]) });
  assert.equal(result.ok, true);
  assert.deepEqual(await readFile(result.files[0]), bytes);
});

test('Windows CLI accepts lowercase drive and path spelling', { skip: process.platform !== 'win32' }, () => {
  const script = fileURLToPath(new URL('../skills/gpt-image/scripts/gpt-image.mjs', import.meta.url));
  for (const spelling of [script, script.toLowerCase()]) {
    const result = spawnSync(process.execPath, [spelling, '--help'], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /Usage:/);
  }
});
