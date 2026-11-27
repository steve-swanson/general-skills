# Provider routes and production limits

Checked: 2026-11-26. This is a routing reference, not a frozen model catalog. Discover the available tools and re-read the chosen model's live schema, account access, duration limits, formats, and price before quoting or submitting. Provider IDs are not interchangeable.

The main skill's approval gate applies to **all paid generation**, including voice samples, style samples, music, alignment, drafts, upscales, and replacements. Prepare the script, storyboard, and concrete spend proposal first. Read-only discovery is not a generation request.

## Connections and credentials

Prefer an existing authenticated connector. REST routes may use credentials already injected into the current process by the host. This skill never creates, reads, sources, or loads `.env` files or other credential files. Never print secrets, include them in commands or manifests, inspect credential stores, or configure a new secret as part of making a video. Report a missing connection without asking for a key in chat.

Examples of host-injected variable names are `OPENROUTER_API_KEY`, `ELEVENLABS_API_KEY`, and `OPENAI_API_KEY`; a name is not evidence that a credential exists. Check availability without displaying values. A helper must fail before file fallback if its required process credential is absent. Keep nonsecret production preferences in the brief or project manifest.

## Higgsfield: preferred connected route

Use the connected Higgsfield MCP tools when available. Discover their current names and schemas; names below identify capabilities, not a fixed namespace:

1. Use `models_list` or `models_search`, then `models_get` for the selected model. For speech, inspect audio models and `list_voices`; preserve the exact model-specific voice ID and voice type.
2. Validate every shot against the selected mode's constraints, including reference roles, aspect ratio, duration, resolution, and audio behavior. Upload only assets authorized for this production.
3. Quote with the available `estimate_image_cost`, `estimate_video_cost`, or `estimate_audio_cost` tools. A cost estimate submits no generation job, but HTTPS reference inputs can still cause media-library imports. Prefer confirmed media IDs and avoid repeated uploads.
4. After approval, submit with the current generation tools and immediately persist returned job IDs. Use their documented status and display tools to recover and present results. Never invent a CLI command or tool name.

Catalog observations from this check:

| Model | Observed Higgsfield ID | Per-clip constraints to recheck |
| --- | --- | --- |
| Seedance 2.5 | `seedance_2_5` | Whole-number duration 4-30 seconds for generation. Edit/extension/draft-finalization modes have different semantics. Explicitly set supported aspect and resolution. Native audio defaults on; disable it for clips under separate narration when the mode supports that. |
| Gemini Omni Flash 1.2 | `gemini_omni_flash_1_2` | 3-15 seconds for text or one first frame; 3-10 seconds for references or first-and-last frames. Extension adds 3-10 seconds. Edit uses the source length. Observed aspects: 16:9 and 9:16. |
| Cinema Studio 4.0 | `cinematic_studio_video_4_0` | Observed 2026-11-27: whole-number duration 4-30 seconds with the same modes as Seedance 2.5. Optional creative-control IDs for era, camera body, lens, aperture, pacing, genre, lighting (preset, saved, or custom rig), and color palette; discover valid IDs before use. |

A 60-second film is a sequence of shots; it is not a 60-second request to a model capped at 30 seconds. Choose shot lengths from the storyboard and measured narration, then satisfy each model's limits. A different aspect ratio may need a fresh layout, not a blind center crop.

### Camera and continuity

Observed 2026-11-27; recheck the live schema before use. See [visual direction](visual-direction.md) for how shots use these options.

- Seedance 2.5 accepts `start_image` and `end_image` only in `omni_reference` mode, with up to 30 images across `image_references`, `start_image`, and `end_image`. Put the style image in `image_references` and a chained shot's first frame in `start_image`.
- `video_extension` with `extension_mode: forward` continues an existing clip when one continuous move must outlast a single request.
- Use Cinema Studio 4.0 for a hero shot that needs a specific lens, aperture, or lighting rig.
- Higgsfield 3D Jutsu (the `scene_builder_3d_*` tools) is an optional hosted Blender scene. Building and rendering a blockout spends no credits; generating video from a render does. Use it only when a shot needs an exact camera path or repeated views of one set, and include it in the plan.
- Generated sound effects such as whooshes and impacts can be kept when deliberately chosen: prompt for effects only, with no speech or music, and mix them under the narration. Higgsfield also offers a video sound-design workflow.

Gemini Omni is an alternative generative-video route, not a mandatory Google subscription. When the selected model is already accessible through Higgsfield or OpenRouter, use that existing route. A specific user request for Seedance or Omni overrides a generic default; unavailable choices must be reported, not silently replaced.

Sources: [Higgsfield MCP](https://higgsfield.ai/mcp), [Seedance 2.5](https://higgsfield.ai/seedance-2.5), and the live `models_list` / `models_get` responses checked on the date above. The live catalog takes precedence over marketing-page examples.

## OpenRouter: optional REST route

Base URL: `https://openrouter.ai/api/v1`. Use an available connected tool if it exposes the necessary capability; otherwise use the documented REST API with host-injected authentication.

| Purpose | Endpoint |
| --- | --- |
| Video models, modes, constraints, pricing | `GET /videos/models` |
| Submit approved video job | `POST /videos` |
| Inspect existing job | `GET /videos/{jobId}` |
| Download completed video | `GET /videos/{jobId}/content` |
| Speech models and voice/format capabilities | `GET /audio/speech/models` |
| Generate approved narration | `POST /audio/speech` |

Video generation is asynchronous and uses the dedicated video API, not a chat-completions `messages` payload. Persist the returned job ID and polling URL; use documented terminal statuses. Validate URLs and attach credentials only to the intended provider origin, never an arbitrary output host or cross-origin redirect. Download completed assets into the production directory.

Discover Seedance, Omni, and ElevenLabs by their returned IDs. Model-level capabilities can merge several endpoints; check the actual endpoint's voice, format, duration, and reference support. Restrict routing when a required feature depends on a particular provider. Generic TTS may return audio bytes or a downloadable audio URL; do not assume it includes alignment timestamps.

Sources: [video API](https://openrouter.ai/docs/guides/overview/multimodal/video-generation), [TTS API](https://openrouter.ai/docs/guides/overview/multimodal/tts). Recheck current authentication and response requirements before implementation.

## Narration and alignment

Generate narration separately from visual clips to keep one speaker, exact wording, and editable timing. Record voice, model, pronunciation choices, and per-take settings. Measure the resulting audio before finalizing scene timing; request a rewrite or a new take within the approved budget rather than silently truncating speech.

ElevenLabs can be used through a currently available OpenRouter speech model or directly through an existing ElevenLabs connection. These routes do not automatically expose identical voices or features. Direct ElevenLabs supports:

- `POST https://api.elevenlabs.io/v1/text-to-speech/{voice_id}/with-timestamps`: speech plus character-level alignment. Group the returned characters into words and readable captions, preserving the measured boundaries and normalization.
- `POST https://api.elevenlabs.io/v1/forced-alignment`: an existing audio file plus its transcript, returning word and character timings. This aligns supplied text; it is not a transcription or speaker-diarization endpoint.

If the chosen speech route has no timing output, use an explicitly supported alignment service or an already available local aligner. Do not label estimated character-count timing as word alignment. An independent transcript check helps catch omissions or mispronunciations; alignment alone does not prove the speaker said the approved script correctly. IndexTTS and WhisperX are optional local components, not prerequisites or automatic installations.

Sources: [ElevenLabs speech with timestamps](https://elevenlabs.io/docs/api-reference/text-to-speech/convert-with-timestamps), [forced alignment](https://elevenlabs.io/docs/api-reference/forced-alignment/create).

## Optional Google-direct and GPT Image routes

Use Google directly only when the user selects it and an authorized connection already exists. Verify the currently documented model and API rather than translating a Higgsfield or OpenRouter ID into an assumed Google ID. Keep its billing separate. Existing aggregator access is sufficient when it supports the required production. Source: [Google video documentation](https://ai.google.dev/gemini-api/docs/video).

GPT Image is an optional source of collage elements, textures, style frames, and image edits. Prefer a connected image tool; if using a local helper, permit **process-environment authentication only** for this skill. An existing helper that can fall back to `credentials.env` may run only after a nonempty process credential has been verified without revealing it, and its code has been checked to avoid file access on that path. Otherwise stop that route. Do not read or create a credential file or pass a `--credentials-file` option. Use the live model and supported transparency/output settings; compose important text and data in the renderer. Source: [OpenAI image generation](https://developers.openai.com/api/docs/guides/image-generation).

## Cost accounting and recovery

- Quote each provider in its actual unit. Higgsfield credits, OpenRouter USD charges, and direct-provider charges are separate ledgers. Do not invent a credit-to-dollar exchange rate, carry a user's balance into this public skill, or assume an app subscription pays for API usage.
- Show planned images, clip count and generated seconds, voice takes, music, alignment, assembly, and any explicit retry allowance. List unknown costs. Draft/finalization, retries, and extra formats may be additional purchases. Use live cost tools or documented pricing; a rough estimate is not a guaranteed quote.
- Use free or unlimited modes only when requested and verified for the exact model/configuration. A rejected free request must not silently fall back to paid generation. Never change provider, model, or budget to bypass a rejection.
- Before submission, persist a request fingerprint, scene/asset ID, selected provider/model, parameters, and the approval scope. After submission, persist the job/request ID, status, quoted and actual cost when available, and downloaded asset path/hash. Exclude credentials and sensitive signed URLs from public records.
- A timeout or lost response is **unknown**, not failed. Reconcile with the provider's supported job/history/idempotency mechanism. Reuse an existing job. A pending job that is slow must not be resubmitted as a new paid job.
- If reconciliation is unavailable, stop that asset and report the uncertainty. Confirmed failures may be retried only within the approved scope and any documented provider recovery rules. Preserve partial results, resume unfinished assets, and verify actual media before claiming completion.
