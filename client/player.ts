import { clamp } from "./dsp";
import type { Span } from "./plot";

// The audio clock drives both the playhead and A/B switches, independent of UI frame rate.
export class Player {
  private context?: AudioContext;
  private gain?: GainNode;
  private node?: AudioBufferSourceNode;
  private begin = 0;
  private offset = 0;
  private a = 0;
  private b = 0;
  private speed = 1;
  get playing() {
    return !!this.node;
  }
  get time() {
    const t = this.offset + Math.max(0, this.context!.currentTime - this.begin) * this.speed;
    return this.node?.loop ? this.a + ((t - this.a) % (this.b - this.a)) : Math.min(t, this.b);
  }
  stop() {
    if (this.node) {
      this.node.onended = null;
      this.node.stop();
      this.node.disconnect();
      this.node = undefined;
    }
  }
  close() {
    this.stop();
    void this.context?.close();
    this.context = undefined;
    this.gain = undefined;
  }
  volume(value: number) {
    if (this.gain) this.gain.gain.setTargetAtTime(value, this.context!.currentTime, 0.008);
  }
  play(
    x: Float32Array,
    rate: number,
    where: number,
    [start, end]: Span,
    loop: boolean,
    speed: number,
    level: number,
    done: (t: number) => void,
  ) {
    this.stop();
    const ctx = (this.context ??= new AudioContext());
    void ctx.resume();
    if (!this.gain) {
      this.gain = ctx.createGain();
      this.gain.connect(ctx.destination);
    }
    // Reset any volume ramps from the previous track before switching gain.
    this.gain.gain.cancelScheduledValues(0);
    this.gain.gain.setValueAtTime(level, ctx.currentTime);
    const b = Math.min(end, x.length / rate);
    if (b <= start) throw new Error("该轨在选区内没有音频。");
    const offset = where >= b - 0.00001 || where < start ? start : where;
    // Web Audio implementations may reject unusual sample rates. Analysis always uses original PCM.
    let buffer: AudioBuffer;
    try {
      buffer = ctx.createBuffer(1, x.length, rate);
      buffer.getChannelData(0).set(x);
    } catch {
      const r = clamp(rate, 8000, 96000);
      buffer = ctx.createBuffer(1, Math.ceil((x.length * r) / rate), r);
      const y = buffer.getChannelData(0);
      for (let i = 0; i < y.length; i++) {
        const t = (i * rate) / r,
          j = Math.floor(t);
        y[i] = x[j] + (t - j) * ((x[j + 1] ?? x[j]) - x[j]);
      }
    }
    const node = ctx.createBufferSource();
    node.buffer = buffer;
    node.playbackRate.value = speed;
    node.connect(this.gain);
    node.loop = loop;
    node.loopStart = start;
    node.loopEnd = b;
    this.a = start;
    this.b = b;
    this.offset = offset;
    this.speed = speed;
    this.begin = ctx.currentTime;
    node.onended = () => {
      if (this.node === node) {
        this.node = undefined;
        node.disconnect();
        done(b);
      }
    };
    if (loop) node.start(0, offset);
    else node.start(0, offset, b - offset);
    this.node = node;
  }
}
