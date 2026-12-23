// SPDX-FileCopyrightText: 2026 the authors
// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useRef, useState } from 'react';

/** The longest recording, in seconds. */
const LONGEST = 30;

type Microphone = {
  isRecording: boolean;
  /** For how long it has been recording. */
  seconds: number;
  /** Begins a recording, or ends the one that is being made. */
  toggle: () => void;
};

/**
 * Records what is said. The microphone is on only while a recording is being
 * made. It goes off with the click that ends the recording, after 30 seconds,
 * and when the participant leaves: nothing is kept of the recording then.
 */
export function useMicrophone({
  onRecorded,
  onRefused,
}: {
  onRecorded: (recording: Blob) => void;
  onRefused: (reason: unknown) => void;
}): Microphone {
  const [isRecording, setIsRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  // ends the recording that is being made, if there is one
  const end = useRef<((ending: { keep: boolean }) => void) | null>(null);

  useEffect(() => (): void => end.current?.({ keep: false }), []);

  const begin = async (): Promise<void> => {
    let isKept = true;
    // while the app waits for the microphone, a second click changes nothing
    end.current = ({ keep }): void => {
      isKept = keep;
    };
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      end.current = null;
      onRefused(error);
      return;
    }
    const turnOff = (): void =>
      stream.getTracks().forEach((track) => track.stop());
    if (!isKept) {
      turnOff();
      return;
    }

    const parts: Blob[] = [];
    const recorder = new MediaRecorder(stream, { mimeType: 'audio/webm' });
    let elapsed = 0;
    const clock = setInterval(() => {
      elapsed += 1;
      setSeconds(elapsed);
      if (elapsed === LONGEST) recorder.stop();
    }, 1000);
    recorder.ondataavailable = ({ data }): void => {
      parts.push(data);
    };
    // it also stops if the microphone is unplugged
    recorder.onstop = (): void => {
      clearInterval(clock);
      turnOff();
      end.current = null;
      setIsRecording(false);
      if (isKept) onRecorded(new Blob(parts, { type: 'audio/webm' }));
    };
    end.current = ({ keep }): void => {
      isKept = keep;
      recorder.stop();
    };
    recorder.start();
    setSeconds(0);
    setIsRecording(true);
  };

  const toggle = (): void => {
    if (end.current) end.current({ keep: true });
    else void begin();
  };

  return { isRecording, seconds, toggle };
}
