/** Small choices that the browser remembers between visits. */
import { effect } from '@preact/signals';
import { pixels, sound, style, welcome } from './state';

const KEY = 'automatonic';

export function rememberSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    if (typeof saved.sound === 'boolean') sound.value = saved.sound;
    if (saved.style === 'pixel' || saved.style === 'painted') style.value = saved.style;
    if (saved.pixels > 0) pixels.value = saved.pixels;
    if (saved.welcome === false) welcome.value = false;
  } catch {
    // Then everything is as it was made.
  }
  effect(() => {
    const now = JSON.stringify({
      sound: sound.value,
      style: style.value,
      pixels: pixels.value,
      welcome: welcome.value,
    });
    try {
      localStorage.setItem(KEY, now);
    } catch {
      // Private windows forget.
    }
  });
}
