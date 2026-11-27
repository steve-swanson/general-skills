#!/usr/bin/env node
// Offline structural checks only. No credential access, network, or writes.
import { readFile, realpath, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value) => typeof value === 'string' && value.trim().length > 0;
const positive = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0;
const round = (value) => Math.round(value * 1000) / 1000;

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
  let plannedSeconds = 0;
  let generatedSeconds = 0;
  let generationCount = 0;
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
    require(scene.generations === undefined || Array.isArray(scene.generations), `${label} generations must be an array when present.`);
    for (const [shotIndex, shot] of (Array.isArray(scene.generations) ? scene.generations : []).entries()) {
      const shotLabel = `${label}, generation ${shotIndex + 1}`;
      if (!object(shot)) { errors.push(`${shotLabel} must be an object.`); continue; }
      generationCount += 1;
      require(text(shot.id), `${shotLabel} needs an id.`);
      require(!generationIds.has(shot.id), `${shotLabel} has a duplicate id.`);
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
    }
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
    console.log('Usage: node check-storyboard.mjs <storyboard.json>\nOffline structure/timing check. No credentials, network, writes, or spending approval.');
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
