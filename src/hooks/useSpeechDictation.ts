import { useCallback, useEffect, useRef, useState } from 'react';
import { notify } from '../utils/notify';

/* eslint-disable @typescript-eslint/no-explicit-any -- la Web Speech API no tiene tipos en lib.dom */
type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onstart: (() => void) | null;
  onresult: ((event: any) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: any) => void) | null;
  start: () => void;
  stop: () => void;
};

const recognitionConstructor = (): (new () => Recognition) | undefined =>
  (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
/* eslint-enable @typescript-eslint/no-explicit-any */

/** Une el texto dictado al que ya había, con un espacio entre medio si hace falta. */
export const appendDictation = (current: string | undefined, transcript: string): string => {
  const base = current || '';
  const separator = base.length > 0 && !base.endsWith(' ') ? ' ' : '';
  return base + separator + transcript;
};

/**
 * Dictado por voz en español (Web Speech API). `toggle` empieza o detiene la escucha;
 * cada frase reconocida llega a `onTranscript`. Si el navegador no lo admite, avisa.
 */
export function useSpeechDictation(onTranscript: (text: string) => void) {
  const [isListening, setIsListening] = useState(false);
  const recognitionRef = useRef<Recognition | null>(null);
  const callbackRef = useRef(onTranscript);
  callbackRef.current = onTranscript;

  useEffect(() => () => recognitionRef.current?.stop(), []);

  const toggle = useCallback(() => {
    if (isListening) {
      recognitionRef.current?.stop();
      return;
    }
    const SpeechRecognition = recognitionConstructor();
    if (!SpeechRecognition) {
      notify.error('Este navegador no admite el dictado por voz.');
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'es-ES';
    recognition.continuous = false;
    recognition.interimResults = false;
    recognition.onstart = () => setIsListening(true);
    recognition.onresult = (event) => callbackRef.current(event.results[0][0].transcript);
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);
    recognitionRef.current = recognition;
    recognition.start();
  }, [isListening]);

  return { isListening, toggle };
}
