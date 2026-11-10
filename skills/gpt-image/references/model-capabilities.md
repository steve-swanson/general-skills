# Model selection and helper capabilities

The agent honors explicit user choices. Otherwise use Flare for ordinary/fast work and Sunburst for demanding detail, text, layout, or precise edits. This is the skill's routing policy; it does not promise a particular latency or visual result. Version 2.6 is the default; an explicit 2.5 request uses the same variant policy.

| Exact model ID | Version | Variant | Helper complexity flag |
| --- | --- | --- | --- |
| `gpt-image-2.5-flare` | 2.5 | Flare | Unsupported |
| `gpt-image-2.5-sunburst` | 2.5 | Sunburst | Unsupported |
| `gpt-image-2.6-flare` | 2.6 | Flare | `low`, `medium`, `high` |
| `gpt-image-2.6-sunburst` | 2.6 | Sunburst | `low`, `medium`, `high` |

Omit complexity unless requested or needed; omission leaves that setting to the API. All four IDs support generation and editing. Account availability must be checked by actual use; do not silently fall back to another ID.

## Supported CLI surface

These are the helper's v1 limits, which can be narrower than the API:

- Sizes: `auto`, `1024x1024`, `1536x1024`, `1024x1536`.
- Quality: `low`, `medium`, `high`, `auto`; default `medium`.
- Count: integer 1–10; default 1.
- Output: PNG (default), JPEG, WebP. Transparent background requires PNG or WebP.
- Background: `auto` (default), `opaque`, `transparent`.
- Edit inputs: 1–16 PNG/JPEG/WebP regular readable files, each at most 50 MB; repeat `--image`.
- No masks, streaming, custom dimensions, markup, SVG, or GIF in this version.

Generation uses JSON at `POST /v1/images/generations`; edits use multipart `image[]` at `POST /v1/images/edits`. The helper decodes `b64_json` results into local files and writes separate metadata with prompt/model/settings and optional usage. It uses only `https://api.openai.com` and refuses redirects.

## Prompting and inspection

Specify subject, composition, visual style, and exact text. For edits, identify what changes and what stays fixed, and inspect source images first. Inspect the saved result too: text accuracy and preservation of details still need visual review.

## Official references

Consult current official documentation for API changes; keep helper limits separate from broader API features:

- [Image generation guide](https://developers.openai.com/api/docs/guides/image-generation)
- [Image prompting guide](https://developers.openai.com/api/docs/guides/image-prompting)
- [Generate endpoint](https://developers.openai.com/api/reference/resources/images/methods/generate)
- [Edit endpoint](https://developers.openai.com/api/reference/resources/images/methods/edit)
- [GPT Image 2.6 Flare](https://developers.openai.com/api/docs/models/gpt-image-2.6-flare)
