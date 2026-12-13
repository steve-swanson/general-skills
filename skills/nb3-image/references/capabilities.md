# Nano Banana 3 capabilities

Verified against Google's documentation on 2026-12-12. Account/region access and supported settings can change; consult the primary sources when an option fails. The helper uses the v1beta Interactions REST API with revision `2026-05-20`. Batch jobs use the separate GenerateContent Batch API.

## Ordinary generation and editing

- Exact model ID: `gemini-nano-banana-3`.
- Text, image, and video context; text and image outputs. Up to 14 image references, including up to 10 object references and up to 4 character references in Google's guidance. Preserve reference roles in the prompt.
- Output tiers: 1K, 2K, 4K, 8K. Tiers refer to pixel area, not a fixed long edge: an 8K 16:9 image is documented as 10880x6120. The helper does not expose undocumented custom width/height fields.
- Ratios: 1:1, 1:4, 4:1, 1:8, 8:1, 2:3, 3:2, 3:4, 4:3, 4:5, 5:4, 9:16, 16:9, 21:9. Omit to match input or use the model's square generation default.
- PNG and JPEG output. Inputs can be PNG/JPEG/WebP. Request PNG for alpha, masks, layers, maps, and precise edge work. The helper validates signatures; it is not a full image decoder.
- Thinking: minimal, medium (model default), high. The helper chooses high for layers and perception maps. Thinking affects cost/latency, not a quality guarantee. Do not set `max_output_tokens` on this image model.
- Native alpha: `response_format.background` accepts auto, opaque, transparent. Transparent requires PNG; JPEG is rejected. Request actual alpha rather than a painted checkerboard.
- All generated images carry Google's SynthID watermark. Do not promise watermark-free output.

## Raster layers and segmentation

`layers` is a prompt-driven workflow, not a made-up API task flag. Ask for 3–6 full-canvas layers, name the desired elements, and keep all objects registered at original coordinates and scale. First returned image is the inpainted base; subsequent foreground layers have transparent backgrounds. Set PNG and background auto: forcing transparent globally would also remove the base background. High thinking and a matching source aspect ratio help registration. Inspect actual alignment; do not promise perfect reconstruction before checking.

`segment` requests one or more separate transparent cutouts. Describe exact objects or provide the clean original followed by a marked copy. Explicitly remove selection marks; preserve translucent details and original placement. `instances` instead returns a single RGB map: each distinct object a flat color, background black. Those are different deliverables.

The helper saves every image block in response order and records interleaved descriptions and paths in the metadata manifest. Layer files are labeled `layer-0`, `layer-1`, etc.; inspect and describe the actual order.

## 3D-related maps

Depth, instance segmentation, and surface normals are prompt-driven image outputs, not native meshes. Request PNG, match input ratio, and specify pixel alignment. The helper's defaults include documented encodings:

- Depth: black 0m through a continuous rainbow scale to white infinity. Anchors: dark red 0.38m, red 0.80m, orange 1.28m, yellow 1.83m, yellow-green 2.47m, green 3.23m, aquamarine 4.14m, cyan 5.28m, sky blue 6.73m, blue 8.71m, violet 11.6m, magenta 16.5m, pink 27.4m, pale pink 50m. Specify whether glass should be treated as an opaque surface or ignored to measure what lies behind it.
- Normals: camera-space +x right, +y up, +z toward viewer. RGB is `(1-nx)/2`, `(1+ny)/2`, `(1+nz)/2`, scaled to 255. This flips the usual red-axis convention in some tools; downstream consumers must use the same convention. Decode with `nx=1-2R/255`, `ny=2G/255-1`, `nz=2B/255-1`, then normalize nonzero vectors.
- Instance segmentation: distinct solid colors per instance; decode by color grouping with tolerance appropriate to the actual output.

These maps are generative estimates. Check alignment and plausibility; measured accuracy requires ground truth. The helper saves maps and encoding instructions in request metadata; it does not reconstruct geometry or decode calibrated floating-point arrays.

## Hard masks

Tag the base with `image_metadata/base_image`, mask with `image_metadata/mask`. Mask must be lossless PNG, match the EXIF-oriented base dimensions, and contain at least one editable pixel. White (>127) edits; black (<=127) preserves. Prefer an explicitly binary black/white mask without feathering. Normalize camera orientation before creating the mask. Base limits: from 512x512 through the 2K patch budget, aspect ratio at most 8:1.

The helper checks PNG headers and matching dimensions when the base is PNG. JPEG orientation, actual binary mask contents, base patch budget, and decoded pixel limits are validated by Google; dry run cannot prove them. Inspect those properties with existing image tooling before a paid request. Do not silently change a source or mask.

## Direct upscale

API task `generation_config.image_config.task = "upscale"`. Accepts 1–14 images, no text, no aspect ratio, no tools; thinking has no effect. Targets 2K, 4K, 8K; helper default 2K. Preserves source composition and aspect ratio. Each side 16–16384px, total area <=8192x8192, ratio between 1:8 and 8:1.

8K requires a sufficiently large input: more than 2048 32x32 patches or long side >=4096px. A standard 2048x2048 source qualifies. Small inputs cannot go directly to 8K; a separate 2K upscale is needed first. That is another paid request; do not silently add it. Small sources can produce a result below the requested tier. Billing uses actual decoded tier up to the requested tier. The helper leaves decoded dimension/patch validation to Google.

## Layered SVG

API task `svg_layering`, returning self-contained editable SVG with live text/groups plus a flattened PNG preview. Single turn only: no `previous_interaction_id` and no tools. Complex results may take several minutes; helper deadline defaults to 600 seconds. Keep the SVG and preview together. Generated SVG is untrusted active content: do not execute scripts or load external references; inspect the raster preview before opening it in a trusted editing workflow.

## Sessions, search, video, and batches

- Sessions: opt into server storage with `--session`. Use returned interaction ID for later edits/upscales. State persistence follows Google's retention rules, not permanent local storage. Use `get` to recover a stored response after a known-ID failure. Stateless local-image edits remain available without sessions.
- Search grounding: web, images, or both. Search can add charges. Metadata retains Google Search result steps and their search suggestions/attribution. Follow Google's attribution/display requirements when publishing grounded results; do not discard provenance or execute returned HTML automatically.
- Video references: generate still images from video context, not video output. The helper supports small local MP4/WebM/MOV inline, YouTube HTTPS URLs, and uploaded Gemini file URIs. Large video upload is a separate Files API workflow; use the existing uploaded URI in a raw request. An uploaded file must be ready for inference.
- Batch: asynchronous GenerateContent requests, lower rates, target turnaround up to 24 hours. Submit inline requests under 20MB or reference an existing uploaded JSONL input file. Status/collect/cancel are explicit, single operations; no automatic polling or resubmission. The collector handles inline results and Google result JSONL files, retains successes on partial failure, and labels results by request index/key in metadata. Do not assume all Interactions fields translate directly to GenerateContent.
- Raw `request` supports documented settings not given a dedicated CLI flag, such as video sampling/segment processing or alternative response formats. It fixes the model, rejects agent/stream/background mode and incompatible known task combinations. Google validates the rest; this is not a schema validator for every future API field.

## Cost and access

Requires Gemini API model access and billing; no free API tier is listed for NB3. Higher resolution, reasoning, reference inputs, multiple outputs, and grounding affect cost. Check current pricing for estimates rather than hard-coding a total. No automatic retries or speculative paid attempts. API requests send selected source media and prompts to Google.

## Primary sources

- [Model, pricing, and features](https://aistudio.google.com/docs/models/gemini-nano-banana-3)
- [Image generation and advanced examples](https://aistudio.google.com/docs/image-generation)
- [Interactions API and storage](https://aistudio.google.com/docs/interactions-overview)
- [Interactions REST schema](https://aistudio.google.com/api-reference/interactions-api/create-interaction)
- [Batch API](https://aistudio.google.com/docs/batch-api)
- [Files API](https://aistudio.google.com/docs/files)
