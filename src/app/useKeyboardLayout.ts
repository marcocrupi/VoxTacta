import { useEffect, useRef, useState } from 'react';
import type { KeyboardLayout } from '../preferences';

export type LayoutFile = {
  readLayout(): Promise<{ status: string; text?: string }>;
  writeLayout(text: string): Promise<{ status: string }>;
};

// Never block communication on device preferences. Native replacements run
// in submission order. Only the latest intent can publish its outcome here.
export function useKeyboardLayout(file: LayoutFile | null) {
  const [layout, setLayout] = useState<KeyboardLayout>('alphabetical');
  const [error, setError] = useState(false);
  const revision = useRef(0);

  useEffect(() => {
    if (!file) return;
    const id = ++revision.current;
    async function load() {
      try {
        const result = await file?.readLayout();
        if (id !== revision.current || result?.status === 'missing') return;
        if (
          result?.status === 'text' &&
          (result.text === 'alphabetical' || result.text === 'qwerty')
        ) {
          setLayout(result.text);
          return;
        }
      } catch {}
      if (id === revision.current) setError(true);
    }
    load();
  }, [file]);

  async function select(value: KeyboardLayout) {
    const id = ++revision.current;
    setLayout(value);
    setError(false);
    let written = false;
    try {
      written = (await file?.writeLayout(value))?.status === 'written';
    } catch {}
    if (id === revision.current) setError(!written);
  }
  return { layout, error, select };
}
