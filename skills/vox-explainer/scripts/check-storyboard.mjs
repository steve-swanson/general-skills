#!/usr/bin/env node
// Offline structural checks only. No credential access, network, or writes.
import { readFile, realpath, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value) => typeof value === 'string' && value.trim().length > 0;
const positive = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0;
const round = (value) => Math.round(value * 1000) / 1000;

const CAMERA_ENERGIES = ['strong', 'restrained'];
// Guidance ranges for used seconds per shot; reported as warnings, not errors.
const SHOT_SECONDS = { strong: [2, 6], restrained: [4, 12] };
const CAMERA_TEXT_FIELDS = ['move', 'lens', 'light', 'settle'];

function checkCamera(camera, label, errors, warnings) {
  if (!object(camera)) {
    errors.push(`${label} camera must be an object.`);
    return null;
  }
  if (camera.energy !== undefined && !CAMERA_ENERGIES.includes(camera.energy)) {
    errors.push(`${label} camera.energy must be strong or restrained.`);
  }
  for (const key of CAMERA_TEXT_FIELDS) {
    if (camera[key] !== undefined && !text(camera[key])) errors.push(`${label} camera.${key} must be nonempty text.`);
  }
  const layers = camera.depthLayers;
  if (layers !== undefined && !(Array.isArray(layers) && layers.every(text))) {
    errors.push(`${label} camera.depthLayers must be an array of nonempty strings.`);
  } else if (!Array.isArray(layers) || layers.length < 2) {
    warnings.push(`${label}: name at least two depth layers; unnamed depth tends to render flat.`);
  }
  const missing = CAMERA_TEXT_FIELDS.filter((key) => camera[key] === undefined);
  if (missing.length > 0) warnings.push(`${label}: camera direction is missing ${missing.join(', ')}.`);
  return camera;
}

export function checkStoryboard(plan) {
  const errors = [];
  const warnings = [];
  const require = (condition, message) => { if (!condition) errors.push(message); };
  if (!object(plan)) return { valid: false, errors: ['Storyboard must be an object.'], warnings, summary: null };
  require(plan.schemaVersion === 1, 'schemaVersion must be 1.');
  require(text(plan.title), 'title must be nonempty text.');
  require(['16:9', '9:16'].includes(plan.aspectRatio), 'aspectRatio must be 16:9 or 9:16.');
  require(positive(plan.targetDurationSeconds), 'targetDurationSeconds must be a positive finite number.');
  require(['hybrid', 'graphics', 'generated'].includes(plan.visualMode), 'visualMode must be hybrid, graphics, or generated.');
  require(plan.cameraMotion === undefined || CAMERA_ENERGIES.includes(plan.cameraMotion), 'cameraMotion must be strong or restrained when present.');
  require(plan.throughLineObject === undefined || plan.throughLineObject === null || text(plan.throughLineObject), 'throughLineObject must be nonempty text or null when present.');
  require(plan.styleImage === undefined || text(plan.styleImage), 'styleImage must be nonempty text when present.');
  if (plan.cameraMotion === undefined) warnings.push('Set cameraMotion (strong or restrained) so shot pacing can be checked.');
  require(Array.isArray(plan.sources), 'sources must be an array.');
  const sourceIds = new Set();
  for (const [index, source] of (Array.isArray(plan.sources) ? plan.sources : []).entries()) {
    if (!object(source)) { errors.push(`Source ${index + 1} must be an object.`); continue; }
    require(text(source.id), `Source ${index + 1} needs an id.`);
    require(text(source.citation), `Source ${index + 1} needs a citation.`);
    require(!sourceIds.has(source.id), `Source ${index + 1} has a duplicate id.`);
    if (text(source.id)) sourceIds.add(source.id);
  }
  require(Array.isArray(plan.scenes) && plan.scenes.length > 0, 'scenes must be a nonempty array.');
  const sceneIds = new Set();
  const generationIds = new Set();
  const shots = [];
  let plannedSeconds = 0;
  let generatedSeconds = 0;
  let generationCount = 0;
  let revealCount = 0;
  let throughLineScenes = 0;
  for (const [index, scene] of (Array.isArray(plan.scenes) ? plan.scenes : []).entries()) {
    const label = `Scene ${index + 1}`;
    if (!object(scene)) { errors.push(`${label} must be an object.`); continue; }
    require(text(scene.id), `${label} needs an id.`);
    require(!sceneIds.has(scene.id), `${label} has a duplicate id.`);
    if (text(scene.id)) sceneIds.add(scene.id);
    require(positive(scene.durationSeconds), `${label} durationSeconds must be positive and finite.`);
    if (positive(scene.durationSeconds)) plannedSeconds += scene.durationSeconds;
    require(typeof scene.narration === 'string', `${label} narration must be text (empty for silent scenes).`);
    require(object(scene.visual) && ['graphics', 'footage', 'mixed'].includes(scene.visual.kind) && text(scene.visual.description), `${label} needs a visual kind and description.`);
    require(Array.isArray(scene.onScreenText) && scene.onScreenText.every(text), `${label} onScreenText must be an array of nonempty strings.`);
    require(Array.isArray(scene.sourceIds), `${label} sourceIds must be an array.`);
    for (const id of (Array.isArray(scene.sourceIds) ? scene.sourceIds : [])) {
      require(text(id) && sourceIds.has(id), `${label} refers to an unknown source id.`);
    }
    if (text(scene.narration) && Array.isArray(scene.sourceIds) && scene.sourceIds.length === 0) {
      warnings.push(`${label}: review unsourced narration; cite factual claims or label illustrative language.`);
    }
    const visual = object(scene.visual) ? scene.visual : null;
    const sceneCamera = visual && visual.camera !== undefined ? checkCamera(visual.camera, label, errors, warnings) : null;
    if (visual) {
      if (visual.throughLine !== undefined && !text(visual.throughLine)) errors.push(`${label} visual.throughLine must be nonempty text when present.`);
      else if (text(visual.throughLine)) throughLineScenes += 1;
      if (visual.reveal !== undefined && typeof visual.reveal !== 'boolean') errors.push(`${label} visual.reveal must be true or false.`);
      else if (visual.reveal === true) revealCount += 1;
    }
    require(scene.generations === undefined || Array.isArray(scene.generations), `${label} generations must be an array when present.`);
    const generations = Array.isArray(scene.generations) ? scene.generations : [];
    let everyShotDirected = generations.length > 0;
    for (const [shotIndex, shot] of generations.entries()) {
      const shotLabel = `${label}, generation ${shotIndex + 1}`;
      if (!object(shot)) { errors.push(`${shotLabel} must be an object.`); everyShotDirected = false; continue; }
      generationCount += 1;
      require(text(shot.id), `${shotLabel} needs an id.`);
      require(!generationIds.has(shot.id), `${shotLabel} has a duplicate id.`);
      if (shot.continuesFrom !== undefined) {
        require(text(shot.continuesFrom) && generationIds.has(shot.continuesFrom), `${shotLabel} continuesFrom must name an earlier generation id.`);
      }
      if (text(shot.id)) generationIds.add(shot.id);
      for (const key of ['provider', 'model', 'mode']) require(text(shot[key]), `${shotLabel} needs ${key}.`);
      for (const key of ['durationSeconds', 'usedSeconds', 'minSeconds', 'maxSeconds']) require(positive(shot[key]), `${shotLabel} ${key} must be positive and finite.`);
      if (positive(shot.durationSeconds)) generatedSeconds += shot.durationSeconds;
      require(positive(shot.minSeconds) && positive(shot.maxSeconds) && shot.minSeconds <= shot.maxSeconds, `${shotLabel} has invalid duration bounds.`);
      require(positive(shot.durationSeconds) && positive(shot.minSeconds) && positive(shot.maxSeconds) && shot.durationSeconds >= shot.minSeconds && shot.durationSeconds <= shot.maxSeconds, `${shotLabel} duration is outside its recorded provider limits.`);
      require(positive(shot.usedSeconds) && positive(shot.durationSeconds) && positive(scene.durationSeconds) && shot.usedSeconds <= shot.durationSeconds && shot.usedSeconds <= scene.durationSeconds, `${shotLabel} usedSeconds exceeds the clip or scene duration.`);
      const date = shot.capabilityCheckedAt;
      const parsed = typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(`${date}T00:00:00Z`) : NaN;
      require(Number.isFinite(parsed) && new Date(parsed).toISOString().slice(0, 10) === date, `${shotLabel} needs a valid capabilityCheckedAt date (YYYY-MM-DD).`);
      const shotCamera = shot.camera !== undefined ? checkCamera(shot.camera, shotLabel, errors, warnings) : null;
      if (!shotCamera) everyShotDirected = false;
      const camera = shotCamera ?? sceneCamera;
      shots.push({ label: shotLabel, energy: camera?.energy ?? plan.cameraMotion, seconds: shot.usedSeconds, move: camera?.move });
    }
    if (generations.length === 0) {
      shots.push({ label, energy: sceneCamera?.energy ?? plan.cameraMotion, seconds: scene.durationSeconds, move: sceneCamera?.move });
    }
    if (visual && visual.camera === undefined && !(visual.kind === 'footage' && everyShotDirected)) {
      warnings.push(`${label}: add camera direction (move, depth layers, lens, light, settle).`);
    }
  }
  let previousMove = null;
  let repeats = 0;
  for (const shot of shots) {
    const range = CAMERA_ENERGIES.includes(shot.energy) ? SHOT_SECONDS[shot.energy] : null;
    if (range && positive(shot.seconds)) {
      const [min, max] = range;
      if (shot.seconds > max) warnings.push(`${shot.label}: ${round(shot.seconds)} s is long for a ${shot.energy} shot (about ${min}-${max} s); split it into more shots or camera beats.`);
      else if (shot.seconds < min) warnings.push(`${shot.label}: ${round(shot.seconds)} s is short for a ${shot.energy} shot (about ${min}-${max} s).`);
    }
    const move = text(shot.move) ? shot.move.trim().toLowerCase() : null;
    repeats = move === null ? 0 : move === previousMove ? repeats + 1 : 1;
    previousMove = move;
    if (repeats === 3) warnings.push(`${shot.label}: the camera move "${shot.move.trim()}" is used three times in a row; vary it.`);
  }
  const sceneTotal = Array.isArray(plan.scenes) ? plan.scenes.length : 0;
  if (sceneTotal > 0 && revealCount === 0) warnings.push('No scene is marked visual.reveal: true; plan one main reveal shot.');
  if (revealCount > 1) warnings.push('More than one scene is marked visual.reveal: true; keep one main reveal.');
  if (text(plan.throughLineObject) && sceneTotal > 0) {
    if (throughLineScenes < Math.ceil(sceneTotal / 2)) warnings.push('The through-line object is noted in fewer than half the scenes; describe its state in visual.throughLine.');
    const last = plan.scenes[sceneTotal - 1];
    if (!(object(last) && object(last.visual) && text(last.visual.throughLine))) warnings.push('The final scene should pay off the through-line object in visual.throughLine.');
  }
  require(Number.isFinite(plannedSeconds) && positive(plan.targetDurationSeconds) && Math.abs(plannedSeconds - plan.targetDurationSeconds) <= 0.100000001, 'Scene durations must sum to targetDurationSeconds within 0.1 seconds.');
  require(Number.isFinite(generatedSeconds), 'Total generated duration must be finite.');
  warnings.push('Structural checks do not verify sources, account access, current capabilities, prices, media quality, or user approval.');
  return {
    valid: errors.length === 0,
    errors,
    warnings,
    summary: {
      sceneCount: Array.isArray(plan.scenes) ? plan.scenes.length : 0,
      plannedSeconds: Number.isFinite(plannedSeconds) ? round(plannedSeconds) : null,
      generationCount,
      requestedFootageSeconds: Number.isFinite(generatedSeconds) ? round(generatedSeconds) : null,
    },
  };
}

export async function main(args = process.argv.slice(2)) {
  if (args.length === 1 && args[0] === '--help') {
    console.log('Usage: node check-storyboard.mjs <storyboard.json>\nOffline structure/timing/camera check. No credentials, network, writes, or spending approval.');
    return 0;
  }
  if (args.length !== 1 || args[0].startsWith('--')) {
    console.error('Expected one storyboard JSON path. Use --help for usage.');
    return 2;
  }
  let plan;
  try {
    const info = await stat(args[0]);
    if (!info.isFile() || info.size > 2 * 1024 * 1024) throw new Error('Invalid file');
    plan = JSON.parse(await readFile(args[0], 'utf8'));
  } catch {
    console.error('Cannot read storyboard: provide a readable JSON file no larger than 2 MiB.');
    return 2;
  }
  const result = checkStoryboard(plan);
  console.log(JSON.stringify(result, null, 2));
  return result.valid ? 0 : 1;
}

const normalize = (path) => process.platform === 'win32' ? resolve(path).toLowerCase() : resolve(path);
const entryPath = process.argv[1] ? await realpath(process.argv[1]).catch(() => null) : null;
const modulePath = await realpath(fileURLToPath(import.meta.url));
if (entryPath && normalize(entryPath) === normalize(modulePath)) {
  process.exitCode = await main();
}
