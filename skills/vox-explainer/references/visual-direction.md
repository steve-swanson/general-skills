# Visual direction

Apply this to every scene, generated footage and HyperFrames scenes alike. The film should look like a handmade set of stacked paper and card, lit and filmed with a real camera. Choose the palette, paper types, print textures, and accent color per project, then keep them for the whole film.

## Depth in every scene

Build each frame from separate layers at clearly different distances: a foreground element, the subject, and a textured background. A frontal view is fine when the layers visibly separate.

- Give each layer edge thickness and a soft contact or cast shadow.
- Light the set with one motivated key light, such as a desk lamp, window, or bulb, so shadows fall between the layers.
- Keep the farthest layer textured and layered (hills, skyline, map, stacked sheets), never a blank sheet.
- Use depth of field: a gentle focus falloff for restrained shots, a strong falloff for strong shots.
- Keep materials paper, card, print, and found objects.

### No-flat list

Put the relevant items in every footage prompt as avoid instructions, and check them in review:

- no single-plane composition with every element on one line parallel to the frame;
- no blank or empty backdrop;
- no even, shadowless light;
- no frame where every layer is equally sharp;
- no floating cutouts without shadows;
- no glossy plastic or computer-3D render look;
- for strong shots, no locked-off camera.

## Style image

After approval and before any footage, generate one style image that sets the palette, paper and print textures, light direction, and cutout treatment. Inspect it against the plan and regenerate within the revision allowance if it misses. Attach it to every footage request as a style reference, and match HyperFrames textures and light to it. The style image sets materials, not layout: each shot prompt still sets composition and depth, so a flat style image must not flatten the shots.

## Camera paths

The intake sets the film's camera path; strong is the default. A scene can override it when the story needs it, such as a calm data beat in a strong film or the reveal in a restrained film. Shot length follows each shot's camera energy.

### Strong: one committed move per shot

- One move per shot, and no cut inside a clip.
- About 2–6 seconds of used footage per shot. When a model's minimum clip length is longer, generate the minimum and trim.
- Change the move from shot to shot; never use the same move three times in a row.
- Alternate very close (macro) shots with wide ones, and change scale sharply between them.

Moves:

- push-in, or pull-back reveal;
- low slide across the set (dolly);
- lateral track with parallax;
- orbit, about a quarter turn;
- crane up or down, including a tilt under or over a surface such as a waterline;
- dive through a layer: a gap, tear, or doorway;
- FPV fly-through: drone-style first-person flight low over the set;
- follow a moving object;
- whip pan: a fast blurred turn to a new subject;
- crash zoom onto a detail.

Rack focus (focus shifting from a near object to the subject) can accompany any move, and often makes a good settle.

### Restrained: calm, still layered

- One slow move, or a locked camera with motion inside the set.
- About 4–12 seconds per shot.
- Moves: slow push-in, slow lateral drift with parallax, slow crane, slow rack focus, or a locked camera with layers moving at different depths.
- The depth rules and the no-flat list still apply.

## Shot recipe

Write every footage prompt, and plan every HyperFrames scene, in this order:

1. **Background:** the far layer and its distance.
2. **Subject:** the main cutouts or object at mid depth.
3. **Foreground:** a near element, often out of focus or crossing the lens.
4. **Camera:** the move and its speed.
5. **Lens:** macro, normal, or wide, and how shallow the focus is.
6. **Light:** the key light and its direction.
7. **Settle:** the exact frame the shot ends on.

Name at least two depths in every prompt; without them, models tend to return flat frames.

## Story devices

- **Through-line object:** asked at intake. When used, the object appears in most scenes, changes as the story develops, and pays off in the final scene.
- **Reveal:** plan one shot the video will be remembered by, usually a camera move that reveals scale or the answer.
- **Mix:** alternate macro and wide, calm and strong, footage and graphics.

## Make clips in order

Generate footage in storyboard order, one clip at a time. When a shot continues the previous space, use the previous clip's last used frame as the next clip's start image:

```sh
# Clip used to its end
ffmpeg -n -v error -sseof -1 -i assets/clips/g03.mp4 -update 1 assets/frames/g03-last.png
# Clip trimmed at 4.8 seconds: take the frame at the cut point
ffmpeg -n -v error -ss 4.8 -i assets/clips/g03.mp4 -frames:v 1 assets/frames/g03-cut.png
```

A shot that opens a new space starts fresh but still uses the style image. Inspect each clip before generating the next; a bad clip carries into every clip chained after it.

## HyperFrames scenes

- Build charts, cards, timelines, and maps as layered paper sets, not flat slides. Place cards, chart bars, and labels at different depths with CSS 3D perspective, or use Three.js when the scene needs full 3D (see the HyperFrames skill's 3D and runtime references).
- Put exact numbers and labels on paper props (torn cards, tags, stamps) in the set's perspective, with thickness and a shadow. Keep the text editable HTML/SVG.
- Move the camera through the set under the same camera-path rules as footage.
- Blur near and far layers for depth of field, and match light direction and textures to the style image.
- Finish the whole film with one subtle pass: grain, dust, vignette, and a single color grade. Keep captions above that layer so they stay sharp.

## Depth and motion review

For each shot, inspect the first, middle, and last frames, for example with `hyperframes snapshot` or ffmpeg. Revise the shot when:

- a strong shot shows no camera movement between its first and last frames;
- no foreground layer is present;
- every layer is equally sharp, or layers lack shadows;
- the background is blank, or the composition sits on one flat plane;
- a chained shot's first frame does not match the previous clip's last used frame;
- the planned through-line object is missing.
