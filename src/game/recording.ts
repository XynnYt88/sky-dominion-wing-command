/** Browser-native cinematic capture; no server upload or persistent replay history. */
export class CinematicRecorder {
  recorder: MediaRecorder | null = null;
  stream: MediaStream | null = null;
  url: string | null = null;
  timer: ReturnType<typeof setTimeout> | null = null;
  start(canvas: HTMLCanvasElement, onFinish: (url: string) => void, audio?: MediaStream) {
    this.dispose();
    if (!canvas.captureStream || typeof MediaRecorder === 'undefined') throw new Error('Recording is unavailable in this browser.');
    const stream = canvas.captureStream(24);
    audio?.getAudioTracks().forEach(track => stream.addTrack(track.clone()));
    this.stream = stream;
    const mimeType = ['video/webm;codecs=vp8,opus', 'video/webm', 'video/mp4'].find(type => MediaRecorder.isTypeSupported(type));
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType, videoBitsPerSecond: 3500000 } : undefined);
    const chunks: Blob[] = [];
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
    recorder.onstop = () => {
      stream.getTracks().forEach(track => track.stop());
      this.url = URL.createObjectURL(new Blob(chunks, { type: recorder.mimeType }));
      onFinish(this.url);
    };
    recorder.start(1000); this.recorder = recorder;
    this.timer = setTimeout(() => this.stop(), 20000);
  }
  stop() { if (this.timer) clearTimeout(this.timer); this.timer = null; if (this.recorder?.state === 'recording') this.recorder.stop(); }
  dispose() {
    if (this.timer) clearTimeout(this.timer);
    if (this.recorder) { this.recorder.onstop = null; if (this.recorder.state === 'recording') this.recorder.stop(); }
    this.stream?.getTracks().forEach(track => track.stop());
    if (this.url) URL.revokeObjectURL(this.url);
    this.recorder = null; this.url = null; this.stream = null;
  }
}