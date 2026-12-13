# Prompt recipes

Use a concrete scene description: subject, environment, composition, style, lighting, exact text, colors, and output purpose. Preserve user instructions verbatim, adding only useful visual detail. Name each reference's role and distinguish things that may change from things that must stay fixed.

## Everyday images

- Photo: subject, framing/lens, light, material detail, background, mood. Describe desired realism without piling on unrelated quality buzzwords.
- Illustration: medium, shape language, palette, composition, visible texture, and intended use.
- Transparent asset: isolate the subject with true alpha, clean antialiased edges, no backdrop/checkerboard, and specify whether contact shadows should remain.
- Text: quote every required string exactly; describe placement, type style, hierarchy, and margins. Use high thinking for dense layouts, then inspect the actual lettering.

## Edits and composition

“Using Image 1 as the base, change only [element]. Preserve [identity, pose, geometry, lighting, perspective, text, and unchanged areas]. Image 2 supplies [style/object reference].” Keep a clean source ahead of a marked selection reference. For a hard mask, describe the replacement inside the white region and how it should match the surrounding scene; use the actual mask flag instead of merely promising pixel preservation in prose.

## Layers and cutouts

“Decompose into four full-canvas registered layers: (0) inpainted background; (1) distant mountains; (2) cabin; (3) foreground trees. Preserve exact original coordinates and scale. Keep base opaque, foreground layers RGBA transparent, no crop/re-centering. Describe the stacking order.” The helper prepends the general preservation instruction; supply scene-specific elements and order in your prompt.

For segmentation: “Extract the bicycle and rider as two separate full-canvas RGBA cutouts at their original positions. Preserve wheel spokes and hair. Remove red selection marks.” For dense instance maps, name the object class; request a unique flat color for every instance and black background.

## Depth and normals

The helper prepends the documented encoding, so the optional prompt can focus on ambiguity: “Treat the window as transparent and predict the room behind it,” or “Treat glass as an opaque first surface.” Do not override the color encoding accidentally. For normals, specify which physical surfaces to infer and which image artifacts to ignore. Preserve source registration; request no labels or color legend painted onto a map unless the user wants a presentation graphic.

## 3D views and materials

Use `generate` for 3D render styling, isometric objects, material studies, orthographic front/side/back views, character turnarounds, and exploded assembly illustrations. Name camera orientation, projection, lighting, consistent scale, materials, and reference identity. A multi-view sheet is a reference for modeling, not a watertight 3D asset. Ask for map outputs only when those are useful deliverables, and state required encoding for downstream tools.

## Editable SVG

Favor clear graphic shapes, named groups, intentional editable text, exact colors, and a defined canvas. Tell the model which parts need independent editing. Keep any user wording exact. Inspect the PNG preview, then hand over both preview and SVG. Do not claim all artwork became native vectors until the SVG has been inspected in a safe workflow; it may contain embedded raster elements.

## Iteration and grounded images

Use stored sessions when the user wants consistent follow-up edits, and make each change explicit. Search grounding is useful for current facts, accurate species/products/locations, and factual infographics. Enable it deliberately and retain provenance. Use video context to request a particular scene, thumbnail concept, visual summary, or poster; large/video inputs add cost and latency.
