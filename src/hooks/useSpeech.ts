import { useCallback, useEffect, useRef, useState } from 'react';

// TypeScript's DOM types leave out the recognition half of the Web Speech API.
interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type RecognitionConstructor = new () => Recognition;

function getRecognition(): RecognitionConstructor | undefined {
  const scope = window as unknown as Record<string, RecognitionConstructor | undefined>;
  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
}

const PROBLEMS: Record<string, string> = {
  'not-allowed': 'Microphone access is off. Allow it in your browser settings, or type the song.',
  'service-not-allowed': 'Dictation is off on this phone. Type the song instead.',
  'no-speech': 'Nothing was heard. Tap the microphone to try again.',
  network: 'Dictation needs a connection. Type the song instead.',
};

interface SpeechOptions {
  onText: (text: string) => void;
  onFinal: (text: string) => void;
}

export function useSpeech({ onText, onFinal }: SpeechOptions) {
  const [listening, setListening] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const active = useRef<Recognition | null>(null);

  useEffect(
    () => () => {
      const recognition = active.current;
      active.current = null;
      recognition?.abort();
    },
    [],
  );

  const toggle = useCallback(() => {
    if (active.current) {
      active.current.stop();
      return;
    }
    const RecognitionClass = getRecognition();
    if (!RecognitionClass) return;

    const recognition = new RecognitionClass();
    let transcript = '';
    recognition.lang = navigator.language || 'en-US';
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      transcript = Array.from(event.results, (result) => result[0]?.transcript ?? '').join('').trim();
      onText(transcript);
    };
    recognition.onerror = (event) => {
      if (event.error !== 'aborted') setProblem(PROBLEMS[event.error] ?? 'Dictation stopped. Type the song instead.');
    };
    recognition.onend = () => {
      if (active.current !== recognition) return;
      active.current = null;
      setListening(false);
      if (transcript) onFinal(transcript);
    };
    setProblem(null);
    try {
      recognition.start();
      active.current = recognition;
      setListening(true);
    } catch {
      setProblem('Dictation could not start. Type the song instead.');
    }
  }, [onText, onFinal]);

  return { supported: getRecognition() !== undefined, listening, problem, toggle };
}
