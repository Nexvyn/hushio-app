import { useEffect, useRef } from "react";
import { AMBIENT_FALLBACK, ambientFor, parseRgb, type AmbientPair } from "../lib/artworkPalette";
import { useMotionReduced } from "../lib/motion";
import { usePlayer } from "../stores/player";

// Low resolution on purpose. Only the light behind the glass is refracted.
// Text, icons and artwork are composited at the window's actual resolution.
const WIDTH = 320;
const HEIGHT = 180;
const FRAME = 1000 / 20;
const neutral = [105, 75, 128, 79, 111, 166];

function colors(pair: AmbientPair) {
  return [...parseRgb(pair.primary), ...parseRgb(pair.secondary)];
}

export function LiquidLight({ src }: { src: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const clock = useRef(0);
  const palette = useRef(neutral);
  const playing = usePlayer((state) => state.playing);
  const reduced = useMotionReduced();

  useEffect(() => {
    const context = canvas.current?.getContext("2d", { alpha: false });
    if (!context) return;
    const pixels = context.createImageData(WIDTH, HEIGHT);
    const start = palette.current;
    let active = true;
    let frame = 0;
    let last = 0;
    let target = start;
    let mix = 1;
    function draw(now: number) {
      const elapsed = last ? Math.min(100, now - last) : FRAME;
      if (elapsed >= FRAME) {
        last = now;
        if (playing && !reduced) clock.current += elapsed / 3400;
        mix = reduced ? 1 : Math.min(1, mix + elapsed / 750);
        const blend = mix * mix * (3 - 2 * mix);
        const rgb = start.map((value, index) => value + blend * (target[index] - value));
        palette.current = rgb;
        renderLight(pixels.data, rgb, clock.current);
        context?.putImageData(pixels, 0, 0);
      }
      if (!reduced && (playing || mix < 1)) frame = requestAnimationFrame(draw);
    }
    draw(performance.now());
    void ambientFor(src).then((pair) => {
      if (!active) return;
      target = pair === AMBIENT_FALLBACK ? neutral : colors(pair);
      mix = 0;
      last = 0;
      cancelAnimationFrame(frame);
      draw(performance.now());
    });
    return () => { active = false; cancelAnimationFrame(frame); };
  }, [src, playing, reduced]);

  return <canvas ref={canvas} width={WIDTH} height={HEIGHT} />;
}

// Two flowing folds bend the cover palette. Use the slope for a broad reflection
// and the crest for a narrow highlight, like light catching a curved pane.
function renderLight(data: Uint8ClampedArray, rgb: number[], time: number) {
  for (let x = 0; x < WIDTH; x++) {
    const u = x / WIDTH;
    const drift = .3 * Math.sin(4.7 * u + time) + .09 * Math.cos(8 * u - time * .72);
    const crest = .19 + .46 * u + drift;
    const slope = .46 + 1.41 * Math.cos(4.7 * u + time) - .72 * Math.sin(8 * u - time * .72);
    const facing = .34 + .66 / (1 + 1.7 * slope * slope);
    for (let y = 0; y < HEIGHT; y++) {
      const v = y / HEIGHT;
      const wave = v - crest + .08 * Math.sin(6 * v + 2.5 * u + .86 * time);
      const fold = u + .24 * Math.cos(4 * v + .61 * time) + .12 * Math.sin(8 * u + 3 * v - time) - .72;
      const bend = wave / (.007 + wave * wave);
      const lens = fold / (.004 + fold * fold);
      const refracted = u + .047 * bend + .029 * lens;
      const tint = .5 + .5 * Math.sin(5.4 * refracted - 2.9 * v - .6 * time);
      const light = .53 + .33 * Math.sin(6 * wave + .4 * lens) + .045 * bend;
      const glow = facing * (136 / (1 + 10500 * wave * wave) + 82 / (1 + 280 * wave * wave));
      const reflection = 85 / (1 + 5500 * fold * fold) + 35 / (1 + 180 * fold * fold);
      const offset = 4 * (y * WIDTH + x);
      for (let c = 0; c < 3; c++) {
        const pigment = rgb[c] * tint + rgb[c + 3] * (1 - tint);
        data[offset + c] = pigment * light + glow + reflection * (.76 + .12 * c) + 10;
      }
      data[offset + 3] = 255;
    }
  }
}
