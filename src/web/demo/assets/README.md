# Demo gift artwork

The [original rose artwork](https://github.com/RemakeLive/remakelive-studio/blob/4187ef2c6b592ef17166c7a29b1beb3416fe5327/src/web/demo/assets/rose.png) was generated with the built-in image generation tool on 2026-11-13. It is fictional and is not an official gift image. The public demo loads only the local 128 px derivative, `rose-128.png`, drawn at 18–22 px. The original transparent PNG remains available in immutable Git history. Regenerate the derivative with `ffmpeg -i rose.png -vf scale=128:128:flags=lanczos rose-128.png`.

Generation prompt:

```text
Use case: stylized-concept
Asset type: original small virtual gift icon for the RemakeLive Studio fictional browser demo, displayed in a dark live activity feed.
Primary request: a single red rose with a short green stem and two leaves, on a genuinely transparent background.
Style/medium: polished soft 3D illustration, rich crimson petals, simplified sculpted shapes, clean crisp silhouette. Recognizable at 24 pixels.
Composition/framing: centered square composition, flower bloom dominates the upper two thirds, entire rose visible with a small clear margin. Soft frontal studio light; no cast shadow outside the object.
Constraints: one rose only, no text, no numbers, no logo, no watermark, no border, no backdrop or decorative sparkles. Preserve an actual transparent alpha channel.
```

## Public Sans

`PublicSans.woff2` is copied from the Remake UI catalog assets. The standalone demo and embeds load it for the original theme presets. The adjacent OFL file accompanies the font. [Remake UI source](https://github.com/RemakeLive/remake-ui/tree/bd3c67a2696f5b80b194981362cfc34ec02e2d78/demo/assets)
