// sound-synth.js — every Lanternmere sound is synthesised with WebAudio.
// No audio files, no network: soft footsteps on wet stone, a hedge-rustle
// bump, beacon chimes that climb as more braziers catch, and a small
// major-key flourish when the gate lets you out.

export class LanternSounds {
  constructor() {
    this.context = null;
    this.muted = false;
    this.masterGain = null;
  }

  // Browsers only allow audio after a gesture, so the context is born lazily
  // on the first key press or click.
  wake() {
    if (this.context || typeof window === 'undefined') return;
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    this.context = new AudioCtor();
    this.masterGain = this.context.createGain();
    this.masterGain.gain.value = 0.5;
    this.masterGain.connect(this.context.destination);
  }

  setMuted(muted) {
    this.muted = muted;
    if (this.masterGain) this.masterGain.gain.value = muted ? 0 : 0.5;
  }

  // One enveloped oscillator note; the building block for every cue.
  note(frequency, startOffset, duration, type, volume) {
    if (!this.context || this.muted) return;
    const start = this.context.currentTime + startOffset;
    const oscillator = this.context.createOscillator();
    const envelope = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(volume, start + 0.012);
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(envelope).connect(this.masterGain);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.05);
  }

  // Filtered noise burst: footsteps, hedge bumps, the gate chain.
  rustle(duration, filterFrequency, volume) {
    if (!this.context || this.muted) return;
    const sampleCount = Math.floor(this.context.sampleRate * duration);
    const buffer = this.context.createBuffer(1, sampleCount, this.context.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      channel[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFrequency;
    const gain = this.context.createGain();
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(this.masterGain);
    source.start();
  }

  footstep() {
    this.rustle(0.07, 620, 0.10);
  }

  bumpIntoHedge() {
    this.rustle(0.16, 340, 0.22);
    this.note(92, 0, 0.16, 'sine', 0.10);
  }

  // Each beacon chimes a step higher, so you can hear your progress.
  beaconLit(litCount) {
    const scale = [523.25, 587.33, 659.25, 783.99];
    const base = scale[Math.min(litCount - 1, scale.length - 1)];
    this.note(base, 0, 0.55, 'sine', 0.22);
    this.note(base * 1.5, 0.09, 0.6, 'sine', 0.16);
    this.note(base * 2, 0.18, 0.7, 'triangle', 0.10);
    this.rustle(0.3, 2400, 0.05);
  }

  gateUnchained() {
    this.rustle(0.45, 1800, 0.16);
    [392, 523.25, 659.25].forEach((f, i) => this.note(f, i * 0.11, 0.6, 'triangle', 0.16));
  }

  hintTrail() {
    this.note(880, 0, 0.3, 'sine', 0.10);
    this.note(1174.66, 0.08, 0.4, 'sine', 0.08);
  }

  walkedOut() {
    [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) =>
      this.note(f, i * 0.13, 0.85, 'triangle', 0.18));
    this.rustle(0.6, 3000, 0.04);
  }
}
