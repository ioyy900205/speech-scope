import { clamp } from "./dsp";
import type { Span } from "./plot";

export type Input = { id: number; data: Float32Array; rate: number; gain: number };
type Voice = { source: AudioBufferSourceNode; gain: GainNode };

function audioBuffer(ctx: AudioContext, { data, rate }: Input, end: number) {
  // Pad shorter files to the same loop boundary. Analysis always uses native PCM.
  try {
    const b = ctx.createBuffer(1, Math.max(data.length, Math.ceil(end * rate)), rate);
    b.getChannelData(0).set(data);
    return b;
  } catch {
    const r = clamp(rate, 8000, 96000);
    const b = ctx.createBuffer(1, Math.ceil(Math.max(data.length / rate, end) * r), r);
    const y = b.getChannelData(0);
    for (let i = 0; i < (data.length * r) / rate; i++) {
      const t = (i * rate) / r,
        j = Math.floor(t);
      y[i] = data[j] + (t - j) * ((data[j + 1] ?? data[j]) - data[j]);
    }
    return b;
  }
}

// A silent clock keeps transport and loops running even with every channel muted.
export class Player {
  private context?: AudioContext;
  private clock?: AudioBufferSourceNode;
  private voices = new Map<number, Voice>();
  private begin = 0;
  private offset = 0;
  private a = 0;
  private b = 0;
  private speed = 1;
  get playing() {
    return !!this.clock;
  }
  private position(now: number) {
    const t = this.offset + Math.max(0, now - this.begin) * this.speed;
    return this.clock?.loop ? this.a + ((t - this.a) % (this.b - this.a)) : Math.min(t, this.b);
  }
  get time() {
    return this.position(this.context!.currentTime);
  }
  stop() {
    if (this.clock) {
      this.clock.onended = null;
      this.clock.stop();
      this.clock.disconnect();
      this.clock = undefined;
    }
    for (const { source, gain } of this.voices.values()) {
      source.stop();
      source.disconnect();
      gain.disconnect();
    }
    this.voices.clear();
  }
  close() {
    this.stop();
    void this.context?.close();
    this.context = undefined;
  }
  private start(source: AudioBufferSourceNode, now: number) {
    source.playbackRate.value = this.speed;
    source.loop = this.clock!.loop;
    source.loopStart = this.a;
    source.loopEnd = this.b;
    const offset = this.position(now);
    if (source.loop) source.start(now, offset);
    else source.start(now, offset, Math.max(0, this.b - offset));
  }
  mix(inputs: Input[]) {
    if (!this.clock) return;
    const ctx = this.context!;
    const levels = new Map<number, number>();
    const added: Voice[] = [];
    for (const input of inputs) {
      levels.set(input.id, input.gain / inputs.length);
      if (!this.voices.has(input.id)) {
        const source = ctx.createBufferSource(),
          gain = ctx.createGain();
        source.buffer = audioBuffer(ctx, input, this.b);
        gain.gain.value = 0;
        source.connect(gain).connect(ctx.destination);
        const voice = { source, gain };
        added.push(voice);
        this.voices.set(input.id, voice);
      }
    }
    const now = Math.max(ctx.currentTime, this.begin);
    for (const [id, { gain }] of this.voices) {
      gain.gain.setTargetAtTime(levels.get(id) ?? 0, now, 0.003);
    }
    for (const { source } of added) this.start(source, now);
  }
  // Unlock audio during the user's click, even when PCM is still arriving.
  prepare() {
    const ctx = (this.context ??= new AudioContext());
    void ctx.resume();
    return ctx;
  }
  play(
    inputs: Input[],
    where: number,
    [start, end]: Span,
    loop: boolean,
    speed: number,
    done: (t: number) => void,
  ) {
    this.stop();
    const ctx = this.prepare();
    this.a = start;
    this.b = end;
    this.offset = where >= end - 0.00001 || where < start ? start : where;
    this.speed = speed;
    const clock = (this.clock = ctx.createBufferSource());
    clock.buffer = ctx.createBuffer(1, Math.ceil(end * 8000), 8000);
    clock.connect(ctx.destination);
    clock.loop = loop;
    clock.onended = () => {
      if (this.clock === clock) {
        this.stop();
        done(end);
      }
    };
    this.begin = ctx.currentTime + 0.015;
    this.start(clock, this.begin);
    this.mix(inputs);
  }
}
