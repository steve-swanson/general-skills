---
name: nb3-image
description: Generate and edit images with Google's Nano Banana 3 (gemini-nano-banana-3). Use when the user requests nb3-image, NB3, Nano Banana 3, Gemini image generation, transparent assets, image edits, reference-image compositions, raster layers, object cutouts, hard masks, layered editable SVGs, upscaling, depth maps, surface normals, instance segmentation, 3D-looking images, turnarounds, video-inspired images, or batch image production with this model.
---

# NB3 Image

Use the bundled dependency-free Node helper at `scripts/nb3-image.mjs`, resolved relative to this skill directory, not the working directory. Requires Node.js 22.20.0 or newer. Requests use the user's Gemini API account and incur API charges. Exact model: `gemini-nano-banana-3`; do not substitute another model or provider silently.

## Everyday workflow

1. Decide whether this is a new image, reference composition, or edit. Inspect all local reference/edit images with an available image viewer first. Preserve the user's exact text, names, composition constraints, and details they want unchanged.
2. Choose the simplest command that meets the request. Ordinary images use `generate`; changes to an existing image use `edit`. `generate` accepts reference images too. Default to one request, PNG, 1K, medium thinking, automatic aspect ratio/background, and no search. Choose a ratio when the use clearly implies one; honor explicit resolution and thinking requests. Do not ask routine settings questions before a clear image request.
3. For transparency, pass `--background transparent --format png` and describe the desired cutout/edges. Preserve existing alpha when editing a transparent source. For an explicitly opaque result, pass `--background opaque`.
4. Write multiline or shell-sensitive prompts into a temporary prompt file; use `--prompt-file`. Never interpolate user text into a shell command. Remove task-created temporary prompt files afterward.
5. Choose a protected output directory. In a Git project verify it is ignored using `git check-ignore`; otherwise choose a private directory outside the repository. The bundled `output/` ignore applies only in this repository. Metadata contains prompts and may contain private source context.
6. Run the helper; use `--dry-run` first when arguments or input constraints are uncertain. Dry runs validate locally without credentials, requests, or output writes. They do not guarantee model access or validate every decoded pixel or remote media constraint.
7. Inspect saved raster images before delivery. Check exact text, composition, alpha, and unchanged details. Check every raster layer/cutout, not just the final returned image. Report discrepancies honestly; do not launch extra paid attempts without a reason within the user's requested scope.
8. Return image paths with a short description. For layered work, include the ordered assets and metadata manifest; for SVG, include the SVG and PNG preview. Keep the metadata for reproducibility. Do not execute or automatically open generated SVG/HTML as active content; inspect the PNG preview first.

```sh
node "<skill-dir>/scripts/nb3-image.mjs" generate --prompt-file "prompt.txt" --dry-run
node "<skill-dir>/scripts/nb3-image.mjs" generate --prompt-file "prompt.txt" --background transparent
node "<skill-dir>/scripts/nb3-image.mjs" edit --image "source.png" --prompt-file "edit.txt"
```

Replace `<skill-dir>` with this skill's absolute directory. Keep count at one unless the user asks for multiple images. Several output layers or cutouts from one request are different from generating extra variants.

## Choose advanced workflows

Read [capabilities and restrictions](references/capabilities.md) before advanced work, [prompt recipes](references/prompting.md) when constructing specialized prompts, and [CLI/API recipes](references/cli.md) for concrete arguments, raw requests, sessions, video references, and batch lifecycle.

| User intent | Command / approach |
| --- | --- |
| New image; reference-based composition; 3D render style | `generate`, optional repeated `--image` |
| Modify, restore, recolor, restyle, combine sources | `edit` with source images and explicit preservation instructions |
| Preserve pixels outside a supplied region | `edit --image base.png --mask mask.png`; binary white edits, black preserves |
| Split a scene/poster for parallax or element editing | `layers --image source.png`; optional prompt names/order, high thinking, PNG, background auto |
| Isolate objects or objects selected by visual markup | `segment --image original.png --prompt-file targets.txt`; optionally supply marked reference too |
| Color-coded instance masks | `instances --image source.png`; optional target instructions |
| Depth or camera-space normals for 3D workflows | `depth` or `normals --image source.png`; PNG, high thinking |
| Direct resolution increase | `upscale --image source.png --size 2K\|4K\|8K`; no prompt, ratio, search, or thinking flags |
| Editable vector layers and text | `svg --prompt-file design.txt`; optional image references; saves SVG plus PNG preview |
| Continue a generation/edit consistently | First request `--session`, then `edit --previous ID --session --prompt-file changes.txt` |
| Ground an image in current facts or visual references | Explicit `--search web\|images\|both`; retain attribution/search metadata |
| Thumbnail/poster/art inspired by a video | `generate --video clip.mp4` or `--video-uri` with prompt |
| Unusual documented Interactions API settings | `request --request-file request.json`; model remains fixed to NB3 |
| Many nonurgent images at Batch API rates | `batch-submit`, then `batch-status`, `batch-collect`, optionally `batch-cancel`; use GenerateContent schema |

The model produces raster views, maps, cutouts, and editable SVGs. A 3D-styled image, turnaround, depth map, or normal map is not a mesh, CAD file, rig, or verified physical measurement. If the user asks for a 3D asset, establish the requested deliverable from context and explain where downstream reconstruction/modeling is required.

## Credentials and failures

Credential precedence: nonempty process `GEMINI_API_KEY`, then explicit `--credentials-file`, otherwise `~/.config/gemini/credentials.env` containing a `GEMINI_API_KEY` assignment. Files are parsed as data, never sourced/executed. Missing/invalid explicit files fail without fallback. No key CLI argument. Never read or print credential contents, include keys in prompts, or change credentials as part of image creation. Use private secret entry only when the user asks to configure access.

Requests go only to `generativelanguage.googleapis.com`, reject redirects, and have a 600-second total deadline by default. Inputs must fit a serialized request smaller than 20MB; use an already uploaded Gemini Files URI for larger video/media via the raw request path. The helper neither fetches arbitrary output URLs with credentials nor retries requests. A timeout, network failure, or 5xx can still represent completed billable work. Keep partial saved assets, report the safe error and interaction/batch ID when available, and inspect stored state before considering resubmission. Do not print raw API bodies or headers when troubleshooting.

Server-side interaction storage is off by default. `--session` enables it for deliberate iteration; follow-up steps need `--session` too if they must be continued again. Search is off by default and can add charges. Batch work is asynchronous: submitting the job is not delivering its images. Retain the job ID and collect its results; never claim a pending batch or dry run proves live output quality.
