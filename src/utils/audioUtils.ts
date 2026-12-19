export function base64ToBytes(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Synchronously decodes raw little-endian PCM-16 audio bytes into an AudioBuffer,
 * carrying over any split odd byte across WebSocket chunks so 16-bit alignment
 * never shifts and produces static/buzzing artifacts.
 */
export function decodePcm16Sync(
  chunk: Uint8Array,
  ctx: AudioContext,
  sampleRate = 24000,
  numChannels = 1,
  carryOverRef?: { current: Uint8Array | null },
  applyBurstFadeIn = false
): AudioBuffer | null {
  let bytes = chunk;
  if (carryOverRef?.current && carryOverRef.current.byteLength > 0) {
    const combined = new Uint8Array(carryOverRef.current.byteLength + chunk.byteLength);
    combined.set(carryOverRef.current, 0);
    combined.set(chunk, carryOverRef.current.byteLength);
    bytes = combined;
    carryOverRef.current = null;
  }

  const usableByteLen = bytes.byteLength - (bytes.byteLength % 2);
  if (carryOverRef && bytes.byteLength > usableByteLen) {
    carryOverRef.current = bytes.slice(usableByteLen);
  }

  const totalSamples = Math.floor(usableByteLen / 2);
  const frameCount = Math.floor(totalSamples / numChannels);
  if (frameCount <= 0) return null;

  const view = new DataView(bytes.buffer, bytes.byteOffset, usableByteLen);
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      const sampleIndex = i * numChannels + channel;
      channelData[i] = view.getInt16(sampleIndex * 2, true) / 32768.0;
    }
    if (applyBurstFadeIn) {
      const fadeSamples = Math.min(48, frameCount);
      for (let i = 0; i < fadeSamples; i++) {
        channelData[i] *= i / fadeSamples;
      }
    }
  }
  return buffer;
}

export interface AudioData {
  data: string;
  mimeType: string;
}

export function createPcmBlob(data: Float32Array): AudioData {
  const l = data.length;
  const int16 = new Int16Array(l);
  for (let i = 0; i < l; i++) {
    const s = Math.max(-1, Math.min(1, data[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
  }
  return {
    data: bytesToBase64(new Uint8Array(int16.buffer)),
    mimeType: 'audio/pcm;rate=16000',
  };
}

/**
 * Requests a clean voice microphone MediaStream with echoCancellation,
 * noiseSuppression, and autoGainControl, gracefully falling back if a saved
 * deviceId is unavailable (e.g. desktop vs mobile) or a driver rejects constraints.
 */
export async function requestMicrophoneStream(preferredDeviceId?: string): Promise<MediaStream> {
  const baseVoiceConstraints: MediaTrackConstraints = {
    echoCancellation: true,
    noiseSuppression: true,
    autoGainControl: true,
  };

  if (preferredDeviceId) {
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: {
          ...baseVoiceConstraints,
          deviceId: { ideal: preferredDeviceId },
        },
      });
    } catch {
      // Fallback when saved deviceId is unavailable or Overconstrained
    }
  }

  try {
    return await navigator.mediaDevices.getUserMedia({ audio: baseVoiceConstraints });
  } catch {
    return await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true } });
  }
}

/**
 * Connects a ScriptProcessorNode through a zero-gain sink before
 * AudioContext.destination so browsers keep onaudioprocess ticking without
 * ever leaking raw microphone audio back out to the speaker.
 */
export function connectSilentAudioSink(ctx: AudioContext, node: AudioNode): GainNode {
  const silentGain = ctx.createGain();
  silentGain.gain.value = 0;
  node.connect(silentGain);
  silentGain.connect(ctx.destination);
  return silentGain;
}

export function downsampleBuffer(buffer: Float32Array, inputSampleRate: number, outputSampleRate: number): Float32Array {
  if (outputSampleRate >= inputSampleRate) {
    return buffer;
  }
  const sampleRateRatio = inputSampleRate / outputSampleRate;
  const newLength = Math.round(buffer.length / sampleRateRatio);
  const result = new Float32Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * sampleRateRatio);
    let accum = 0;
    let count = 0;
    for (let i = offsetBuffer; i < nextOffsetBuffer && i < buffer.length; i++) {
      accum += buffer[i];
      count++;
    }
    result[offsetResult] = count > 0 ? accum / count : 0;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

/**
 * Decodes raw little-endian PCM-16 audio bytes into an AudioBuffer asynchronously
 * (used by Cooking Guard cached Gemini voice clips).
 */
export async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate = 24000,
  numChannels = 1
): Promise<AudioBuffer> {
  const usable = data.byteLength - (data.byteLength % 2);
  const dataInt16 = new Int16Array(data.buffer, data.byteOffset, usable / 2);
  const frameCount = Math.floor(dataInt16.length / numChannels);
  const buffer = ctx.createBuffer(numChannels, Math.max(1, frameCount), sampleRate);
  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}
