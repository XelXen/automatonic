import { useEffect, useRef } from 'preact/hooks';

interface Props {
  /** Changes whenever there is something else to show. */
  of: string | number;
  /** Paints it so many pixels wide and high. */
  paint: (pixels: number) => Promise<ImageData | null>;
  /** CSS pixels. */
  size: number;
}

/** Paint at twice the size and shrink, which makes for clean ink lines. */
const FINER = 2;

/** A small picture of a creature. Keeps the old one until the new one is dry. */
export function Portrait({ of, paint, size }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let current = true;
    const pixels = Math.round(size * Math.min(2, Math.max(1, devicePixelRatio)));
    void paint(pixels * FINER).then(async (image) => {
      const picture = image && (await createImageBitmap(image));
      const canvas = ref.current;
      if (!current || !picture || !canvas) return;
      canvas.width = pixels;
      canvas.height = pixels;
      const context = canvas.getContext('2d')!;
      context.imageSmoothingQuality = 'high';
      context.drawImage(picture, 0, 0, pixels, pixels);
      canvas.classList.add('dry');
    });
    return () => {
      current = false;
    };
  }, [of]);
  return (
    <canvas
      ref={ref}
      class="portrait"
      width={1}
      height={1}
      style={{ '--size': `${size}px` }}
      aria-hidden="true"
      tabIndex={-1}
    />
  );
}
