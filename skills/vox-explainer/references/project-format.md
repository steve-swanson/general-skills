# Project files

Keep project outputs outside the installed skill and public source repository. Suggested layout:

```text
project/
  brief.md
  script.md
  storyboard.json
  approval-and-costs.md
  jobs.json
  sources.json
  audio/
  assets/
  composition/
  exports/
  qa.md
```

Use versioned filenames for revisions. Download completed assets before provider URLs expire. Protect signed URLs as private bearer links and avoid putting them into public reports. Save stable provider IDs and local filenames for recovery. Never include credentials in these records.

## Storyboard schema, version 1

The bundled example is a **30-second illustrative plan**, not the 120-second default and not permission to generate. Its narration explains its own workflow, without external factual assertions. Replace it with the user's story.

Required root fields:

- `schemaVersion`: `1`.
- `title`: nonempty text.
- `aspectRatio`: `16:9` or `9:16`; make separate storyboards/compositions for both.
- `targetDurationSeconds`: positive finite number for this revision's planned timeline.
- `visualMode`: `hybrid`, `graphics`, or `generated`.
- `sources`: array of `{id, citation}`. A citation can be a URL, document/page reference, or a clearly labeled user-provided fact; the checker cannot verify its truth or license.
- `scenes`: ordered array of scene objects. Start times are derived cumulatively; scene durations include transitions, so overlaps must be accounted for in the authored timeline.

Optional root fields:

- `cameraMotion`: `strong` or `restrained`, the film's default camera path from the intake.
- `throughLineObject`: text naming the object that travels through the story, or `null` when the user declined one.
- `styleImage`: local path or provider media ID of the approved style image; never a signed URL.

Each scene has a unique `id`, `durationSeconds`, `narration`, `visual`, `onScreenText` array, and `sourceIds` array. `visual` has `kind` (`graphics`, `footage`, or `mixed`) and a nonempty `description`. It may also carry:

- `camera`: `{energy, move, depthLayers, lens, light, settle}`. `energy` is `strong` or `restrained` and defaults to the root `cameraMotion`. `depthLayers` lists at least two named layers from near to far. The other fields are text. See [visual direction](visual-direction.md).
- `throughLine`: the through-line object's state in this scene.
- `reveal`: `true` on the scene that carries the film's main reveal.

Silent scenes may use an empty narration. A scene with no factual claims can have no sources. The checker warns about unsourced narration so an editor can review it; it does not automatically assert every line needs a citation.

`generations` is an optional array for billable footage requests associated with the scene. Each request has:

- `id`: unique across the project, used in the job log.
- `provider`, `model`, `mode`: current selected route, not a generic brand label.
- `durationSeconds`: requested/generated duration before editing.
- `usedSeconds`: portion used in this scene; cannot exceed generated or scene duration. If a clip is reused in another scene, record the existing asset in that scene's visual description instead of adding a duplicate generation request.
- `minSeconds`, `maxSeconds`: live-discovered limits for that exact model/mode. Discrete supported durations, size/reference constraints, and actual account access still require provider validation.
- `capabilityCheckedAt`: ISO date (YYYY-MM-DD) when the limits were inspected. Recheck before paid work; the checker only checks formatting.
- `camera`: optional, same shape as `visual.camera`. Use it when a scene holds more than one shot, or when the footage camera differs from the scene's graphics camera; otherwise the shot inherits `visual.camera`.
- `continuesFrom`: optional ID of an earlier generation. This clip starts from that clip's last used frame, so it is generated after it.

```json
{
  "id": "g04-wall-rises", "provider": "higgsfield", "model": "seedance_2_5", "mode": "omni_reference",
  "durationSeconds": 5, "usedSeconds": 4, "minSeconds": 4, "maxSeconds": 30, "capabilityCheckedAt": "2026-11-27",
  "continuesFrom": "g03-tide-arrives",
  "camera": { "energy": "strong", "move": "crane up", "depthLayers": ["torn paper rocks near the lens", "rising sea wall", "lit storefronts"], "lens": "wide, soft background", "light": "warm street lamps from the right", "settle": "the gate, people walking through" }
}
```

The offline checker verifies structural fields, finite positive durations, total scene time within 0.1 seconds of the target, unique IDs, resolvable source IDs, and per-shot limits. It reports total requested footage seconds separately from final duration. It requires `continuesFrom` to name an earlier generation, and it warns about missing camera direction, fewer than two depth layers, shot lengths outside the camera energy's range (strong about 2–6 seconds of used footage, restrained about 4–12), the same move three times in a row, a missing or repeated reveal, and a through-line object noted in fewer than half the scenes or missing from the final scene. It does not read asset paths, make network calls, confirm sources, or enforce approval. The final measured timeline can differ from the initial approximate brief; update the storyboard after narration while keeping the original brief.

## Approval and cost record

Record the storyboard revision/hash, approved script, style/voice, account route, estimate timestamp, request counts, generation durations and resolutions, per-provider first-pass estimate, revision allowance, total cap, and the user's actual approval reference. A known monthly allowance is informational only. Report credits and dollars separately; do not invent an exchange rate. Include image, narration, music, alignment, draft-finalization, and revision costs as applicable, not just footage.

Reconcile spending as completed charges plus pending reservations plus proposed work. Keep unknown submission reservations until reconciled. A failure is not automatically refunded. If the tool gives no quote, state the uncertainty and obtain a bounded authorization before submitting. No approval checkbox in a local JSON file substitutes for the user's decision.

## Job record

For each request, store scene/generation ID, storyboard revision, prompt/settings fingerprint, provider and exact model/mode, stable input asset IDs, estimate/reservation and unit, idempotency key if supported, submission timestamp, returned job ID, status, local downloaded outputs, and actual cost if reported. Redact secrets and signed URLs from shared summaries.

Persist the intended request before submission. If submission times out before a job ID arrives, mark `unknown` and reconcile instead of issuing another paid request. Partial failures retain completed jobs and outputs. Changed prompts invalidate only affected assets and timing dependents.
