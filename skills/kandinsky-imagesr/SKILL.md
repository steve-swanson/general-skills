---
name: kandinsky-imagesr
description: Upscale or restore an existing image using the Washburne Kandinsky ImageSR MCP. Use for image enlargement, super-resolution, and restoration requests, including explicit Kandinsky ImageSR requests; not for text-to-image generation.
---

# Kandinsky ImageSR

Use the connected Washburne Kandinsky ImageSR MCP. Discover tools by the `kandinsky_` names below; harness prefixes can vary (currently `mcp__local_washburne_kandinsky_imagesr__`). Inspect the current schemas before calling them. If the connection is missing, report it without reading credentials or changing MCP configuration.

## Prepare the image

Inspect the source with an available image viewer. Resolve it to an absolute path on the client machine, not a path on Washburne. Check format, byte size, and dimensions locally before submission. Supported inputs are PNG, JPEG, or WebP up to 10 MiB; the output must be at most **16,777,216 pixels**. For input width `w`, height `h`, and scale `s`, check `(w * s) * (h * s)` against that cap.

Honor the requested scale and creativity. Supported scales are **1, 2, 4**; scale 1 supports restoration without enlargement. Creativity ranges from **0 to 8**, with service default **4**. Lower creativity is a starting point when preserving details matters; it is not a fidelity guarantee. If enlargement is requested without a factor, choose 2 when it fits and state that choice. If the requested dimensions or scale cannot fit, explain the constraint and resolve the target before submission; do not silently resize or change the requested factor.

Choose a new absolute output path ending in `.png`, with an existing writable parent directory. Preserve the original. The download tool refuses to overwrite existing files; choose another filename when occupied. The image is uploaded to Washburne for processing, even though submission uses a local file path.

## Submit, poll, download

| Tool | Arguments | Purpose |
| --- | --- | --- |
| `kandinsky_health` | none | Check availability and queue without loading the GPU model. Use when diagnosing readiness. |
| `kandinsky_submit` | `input_path`, optional `scale`, `creativity` | Upload the image and receive a job ID. Pass the chosen settings explicitly. |
| `kandinsky_status` | `job_id` | Read `queued`, `running`, `done`, `failed`, or `cancelled`. |
| `kandinsky_download` | `job_id`, `output_path`, optional `delete_after` | Save completed PNG; `delete_after` defaults to true. |
| `kandinsky_cancel` | `job_id` | Cancel queued/running work or delete an owned completed result. |

Submit once and retain the job ID. Poll status at reasonable intervals while queued/running; avoid rapid polling. On `done`, download promptly with `delete_after: true`. Jobs expire after **one hour**; remote results are temporary. Cancel only the task's job when abandoned, or delete its result once no longer needed. If cleanup fails, report the job ID and outstanding cleanup.

On a status failure, report the safe error and retain any useful output. Do not automatically resubmit after a submit timeout or ambiguous network failure: a job may already exist. With a known job ID, check status before deciding whether another run is needed. If download fails while the job remains available, fix the local path problem and retry the download rather than running inference again. If it expired or was deleted, report that recovery requires another submission.

## Inspect and deliver

Open the downloaded PNG and compare it with the source. Check dimensions, requested detail preservation, text, faces, edges, and obvious artifacts where relevant. Restoration may invent details; do not present enhanced text or features as recovered factual evidence. Keep quality claims limited to what was actually inspected.

Return the saved PNG path, scale, creativity, and any visible limitations. Show the image when the environment supports it. Report a result as saved only after the download succeeds; distinguish successful processing from visual quality. Follow the user's scope before submitting additional enhancement attempts.
