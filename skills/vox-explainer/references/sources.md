# Sources and reuse boundaries

## Rendering and optional local tools

| Component | Official reference | Relevant boundary |
| --- | --- | --- |
| HyperFrames | [Repository](https://github.com/heygen-com/hyperframes), [CLI reference](https://github.com/heygen-com/hyperframes/blob/main/docs/packages/cli.mdx), [composition format](https://github.com/heygen-com/hyperframes/blob/main/skills/hyperframes/references/format.md) | Apache-2.0 framework. Installed-version help is authoritative for commands. Local rendering dependencies and hosted services have separate availability/setup considerations. |
| GSAP | [Official licensing](https://gsap.com/community/standard-license/) | Animation library with its own Standard License. Do not relabel it MIT or Apache simply because a host project uses it. Verify terms for the exact distributed assets. |
| Kokoro | [Official Kokoro-82M model card](https://huggingface.co/hexgrad/Kokoro-82M), [repository](https://github.com/hexgrad/kokoro) | Model card identifies Apache-2.0 weights. An ONNX wrapper, language front end, runtime, or additional voice/model package may have its own license and requirements. |
| IndexTTS | [Repository and setup](https://github.com/index-tts/index-tts), [root license](https://github.com/index-tts/index-tts/blob/main/LICENSE) | The repository carries the custom bilibili Model Use License Agreement. Check the exact chosen model release and its terms; do not describe the whole stack as MIT/Apache. Models and acceleration dependencies are separate setup work. |
| WhisperX | [Repository and limitations](https://github.com/m-bain/whisperX), [license](https://github.com/m-bain/whisperX/blob/main/LICENSE) | BSD-2-Clause code; ASR, alignment and optional diarization model licenses/access conditions are separate. It aligns/transcribes audio and does not generate narration. |
| FFmpeg | [Official legal/license page](https://ffmpeg.org/legal.html), [ffprobe documentation](https://ffmpeg.org/ffprobe.html) | Build configuration and linked libraries determine the applicable licensing. Do not assume every installed binary has the same distribution terms. |

These tools are optional capabilities to discover, not software bundled or automatically installed by this skill. A no-credit rendering path still uses local compute, model files, and any existing agent subscription. A local route must not silently invoke a hosted model when a component is missing.

## Asset records

For every external image, video, font, sound, and music track, retain its actual source and applicable permission/license. Record attribution requirements and any modification or distribution restrictions. For generated content, retain the provider/model and source references; provider terms do not establish rights to arbitrary input material. For a supplied voice reference, use the authorization accompanying the user's request rather than assuming a public recording is permission to clone its speaker.

Commons and other archives contain mixed licenses. A public-domain/CC0 filter is a useful default for asset discovery, not proof that every search result or downloaded file qualifies. Verify the chosen asset's page and preserve its credit information. Keep factual provenance distinct from asset permission: a correctly licensed photograph may still depict the wrong subject or event.

## Design departures

This skill uses instruction-overridable defaults without an `.env`; discovers current provider schemas instead of freezing catalog IDs/prices into the workflow; keeps exact text/data in editable composition layers; and requires verified narration timing instead of estimating captions by character count. Local model installation, credentials, and global skill rollout are outside film production.
