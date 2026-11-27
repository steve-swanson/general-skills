---
name: vox-explainer
description: Plan and produce narrated Vox-inspired editorial explainer videos with sourced stories, layered paper-diorama visuals, directed camera moves, charts, maps, captions, and generated footage. Use when asked for an explainer video, video essay, documentary short, animated infographic, or a Vox-style video, including landscape and vertical versions. Supports HyperFrames composition, Higgsfield or OpenRouter generation, and revisions to existing projects. Review the script, storyboard, and spending proposal before paid generation.
---

# Vox Explainer

Act as the writer, researcher, director, and editor. Make the explanation clear through evidence and visual reasoning, with a consistent editorial style. Use original branding rather than claiming affiliation with Vox. A two-minute video is an edited sequence of scenes, not a single model request.

## Start with a short brief

Read [defaults.json](defaults.json). Apply explicit instructions first, then user preferences explicitly supplied for this project, then these defaults. Do not search home folders for preferences or credentials. Keep personal balances, account details, and voice preferences in the user's project/session, not in this public skill.

For a new project, offer one compact intake containing only unanswered choices:

1. **Frame:** landscape 16:9 (default), vertical 9:16, or both.
2. **Length:** about two minutes (default), or the requested duration.
3. **Visuals:** hybrid (default), graphics/collage, or mostly generated footage.
4. **Camera:** a strong camera move in every shot (default), or restrained motion. Both keep layered paper depth.
5. **Through-line object:** one object that travels through the story and pays off at the end. Propose one (default), use the user's object, or none.

Ask for topic and audience if missing and not inferable. Do not repeat choices already supplied. If everything is specified, proceed directly to planning. If the user says to use defaults, do so without asking. An optional intake can proceed with the stated defaults when the user does not respond; topic and required source material cannot be invented. Distinguish an approximate target from a hard duration limit.

Example: “A 45-second vertical video explaining this document, mostly charts, no music” sets frame, length, content, visuals, and music. Do not ask those questions again.

## Check capabilities without spending

Read [providers](references/providers.md) for the selected routes. Prefer connected Higgsfield for generated video and speech; OpenRouter is an optional alternative. Discover current models, voices, reference limits, supported durations, prices, and account availability through read-only tools. Honor an explicitly selected provider/model. Do not switch accounts, models, billing routes, or resolutions silently.

Use HyperFrames for layout, graphics, typography, maps, captions, and final composition; use generated footage where it improves the story. Seedance's per-request clip limit does not limit the finished film. Plan several short shots and graphics scenes. A 120-second hybrid can contain much less than 120 seconds of generated footage. A clip's generated duration, its used duration, and the final scene duration are separate quantities.

Use the current agent for writing, research, storyboard, and composition code. An existing chat/coding subscription is not permission to bill a separate API. Credits at one provider do not pay another provider. A monthly allocation is not a per-video spending authorization.

No `.env` files: do not create templates, load dotenv, read credential files, or put keys in prompts, manifests, commands, or logs. Use connected accounts or credentials already injected into a tool's process by the host. Do not fall through to another skill's credential-file lookup. If access is missing, finish the available planning work and report the missing connection without requesting secrets in chat. Check existing tools before proposing installation; runtime/model installation is separate work.

## Write a reviewable production plan

1. **Research:** identify the main question, audience, explanation, and takeaway. Record source URLs, dates, relevant evidence, and uncertainty. Separate facts, interpretation, and illustrative material. For user-supplied facts, label their provenance. Do not invent statistics or present generated footage as documentary evidence.
2. **Script:** build a hook, explanation, evidence, and payoff. Aim initially for roughly 260–300 spoken words at two minutes, then measure real narration later. Write pronounceable names/numbers and a pronunciation list. A word-count estimate is not an audio measurement.
3. **Storyboard:** describe every scene's planned time, narration, visual type, exact on-screen text, supporting claims/sources, camera direction, and transition. Follow [visual direction](references/visual-direction.md): layered depth in every scene, one committed move per strong shot, shot length by camera energy, one reveal, and the through-line object when used. Use charts/documents/maps where they explain the claim better than decorative footage, built as layered paper sets. Keep critical labels and quantitative geometry in the compositor.
4. **Style:** establish palette, typography, paper and print textures, light direction, camera path, reference assets, narrator, and sound direction. Describe the one style image every shot will reference; it is generated after approval. Use supplied or free/local placeholders for the initial storyboard. Paid image drafts and voice auditions also count as generation and wait for approval.
5. **Costs:** quote proposed video, the style image and other images, speech, music, and alignment where applicable. Show generation seconds, number of variants, provider-native units, first-pass cost, and a bounded revision allowance. Keep Higgsfield credits and USD separate. Unknown prices are unknown, not zero. Ask for a per-project cap; do not derive permission from a monthly balance.

Save work in a user-approved project directory, not inside the installed skill or source repository. Check that private prompts/assets are ignored by Git or outside a tracked project. Do not overwrite existing outputs. Use versioned project files and retain recovery copies when revising them.

Use [the project format](references/project-format.md) and [storyboard example](assets/storyboard.example.json) for an editable manifest. It records choices and source links, not secrets. The optional offline checker catches timing, source-reference, and clip-cap mistakes:

```sh
node "<skill-dir>/scripts/check-storyboard.mjs" "<project-dir>/storyboard.json"
```

Resolve `<skill-dir>` to this skill's actual directory and quote paths. Requires Node.js 22.20.0+. The checker reads only the specified JSON file; it never loads credentials, downloads anything, generates assets, or approves spending. Its success means structural checks passed, not that facts, permissions, prices, or media were verified.

Present the script, storyboard, style direction, and itemized spending proposal together. **Stop here for the user's review before any paid generation.** This includes TTS, reference images, music, alignment, and trial calls that might charge. A request to create a video or a stated account balance alone does not approve this proposal. Reuse explicit approval of the exact current plan and cap; do not repeatedly ask after it is already granted.

If the user approves the story but no concrete spending proposal, continue free planning and request only the missing spending decision. If they request changes, revise the plan before generating. Even the entirely local route gets a storyboard review, because the user may want to change the explanation before production.

## Produce after approval

Read [production](references/production.md). Follow this order:

1. Record the approved storyboard revision, provider/model choices, cost units/caps, and user approval reference in the project log. A JSON field set by an agent is not proof of user approval.
2. Generate the narration in a consistent voice. Use paragraph/scene chunks when helpful for edits, preserving pronunciation and delivery across chunks. Measure the saved audio and derive real scene timings. Check for omitted words, wrong numbers, and pronunciations. Keep intended narration separate from generated scene sound.
3. Obtain real word/phrase timestamps from the provider or an available alignment tool. Do not distribute words by character count. If reliable alignment is unavailable, report the limitation and use reviewed phrase captions; do not claim word-perfect captions. Never install WhisperX or a speech model as a hidden side effect.
4. Reconcile the timeline against measured narration. Fit graphics and requested shots to it. If a hard duration cannot be met naturally, revise the script; do not silently speed up or cut off narration. Requote material changes before spending beyond the approved plan/cap.
5. Generate the style image first and check it against the plan. Then generate footage in storyboard order, one clip at a time: a shot that continues the previous space starts from the previous clip's last used frame. Attach the style image to every request. Generate exact readable text/charts in HyperFrames as layered paper sets. Honor provider duration constraints per mode; a maximum is not a recommended shot length. Reframe/recompose for vertical output instead of blindly cropping landscape labels.
6. Compose the video with deliberate cuts, visual continuity, aligned captions, and narration-led audio mixing. Use background music only when requested or approved in the plan, at a level that preserves speech intelligibility. Remove unintended speech/music from generated footage.
7. Check each scene and the assembled film before calling it finished. Inspect keyframes and transitions, depth and camera motion, sources/data, text safe areas, spelling, subtitle sync, missing/black/frozen frames, clipping, end truncation, output dimensions, and full playback. State any checks the available environment could not perform.

## Jobs, costs, and revisions

Before submission, persist a local request record with scene ID, content fingerprint, model/settings, intended inputs, cost reservation, and any provider-supported idempotency key. Immediately record returned job IDs. Bound concurrency to the provider/account limits. Chained footage runs one clip at a time in storyboard order; other independent jobs default to two at a time unless the tool requires a different workflow. Submit one variation unless the user approved more.

Distinguish planned, submitted, pending, completed, failed, and **unknown outcome**. After a lost response or timeout, reconcile through supported history/status/idempotency mechanisms. Do not resubmit an unknown job just because it is slow. Follow each tool's polling instructions; some tools forbid polling loops. Retain partial outputs and charged/reserved costs. Track spend and in-flight reservations together so concurrent submissions cannot exceed a cap. No unbounded “regenerate until good.”

For edits, compare the new plan with the saved scene manifest. Reuse unchanged narration/assets; regenerate only affected content and rebuild downstream timing/alignment when narration changes. A voice, script, aspect ratio, or model change may affect multiple scenes. Show that impact and incremental cost; request approval only for material scope or spend changes. Keep previous outputs for recovery.

## Deliver

Return links to the final MP4, editable HyperFrames project, script/storyboard, narration, subtitle files, source/asset credits, and a concise cost/QA report. Include only files actually created. Describe limitations and pending jobs honestly; a storyboard, accepted job, or rendered preview is not a finished film. Do not publish or upload the final video to social accounts unless requested.

See [tool licenses and asset records](references/sources.md) before reusing third-party tools, media, fonts, or music.
