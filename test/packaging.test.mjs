import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, access } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');

test('package can run offline without installing dependencies', async () => {
  const pkg = JSON.parse(await read('package.json'));
  assert.equal(pkg.name, '@steve-swanson/general-skills');
  assert.equal(pkg.private, true);
  assert.equal(pkg.type, 'module');
  assert.equal(pkg.engines.node, '>=22.20.0');
  assert.equal(pkg.scripts.test, 'node --test');
  assert.equal(pkg.license, 'MIT');
  assert.equal(Object.keys(pkg.dependencies ?? {}).length, 0);
  assert.equal(Object.keys(pkg.devDependencies ?? {}).length, 0);
});

test('local documentation links resolve within the package', async () => {
  for (const path of [
    'README.md', 'skills/gpt-image/SKILL.md', 'skills/vox-explainer/SKILL.md',
    'skills/nb3-image/SKILL.md', 'skills/nb3-image/references/capabilities.md',
    'skills/nb3-image/references/cli.md', 'skills/nb3-image/references/prompting.md',
    'skills/firecrawl/SKILL.md', 'skills/firecrawl/references/setup.md',
    'skills/vox-explainer/references/providers.md', 'skills/vox-explainer/references/production.md',
    'skills/vox-explainer/references/project-format.md', 'skills/vox-explainer/references/sources.md',
    'skills/vox-explainer/references/visual-direction.md',
  ]) {
    const source = new URL(path, root);
    const markdown = await read(path);
    for (const match of markdown.matchAll(/\[[^\]]+\]\(([^)]+)\)/g)) {
      if (/^https?:/.test(match[1])) continue;
      const target = new URL(match[1], source);
      assert.ok(target.href.startsWith(root.href), `Link escapes package: ${match[1]}`);
      await access(target);
    }
  }
});

test('git ignores private output and credential paths but permits examples and skill files', () => {
  // Ask Git about synthetic path names only; never open local credentials.
  const ignored = [
    'output/gpt-image/image.png',
    'output/gpt-image/metadata.json',
    'output/nb3-image/metadata.json',
    '.env',
    '.env.local',
    'local/credentials.env',
    'local/private.key',
  ];
  const visible = ['.env.example', 'skills/gpt-image/SKILL.md', 'skills/nb3-image/SKILL.md', 'test/packaging.test.mjs'];
  const result = spawnSync('git', ['check-ignore', '--no-index', '--stdin'], {
    cwd: fileURLToPath(root),
    input: [...ignored, ...visible].join('\n') + '\n',
    encoding: 'utf8',
  });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(result.stdout.trim().split(/\r?\n/), ignored);
});
