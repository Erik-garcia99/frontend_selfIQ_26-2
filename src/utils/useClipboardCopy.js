import { useEffect, useRef, useState } from 'react';
import * as Clipboard from 'expo-clipboard';

// Copia al portapapeles del sistema y confirma el resultado por un momento.
// La selección manual del texto sigue disponible como respaldo.
export function useClipboardCopy(timeout = 2000) {
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async (value) => {
    try {
      await Clipboard.setStringAsync(String(value ?? ''));
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), timeout);
      return true;
    } catch {
      return false;
    }
  };
  return { copied, copy };
}
