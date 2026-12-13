import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import os from 'node:os';
import path from 'node:path';
import { run, MODEL } from '../skills/nb3-image/scripts/nb3-image.mjs';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a9xkAAAAASUVORK5CYII=', 'base64');
const KEY = 'fake-gemini-key-isolated-tests';
const image = () => ({ type: 'image', mime_type: 'image/png', data: PNG.toString('base64') });
const payload = (blocks = [image()], extra = {}) => ({ id: 'test-interaction', status: 'completed', steps: [{ type: 'model_output', content: blocks }], ...extra });
const response = (body = payload()) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } });

async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'nb3-image-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const home = path.join(root, 'home');
  await mkdir(home);
  const output = path.join(root, 'output');
  const source = path.join(root, 'source.png');
  await writeFile(source, PNG);
  const calls = [];
  const invoke = (args, overrides = {}) => run([...args, '--output-dir', output], {
    env: { GEMINI_API_KEY: KEY }, home: () => home,
    fetch: async (...args) => { calls.push(args); return response(); }, ...overrides,
  });
  const generate = (args = [], overrides = {}) => invoke(['generate', '--prompt', 'a watercolor fox', ...args], overrides);
  const json = async (name, data) => { const filename = path.join(root, name); await writeFile(filename, JSON.stringify(data)); return filename; };
  return { root, home, output, source, calls, invoke, generate, json };
}

test('NB3 help and dry run never read credentials, request, or write outputs', async (t) => {
  const f = await fixture(t);
  assert.equal((await run(['--help'])).ok, true);
  const dry = await f.generate(['--dry-run', '--background', 'transparent'], { env: {}, home: () => { throw Error('must not read credentials'); } });
  assert.equal(dry.ok, true);
  assert.equal(dry.settings.response_format.background, 'transparent');
  assert.equal(dry.settings.response_format.mime_type, 'image/png');
  assert.equal(dry.settings.response_format.image_size, '1K');
  assert.equal(dry.settings.generation_config.thinking_level, 'medium');
  assert.equal(dry.settings.store, false);
  assert.equal(f.calls.length, 0);
  await assert.rejects(readdir(f.output), { code: 'ENOENT' });
});

test('NB3 sends fixed endpoint/key header with stateless PNG defaults and persists outputs', async (t) => {
  const f = await fixture(t);
  const result = await f.generate();
  assert.equal(result.ok, true);
  const [url, request] = f.calls[0];
  assert.equal(url, 'https://generativelanguage.googleapis.com/v1beta/interactions');
  assert.equal(request.redirect, 'error');
  assert.equal(request.headers['x-goog-api-key'], KEY);
  assert.equal(request.headers['Api-Revision'], '2026-05-20');
  const body = JSON.parse(request.body);
  assert.equal(body.model, MODEL);
  assert.equal(body.store, false);
  assert.equal(body.response_format.delivery, undefined);
  assert.equal(body.tools, undefined);
  assert.deepEqual(await readFile(result.files[0]), PNG);
  const record = JSON.parse(await readFile(result.metadata));
  assert.equal(record.request.input[0].text, 'a watercolor fox');
  assert.ok(!(await readFile(result.metadata, 'utf8')).includes(KEY));
});

test('NB3 preserves prompt-file text exactly and omits source base64 from metadata', async (t) => {
  const f = await fixture(t);
  const text = 'Print "Steve\'s camp"\nLiteral $HOME and `code`.\n';
  const prompt = path.join(f.root, 'prompt.txt');
  await writeFile(prompt, text);
  const result = await f.invoke(['generate', '--prompt-file', prompt, '--image', f.source]);
  assert.equal(result.ok, true);
  const body = JSON.parse(f.calls[0][1].body);
  assert.equal(body.input[1].text, text);
  assert.equal(body.input[0].mime_type, 'image/png');
  const record = JSON.parse(await readFile(result.metadata));
  assert.equal(record.request.input[0].data, '[omitted from metadata]');
});

test('NB3 reads home credentials as data, process key takes precedence, explicit bad file fails', async (t) => {
  const f = await fixture(t);
  const directory = path.join(f.home, '.config', 'gemini');
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, 'credentials.env'), 'UNRELATED="$(never execute)"\nGEMINI_API_KEY="home-key"\n');
  assert.equal((await f.generate([], { env: {} })).ok, true);
  assert.equal(f.calls[0][1].headers['x-goog-api-key'], 'home-key');
  const missing = path.join(f.root, 'missing.env');
  assert.equal((await f.generate(['--credentials-file', missing], { env: {} })).ok, false);
  assert.equal(f.calls.length, 1);
  assert.equal((await f.generate(['--credentials-file', missing])).ok, true);
  assert.equal(f.calls[1][1].headers['x-goog-api-key'], KEY);
  const other = path.join(f.root, 'explicit.env');
  await writeFile(other, 'GEMINI_API_KEY=explicit-key\n');
  assert.equal((await f.generate(['--credentials-file', other], { env: {} })).ok, true);
  assert.equal(f.calls[2][1].headers['x-goog-api-key'], 'explicit-key');
});

test('NB3 passes newer authorization keys unchanged and redacts both Google key formats', async (t) => {
  const f = await fixture(t);
  const authKey = 'AQ.fake-authorization-key.with-dots_for-tests';
  const otherKey = 'AQ.other-test-only-key.with-dots';
  const standardKey = 'AIzaFakeTestOnlyKey';
  const result = await f.generate([], { env: { GEMINI_API_KEY: authKey }, fetch: async (_url, request) => {
    assert.equal(request.headers['x-goog-api-key'], authKey);
    return response(payload([{ type: 'text', text: `${authKey} ${otherKey} ${standardKey}` }, image()]));
  } });
  assert.equal(result.ok, true);
  const metadata = await readFile(result.metadata, 'utf8');
  for (const key of [authKey, otherKey, standardKey]) assert.ok(!metadata.includes(key));
});

test('NB3 validates command combinations before contacting the API', async (t) => {
  const f = await fixture(t);
  const invalid = [
    ['generate', '--prompt', 'fox', '--format', 'jpeg', '--background', 'transparent'],
    ['generate', '--prompt', 'fox', '--prompt', 'again'],
    ['generate', '--prompt', 'fox', '--model', 'something-else'],
    ['generate', '--prompt', 'fox', '--size', '512'],
    ['generate', '--prompt', 'fox', '--timeout', '3601'],
    ['generate', '--prompt', 'fox', '--image', f.root],
    ['generate', '--prompt', 'fox', '--previous', 'abc'],
    ['edit', '--prompt', 'fox'],
    ['layers', '--image', f.source, '--background', 'transparent'],
    ['layers', '--image', f.source, '--format', 'jpeg'],
    ['segment', '--image', f.source, '--prompt', 'fox', '--background', 'opaque'],
    ['depth', '--image', f.source, '--image', f.source],
    ['upscale', '--image', f.source, '--prompt', 'fox'],
    ['upscale', '--image', f.source, '--aspect-ratio', '1:1'],
    ['upscale', '--image', f.source, '--thinking', 'high'],
    ['upscale', '--image', f.source, '--size', '1K'],
    ['svg', '--prompt', 'poster', '--search', 'web'],
    ['edit', '--image', f.source, '--prompt', 'fox', '--previous', 'abc'],
    ['get', '--interaction', '../../other'],
    ['batch-status', '--batch', 'https://example.com'],
    ['batch-status', '--batch', 'batches/../../other'],
  ];
  for (const args of invalid) assert.equal((await f.invoke([...args, '--dry-run'])).ok, false, args.join(' '));
  assert.equal(f.calls.length, 0);
});

test('NB3 supports all documented ratios and rejects duplicate/too many inputs', async (t) => {
  const f = await fixture(t);
  for (const ratio of ['1:1', '1:8', '8:1', '1:4', '4:1', '21:9', '9:16']) assert.equal((await f.generate(['--aspect-ratio', ratio, '--dry-run'])).ok, true);
  assert.equal((await f.generate([...Array.from({ length: 15 }, () => ['--image', f.source]).flat(), '--dry-run'])).ok, false);
  assert.equal((await f.generate(['--dry-run', '--dry-run'])).ok, false);
});

test('NB3 hard-mask edit sends correct annotations and checks PNG dimensions', async (t) => {
  const f = await fixture(t);
  const mask = path.join(f.root, 'mask.png');
  await writeFile(mask, PNG);
  const args = ['edit', '--image', f.source, '--mask', mask, '--prompt', 'change the mug'];
  assert.equal((await f.invoke(args)).ok, true);
  const body = JSON.parse(f.calls[0][1].body);
  assert.deepEqual(body.input.slice(0, 2).map((item) => item.annotations[0].reference_type), ['base_image', 'mask']);
  const different = Buffer.from(PNG);
  different.writeUInt32BE(2, 16);
  await writeFile(mask, different);
  assert.match((await f.invoke([...args, '--dry-run'])).error, /dimensions/);
});

test('NB3 layers saves all images and interleaved labels in correct order', async (t) => {
  const f = await fixture(t);
  const result = await f.invoke(['layers', '--image', f.source, '--prompt', 'background, cabin, trees'], {
    fetch: async (_url, request) => {
      const body = JSON.parse(request.body);
      assert.equal(body.generation_config.thinking_level, 'high');
      assert.equal(body.generation_config.image_config, undefined);
      assert.equal(body.response_format.background, 'auto');
      assert.match(body.input[1].text, /background, cabin, trees/);
      return response(payload([{ type: 'text', text: 'Background' }, image(), { type: 'text', text: 'Cabin' }, image(), image()]));
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.files.length, 3);
  result.files.forEach((filename, index) => assert.match(filename, new RegExp(`layer-${index}\\.png$`)));
  const record = JSON.parse(await readFile(result.metadata));
  assert.deepEqual(record.output.map((item) => item.type), ['text', 'image', 'text', 'image', 'image']);
});

test('NB3 segment, instance, depth and normals presets encode distinct outputs', async (t) => {
  const f = await fixture(t);
  for (const [command, expected] of [['segment', /transparent RGBA/], ['instances', /distinct solid RGB/], ['depth', /27\.4m/], ['normals', /R=\(1-nx\)/]]) {
    assert.equal((await f.invoke([command, '--image', f.source, '--prompt', 'subject'])).ok, true);
    const body = JSON.parse(f.calls.at(-1)[1].body);
    assert.match(body.input[1].text, expected);
    assert.equal(body.response_format.mime_type, 'image/png');
    assert.equal(body.response_format.background, command === 'segment' ? 'transparent' : 'auto');
  }
});

test('NB3 upscale sends only images and explicit task without prompt, ratio or thinking', async (t) => {
  const f = await fixture(t);
  assert.equal((await f.invoke(['upscale', '--image', f.source, '--image', f.source, '--size', '4K'], { fetch: async (...args) => { f.calls.push(args); return response(payload([image(), image()])); } })).ok, true);
  const body = JSON.parse(f.calls[0][1].body);
  assert.ok(body.input.every((item) => item.type === 'image'));
  assert.deepEqual(body.generation_config, { image_config: { task: 'upscale' } });
  assert.equal(body.response_format.aspect_ratio, undefined);
  assert.equal(body.response_format.background, undefined);
});

test('NB3 SVG saves editable document and flattened preview without executing either', async (t) => {
  const f = await fixture(t);
  const svg = '<svg xmlns="http://www.w3.org/2000/svg"><g><text>Jazz</text></g></svg>';
  const result = await f.invoke(['svg', '--prompt', 'Jazz poster'], { fetch: async (_url, request) => {
    assert.equal(JSON.parse(request.body).generation_config.image_config.task, 'svg_layering');
    return response(payload([{ type: 'image', mime_type: 'image/svg+xml', data: Buffer.from(svg).toString('base64') }, image()]));
  } });
  assert.equal(result.ok, true);
  assert.equal(result.files.length, 2);
  assert.equal(await readFile(result.files[0], 'utf8'), svg);
});

test('NB3 reports missing workflow deliverables while preserving available assets', async (t) => {
  const f = await fixture(t);
  for (const args of [
    ['upscale', '--image', f.source, '--image', f.source],
    ['svg', '--prompt', 'poster'],
    ['layers', '--image', f.source],
  ]) {
    const result = await f.invoke(args);
    assert.equal(result.ok, false);
    assert.equal(result.files.length, 1);
    assert.ok(result.metadata);
  }
});

test('NB3 session and previous interaction are explicit, retrieve never creates generation', async (t) => {
  const f = await fixture(t);
  assert.equal((await f.generate(['--session'])).ok, true);
  assert.equal(JSON.parse(f.calls[0][1].body).store, true);
  assert.equal((await f.invoke(['edit', '--previous', 'last-turn', '--session', '--prompt', 'new pose'])).ok, true);
  assert.equal(JSON.parse(f.calls[1][1].body).previous_interaction_id, 'last-turn');
  assert.equal((await f.invoke(['get', '--interaction', 'last-turn'])).ok, true);
  assert.equal(f.calls[2][1].method, 'GET');
  assert.ok(f.calls[2][0].endsWith('/interactions/last-turn'));
  assert.equal((await f.invoke(['upscale', '--previous', 'last-turn', '--size', '4K'])).ok, true);
  assert.equal(JSON.parse(f.calls[3][1].body).input, undefined);
});

test('NB3 search preserves grounding and uses exact selected search types', async (t) => {
  const f = await fixture(t);
  const grounding = { type: 'google_search_result', search_suggestions: '<div>Attribution</div>', sources: [{ uri: 'https://example.com' }] };
  const result = await f.generate(['--search', 'both'], { fetch: async (_url, request) => {
    assert.deepEqual(JSON.parse(request.body).tools, [{ type: 'google_search', search_types: ['web_search', 'image_search'] }]);
    return response(payload([image()], { steps: [grounding, { type: 'model_output', content: [image()] }] }));
  } });
  assert.equal(result.ok, true);
  assert.deepEqual(JSON.parse(await readFile(result.metadata)).grounding, [grounding]);
});

test('NB3 supports inline video and YouTube reference and rejects unsafe video URIs', async (t) => {
  const f = await fixture(t);
  const video = path.join(f.root, 'clip.mp4');
  await writeFile(video, Buffer.from('synthetic video bytes; no decoder used'));
  assert.equal((await f.generate(['--video', video])).ok, true);
  assert.equal(JSON.parse(f.calls[0][1].body).input[0].type, 'video');
  assert.equal((await f.generate(['--video-uri', 'https://www.youtube.com/watch?v=abc'])).ok, true);
  for (const uri of ['file:///etc/passwd', 'http://youtube.com/a', 'https://youtube.com.evil.test/a', 'https://user:pass@youtube.com/a']) assert.equal((await f.generate(['--video-uri', uri, '--dry-run'])).ok, false);
});

test('NB3 advanced JSON enforces model/task boundaries and handles invalid JSON', async (t) => {
  const f = await fixture(t);
  const valid = await f.json('request.json', { input: 'fox', response_format: { type: 'image', delivery: 'inline' } });
  assert.equal((await f.invoke(['request', '--request-file', valid])).ok, true);
  assert.equal(JSON.parse(f.calls[0][1].body).model, MODEL);
  for (const body of [
    { model: 'another-model', input: 'x' },
    { agent: 'agent', input: 'x' },
    { stream: true, input: 'x' },
    { input: 'x', generation_config: { max_output_tokens: 100 } },
    { input: 'x', generation_config: { image_config: { task: 'upscale' } } },
    { input: 'x', previous_interaction_id: 'id', generation_config: { image_config: { task: 'svg_layering' } } },
    { input: 'x', response_format: { type: 'image', background: 'transparent', mime_type: 'image/jpeg' } },
  ]) {
    await writeFile(valid, JSON.stringify(body));
    assert.equal((await f.invoke(['request', '--request-file', valid, '--dry-run'])).ok, false);
  }
  await writeFile(valid, '{bad json');
  assert.equal((await f.invoke(['request', '--request-file', valid, '--dry-run'])).ok, false);
});

test('NB3 rejects oversized serialized request before credential lookup or transport', async (t) => {
  const f = await fixture(t);
  const prompt = path.join(f.root, 'big.txt');
  await writeFile(prompt, 'x'.repeat(20_000_000));
  const result = await f.invoke(['generate', '--prompt-file', prompt], { env: {}, home: () => { throw Error('credentials should not be read'); } });
  assert.equal(result.ok, false);
  assert.match(result.error, /20MB/);
  assert.equal(f.calls.length, 0);
});

test('NB3 never retries HTTP errors or leaks remote bodies/transport exceptions', async (t) => {
  const f = await fixture(t);
  for (const status of [401, 403, 429, 500, 503]) {
    let calls = 0;
    const result = await f.generate([], { fetch: async () => { calls++; return new Response(`secret ${KEY}`, { status }); } });
    assert.equal(calls, 1);
    assert.equal(result.ok, false);
    assert.match(result.error, new RegExp(`HTTP ${status}`));
    assert.ok(!JSON.stringify(result).includes(KEY));
  }
  const result = await f.generate([], { fetch: async () => { throw Error(`sensitive ${KEY}`); } });
  assert.ok(!JSON.stringify(result).includes(KEY));
});

test('NB3 reports actionable provider error fields with credential redaction', async (t) => {
  const f = await fixture(t);
  const result = await f.generate([], { fetch: async () => new Response(JSON.stringify({ error: { status: 'INVALID_ARGUMENT', message: `Unsupported image setting ${KEY}`, details: [{ private: 'never print this field' }] } }), { status: 400 }) });
  assert.equal(result.ok, false);
  assert.match(result.error, /HTTP 400 \(INVALID_ARGUMENT\): Unsupported image setting \[REDACTED\]/);
  assert.ok(!result.error.includes('never print this field'));
  assert.ok(!JSON.stringify(result).includes(KEY));
});

test('NB3 deadline covers response-body consumption', async (t) => {
  const f = await fixture(t);
  const result = await f.generate([], { deadlineMs: 15, fetch: async () => new Response(new ReadableStream({ start() {} })) });
  assert.equal(result.ok, false);
  assert.match(result.error, /deadline/);
});

test('NB3 malformed and remote assets fail without fetching URLs, keeping saved partials', async (t) => {
  const f = await fixture(t);
  let calls = 0;
  const result = await f.generate([], { fetch: async () => { calls++; return response(payload([image(), { type: 'image', mime_type: 'image/png', uri: 'https://evil.test/image' }])); } });
  assert.equal(result.ok, false);
  assert.equal(result.files.length, 1);
  assert.equal(calls, 1);
  assert.deepEqual(await readFile(result.files[0]), PNG);
  for (const block of [{ ...image(), data: '!!!!' }, { ...image(), mime_type: 'image/jpeg' }, { type: 'image', mime_type: 'image/svg+xml', data: Buffer.from('not svg').toString('base64') }]) assert.equal((await f.generate([], { fetch: async () => response(payload([block])) })).ok, false);
});

test('NB3 text-only responses save diagnostic metadata and return a useful failure', async (t) => {
  const f = await fixture(t);
  const result = await f.generate([], { fetch: async () => response(payload([{ type: 'text', text: `Cannot comply ${KEY}` }])) });
  assert.equal(result.ok, false);
  assert.ok(result.metadata);
  const record = await readFile(result.metadata, 'utf8');
  assert.ok(!record.includes(KEY));
  assert.ok(record.includes('[REDACTED]'));
});

test('NB3 collision handling preserves existing assets and filenames stay in output', async (t) => {
  const f = await fixture(t);
  await mkdir(f.output);
  const existing = path.join(f.output, 'nb3-fixed-asset-0.png');
  await writeFile(existing, 'original');
  let index = 0;
  const result = await f.generate([], { randomUUID: () => index++ < 2 ? 'fixed' : `unique-${index}` });
  assert.equal(result.ok, true);
  assert.equal(await readFile(existing, 'utf8'), 'original');
  const second = await f.generate([], { randomUUID: () => '../../escape' });
  assert.equal(second.ok, true);
  assert.equal(path.dirname(second.files[0]), f.output);
});

const batchBody = () => ({ batch: { display_name: 'offline-tests', input_config: { requests: { requests: [{ metadata: { key: 'fox' }, request: { contents: [{ parts: [{ text: 'fox' }] }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'] } } }] } } } });
const batchDone = (entries) => ({ name: 'batches/test-job', done: true, metadata: { state: 'JOB_STATE_SUCCEEDED' }, response: { inlinedResponses: { inlinedResponses: entries } } });
const batchImage = () => ({ candidates: [{ content: { parts: [{ text: 'Fox' }, { inlineData: { mimeType: 'image/png', data: PNG.toString('base64') } }] } }] });

test('NB3 batch submission/status/cancellation use fixed endpoints and retain job IDs', async (t) => {
  const f = await fixture(t);
  const filename = await f.json('batch.json', batchBody());
  const seen = [];
  const transport = async (url, req) => { seen.push([url, req]); return response({ name: 'batches/test-job', metadata: { state: 'JOB_STATE_PENDING' }, done: false }); };
  const result = await f.invoke(['batch-submit', '--request-file', filename], { fetch: transport });
  assert.equal(result.ok, true);
  assert.equal(result.batch, 'batches/test-job');
  assert.ok(seen[0][0].endsWith(`/models/${MODEL}:batchGenerateContent`));
  assert.equal((await f.invoke(['batch-status', '--batch', result.batch], { fetch: transport })).ok, true);
  assert.equal(seen[1][1].method, 'GET');
  assert.equal((await f.invoke(['batch-cancel', '--batch', result.batch], { fetch: transport })).ok, true);
  assert.equal(seen[2][1].method, 'POST');
  assert.ok(seen[2][0].endsWith('batches/test-job:cancel'));
});

test('NB3 batch collection maps successes and partial failures to request keys', async (t) => {
  const f = await fixture(t);
  const result = await f.invoke(['batch-collect', '--batch', 'batches/test-job'], { fetch: async () => response(batchDone([{ metadata: { key: 'fox' }, response: batchImage() }, { metadata: { key: 'failed' }, error: { message: KEY } }])) });
  assert.equal(result.ok, false);
  assert.equal(result.files.length, 1);
  const record = JSON.parse(await readFile(result.metadata));
  assert.deepEqual(record.batchResults, [{ index: 0, key: 'fox', error: false }, { index: 1, key: 'failed', error: true }]);
  assert.equal(record.output[1].request, 0);
  assert.ok(!JSON.stringify(record).includes(KEY));
});

test('NB3 collects result JSONL only from the fixed Google download endpoint', async (t) => {
  const f = await fixture(t);
  const seen = [];
  const result = await f.invoke(['batch-collect', '--batch', 'batches/test-job'], { fetch: async (url) => {
    seen.push(url);
    if (seen.length === 1) return response({ name: 'batches/test-job', done: true, metadata: { state: 'JOB_STATE_SUCCEEDED' }, response: { responsesFile: 'files/result-file' } });
    return new Response(JSON.stringify({ key: 'fox', response: batchImage() }) + '\n');
  } });
  assert.equal(result.ok, true);
  assert.equal(seen[1], 'https://generativelanguage.googleapis.com/download/v1beta/files/result-file:download?alt=media');
  const blocked = await f.invoke(['batch-collect', '--batch', 'batches/test-job'], { fetch: async () => response({ done: true, metadata: { state: 'JOB_STATE_SUCCEEDED' }, response: { responsesFile: 'https://evil.test' } }) });
  assert.equal(blocked.ok, false);
});

test('NB3 handles the REST batch output wrapper and camelCase input configuration', async (t) => {
  const f = await fixture(t);
  const inline = batchDone([{ response: batchImage() }]);
  inline.response = { output: inline.response };
  assert.equal((await f.invoke(['batch-collect', '--batch', 'batches/test-job'], { fetch: async () => response(inline) })).ok, true);
  const filename = await f.json('batch-file.json', { batch: { inputConfig: { fileName: 'files/input-file' } } });
  assert.equal((await f.invoke(['batch-submit', '--request-file', filename, '--dry-run'])).ok, true);
  await writeFile(filename, JSON.stringify({ ...batchBody(), batch: { ...batchBody().batch, model: 'other' } }));
  assert.equal((await f.invoke(['batch-submit', '--request-file', filename, '--dry-run'])).ok, false);
});

test('NB3 refuses pending batch collection and incomplete interactions without resubmitting', async (t) => {
  const f = await fixture(t);
  const pending = await f.invoke(['batch-collect', '--batch', 'batches/test-job'], { fetch: async () => response({ done: false, metadata: { state: 'JOB_STATE_PENDING' } }) });
  assert.equal(pending.ok, false);
  const incomplete = await f.generate([], { fetch: async () => response(payload([], { status: 'in_progress' })) });
  assert.equal(incomplete.ok, false);
  assert.equal(incomplete.interaction, 'test-interaction');
});

test('NB3 CLI entrypoint works from an unrelated working directory without credentials', () => {
  const script = fileURLToPath(new URL('../skills/nb3-image/scripts/nb3-image.mjs', import.meta.url));
  const result = spawnSync(process.execPath, [script, 'generate', '--prompt', 'fox', '--dry-run'], { cwd: os.tmpdir(), encoding: 'utf8', env: { ...process.env, GEMINI_API_KEY: '' } });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).dryRun, true);
});
