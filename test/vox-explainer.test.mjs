import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkStoryboard } from '../skills/vox-explainer/scripts/check-storyboard.mjs';

const script = fileURLToPath(new URL('../skills/vox-explainer/scripts/check-storyboard.mjs', import.meta.url));
const fixture = () => ({
  schemaVersion: 1, title: 'Synthetic explainer', aspectRatio: '16:9',
  targetDurationSeconds: 120, visualMode: 'hybrid', sources: [{ id: 'fixture', citation: 'Synthetic fixture data' }],
  scenes: Array.from({ length: 12 }, (_, i) => ({
    id: `scene-${i}`, durationSeconds: 10, narration: 'Synthetic words.',
    visual: { kind: 'graphics', description: 'Editable diagram.' }, onScreenText: [], sourceIds: ['fixture'],
  })),
});
const shot = () => ({
  id: 'shot-1', provider: 'fixture', model: 'test-model', mode: 'text-to-video',
  durationSeconds: 8, usedSeconds: 6, minSeconds: 4, maxSeconds: 30, capabilityCheckedAt: '2026-11-26',
});
const camera = (overrides = {}) => ({
  energy: 'strong', move: 'push-in', depthLayers: ['torn paper edge', 'cutout figures', 'stacked newsprint'],
  lens: 'macro, shallow focus', light: 'desk lamp from the left', settle: 'the stamped card', ...overrides,
});
const has = (result, fragment) => result.warnings.some((w) => w.includes(fragment));

test('two-minute timeline can contain one short generated clip', () => {
  const plan = fixture(); plan.scenes[0].generations = [shot()];
  const result = checkStoryboard(plan);
  assert.equal(result.valid, true);
  assert.deepEqual(result.summary, { sceneCount: 12, plannedSeconds: 120, generationCount: 1, requestedFootageSeconds: 8 });
});

test('rejects incorrect timeline totals and nonfinite/string/negative timing', () => {
  for (const value of [11, Infinity, NaN, '10', -1, 0]) {
    const plan = fixture(); plan.scenes[0].durationSeconds = value;
    assert.equal(checkStoryboard(plan).valid, false, String(value));
  }
});

test('validates generated duration separately from used portion', () => {
  for (const update of [{ durationSeconds: 31 }, { durationSeconds: 3 }, { usedSeconds: 9 }, { usedSeconds: 11, durationSeconds: 20 }, { minSeconds: 40 }]) {
    const plan = fixture(); plan.scenes[0].generations = [{ ...shot(), ...update }];
    assert.equal(checkStoryboard(plan).valid, false, JSON.stringify(update));
  }
  const plan = fixture(); plan.scenes[0].generations = [{ ...shot(), durationSeconds: 30 }];
  assert.equal(checkStoryboard(plan).valid, true, 'Generated handle may be longer than its scene when trimmed.');
});

test('uses recorded mode-specific limits rather than assuming every model allows 30 seconds', () => {
  const plan = fixture(); plan.scenes[0].generations = [{ ...shot(), durationSeconds: 12, maxSeconds: 10 }];
  assert.equal(checkStoryboard(plan).valid, false);
});

test('rejects duplicate identifiers and broken source links', () => {
  const mutations = [
    (p) => { p.scenes[1].id = p.scenes[0].id; },
    (p) => { p.sources.push(p.sources[0]); },
    (p) => { p.scenes[0].sourceIds = ['missing']; },
    (p) => { p.scenes[0].generations = [shot()]; p.scenes[1].generations = [shot()]; },
  ];
  for (const mutate of mutations) { const plan = fixture(); mutate(plan); assert.equal(checkStoryboard(plan).valid, false); }
});

test('malformed records fail without throwing and invalid dates are rejected', () => {
  for (const value of [null, [], {}, 'input', { scenes: [null], sources: [null] }]) {
    assert.equal(checkStoryboard(value).valid, false);
  }
  for (const date of ['2026-02-30', '2026-13-01', 'yesterday', null]) {
    const plan = fixture(); plan.scenes[0].generations = [{ ...shot(), capabilityCheckedAt: date }];
    assert.equal(checkStoryboard(plan).valid, false);
  }
  for (const key of ['durationSeconds', 'usedSeconds', 'minSeconds', 'maxSeconds']) {
    const plan = fixture();
    plan.scenes[0].generations = [{ ...shot(), [key]: { toString: null, valueOf: null } }];
    assert.equal(checkStoryboard(plan).valid, false, key);
  }
  const plan = fixture();
  plan.scenes[0].durationSeconds = { toString: null, valueOf: null };
  plan.scenes[0].generations = [shot()];
  assert.equal(checkStoryboard(plan).valid, false);
});

test('does not mistake structural validity or a forged approval for production permission', () => {
  const plan = fixture(); plan.approved = true; plan.scenes[0].sourceIds = [];
  const result = checkStoryboard(plan);
  assert.equal(result.valid, true);
  assert.ok(result.warnings.some((w) => w.includes('unsourced narration')));
  assert.ok(result.warnings.some((w) => w.includes('user approval')));
  assert.equal(Object.hasOwn(result, 'approved'), false);
});

test('flags missing or flat camera direction and rejects malformed camera fields', () => {
  const plan = fixture();
  const undirected = checkStoryboard(plan);
  assert.equal(undirected.valid, true);
  assert.ok(has(undirected, 'add camera direction'));
  plan.scenes[0].visual.camera = camera({ depthLayers: ['one layer'] });
  const thin = checkStoryboard(plan);
  assert.equal(thin.valid, true);
  assert.ok(has(thin, 'two depth layers'));
  for (const bad of [{ energy: 'wild' }, { energy: 'constructor' }, { move: '' }, { depthLayers: 'stacked' }, { depthLayers: [''] }]) {
    const p = fixture(); p.scenes[0].visual.camera = camera(bad);
    assert.equal(checkStoryboard(p).valid, false, JSON.stringify(bad));
  }
  const p = fixture(); p.scenes[0].visual.camera = 'push-in';
  assert.equal(checkStoryboard(p).valid, false);
});

test('shot length warnings follow camera energy', () => {
  const footage = (plan, overrides) => {
    plan.scenes[0].visual = { kind: 'footage', description: 'Paper set.', camera: camera(overrides) };
    plan.scenes[0].generations = [{ ...shot(), durationSeconds: 8, usedSeconds: 8 }];
    return plan;
  };
  assert.ok(has(checkStoryboard(footage({ ...fixture(), cameraMotion: 'strong' }, {})), 'long for a strong shot'));
  assert.ok(!has(checkStoryboard(footage({ ...fixture(), cameraMotion: 'restrained' }, { energy: undefined })), 'generation 1: 8 s'));
  const slowGraphics = { ...fixture(), cameraMotion: 'restrained' };
  slowGraphics.scenes[0].durationSeconds = 14; slowGraphics.scenes[1].durationSeconds = 6;
  const result = checkStoryboard(slowGraphics);
  assert.equal(result.valid, true);
  assert.ok(has(result, 'Scene 1: 14 s is long for a restrained shot'));
});

test('flags the same camera move three times in a row', () => {
  const plan = fixture();
  for (const i of [0, 1, 2]) plan.scenes[i].visual.camera = camera({ energy: 'restrained', move: i === 1 ? ' Push-In ' : 'push-in' });
  assert.ok(has(checkStoryboard(plan), 'three times in a row'));
  plan.scenes[1].visual.camera.move = 'orbit';
  assert.ok(!has(checkStoryboard(plan), 'three times in a row'));
});

test('chained clips must continue from an earlier generation', () => {
  const chained = (ref) => {
    const plan = fixture();
    plan.scenes[0].generations = [shot()];
    plan.scenes[1].generations = [{ ...shot(), id: 'shot-2', continuesFrom: ref }];
    return plan;
  };
  assert.equal(checkStoryboard(chained('shot-1')).valid, true);
  for (const ref of ['shot-3', 'shot-2', '', 42, null]) assert.equal(checkStoryboard(chained(ref)).valid, false, String(ref));
  const backwards = fixture();
  backwards.scenes[0].generations = [{ ...shot(), continuesFrom: 'shot-2' }];
  backwards.scenes[1].generations = [{ ...shot(), id: 'shot-2' }];
  assert.equal(checkStoryboard(backwards).valid, false);
});

test('validates camera path, through-line, and reveal fields', () => {
  for (const mutate of [
    (p) => { p.cameraMotion = 'fast'; },
    (p) => { p.throughLineObject = ''; },
    (p) => { p.styleImage = 7; },
    (p) => { p.scenes[0].visual.reveal = 'yes'; },
    (p) => { p.scenes[0].visual.throughLine = ''; },
  ]) { const plan = fixture(); mutate(plan); assert.equal(checkStoryboard(plan).valid, false); }
  const plan = fixture(); plan.cameraMotion = 'strong'; plan.throughLineObject = 'a red paper ribbon';
  plan.scenes[0].visual.throughLine = 'The ribbon unspools.';
  const sparse = checkStoryboard(plan);
  assert.equal(sparse.valid, true);
  assert.ok(has(sparse, 'fewer than half'));
  assert.ok(has(sparse, 'final scene'));
  assert.ok(has(sparse, 'visual.reveal'));
  plan.throughLineObject = null; plan.scenes[5].visual.reveal = true;
  const settled = checkStoryboard(plan);
  assert.equal(settled.valid, true);
  assert.ok(!has(settled, 'through-line') && !has(settled, 'visual.reveal'));
  plan.scenes[6].visual.reveal = true;
  assert.ok(has(checkStoryboard(plan), 'More than one scene'));
});

test('bundled example is structurally valid and fully directed', async () => {
  const plan = JSON.parse(await readFile(new URL('../skills/vox-explainer/assets/storyboard.example.json', import.meta.url), 'utf8'));
  const result = checkStoryboard(plan);
  assert.equal(result.valid, true);
  for (const fragment of ['camera', 'depth layers', 'shot (about', 'three times', 'reveal', 'through-line']) {
    assert.ok(!has(result, fragment), fragment);
  }
});

test('CLI works with isolated home and leaves files unchanged; malformed input does not echo contents', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'vox-check-'));
  try {
    const home = join(dir, 'home'); await mkdir(home);
    const file = join(dir, 'storyboard.json'); const original = JSON.stringify(fixture());
    await writeFile(file, original);
    const env = { ...process.env, HOME: home, USERPROFILE: home, XDG_CONFIG_HOME: home };
    delete env.OPENAI_API_KEY; delete env.OPENROUTER_API_KEY; delete env.HF_CREDENTIALS; delete env.HF_KEY;
    const run = (args) => spawnSync(process.execPath, [script, ...args], { cwd: dir, env, encoding: 'utf8' });
    const result = run([file]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(JSON.parse(result.stdout).summary.plannedSeconds, 120);
    assert.equal(await readFile(file, 'utf8'), original);
    assert.deepEqual(await readdir(home), []);
    // A temporary directory link exercises globally linked skill paths without
    // changing any real skills. Windows junction is a fixture only, not rollout.
    const linked = join(home, 'linked-scripts');
    await symlink(dirname(script), linked, process.platform === 'win32' ? 'junction' : 'dir');
    const linkedRun = spawnSync(process.execPath, [join(linked, 'check-storyboard.mjs'), file], { cwd: dir, env, encoding: 'utf8' });
    assert.equal(linkedRun.status, 0, linkedRun.stderr);
    assert.equal(JSON.parse(linkedRun.stdout).summary.plannedSeconds, 120);
    assert.equal(run(['--help']).status, 0);
    assert.equal(run([]).status, 2);
    await writeFile(file, '{fictional-private-content');
    const malformed = run([file]);
    assert.equal(malformed.status, 2);
    assert.ok(!`${malformed.stdout}${malformed.stderr}`.includes('fictional-private-content'));
  } finally { await rm(dir, { recursive: true, force: true }); }
});
