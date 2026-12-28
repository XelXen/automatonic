import { useEffect, useRef } from 'preact/hooks';

interface Props {
  /** Changes whenever there is something else to show. */
  of: string | number;
  paint: () => Promise<ImageData | null>;
  size: number;
}

/** A small picture of a creature. Keeps the old one until the new one is dry. */
export function Portrait({ of, paint, size }: Props) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let current = true;
    void paint().then((image) => {
      const canvas = ref.current;
      if (!current || !image || !canvas) return;
      canvas.width = image.width;
      canvas.height = image.height;
      canvas.getContext('2d')!.putImageData(image, 0, 0);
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
