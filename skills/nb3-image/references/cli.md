# CLI and API recipes

Run `node "<skill-dir>/scripts/nb3-image.mjs" --help` for the full flag list. Resolve `<skill-dir>` to the actual installed skill. Every real request uses a paid Gemini API account. Examples use prompt files to keep shell-sensitive text intact. Add `--dry-run` to validate without credentials, network, or output writes.

## Generation and editing

```sh
node "<skill-dir>/scripts/nb3-image.mjs" generate --prompt-file "scene.txt" --aspect-ratio 16:9
node "<skill-dir>/scripts/nb3-image.mjs" generate --prompt-file "sticker.txt" --background transparent
node "<skill-dir>/scripts/nb3-image.mjs" generate --image "character.png" --image "product.png" --prompt-file "composition.txt" --thinking high --size 2K
node "<skill-dir>/scripts/nb3-image.mjs" edit --image "source.png" --prompt-file "changes.txt"
node "<skill-dir>/scripts/nb3-image.mjs" edit --image "base.png" --mask "binary-mask.png" --prompt-file "replacement.txt"
```

Default output: `./output/nb3-image`, relative to the current working directory. Each asset and metadata file has an exclusive unique filename; existing files are never overwritten. Choose a protected `--output-dir` when the default is not ignored. Metadata records prompt/request settings, ordered text/images, grounding, usage, IDs, and batch request keys; base64 source inputs are omitted for ordinary interactions. Treat all metadata and batch manifests as private.

## Layers, maps, SVG, and upscale

```sh
node "<skill-dir>/scripts/nb3-image.mjs" layers --image "poster.png" --prompt-file "layer-order.txt" --aspect-ratio 3:4 --size 2K
node "<skill-dir>/scripts/nb3-image.mjs" segment --image "scene.png" --prompt-file "objects.txt"
node "<skill-dir>/scripts/nb3-image.mjs" instances --image "crowd.png" --prompt "Segment each person separately"
node "<skill-dir>/scripts/nb3-image.mjs" depth --image "room.png" --prompt "Measure through the window glass"
node "<skill-dir>/scripts/nb3-image.mjs" normals --image "object.png"
node "<skill-dir>/scripts/nb3-image.mjs" svg --prompt-file "editable-poster.txt" --size 2K --aspect-ratio 3:4
node "<skill-dir>/scripts/nb3-image.mjs" upscale --image "source.png" --size 4K
```

`layers`, `instances`, `depth`, and `normals` have useful built-in prompts; a supplied prompt adds exact user instructions. `segment` requires target instructions. Perception outputs are RGB PNG maps; the helper does not export meshes or decode maps to floating-point arrays. `upscale` accepts repeated `--image` and returns one result per source in input order; it rejects prompts/ratios/search/thinking. Read [capabilities](capabilities.md) for 8K prerequisites and mask constraints.

## Consistent follow-up edits

```sh
node "<skill-dir>/scripts/nb3-image.mjs" generate --prompt-file "character.txt" --session
node "<skill-dir>/scripts/nb3-image.mjs" edit --previous RETURNED_ID --prompt-file "new-pose.txt" --session
node "<skill-dir>/scripts/nb3-image.mjs" get --interaction RETURNED_ID
node "<skill-dir>/scripts/nb3-image.mjs" upscale --previous RETURNED_ID --size 4K
```

The first request must have been stored. Continue from the latest returned ID; use `--session` on each turn you want to continue later. Default `store=false` is stateless. `get` retrieves an already stored interaction without creating another generation but writes new local copies of its assets. SVG does not support previous IDs. After a known-ID timeout/error, inspect stored state instead of submitting a duplicate generation.

## Search and video references

```sh
node "<skill-dir>/scripts/nb3-image.mjs" generate --prompt-file "factual-infographic.txt" --search both
node "<skill-dir>/scripts/nb3-image.mjs" generate --video "clip.mp4" --prompt-file "thumbnail.txt"
node "<skill-dir>/scripts/nb3-image.mjs" generate --video-uri "https://www.youtube.com/watch?v=VIDEO_ID" --prompt-file "poster.txt"
```

Search supports `web`, `images`, `both`; it is off by default. Preserve citations/search suggestions from metadata and follow Google's display requirements. Do not execute returned search-suggestions HTML automatically. Video is input context for still-image output. Small MP4/WebM/MOV files can be sent inline; serialized request must stay below 20MB, including base64 overhead. For larger media, upload using Google's Files API, wait for readiness, then pass its HTTPS `generativelanguage.googleapis.com` URI as `--video-uri`. This helper does not upload large files itself.

## Advanced raw requests

Use `request --request-file request.json` for additional documented Interactions settings. JSON is parsed as data, never evaluated. Model must be absent or `gemini-nano-banana-3`; helper fills it in. No custom endpoint/key/header flags. Agent, streaming, and background requests are not handled. Image-model `max_output_tokens` is rejected. Other fields are validated by Google, not silently dropped.

Example video segment/sampling configuration (use a real ready uploaded URI):

```json
{
  "model": "gemini-nano-banana-3",
  "store": false,
  "input": [
    {
      "type": "video",
      "uri": "https://generativelanguage.googleapis.com/v1beta/files/FILE_ID",
      "mime_type": "video/mp4",
      "processing": {"type": "static", "start_offset": "10s", "end_offset": "20s", "fps": 1}
    },
    {"type": "text", "text": "Create a cinematic poster inspired by this scene."}
  ],
  "response_modalities": ["text", "image"],
  "response_format": {"type": "image", "mime_type": "image/png", "image_size": "2K"},
  "generation_config": {"thinking_level": "high"}
}
```

Leave the image `delivery` field unset: a live NB3 check rejected explicit `delivery: "inline"`, despite that field appearing in the general API schema. The documented image workflows return inline data without it. Remote output asset URLs are not followed automatically. Source images can use inline base64 blocks or existing Files URIs. Protect request JSON like prompts and source files. Interleaved text and multiple image outputs are retained in manifest order; actual model support governs what is returned.

## Batch jobs

Batch uses GenerateContent JSON, not Interactions JSON. For small batches create a protected request file:

```json
{
  "batch": {
    "display_name": "nb3-assets",
    "input_config": {
      "requests": {
        "requests": [
          {
            "metadata": {"key": "sticker"},
            "request": {
              "contents": [{"role": "user", "parts": [{"text": "A cheerful watercolor fox sticker, isolated with true alpha."}]}],
              "generationConfig": {
                "responseModalities": ["TEXT", "IMAGE"],
                "imageConfig": {"imageSize": "1K", "background": "transparent"}
              }
            }
          }
        ]
      }
    }
  }
}
```

```sh
node "<skill-dir>/scripts/nb3-image.mjs" batch-submit --request-file "batch.json" --dry-run
node "<skill-dir>/scripts/nb3-image.mjs" batch-submit --request-file "batch.json"
node "<skill-dir>/scripts/nb3-image.mjs" batch-status --batch batches/RETURNED_ID
node "<skill-dir>/scripts/nb3-image.mjs" batch-collect --batch batches/RETURNED_ID
node "<skill-dir>/scripts/nb3-image.mjs" batch-cancel --batch batches/RETURNED_ID
```

For larger batches, the input configuration can instead reference an already uploaded JSONL file with `"input_config": {"file_name": "files/FILE_ID"}`. Each line follows Google's GenerateContent batch format. The helper does not create/upload that file. Explicitly choose batch work when the user accepts delayed delivery. Submission saves a job manifest and returns immediately; check status at an appropriate later time and collect after `JOB_STATE_SUCCEEDED`. Do not automatically resubmit a pending/failed job. The collector supports inline responses and Google-hosted JSONL results, saving each returned asset and associating it with request index/key. Partial failures return `ok:false` with successful paths and metadata. A job can contain successful text-only responses; assess whether that satisfies its requested outputs.

## Credential configuration

Store `GEMINI_API_KEY` in the process environment or `~/.config/gemini/credentials.env`. On Windows this resolves from the actual user home, for example `C:\Users\Steve\.config\gemini\credentials.env`. Supply another local file with `--credentials-file`; a nonempty process value takes precedence. No implicit repository `.env` loading or fallback from invalid explicit files.

Both Google standard keys and newer authorization keys are passed unchanged in the `x-goog-api-key` header; do not reject authorization keys just because they contain a period. See [Google's authentication guidance](https://aistudio.google.com/docs/api-key).

The skill does not configure credentials during image generation. When configuration is separately requested, use secure secret input and write the assignment without printing the value; preserve unrelated settings and restrict file access using the host's available controls. Verify only existence and the expected variable name, not the value.
