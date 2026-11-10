---
name: gpt-image
description: Generate and edit raster images through the OpenAI Images API with GPT Image 2.5 or 2.6 Flare and Sunburst. Use for requests to create illustrations, product images, posters, images with text, transparent assets, or changes to existing images, including explicit GPT Image model requests.
---

# GPT Image

Use the bundled Node helper at `scripts/gpt-image.mjs`. Resolve its path relative to this skill directory, not the user's working directory; quote paths containing spaces. Requires Node.js 22.20.0 or newer. Real requests use the user's OpenAI API credentials and may incur charges.

## Prepare and choose

1. Identify whether the user wants a new image or an edit. For edits, inspect every source image with the available image viewer before choosing changes. If required inputs are missing, ask for those inputs.
2. Preserve the user's exact requested text, names, and unchanged details. Build a concrete prompt describing subject, composition, style, text, and any edit constraints. Write prompt files in an OS temporary directory, remove those task-created temporary files after use, and use a prompt file for multiline or shell-sensitive text so quoting cannot alter the request or execute content.
3. Honor explicit model, version, and variant choices. Otherwise choose **Flare** for ordinary or fast work and **Sunburst** for demanding detail, exact text, layout, or precise edits. Default to version **2.6**; if the user asks for **2.5**, honor it with the same variant selection logic. These are workflow choices, not guarantees about output quality or speed.
4. Read [model capabilities](references/model-capabilities.md) for exact supported settings and limitations before choosing nondefault options. Never substitute a model silently when it is unavailable.

Exact model IDs: `gpt-image-2.5-flare`, `gpt-image-2.5-sunburst`, `gpt-image-2.6-flare`, `gpt-image-2.6-sunburst`. The helper itself defaults to 2.6 Flare; pass the chosen model explicitly when using the workflow above. Conflicting explicit version/variant flags fail even with an exact model.

## Run

Use `generate` with no input images or `edit` with repeated `--image` flags. Supply exactly one prompt source:

```sh
node "<skill-dir>/scripts/gpt-image.mjs" generate --prompt-file "prompt.txt" --model gpt-image-2.6-flare --dry-run
node "<skill-dir>/scripts/gpt-image.mjs" generate --prompt-file "prompt.txt" --model gpt-image-2.6-sunburst --size 1536x1024
node "<skill-dir>/scripts/gpt-image.mjs" edit --image "source.png" --prompt "Change only the background to pale blue; preserve the subject and all text" --model gpt-image-2.5-sunburst
```

Replace `<skill-dir>` with this skill's actual directory. A dry run validates prompt/settings/input files without reading credentials, making requests, or writing files. Use it to check uncertain CLI inputs before a paid request. `--help` also works without credentials.

Defaults are one PNG, medium quality, automatic size/background, output `./output/gpt-image`, and omitted complexity. Keep count at one unless the user asks for multiple images. Request `--background transparent --format png` (or WebP) for transparent assets. For edits, provide 1–16 readable PNG/JPEG/WebP regular files, each at most 50 MB.

Credential precedence is nonempty process `OPENAI_API_KEY`, then `--credentials-file` if supplied, otherwise `~/.config/openai/credentials.env`. Let the helper load credentials as data. Do not read or print credential contents, put keys in prompts/CLI flags, or change credential configuration as part of image creation. If credentials or model access are missing, report the issue without exposing secrets.

## Inspect and deliver

Inspect saved images using an image viewer before returning them. Check requested text, composition, transparency, and preservation of unchanged details. Report any visible discrepancy honestly. Do not automatically start additional paid attempts just because a result is imperfect; follow the user's requested scope.

Return the saved image paths and a brief description, including the selected model when useful. Keep the metadata with the images for reproducibility: it includes the original prompt and may be private. The bundled ignore rule covers only this repository. Output defaults to the current working directory, including when globally installed in another project, where it may be tracked. Before writing, verify the chosen output is ignored using `git check-ignore` in that project, or choose a protected location outside the project. Protect prompt files too.

On a failure, report the safe error and any partial saved paths, retaining existing files. The helper retries only explicit 429 responses, at most twice, with a bounded delay. Do not independently retry ambiguous network errors, timeouts, or 5xx responses: the service may already have completed billable work. Never expose raw response bodies, headers, or credentials when diagnosing a failure.
