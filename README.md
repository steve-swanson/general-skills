# General Skills

Reusable agent skills with bundled local helpers. The image and storyboard helpers are dependency-free; the optional Firecrawl MCP adapter uses Python libraries. Licensed under MIT.

## vox-explainer

Plan and produce narrated editorial explainers with a layered paper-diorama look: HyperFrames graphics, charts, maps, and collage, plus optional generated footage through Higgsfield or OpenRouter. Defaults to a two-minute, 16:9 hybrid video with a strong camera move in every shot; a restrained camera, format, length, and visual style are easy to choose. The agent asks only about unanswered choices and presents the script, storyboard, and spending proposal for review before paid generation.

```sh
npx skills add steve-swanson/general-skills --skill vox-explainer --global --agent codex
```

Invoke `$vox-explainer`, for example: “Explain how this process works in a two-minute landscape video. Use a mix of diagrams and generated footage. Show me the storyboard first.” It also supports vertical shorts and longer videos assembled from multiple scenes.

Planning needs no media-provider credentials. Production requires the selected connected account or host-injected credentials, existing HyperFrames/rendering tools, and an approved spending cap. This skill does not create or read `.env` files, install runtimes/models, or assume subscriptions cover API charges. The optional storyboard checker is dependency-free Node.js; production tools have their own dependencies.

Read [the workflow](skills/vox-explainer/SKILL.md), [visual direction](skills/vox-explainer/references/visual-direction.md), [provider options](skills/vox-explainer/references/providers.md), and [project files and offline validation](skills/vox-explainer/references/project-format.md). Outputs include the finished video, editable composition, narration, subtitles, and source/asset credits when production has completed. Live media quality and billing require a separately approved production run.

## gpt-image

Generate or edit raster images through the OpenAI Images API with GPT Image 2.5 or 2.6, using Flare or Sunburst. Requires Node.js **22.20.0 or newer** and an OpenAI API key for real requests. API requests may incur charges; account access to a model is required.

Install the skill for Codex with the pinned Skills CLI:

```sh
npx skills@1.7.6 add steve-swanson/general-skills --skill gpt-image --global --agent codex
```

Then invoke `$gpt-image` in your agent, for example: “Use $gpt-image to create a wide watercolor illustration of a mountain campsite.” The agent chooses Flare for ordinary work and Sunburst for demanding detail, text, layout, or precise edits, while honoring explicit model/version/variant requests.

For direct CLI use, run from a clone of this repository, or substitute the installed skill's absolute path for `skills/gpt-image` (quote paths containing spaces):

```sh
node skills/gpt-image/scripts/gpt-image.mjs --help
node skills/gpt-image/scripts/gpt-image.mjs generate --prompt "A watercolor mountain campsite" --dry-run
node skills/gpt-image/scripts/gpt-image.mjs generate --prompt-file prompt.txt --version 2.6 --variant sunburst --size 1536x1024
node skills/gpt-image/scripts/gpt-image.mjs edit --image source.png --prompt "Change only the sky to sunset; preserve everything else"
```

`--help` needs no credentials. `--dry-run` validates settings, prompts, and input files without reading credentials, making requests, or writing output. The examples without `--dry-run` make paid API requests.

### Credentials

The helper uses the first applicable source:

1. A nonempty process `OPENAI_API_KEY`.
2. The file supplied by `--credentials-file`, if specified.
3. `~/.config/openai/credentials.env`, relative to the current user's home directory.

An explicit credentials file never falls back to the home file if missing or invalid. Credential files contain an `OPENAI_API_KEY` assignment and are parsed as data, never executed. Configure the key locally; do not paste it into prompts, pass it on the command line, or commit credential files. The helper sends requests only to `https://api.openai.com` and rejects redirects.

### CLI contract

Use `generate` or `edit` and exactly one of `--prompt <text>` or `--prompt-file <path>`. For edits, repeat `--image <path>` for 1–16 readable PNG, JPEG, or WebP regular files, each at most 50 MB. Generation rejects image inputs.

| Flag | Accepted values / default |
| --- | --- |
| `--model` | `gpt-image-2.5-flare`, `gpt-image-2.5-sunburst`, `gpt-image-2.6-flare`, `gpt-image-2.6-sunburst` |
| `--version` | `2.5`, `2.6`; default `2.6` |
| `--variant` | `flare`, `sunburst`; helper default `flare` |
| `--size` | `auto`, `1024x1024`, `1536x1024`, `1024x1536`; default `auto` |
| `--quality` | `low`, `medium`, `high`, `auto`; default `medium` |
| `--count` | Integer `1`–`10`; default `1` |
| `--format` | `png`, `jpeg`, `webp`; default `png` |
| `--background` | `auto`, `opaque`, `transparent`; default `auto` |
| `--complexity` | `low`, `medium`, `high`; only 2.6, omitted by default |
| `--credentials-file` | Local credential file path |
| `--output-dir` | Output directory; default `./output/gpt-image` |
| `--dry-run` | Validate without credentials, network, or writes |

An exact `--model` takes precedence, but conflicting explicit `--version` or `--variant` fails. Unavailable models fail without silent fallback. Transparent output requires PNG or WebP. This first version does not expose SVG, GIF, streaming, masks, markup, or custom dimensions.

### Outputs and failure handling

The helper saves images with unique filenames without overwriting existing files, plus JSON metadata containing the original prompt, model, settings, and optional usage. The `output/` ignore rule applies only inside this repository. From an installed skill in another project, the default is relative to your current folder and may be tracked by Git. Before writing, check `git check-ignore output/gpt-image/metadata.json` in that project or choose a protected output location. Images, metadata, and prompt files may contain private material.

Only explicit HTTP 429 responses are retried, at most twice with a bounded delay. Network errors, timeouts, and 5xx responses are not retried automatically because the service may already have performed billable work. The request deadline is five minutes including response-body reading. On failure, retain any reported partial output and inspect it before deciding whether to run again.

Read [the skill workflow](skills/gpt-image/SKILL.md) and [model capabilities](skills/gpt-image/references/model-capabilities.md) for model selection and image inspection guidance.

## nb3-image

Generate and edit images through Google's **Nano Banana 3** (`gemini-nano-banana-3`). Everyday requests default to a single 1K PNG with automatic background; ask for transparency to get native alpha. Advanced workflows cover raster layers, object cutouts, hard masks, editable layered SVG with PNG previews, 2K/4K/8K upscaling, instance segmentation, depth maps, camera-space surface normals, 3D-styled views, video references, search grounding, follow-up sessions, and asynchronous batch jobs. Requires Node.js **22.20.0 or newer**, Gemini API model access, and billing for real requests.

The skill lives at [skills/nb3-image](skills/nb3-image/SKILL.md). Install with:

```sh
npx skills@1.7.6 add steve-swanson/general-skills --skill nb3-image --global --agent codex
```

Invoke `$nb3-image`, for example: “Create a watercolor fox sticker with a transparent background,” or “Split this poster into registered layers.” The skill chooses the appropriate workflow and inspects the result. Depth/normal maps and rendered views are image assets, not exported 3D meshes.

```sh
node skills/nb3-image/scripts/nb3-image.mjs --help
node skills/nb3-image/scripts/nb3-image.mjs generate --prompt "A watercolor fox" --background transparent --dry-run
node skills/nb3-image/scripts/nb3-image.mjs layers --image poster.png --size 2K
node skills/nb3-image/scripts/nb3-image.mjs normals --image object.png
```

Credential precedence: nonempty process `GEMINI_API_KEY`, explicit `--credentials-file`, then `~/.config/gemini/credentials.env` containing a `GEMINI_API_KEY` assignment. Credential files are parsed as data, never executed. Keep them outside the repository. Help/dry run need no key and perform no API requests. Output defaults to `./output/nb3-image`; verify it is ignored in the actual calling project or choose a protected output directory. The helper saves every returned image and interleaved text in an ordered metadata manifest, rejects redirects, and does not retry paid requests automatically. Search and server-side session storage are off by default. Batch submission returns a job ID; collect results after completion.

Read [the workflow](skills/nb3-image/SKILL.md), [capabilities and limitations](skills/nb3-image/references/capabilities.md), [prompting recipes](skills/nb3-image/references/prompting.md), and [CLI/API usage](skills/nb3-image/references/cli.md). Unit tests use synthetic keys and mocked APIs; live feature quality and account access require separate checks.

## firecrawl

Extract public website content through the connected **Studio Firecrawl MCP**. Supports single-page scraping, URL discovery, local-first web search, and bounded local crawls. Search uses SearXNG on Studio first and automatically falls back to Firecrawl Cloud on local failures or no usable results; fallback consumes Cloud account usage. Single-page scraping may also use Cloud fallback. Crawls are local only, limited to 50 pages and depth 3.

```sh
npx skills@1.7.6 add steve-swanson/general-skills --skill firecrawl --global --agent codex
```

Invoke `$firecrawl`, for example: “Find the product documentation pages on this website and extract the installation instructions.” Requires the existing Studio service and an MCP connection. The skill includes a portable Python stdio adapter, tested library requirements, and a health-only verifier; installing the skill alone does not install dependencies or register the connection. Use the newest Python 3 already installed, with no pinned interpreter release. Read [MCP setup and verification](skills/firecrawl/references/setup.md) when configuring a client, and [the workflow](skills/firecrawl/SKILL.md) for operation selection, provider provenance, and crawl cleanup.

## kandinsky-imagesr

Upscale or restore existing images through the connected **Washburne Kandinsky ImageSR MCP**. Accepts local PNG/JPEG/WebP files up to 10 MiB, scales 1/2/4, and creativity 0–8. Results are PNGs, limited to 16,777,216 pixels. Images are uploaded to Washburne for processing.

```sh
npx skills@1.7.6 add steve-swanson/general-skills --skill kandinsky-imagesr --global --agent codex
```

Invoke `$kandinsky-imagesr`, for example: “Upscale this image 2× with low creativity and save a new PNG.” Requires the existing MCP connection; installing the skill does not install models or configure the service. Read [the workflow](skills/kandinsky-imagesr/SKILL.md) for input checks, job polling, download, cleanup, and visual inspection.

## Development

No dependency installation is needed:

```sh
npm test
```

Tests use local fixtures and injected API mocks, with temporary test homes. They must not read real credentials or call the paid API. CI runs the suite on Windows, macOS, and Linux with Node 22.20.0 and Node 24. Real model access and visual output quality require separate, explicitly authorized testing.

The optional Firecrawl adapter has Python dependencies, installed separately as described in its [setup guide](skills/firecrawl/references/setup.md). Run its offline tests with that environment's Python:

```sh
python -m unittest discover -s test -p 'firecrawl_adapter_test.py' -v
```

These tests use synthetic credentials and mocked HTTP responses; the bundled `verify.py` is the separate, explicit live health check.
