export interface Microphone {
  stop(): void;
}

/** Streams the microphone to `onSamples`. Browsers make no sound when this starts. */
export async function openMicrophone(
  onSamples: (samples: Float32Array, sampleRate: number) => void,
  onEnded: () => void,
): Promise<Microphone> {
  const stream = await navigator.mediaDevices.getUserMedia({
    // Echo cancelling switches phones to call audio, which would make the song quiet.
    audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: true },
  });
  const context = new AudioContext();
  const stop = () => {
    stream.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });
    if (context.state !== 'closed') void context.close();
  };
  try {
    await context.audioWorklet.addModule('./capture-worklet.js');
    await context.resume();
    const capture = new AudioWorkletNode(context, 'capture', { numberOfOutputs: 0 });
    capture.port.onmessage = ({ data }: MessageEvent<Float32Array>) => onSamples(data, context.sampleRate);
    context.createMediaStreamSource(stream).connect(capture);
  } catch (error) {
    stop();
    throw error;
  }
  stream.getTracks().forEach((track) => {
    track.onended = onEnded;
  });
  return { stop };
}
