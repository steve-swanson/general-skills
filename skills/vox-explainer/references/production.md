# Explainer production

Use the resolved brief and provider choices from `SKILL.md`. Keep the working film in the user's chosen output directory, outside the installed skill. This workflow creates an editable composition plus a rendered video; it does not install software, configure secrets, or create an `.env` file.

## 1. Establish the explanation

Identify the question the film will answer, the audience's starting knowledge, and the one idea they should remember. Build a concrete hook, the minimum context, an explanation with visible evidence, and a closing observation that answers the hook. A surprising fact needs a source before it becomes the opening line.

Maintain a claims ledger with a stable claim ID, the exact claim, its source URL or supplied document location, publication/retrieval date, relevant evidence, and any uncertainty. Attach claim IDs to narration and to charts, quotations, labels, dates, and numbers. Prefer primary sources; cross-check consequential or disputed claims independently. Do not turn disagreement into a precise unsupported statement. Label estimates, reconstructions, and illustrative imagery where that distinction matters.

Break the script into beats with stable IDs. Each beat records its narration, claim IDs, explanatory purpose, scene type, visible text, asset references, and camera direction. Useful scene types include a sourced photograph, diagram, map, comparison, document, quotation, timeline, data chart, and illustrative clip. Choose a scene because it helps explain that beat. A numerical claim usually deserves a chart or exact typeset number rather than decorative footage. Build that chart as a layered paper set with a camera move, not a flat slide.

## 2. Resolve assets and a consistent visual treatment

Define a small palette, type hierarchy, caption area, texture treatment, light direction, and camera path, following [visual direction](visual-direction.md). Before approval, use only supplied assets or local/free placeholders for a representative frame. Paid reference frames wait until the main skill's approval gate, followed by narration measurement and the approved asset-generation phase. Reuse the treatment across the film; preserve the user's branding when provided. The editorial aesthetic does not require Vox logos or a claim of affiliation.

Keep an asset manifest recording each asset's local path, origin, creator, source URL, applicable license or permission, required attribution, and beats that use it. For generated assets also record provider, model, prompt, reference inputs, job ID, and generation settings. A repository's code license does not license the photographs, fonts, music, or example videos it happens to include.

Inspect images rather than choosing from filenames alone. Check subject identity, location, date/context, resolution, crop, and background removal. Preserve document legibility. When appropriate archival material is unavailable, use a clearly drawn explanation or labeled reconstruction. Do not present a generated scene as documentary evidence.

Keep facts, chart labels, subtitles, and important typography as editable HTML/SVG or another precise composition layer. Generated image/video text can serve a decorative purpose, but must not be the sole carrier of a fact that needs to remain correct.

## 3. Generate narration, then measure it

Use the approved script and the resolved narrator/language settings. Maintain a pronunciation list for names, acronyms, dates, and technical terms; distinguish spoken wording from display wording. Generate by coherent beat or paragraph, keeping voice settings stable. Preserve enough surrounding context for natural delivery when the provider supports it.

Save each audio result before progressing. Measure the actual file, including pauses that will remain in the edit:

```sh
ffprobe -v error -show_entries format=duration -of json assets/audio/beat-01.wav
```

Create a timing record from measured speech durations and deliberate gaps. Derive scene starts, ends, and the complete film duration from this record. The target duration in the brief is a planning constraint; it is not evidence that generated narration fits. If the film exceeds the requested duration, tighten the script and regenerate affected narration, or revise pacing within the user's brief. Avoid speeding narration beyond comfortable comprehension just to fit footage.

Prefer provider timestamps when available and verified against playback. Otherwise use an available alignment tool against the final narration and approved spoken text. Store word or phrase boundaries and inspect uncertain words. Normalize numbers and abbreviations for alignment while preserving the intended on-screen spelling. Never present character-count interpolation as synchronized captions. If alignment is unavailable, manually time and verify phrase captions or report captions as unfinished.

An edit to narration invalidates its duration and captions, and may shift subsequent scenes. Recompute downstream timing before rendering. Cache using content and settings, not only filenames or file sizes; retain earlier takes so a revision is recoverable.

## 4. Compose with HyperFrames

Use an already available, identified HyperFrames installation and its supported Node.js, browser, and FFmpeg dependencies. Record the CLI version and inspect command help. Missing runtime components require a setup explanation; do not turn a film request into an automatic installation or skill update. Avoid floating `npx` invocations that might download a new package without an explicit setup decision.

Create the project files directly or use an already authorized scaffold that will not install skills. Keep `index.html` as the composition root, scene files under `compositions/`, and local media/fonts under `assets/`. Use the current [composition format](https://github.com/heygen-com/hyperframes/blob/main/skills/hyperframes/references/format.md) when authoring mounts and scene templates.

Build precise diagrams, maps, charts, typography, and collage layers with HTML, SVG, CSS, and seekable GSAP animations. Build them as layered paper sets with props, depth of field, and a camera move, then finish the film with one grain, dust, vignette, and grade layer beneath the captions; see [visual direction](visual-direction.md). Encode dimensions and duration on the composition. Register a paused timeline for each composition ID in `window.__timelines`; make a visible state a function of timeline time, not elapsed wall-clock time. Use stable element IDs and explicit local timing. Avoid unseeded randomness, timer-driven animation, and render-time network dependencies. Use locally available, licensed fonts and pinned animation assets.

Scene templates, their mounted hosts, and timeline IDs must agree. Use explicit starting/ending values for scene animation so seeking backward does not change the result. Let the runtime seek media; declare narration and music as timed audio with unique IDs. Mute generated clip audio unless it was deliberately selected for the mix. Keep text separate from its entrance animation wrapper where necessary to preserve runtime visibility control.

For another aspect ratio, reflow the scene: change composition dimensions, text wrapping, chart geometry, image framing, and caption placement. Preserve editable scene data and the underlying assets. Do not obtain a vertical explainer by blindly cropping a horizontal render. Inspect each requested ratio independently, including platform overlays and safe text areas.

Run checks from the film's project directory. These examples assume `hyperframes` resolves to the installed CLI; use the verified installation's executable path otherwise:

```sh
hyperframes --version
hyperframes check --help
hyperframes render --help
hyperframes lint
hyperframes check --json
hyperframes snapshot --at 1.5,4.5,8.5
hyperframes render --quality delivery -o final.mp4
```

Replace the sample snapshot times with a midpoint and a readable end state for every scene, plus relevant transitions. Read the resulting images. Fix errors and evaluate warnings; an audit with no sampled frames does not establish visual quality. CLI options evolve, so installed help takes precedence over these examples. See the official [CLI reference](https://github.com/heygen-com/hyperframes/blob/main/docs/packages/cli.mdx). Do not publish or upload the project merely to preview or render it locally.

## 5. Add generated footage when useful

Use the selected provider's current image/video schema and limits. The film's duration and a model's maximum clip duration are separate quantities. Split a long beat into purposeful shots, request supported short clip lengths, and conform completed footage to the measured narration timeline. Keep title cards, precise annotations, maps, and captions in the composition even when generated footage supplies the background.

Give each shot a visual purpose, the style image as a reference, continuity requirements, and its camera direction from the storyboard (path, move, depth layers, lens, light, settle), plus the no-flat avoid list from [visual direction](visual-direction.md). Generate clips in storyboard order; a shot that continues the previous space starts from the previous clip's last used frame. Compare outputs with the established treatment. Inspect the full clip for identity changes, distorted lettering, implausible movement, incorrect details, and unwanted audio. A frozen final frame can bridge a short gap; long holds need an editorial decision, not automatic padding that hides insufficient footage.

Save job IDs and outputs as they arrive. Reuse completed assets, bound concurrency to provider limits, and account for revisions within the approved spend. Recover uncertain submissions using status/idempotency support before retrying. Failed generation does not justify silently changing models or making a duplicate paid submission.

## 6. Optional local production

If the user chooses a local route and the components are already provisioned, combine HyperFrames with supplied or appropriately licensed images, generated diagrams, local narration, and local alignment. Kokoro can supply local speech; IndexTTS is an option when its installed model, hardware, voice reference, and license suit the task. WhisperX can align speech for captions. They are optional adapters, not prerequisites for using hosted narration.

Check actual installed commands/APIs and model availability before use. Local tools may download weights on first run; do not trigger that implicitly. IndexTTS has its own model license. WhisperX needs a suitable language alignment model and can leave some tokens unaligned. Speaker diarization is unnecessary for a single narrator. With local narration unavailable, supplied recordings remain usable; do not silently move an explicitly local project to a paid provider.

## 7. Mix, verify, and deliver

Keep narration intelligible, lower music under speech, and use sound effects at purposeful visual events. Listen for abrupt joins, mismatched voice levels, clipping, pumping, and pronunciation errors. Apply loudness/true-peak targets appropriate to the destination, and measure the final mix rather than assuming that a gain setting establishes compliance.

Verify the encoded deliverable, not just its source project:

```sh
ffprobe -v error -show_entries format=duration:stream=codec_name,codec_type,width,height,avg_frame_rate,sample_rate -of json final.mp4
```

Confirm the requested dimensions, frame rate, audio presence, and duration against the measured timeline. Decode sample frames around joins and caption changes; check for black gaps, missing media, truncation, and text outside safe areas. Review each shot's depth and camera motion with the checklist in [visual direction](visual-direction.md). Play the complete film with sound at normal speed. Check that quotations/numbers match the claims ledger and captions follow the spoken words. If full playback cannot be inspected, state that verification limit instead of claiming a complete audiovisual review.

Deliver the MP4, editable project, final script, available subtitle sidecars, sources/credits, and a short record of unresolved limitations. Identify generated illustrative footage when relevant. Retain source assets and per-beat results for revision. Publish only when the user requests it.
