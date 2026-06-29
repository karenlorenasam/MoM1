export interface SpeechRecognitionResult {
  text: string;
  isFinal: boolean;
}

export class MicrophoneSpeechRecognition {
  private recognition: any = null;
  private isStarted = false;
  private onResultCallback: (result: SpeechRecognitionResult) => void = () => {};
  private onErrorCallback: (error: string) => void = () => {};
  private onEndCallback: () => void = () => {};

  constructor() {
    if (typeof window !== 'undefined') {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        this.recognition = new SpeechRecognition();
        this.recognition.continuous = true;
        this.recognition.interimResults = true;
        this.recognition.lang = 'en-US';

        this.recognition.onresult = (event: any) => {
          let interimText = '';
          let finalText = '';

          for (let i = event.resultIndex; i < event.results.length; ++i) {
            const transcript = event.results[i][0].transcript;
            if (event.results[i].isFinal) {
              finalText += transcript;
            } else {
              interimText += transcript;
            }
          }

          if (finalText.trim()) {
            this.onResultCallback({ text: finalText.trim(), isFinal: true });
          }
          if (interimText.trim()) {
            this.onResultCallback({ text: interimText.trim(), isFinal: false });
          }
        };

        this.recognition.onerror = (event: any) => {
          console.error('[SpeechRecognition] Error:', event.error);
          if (event.error === 'not-allowed') {
            this.onErrorCallback('Microphone access denied. Please allow microphone permission.');
          } else if (event.error === 'network') {
            this.onErrorCallback('Network error. Check internet connection for speech recognition.');
          } else if (event.error !== 'no-speech') {
            this.onErrorCallback(`Recognition error: ${event.error}`);
          }
        };

        this.recognition.onend = () => {
          this.onEndCallback();
          // Persistent listening loop: restart recognition if we intended to keep listening
          if (this.isStarted) {
            try {
              this.recognition.start();
            } catch (e) {
              // Silently catch restarts that happen too quickly
            }
          }
        };
      }
    }
  }

  public isSupported(): boolean {
    return !!this.recognition;
  }

  public start(
    onResult: (res: SpeechRecognitionResult) => void,
    onError: (err: string) => void,
    onEnd?: () => void
  ) {
    if (!this.recognition) {
      onError('Web Speech API is not supported in this browser. Please use Chrome, Edge, or Safari.');
      return;
    }
    if (this.isStarted) return;

    this.onResultCallback = onResult;
    this.onErrorCallback = onError;
    if (onEnd) this.onEndCallback = onEnd;

    this.isStarted = true;
    try {
      this.recognition.start();
    } catch (e: any) {
      onError(`Failed to start speech recognition: ${e.message}`);
    }
  }

  public stop() {
    this.isStarted = false;
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch (e) {
        console.warn('Speech recognition stop failed:', e);
      }
    }
  }
}

export const speechRecognitionService = new MicrophoneSpeechRecognition();
