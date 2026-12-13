#!/usr/bin/env node
import { readFile, stat, mkdir, open, unlink, realpath } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import { randomUUID } from 'node:crypto';

export const MODEL = 'gemini-nano-banana-3';
const ORIGIN = 'https://generativelanguage.googleapis.com';
const API = `${ORIGIN}/v1beta/`;
const MAX_REQUEST = 20_000_000;
const MAX_RESPONSE = 512 * 1024 * 1024;
const RATIOS = ['1:1', '1:4', '4:1', '1:8', '8:1', '2:3', '3:2', '3:4', '4:3', '4:5', '5:4', '9:16', '16:9', '21:9'];
const COMMANDS = ['generate', 'edit', 'layers', 'segment', 'instances', 'depth', 'normals', 'upscale', 'svg', 'request', 'get', 'batch-submit', 'batch-status', 'batch-collect', 'batch-cancel'];
const VALUES = { size: ['1K', '2K', '4K', '8K'], format: ['png', 'jpeg'], background: ['auto', 'opaque', 'transparent'], thinking: ['minimal', 'medium', 'high'], search: ['web', 'images', 'both'], 'aspect-ratio': RATIOS };
const COMMON = ['credentials-file', 'output-dir', 'timeout', 'dry-run'];
const IMAGE_FLAGS = ['prompt', 'prompt-file', 'image', 'mask', 'video', 'video-uri', 'previous', 'session', ...Object.keys(VALUES)];
const PRESETS = {
  layers: 'Decompose the source into 3 to 6 separate full-canvas registered PNG layers in back-to-front order. First return the fully inpainted background, then foreground elements on transparent canvases. Preserve exact original positions, scale, and canvas dimensions; do not re-center or crop. Describe the layer order.',
  segment: 'Extract the requested objects as separate full-canvas transparent RGBA PNG cutouts at their original positions and scale. Preserve fine edges and semitransparency. Remove visual selection markup from the output.',
  instances: 'Produce a pixel-aligned instance segmentation map. Give every individual object a distinct solid RGB color, background black. Use sharp boundaries without gradients, outlines, shading, or original texture.',
  depth: 'Produce a pixel-aligned metric depth map using a continuous rainbow gradient: black at 0m, dark red at 0.38m, red at 0.80m, orange at 1.28m, yellow at 1.83m, yellow-green at 2.47m, green at 3.23m, aquamarine at 4.14m, cyan at 5.28m, sky blue at 6.73m, blue at 8.71m, violet at 11.6m, magenta at 16.5m, pink at 27.4m, pale pink at 50m, and white at infinity. Blend smoothly, removing original colors, lighting, texture, and shadows.',
  normals: 'Generate a pixel-aligned camera-space 3D surface normal map (+x right, +y up, +z toward viewer). Encode R=(1-nx)/2*255, G=(1+ny)/2*255, B=(1+nz)/2*255. Camera-facing is (128,128,255); left-facing (255,128,128); right-facing (0,128,128); upward (128,255,128); downward (128,0,128). Blend smoothly across curves, removing lighting, shadows, and textures.',
};

export const HELP = `Usage: node nb3-image.mjs COMMAND [options]
Commands: generate, edit, layers, segment, instances, depth, normals, upscale, svg
  --prompt TEXT | --prompt-file PATH
  --image PATH                  Repeat up to 14 times, PNG/JPEG/WebP
  --mask PATH                   Binary PNG, edit only; white edits, black preserves
  --background auto|opaque|transparent   --format png|jpeg (default png)
  --size 1K|2K|4K|8K            Default 1K; upscale defaults 2K
  --aspect-ratio RATIO          1:1, 1:4, 4:1, 1:8, 8:1, 2:3, 3:2, 3:4, 4:3,
                                4:5, 5:4, 9:16, 16:9, 21:9; omitted matches source
  --thinking minimal|medium|high   --search web|images|both
  --video PATH | --video-uri URI   Video reference for generate (MP4/WebM/MOV)
  --session                     Opt into server-side storage for follow-up edits
  --previous INTERACTION_ID     Continue a stored edit or upscale
Advanced: request --request-file PATH (Interactions API JSON, fixed NB3 model)
          get --interaction ID (retrieve a stored interaction and its assets)
Batch:    batch-submit --request-file PATH (GenerateContent batch JSON, <=20MB)
          batch-status|batch-collect|batch-cancel --batch batches/ID
Common:   --credentials-file PATH   --output-dir PATH   --timeout SECONDS
          --dry-run   --help
Defaults: model ${MODEL}, one request, PNG, 1K, auto background,
          medium thinking (high for layers/maps), no search, store=false,
          600s deadline, ./output/nb3-image. Upscale accepts no prompt or ratio.
Credentials: GEMINI_API_KEY, then --credentials-file, otherwise
             ~/.config/gemini/credentials.env. No key argument. No retries.
`;

class SafeError extends Error {}
const fail = (message) => { throw new SafeError(message); };
const object = (value) => value && typeof value === 'object' && !Array.isArray(value);
const identifier = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{1,512}$/.test(value);

function parse(argv) {
  if (argv.includes('--help')) return { help: true };
  const [command, ...args] = argv;
  if (!COMMANDS.includes(command)) fail('Choose a supported command; use --help.');
  const batch = command.startsWith('batch-');
  const special = command === 'request' || command === 'get' || batch;
  const allowed = new Set([...COMMON, ...(special ? (['request', 'batch-submit'].includes(command) ? ['request-file'] : command === 'get' ? ['interaction'] : ['batch']) : IMAGE_FLAGS)]);
  const options = { command, images: [] };
  for (let i = 0; i < args.length; i++) {
    const name = args[i].startsWith('--') ? args[i].slice(2) : '';
    if (!allowed.has(name)) fail('Unknown or inapplicable option; use --help.');
    if (['dry-run', 'session'].includes(name)) {
      if (options[name]) fail('Duplicate option.');
      options[name] = true;
    } else {
      const value = args[++i];
      if (!value || value.startsWith('--')) fail('Each value flag requires a value.');
      if (name === 'image') options.images.push(value);
      else {
        if (Object.hasOwn(options, name)) fail('Duplicate option.');
        options[name] = value;
      }
    }
  }
  options.outputDir = path.resolve(options['output-dir'] ?? './output/nb3-image');
  if (options.timeout !== undefined && !/^[1-9]\d{0,3}$/.test(options.timeout)) fail('Timeout must be an integer from 1 to 3600 seconds.');
  options.timeout = Number(options.timeout ?? 600);
  if (options.timeout > 3600) fail('Timeout must be an integer from 1 to 3600 seconds.');
  if (special) {
    if (['request', 'batch-submit'].includes(command) && !options['request-file']) fail('Provide --request-file.');
    if (command === 'get' && !identifier(options.interaction)) fail('Provide a valid --interaction ID.');
    if (batch && command !== 'batch-submit' && !/^batches\/[A-Za-z0-9_-]{1,512}$/.test(options.batch ?? '')) fail('Provide --batch batches/ID.');
    return options;
  }
  for (const [name, values] of Object.entries(VALUES)) {
    if (options[name] !== undefined && !values.includes(options[name])) fail(`Invalid --${name}.`);
  }
  if (options.prompt !== undefined && options['prompt-file'] !== undefined) fail('Provide only one prompt source.');
  if (options.images.length + Number(Boolean(options.mask)) > 14) fail('At most 14 image inputs, including the mask, are supported.');
  if (options.previous && !identifier(options.previous)) fail('Invalid previous interaction ID.');
  if (options.previous && !['edit', 'upscale'].includes(command)) fail('--previous is available for edit and upscale.');
  if (options.previous && (options.images.length || options.mask)) fail('Use stored context or local images, not both.');
  if (options.mask && (command !== 'edit' || options.images.length !== 1)) fail('--mask requires edit with exactly one base --image.');
  if (command === 'upscale') {
    if (['prompt', 'prompt-file', 'aspect-ratio', 'thinking', 'search', 'background'].some((name) => options[name] !== undefined)) fail('Upscale accepts no prompt, ratio, thinking, search, or background override.');
    if (options.size === '1K') fail('Upscale target must be 2K, 4K, or 8K.');
  }
  const sourceRequired = ['edit', 'layers', 'segment', 'instances', 'depth', 'normals', 'upscale'].includes(command);
  if (sourceRequired && !options.images.length && !options.previous) fail('This command requires source images or supported stored context.');
  if (['layers', 'instances', 'depth', 'normals'].includes(command) && options.images.length !== 1) fail('This command requires exactly one source image.');
  if ((options.video || options['video-uri']) && command !== 'generate') fail('Video references are available for generate.');
  if (options.video && options['video-uri']) fail('Choose a local video or video URI.');
  if (command === 'layers' && options.background && options.background !== 'auto') fail('Layers requires background auto to preserve the inpainted base layer.');
  if (['layers', 'segment', 'instances', 'depth', 'normals', 'svg'].includes(command) && options.format === 'jpeg') fail('This workflow requires lossless PNG output.');
  if (command === 'segment' && options.background && options.background !== 'transparent') fail('Segment requires transparent output.');
  options.format ??= 'png';
  options.background ??= command === 'segment' ? 'transparent' : 'auto';
  if (options.background === 'transparent' && options.format !== 'png') fail('Transparent output requires PNG.');
  options.size ??= command === 'upscale' ? '2K' : '1K';
  options.thinking ??= ['layers', 'instances', 'depth', 'normals'].includes(command) ? 'high' : 'medium';
  if (command === 'svg' && options.search) fail('SVG layering does not support search.');
  return options;
}

export function imageType(bytes) {
  if (bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) && bytes.toString('ascii', 12, 16) === 'IHDR') return 'png';
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'jpeg';
  if (bytes.length >= 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'webp';
}

async function localFile(filename, limit = MAX_REQUEST) {
  try {
    const info = await stat(filename);
    if (!info.isFile() || info.size > limit) fail('Invalid file.');
    const bytes = await readFile(filename);
    if (!bytes.length || bytes.length > limit) fail('Invalid file.');
    return bytes;
  } catch { fail('Inputs must be nonempty readable regular files within the 20MB request limit.'); }
}

async function jsonFile(filename) {
  const bytes = await localFile(filename);
  try { return JSON.parse(bytes.toString('utf8')); }
  catch { fail('Request file must contain valid JSON.'); }
}

function validateRequest(body) {
  if (!object(body)) fail('Request body must be an object.');
  if (body.model !== undefined && body.model !== MODEL) fail('Request must use gemini-nano-banana-3.');
  if (['agent', 'stream', 'background'].some((name) => body[name])) fail('Agent, streaming, and background requests are not supported by this helper.');
  if (!body.input && !body.previous_interaction_id) fail('Request requires input or previous_interaction_id.');
  if (body.previous_interaction_id && !identifier(body.previous_interaction_id)) fail('Invalid previous interaction ID.');
  if (body.generation_config?.max_output_tokens !== undefined) fail('Image models do not support max_output_tokens.');
  const task = body.generation_config?.image_config?.task;
  const formats = Array.isArray(body.response_format) ? body.response_format : [body.response_format];
  for (const format of formats.filter(Boolean)) {
    if (format.type !== 'image') continue;
    if (format.background === 'transparent' && format.mime_type && format.mime_type !== 'image/png') fail('Transparent output requires PNG.');
    if (task === 'upscale' && format.aspect_ratio) fail('Upscale preserves the original aspect ratio; omit aspect_ratio.');
  }
  if (task === 'svg_layering' && (body.previous_interaction_id || body.tools?.length)) fail('SVG layering is single-turn and does not support tools.');
  if (task === 'upscale' && (body.tools?.length || (Array.isArray(body.input) && body.input.some((item) => item.type !== 'image')) || typeof body.input === 'string')) fail('Upscale requires image-only input without tools.');
  return { ...body, model: MODEL, store: body.store ?? false };
}

async function prepare(options) {
  const command = options.command;
  if (command === 'get') return { method: 'GET', url: `${API}interactions/${options.interaction}` };
  if (command.startsWith('batch-')) {
    if (command !== 'batch-submit') return { method: command === 'batch-cancel' ? 'POST' : 'GET', url: `${API}${options.batch}${command === 'batch-cancel' ? ':cancel' : ''}`, ...(command === 'batch-cancel' ? { body: {} } : {}) };
    const body = await jsonFile(options['request-file']);
    const config = body?.batch?.input_config ?? body?.batch?.inputConfig;
    const entries = config?.requests?.requests;
    const file = config?.file_name ?? config?.fileName;
    if (body?.batch?.model && ![MODEL, `models/${MODEL}`].includes(body.batch.model)) fail('Batch must use gemini-nano-banana-3.');
    if (entries && file) fail('Choose inline batch requests or an uploaded file, not both.');
    if (!Array.isArray(entries) && !(typeof file === 'string' && /^files\/[A-Za-z0-9_-]+$/.test(file))) fail('Batch JSON requires batch.input_config.requests.requests or an uploaded file_name.');
    if (Array.isArray(entries) && (!entries.length || entries.some((item) => !object(item.request) || !Array.isArray(item.request.contents) || (item.request.model && ![MODEL, `models/${MODEL}`].includes(item.request.model))))) fail('Each batch entry must contain a GenerateContent request for NB3.');
    return { method: 'POST', url: `${API}models/${MODEL}:batchGenerateContent`, body };
  }
  if (command === 'request') return { method: 'POST', url: `${API}interactions`, body: validateRequest(await jsonFile(options['request-file'])) };
  let prompt = options['prompt-file'] ? (await localFile(options['prompt-file'])).toString('utf8') : options.prompt;
  if (prompt !== undefined && !prompt.trim()) fail('Prompt must not be empty.');
  if (['generate', 'edit', 'segment', 'svg'].includes(command) && !prompt) fail('Provide --prompt or --prompt-file.');
  if (PRESETS[command]) prompt = `${PRESETS[command]}${prompt ? `\nUser instructions (preserve exact requested text):\n${prompt}` : ''}`;
  const input = [];
  let base;
  for (const filename of [...options.images, ...(options.mask ? [options.mask] : [])]) {
    const bytes = await localFile(filename);
    const type = imageType(bytes);
    if (!type) fail('Images must contain PNG, JPEG, or WebP data.');
    const item = { type: 'image', mime_type: `image/${type}`, data: bytes.toString('base64') };
    if (options.mask) {
      if (filename === options.mask && input.length) {
        if (type !== 'png') fail('Mask must be a PNG.');
        if (base && (base.readUInt32BE(16) !== bytes.readUInt32BE(16) || base.readUInt32BE(20) !== bytes.readUInt32BE(20))) fail('Mask and base PNG dimensions must match.');
        item.annotations = [{ type: 'image_metadata', reference_type: 'mask' }];
      } else {
        if (type === 'png') base = bytes;
        item.annotations = [{ type: 'image_metadata', reference_type: 'base_image' }];
      }
    }
    input.push(item);
  }
  if (options.video) {
    const mime = { '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime' }[path.extname(options.video).toLowerCase()];
    if (!mime) fail('Local video must be MP4, WebM, or MOV.');
    input.push({ type: 'video', mime_type: mime, data: (await localFile(options.video)).toString('base64') });
  }
  if (options['video-uri']) {
    let uri;
    try { uri = new URL(options['video-uri']); } catch { fail('Invalid video URI.'); }
    if (uri.protocol !== 'https:' || uri.username || uri.password || !['youtube.com', 'www.youtube.com', 'youtu.be', 'generativelanguage.googleapis.com'].includes(uri.hostname)) fail('Use an HTTPS YouTube URL or uploaded Gemini file URI.');
    input.push({ type: 'video', mime_type: 'video/mp4', uri: uri.href });
  }
  if (prompt) input.push({ type: 'text', text: prompt });
  const format = { type: 'image', mime_type: `image/${options.format}`, image_size: options.size };
  if (command !== 'upscale') format.background = options.background;
  if (options['aspect-ratio']) format.aspect_ratio = options['aspect-ratio'];
  const generation = command === 'upscale' ? {} : { thinking_level: options.thinking };
  if (['upscale', 'svg'].includes(command)) generation.image_config = { task: command === 'svg' ? 'svg_layering' : 'upscale' };
  const body = { model: MODEL, ...(input.length ? { input } : {}), response_modalities: ['text', 'image'], response_format: format, generation_config: generation, store: Boolean(options.session) };
  if (options.previous) body.previous_interaction_id = options.previous;
  if (options.search) body.tools = [{ type: 'google_search', search_types: options.search === 'both' ? ['web_search', 'image_search'] : [options.search === 'web' ? 'web_search' : 'image_search'] }];
  return { method: 'POST', url: `${API}interactions`, body: validateRequest(body) };
}

async function credentials(options, dependencies) {
  const env = dependencies.env ?? process.env;
  if (typeof env.GEMINI_API_KEY === 'string' && env.GEMINI_API_KEY.trim()) return env.GEMINI_API_KEY.trim();
  let parsed;
  try { parsed = parseEnv(await readFile(options['credentials-file'] ?? path.join((dependencies.home ?? homedir)(), '.config/gemini/credentials.env'), 'utf8')); }
  catch { fail('Cannot read credentials; set GEMINI_API_KEY or provide --credentials-file.'); }
  if (!parsed.GEMINI_API_KEY?.trim()) fail('No nonempty GEMINI_API_KEY configured.');
  return parsed.GEMINI_API_KEY.trim();
}

function redact(value, key) {
  if (typeof value === 'string') return (key ? value.split(key).join('[REDACTED]') : value).replace(/\b(?:AIza[A-Za-z0-9_-]+|AQ\.[A-Za-z0-9._~-]+)/g, '[REDACTED]');
  if (Array.isArray(value)) return value.map((item) => redact(item, key));
  if (object(value)) return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, redact(item, key)]));
  return value;
}

async function exclusiveFile(directory, label, extension, bytes, id) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const token = String(id()).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 100);
    if (!token) fail('Cannot generate output filename.');
    const filename = path.join(directory, `nb3-${token}-${label}.${extension}`);
    let handle;
    try { handle = await open(filename, 'wx', 0o600); }
    catch (error) { if (error.code === 'EEXIST') continue; fail('Cannot create output file.'); }
    try { await handle.writeFile(bytes); await handle.close(); }
    catch { await handle.close().catch(() => {}); await unlink(filename).catch(() => {}); fail('Cannot write output file.'); }
    return filename;
  }
  fail('Output filename collision limit reached.');
}

async function responseJSON(response) {
  if (Number(response.headers?.get('content-length')) > MAX_RESPONSE) fail('API response exceeds the 512MiB local limit.');
  if (!response.body) fail('API returned an empty response.');
  const parts = [];
  let size = 0;
  for await (const part of response.body) {
    size += part.length;
    if (size > MAX_RESPONSE) fail('API response exceeds the 512MiB local limit.');
    parts.push(Buffer.from(part));
  }
  try { return JSON.parse(Buffer.concat(parts).toString('utf8')); }
  catch { fail('API returned invalid JSON.'); }
}

function inlineBytes(encoded) {
  if (typeof encoded !== 'string' || !encoded.length || encoded.length % 4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(encoded)) fail('API returned malformed base64 asset data.');
  const bytes = Buffer.from(encoded, 'base64');
  if (!bytes.length || bytes.toString('base64') !== encoded) fail('API returned malformed base64 asset data.');
  return bytes;
}

function modelBlocks(payload) {
  const blocks = [];
  const grounding = [];
  for (const step of payload.steps ?? []) {
    if (step.type === 'model_output') blocks.push(...(step.content ?? []));
    if (step.type === 'google_search_result') grounding.push(step);
  }
  return { blocks, grounding };
}

function contentBlocks(payload) {
  const blocks = [];
  const grounding = [];
  for (const candidate of payload.candidates ?? []) {
    for (const part of candidate.content?.parts ?? []) {
      if (part.thought) continue;
      const inline = part.inlineData ?? part.inline_data;
      if (inline) blocks.push({ type: 'image', mime_type: inline.mimeType ?? inline.mime_type, data: inline.data });
      else if (typeof part.text === 'string') blocks.push({ type: 'text', text: part.text });
    }
    if (candidate.groundingMetadata) grounding.push(candidate.groundingMetadata);
  }
  return { blocks, grounding };
}

/** Offline tests inject only trusted transport, environment, clock, and ID hooks. */
export async function run(argv, dependencies = {}) {
  const files = [];
  let metadata;
  let key;
  let timer;
  let controller;
  let interaction;
  let batch;
  try {
    const options = parse(argv);
    if (options.help) return { ok: true, help: HELP };
    const prepared = await prepare(options);
    const body = prepared.body ? JSON.stringify(prepared.body) : undefined;
    if (body && Buffer.byteLength(body) >= MAX_REQUEST) fail('Encoded API request must be smaller than 20MB; use uploaded file URIs for larger media.');
    if (options['dry-run']) {
      const summary = prepared.body ?? {};
      return { ok: true, dryRun: true, command: options.command, model: MODEL, method: prepared.method, endpoint: prepared.url, requestBytes: body ? Buffer.byteLength(body) : 0, imageCount: Array.isArray(summary.input) ? summary.input.filter((item) => item.type === 'image').length : 0, settings: { response_format: summary.response_format, generation_config: summary.generation_config, store: summary.store, tools: summary.tools } };
    }
    key = await credentials(options, dependencies);
    const id = dependencies.randomUUID ?? randomUUID;
    if (!['batch-status', 'batch-cancel'].includes(options.command)) {
      await mkdir(options.outputDir, { recursive: true });
      const probe = await exclusiveFile(options.outputDir, 'probe', 'tmp', '', id);
      await unlink(probe);
    }
    controller = new AbortController();
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => { reject(new SafeError('Request deadline exceeded; it may have completed and been billed. Do not automatically resubmit.')); controller.abort(); }, dependencies.deadlineMs ?? options.timeout * 1000);
    });
    const within = (fn) => Promise.race([Promise.resolve().then(fn), deadline]);
    const fetcher = dependencies.fetch ?? globalThis.fetch;
    const send = async (url, method, data) => {
      const response = await within(() => fetcher(url, { method, headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json', 'Api-Revision': '2026-05-20' }, ...(data !== undefined ? { body: data } : {}), signal: controller.signal, redirect: 'error' }));
      if (!response.ok) {
        let detail = '';
        try {
          const failure = await within(() => responseJSON(response));
          const status = /^[A-Z_]{1,80}$/.test(failure.error?.status ?? '') ? failure.error.status : '';
          const message = typeof failure.error?.message === 'string' ? redact(failure.error.message.slice(0, 1000), key).replace(/[.\s]+$/, '') : '';
          detail = `${status ? ` (${status})` : ''}${message ? `: ${message}` : ''}`;
        } catch (error) { if (controller.signal.aborted) throw error; }
        fail(`Gemini API returned HTTP ${Number.isInteger(response.status) ? response.status : 'error'}${detail}. No retry attempted.`);
      }
      return within(() => responseJSON(response));
    };
    const payload = await send(prepared.url, prepared.method, body);
    interaction = identifier(payload.id) ? payload.id : undefined;
    batch = /^batches\/[A-Za-z0-9_-]+$/.test(payload.name ?? '') ? payload.name : options.batch;
    const batchState = payload.metadata?.state ?? payload.state;
    if (options.command === 'batch-status' || options.command === 'batch-cancel') return redact({ ok: !payload.error, batch, state: batchState, done: payload.done, ...(payload.error ? { error: 'Batch reported an error; inspect the provider job.' } : {}) }, key);
    if (options.command === 'batch-submit') {
      if (!batch) fail('Batch API returned no valid job name; do not automatically resubmit.');
      metadata = await exclusiveFile(options.outputDir, 'batch', 'json', JSON.stringify(redact({ model: MODEL, batch, state: batchState, request: prepared.body }, key), null, 2), id);
      return redact({ ok: true, batch, state: batchState, metadata }, key);
    }
    const records = [];
    const sequences = [];
    if (options.command === 'batch-collect') {
      if (!payload.done || batchState !== 'JOB_STATE_SUCCEEDED') fail('Batch has not succeeded; no results collected.');
      const output = payload.response?.output ?? payload.response;
      let entries = output?.inlinedResponses?.inlinedResponses ?? output?.inlinedResponses;
      if (!Array.isArray(entries)) {
        const filename = output?.responsesFile;
        if (typeof filename !== 'string' || !/^files\/[A-Za-z0-9_-]+$/.test(filename)) fail('Batch has no supported inline responses or result file.');
        const response = await within(() => fetcher(`${ORIGIN}/download/v1beta/${filename}:download?alt=media`, { headers: { 'x-goog-api-key': key }, redirect: 'error', signal: controller.signal }));
        if (!response.ok) fail('Cannot download batch results. No retry attempted.');
        const text = await within(async () => {
          const chunks = []; let size = 0;
          for await (const chunk of response.body) { size += chunk.length; if (size > MAX_RESPONSE) fail('Batch results exceed the 512MiB local limit.'); chunks.push(Buffer.from(chunk)); }
          return Buffer.concat(chunks).toString('utf8');
        });
        try { entries = text.split(/\r?\n/).filter((line) => line.trim()).map((line) => JSON.parse(line)); }
        catch { fail('Batch result file is not valid JSONL.'); }
      }
      entries.forEach((entry, index) => sequences.push({ index, key: entry.key ?? entry.metadata?.key, error: Boolean(entry.error), usage: entry.response?.usageMetadata, ...contentBlocks(entry.response ?? {}) }));
    } else {
      if (payload.status && payload.status !== 'completed') fail('Interaction did not complete; use its ID to inspect stored state before retrying.');
      sequences.push({ index: 0, ...modelBlocks(payload) });
    }
    let imageIndex = 0;
    for (const sequence of sequences) {
      for (const block of sequence.blocks) {
        if (block.type === 'text' && typeof block.text === 'string') records.push({ type: 'text', text: redact(block.text, key), request: sequence.index });
        else if (block.type === 'image') {
          if (!block.data) fail('API returned a remote asset instead of inline data; no authenticated URL was followed.');
          const bytes = inlineBytes(block.data);
          const extension = { 'image/png': 'png', 'image/jpeg': 'jpeg', 'image/webp': 'webp', 'image/svg+xml': 'svg' }[block.mime_type];
          if (!extension) fail('API returned an unsupported asset type.');
          if (extension === 'svg') {
            const source = bytes.toString('utf8');
            if (!/<svg(?:\s|>)/.test(source) || !/<\/svg\s*>/.test(source)) fail('API returned invalid SVG data.');
          } else if (imageType(bytes) !== extension) fail('API image signature does not match its declared MIME type.');
          const label = options.command === 'layers' ? `layer-${imageIndex}` : `asset-${imageIndex}`;
          const filename = await exclusiveFile(options.outputDir, label, extension, bytes, id);
          files.push(filename);
          records.push({ type: 'image', file: filename, mimeType: block.mime_type, index: imageIndex++, request: sequence.index });
        }
      }
    }
    const summary = { model: MODEL, command: options.command, interaction, batch, status: payload.status, request: prepared.body ? { ...prepared.body, input: prepared.body.input?.map?.((item) => item.data ? { ...item, data: '[omitted from metadata]' } : item) ?? prepared.body.input } : undefined, output: records, grounding: sequences.flatMap((item) => item.grounding), usage: payload.usage, batchResults: options.command === 'batch-collect' ? sequences.map(({ index, key: entryKey, error, usage }) => ({ index, key: entryKey, error, usage })) : undefined };
    metadata = await exclusiveFile(options.outputDir, 'metadata', 'json', `${JSON.stringify(redact(summary, key), null, 2)}\n`, id);
    if (!files.length) fail('API returned no image assets; text and diagnostic metadata were saved.');
    if (options.command === 'upscale' && options.images.length && files.length !== options.images.length) fail('Upscale did not return one asset per source; partial outputs and metadata were saved.');
    if (options.command === 'svg' && (!records.some((item) => item.mimeType === 'image/svg+xml') || !records.some((item) => item.mimeType === 'image/png'))) fail('SVG workflow did not return both SVG and PNG preview; available outputs and metadata were saved.');
    if (options.command === 'layers' && (files.length < 3 || files.length > 6)) fail('Layer decomposition returned outside the expected 3 to 6 layers; available outputs and metadata were saved.');
    if (sequences.some((entry) => entry.error)) fail('Some batch requests failed; successful assets and result metadata were saved.');
    return redact({ ok: true, files, metadata, interaction, batch }, key);
  } catch (error) {
    return redact({ ok: false, error: error instanceof SafeError ? error.message : 'Operation failed. No automatic retry attempted; check local files and transport configuration.', files, ...(metadata ? { metadata } : {}), ...(interaction ? { interaction } : {}), ...(batch ? { batch } : {}) }, key);
  } finally { clearTimeout(timer); controller?.abort(); }
}

if (process.argv[1] && await realpath(process.argv[1]).catch(() => '') === await realpath(fileURLToPath(import.meta.url)).catch(() => undefined)) {
  const result = await run(process.argv.slice(2));
  if (result.help) process.stdout.write(result.help);
  else (result.ok ? process.stdout : process.stderr).write(`${JSON.stringify(result, null, 2)}\n`);
  if (!result.ok) process.exitCode = 1;
}
