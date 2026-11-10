#!/usr/bin/env node
import { readFile, stat, mkdir, open, unlink, realpath } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { randomUUID } from 'node:crypto';

const ENDPOINT = 'https://api.openai.com/v1/images/';
const DEADLINE_MS = 300_000;
const MAX_RETRY_MS = 30_000;
const MIME = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' };
const VALUES = {
  version: ['2.5', '2.6'], variant: ['flare', 'sunburst'],
  size: ['auto', '1024x1024', '1536x1024', '1024x1536'],
  quality: ['low', 'medium', 'high', 'auto'], format: ['png', 'jpeg', 'webp'],
  background: ['auto', 'opaque', 'transparent'], complexity: ['low', 'medium', 'high'],
};
export const HELP = `Usage: node gpt-image.mjs generate|edit (--prompt TEXT | --prompt-file PATH) [options]
  --model gpt-image-{2.5|2.6}-{flare|sunburst}
  --version 2.5|2.6   --variant flare|sunburst
  --image PATH       Repeat 1..16 times for edit (PNG/JPEG/WebP, <=50MB each)
  --size auto|1024x1024|1536x1024|1024x1536
  --quality low|medium|high|auto   --count 1..10
  --format png|jpeg|webp   --background auto|opaque|transparent
  --complexity low|medium|high (2.6 only)
  --credentials-file PATH   --output-dir PATH   --dry-run   --help
Defaults: 2.6 Flare, one PNG, medium quality, auto size/background,
          ./output/gpt-image. Credentials: OPENAI_API_KEY, then credentials file,
          otherwise ~/.config/openai/credentials.env. No API key CLI flag.
`;

class InputError extends Error {}
const fail = (message) => { throw new InputError(message); };

function parse(argv) {
  if (argv.includes('--help')) return { help: true };
  const [command, ...args] = argv;
  if (!['generate', 'edit'].includes(command)) fail('Choose generate or edit; use --help for usage.');
  const options = { command, images: [] };
  const flags = new Set(['prompt', 'prompt-file', 'model', ...Object.keys(VALUES), 'count', 'credentials-file', 'output-dir']);
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (flag === '--dry-run') {
      if (options.dryRun) fail('Duplicate --dry-run.');
      options.dryRun = true;
      continue;
    }
    const name = flag.startsWith('--') ? flag.slice(2) : '';
    if (name !== 'image' && !flags.has(name)) fail('Unknown argument; use --help for supported flags.');
    const value = args[++i];
    if (!value || value.startsWith('--')) fail('Each value flag requires a value.');
    if (name === 'image') options.images.push(value);
    else {
      if (Object.hasOwn(options, name)) fail('Duplicate option.');
      options[name] = value;
    }
  }
  if (Object.hasOwn(options, 'prompt') === Object.hasOwn(options, 'prompt-file')) fail('Provide exactly one of --prompt or --prompt-file.');
  for (const [name, values] of Object.entries(VALUES)) {
    if (options[name] !== undefined && !values.includes(options[name])) fail(`Invalid --${name}.`);
  }
  const match = options.model?.match(/^gpt-image-(2\.[56])-(flare|sunburst)$/);
  if (options.model && !match) fail('Unsupported model ID.');
  if (match && ((options.version && match[1] !== options.version) || (options.variant && match[2] !== options.variant))) fail('Explicit model conflicts with version or variant.');
  const version = match?.[1] ?? options.version ?? '2.6';
  options.model = options.model ?? `gpt-image-${version}-${options.variant ?? 'flare'}`;
  if (options.complexity && version !== '2.6') fail('Complexity requires a 2.6 model.');
  if (options.count !== undefined && !/^(?:[1-9]|10)$/.test(options.count)) fail('Count must be an integer from 1 to 10.');
  options.count = Number(options.count ?? 1);
  options.format ??= 'png';
  options.quality ??= 'medium';
  options.size ??= 'auto';
  options.background ??= 'auto';
  if (options.background === 'transparent' && options.format === 'jpeg') fail('Transparent background requires PNG or WebP.');
  if (command === 'generate' && options.images.length) fail('Generation does not accept images.');
  if (command === 'edit' && (options.images.length < 1 || options.images.length > 16)) fail('Editing requires 1 to 16 images.');
  options.outputDir = path.resolve(options['output-dir'] ?? './output/gpt-image');
  return options;
}

function imageType(bytes) {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'png';
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'jpeg';
  if (bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return undefined;
}

async function validateInputs(options) {
  let prompt = options.prompt;
  if (options['prompt-file']) {
    try {
      if (!(await stat(options['prompt-file'])).isFile()) fail('Prompt file must be a readable regular file.');
      prompt = await readFile(options['prompt-file'], 'utf8');
    } catch { fail('Prompt file must be a readable regular file.'); }
  }
  if (!prompt.trim()) fail('Prompt must not be empty.');
  const images = [];
  for (const filename of options.images) {
    let bytes;
    try {
      const info = await stat(filename);
      if (!info.isFile() || info.size > 50 * 1024 * 1024) fail('Invalid image.');
      bytes = await readFile(filename);
    } catch { fail('Each image must be a readable regular file no larger than 50MB.'); }
    if (bytes.length > 50 * 1024 * 1024) fail('Image exceeds 50MB.');
    const type = imageType(bytes);
    if (!type) fail('Each image must contain PNG, JPEG or WebP data.');
    images.push({ bytes, type });
  }
  return { prompt, images };
}

async function credentials(options, env, home) {
  if (typeof env.OPENAI_API_KEY === 'string' && env.OPENAI_API_KEY.trim()) return env.OPENAI_API_KEY.trim();
  let data;
  try { data = parseEnv(await readFile(options['credentials-file'] ?? path.join(home(), '.config/openai/credentials.env'), 'utf8')); }
  catch { fail('Cannot read credentials file; set OPENAI_API_KEY or provide --credentials-file.'); }
  const key = data.OPENAI_API_KEY?.trim();
  if (!key) fail('No nonempty OPENAI_API_KEY configured.');
  return key;
}

// All returned strings (including prompts, paths and trusted transport failures)
// pass through this boundary. Never serialize exceptions or response bodies.
function redact(value, key) {
  if (typeof value === 'string') {
    let text = key ? value.split(key).join('[REDACTED]') : value;
    text = text.replace(/\bsk-[A-Za-z0-9_-]+/g, '[REDACTED]');
    return text;
  }
  if (Array.isArray(value)) return value.map((item) => redact(item, key));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, redact(item, key)]));
  return value;
}

function usageNumbers(value, depth = 0) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || depth > 3) return undefined;
  const result = {};
  for (const name of ['input_tokens', 'output_tokens', 'total_tokens', 'input_tokens_details', 'output_tokens_details', 'text_tokens', 'image_tokens']) {
    const item = value[name];
    if (typeof item === 'number' && Number.isFinite(item) && item >= 0) result[name] = item;
    else if (item && typeof item === 'object') {
      const nested = usageNumbers(item, depth + 1);
      if (nested && Object.keys(nested).length) result[name] = nested;
    }
  }
  return result;
}

async function exclusiveFile(directory, extension, bytes, id) {
  for (let attempt = 0; attempt < 10; attempt++) {
    // The ID dependency is trusted, but still cannot escape the output directory.
    const token = String(id()).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 100);
    if (!token) fail('Cannot generate output filename.');
    const filename = path.join(directory, `gpt-image-${token}.${extension}`);
    let handle;
    try { handle = await open(filename, 'wx', 0o600); }
    catch (error) {
      if (error.code === 'EEXIST') continue;
      fail('Cannot create output file.');
    }
    try { await handle.writeFile(bytes); }
    catch {
      await handle.close().catch(() => {});
      await unlink(filename).catch(() => {});
      fail('Cannot write output file.');
    }
    try { await handle.close(); }
    catch {
      await unlink(filename).catch(() => {});
      fail('Cannot finish output file.');
    }
    return filename;
  }
  fail('Output filename collision limit reached.');
}

function retryDelay(header, attempt, now) {
  if (header === null || header === undefined || header === '') return 1000 * (attempt + 1);
  const seconds = /^\d+(?:\.\d+)?$/.test(header) ? Number(header) * 1000 : Date.parse(header) - now();
  return Number.isFinite(seconds) ? Math.max(0, Math.min(MAX_RETRY_MS, seconds)) : 1000 * (attempt + 1);
}

/** Dependencies are trusted test/embedding hooks, never CLI options. */
export async function run(argv, dependencies = {}) {
  const files = [];
  let key;
  let timer;
  let metadata;
  try {
    const options = parse(argv);
    if (options.help) return { ok: true, help: HELP };
    const inputs = await validateInputs(options);
    const settings = { model: options.model, size: options.size, quality: options.quality, n: options.count, output_format: options.format, background: options.background };
    if (options.complexity) settings.complexity = options.complexity;
    if (options.dryRun) return { ok: true, dryRun: true, command: options.command, settings, imageCount: inputs.images.length };
    key = await credentials(options, dependencies.env ?? process.env, dependencies.home ?? homedir);
    await mkdir(options.outputDir, { recursive: true });
    const id = dependencies.randomUUID ?? randomUUID;
    const probe = await exclusiveFile(options.outputDir, 'tmp', '', id);
    await unlink(probe);
    const controller = new AbortController();
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => {
        reject(new InputError('Request deadline exceeded; the request may have been processed.'));
        controller.abort();
      }, dependencies.deadlineMs ?? DEADLINE_MS);
    });
    const withinDeadline = (operation) => Promise.race([Promise.resolve().then(operation), deadline]);
    const fetcher = dependencies.fetch ?? globalThis.fetch;
    const sleep = dependencies.sleep ?? ((ms, signal) => new Promise((resolve, reject) => {
      const done = () => { signal.removeEventListener('abort', abort); resolve(); };
      const waiting = setTimeout(done, ms);
      const abort = () => { clearTimeout(waiting); reject(new InputError('Request deadline exceeded.')); };
      signal.addEventListener('abort', abort, { once: true });
      if (signal.aborted) abort();
    }));
    let response;
    for (let attempt = 0; attempt <= 2; attempt++) {
      let body;
      const headers = { Authorization: `Bearer ${key}` };
      if (options.command === 'generate') {
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify({ ...settings, prompt: inputs.prompt });
      } else {
        body = new FormData();
        for (const [name, value] of Object.entries({ ...settings, prompt: inputs.prompt })) body.set(name, String(value));
        inputs.images.forEach(({ bytes, type }, index) => body.append('image[]', new Blob([bytes], { type: MIME[type] }), `input-${index + 1}.${type}`));
      }
      response = await withinDeadline(() => fetcher(`${ENDPOINT}${options.command === 'generate' ? 'generations' : 'edits'}`, { method: 'POST', headers, body, redirect: 'error', signal: controller.signal }));
      if (response.status !== 429 || attempt === 2) break;
      if (response.body?.cancel) await withinDeadline(() => response.body.cancel());
      await withinDeadline(() => sleep(retryDelay(response.headers.get('retry-after'), attempt, dependencies.now ?? Date.now), controller.signal));
    }
    if (!response.ok) fail(`Image API returned HTTP ${Number.isInteger(response.status) ? response.status : 'error'}; no further retries attempted.`);
    let payload;
    try { payload = await withinDeadline(() => response.json()); }
    catch (error) {
      if (error instanceof InputError) throw error;
      fail('Image API returned invalid JSON.');
    }
    clearTimeout(timer);
    if (!Array.isArray(payload?.data) || payload.data.length === 0) fail('Image API returned no images.');
    for (const item of payload.data) {
      const encoded = item?.b64_json;
      if (typeof encoded !== 'string' || encoded.length === 0 || encoded.length % 4 !== 0 || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded)) fail('Image API returned malformed base64 image data.');
      const bytes = Buffer.from(encoded, 'base64');
      if (bytes.toString('base64') !== encoded || imageType(bytes) !== options.format) fail('Image API returned invalid image data or an unexpected format.');
      files.push(await exclusiveFile(options.outputDir, options.format, bytes, id));
    }
    if (files.length !== options.count) fail('Image API returned an unexpected image count.');
    const record = redact({ prompt: inputs.prompt, command: options.command, model: options.model, settings, files, ...(usageNumbers(payload.usage) ? { usage: usageNumbers(payload.usage) } : {}) }, key);
    metadata = await exclusiveFile(options.outputDir, 'json', `${JSON.stringify(record, null, 2)}\n`, id);
    return redact({ ok: true, files, metadata }, key);
  } catch (error) {
    return redact({ ok: false, error: error instanceof InputError ? error.message : 'Operation failed; no automatic retry was attempted. Check local files or transport configuration.', files, ...(metadata ? { metadata } : {}) }, key);
  } finally { clearTimeout(timer); }
}

// Resolve linked installations too; fileURLToPath handles Windows drive letters.
if (process.argv[1] && await realpath(process.argv[1]).catch(() => '') === fileURLToPath(import.meta.url)) {
  const result = await run(process.argv.slice(2));
  if (result.help) process.stdout.write(result.help);
  else (result.ok ? process.stdout : process.stderr).write(`${JSON.stringify(result, null, 2)}\n`);
  if (!result.ok) process.exitCode = 1;
}
