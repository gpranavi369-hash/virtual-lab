import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Activity, Zap } from 'lucide-react';
import type { ElectronicsPresetConfig, ElectronicsPresetId } from '../types/lab';

type WaveformType = 'sine' | 'square' | 'triangle' | 'sawtooth';

interface TopologyMeta {
  id: ElectronicsPresetId;
  name: string;
  formulaLabel: string;
  description: string;
}

const TOPOLOGIES: TopologyMeta[] = [
  {
    id: 'rc-lowpass',
    name: 'RC Low-Pass Filter',
    formulaLabel: 'fc = 1 / (2π · R · C)',
    description: 'Passes low frequencies and attenuates high-frequency components across capacitor C.',
  },
  {
    id: 'rc-highpass',
    name: 'RC High-Pass Filter',
    formulaLabel: 'fc = 1 / (2π · R · C)',
    description: 'Blocks DC and low frequencies while passing rapid transitions across resistor R.',
  },
  {
    id: 'rlc-bandpass',
    name: 'Series RLC Resonance',
    formulaLabel: 'f0 = 1 / (2π · √(L · C))',
    description: 'Second-order resonant network peaking at f0 with damping ratio ζ = (R/2)·√(C/L).',
  },
  {
    id: 'diode-rectifier',
    name: 'Half-Wave Rectifier + Filter',
    formulaLabel: 'Vpeak,out ≈ Vp - 0.7V',
    description: 'Silicon diode rectifier (Vf = 0.7 V) with parallel smoothing capacitor C and load R.',
  },
  {
    id: 'voltage-divider',
    name: 'Loaded Voltage Divider',
    formulaLabel: 'Vout = Vin · R2 / (R1 + R2)',
    description: 'Resistive divider probing DC/AC scaling ratio and power dissipation across R1 and R2.',
  },
];

interface ElectronicsLabProps {
  initialPreset?: Partial<ElectronicsPresetConfig>;
}

function evalWaveform(type: WaveformType, phaseRad: number, amplitude: number, dcOffset: number): number {
  const norm = ((phaseRad / (2 * Math.PI)) % 1 + 1) % 1;
  switch (type) {
    case 'sine':
      return dcOffset + amplitude * Math.sin(phaseRad);
    case 'square':
      return dcOffset + (norm < 0.5 ? amplitude : -amplitude);
    case 'triangle':
      return dcOffset + amplitude * (1 - 4 * Math.abs(Math.round(norm - 0.25) - (norm - 0.25)));
    case 'sawtooth':
      return dcOffset + amplitude * (2 * norm - 1);
  }
}

export const ElectronicsLab: React.FC<ElectronicsLabProps> = ({ initialPreset }) => {
  const [topology, setTopology] = useState<ElectronicsPresetId>(initialPreset?.topology ?? 'rc-lowpass');
  const [waveform, setWaveform] = useState<WaveformType>(initialPreset?.waveform ?? 'sine');
  const [frequencyHz, setFrequencyHz] = useState<number>(initialPreset?.frequencyHz ?? 500);
  const [amplitudeV, setAmplitudeV] = useState<number>(initialPreset?.amplitudeV ?? 5);
  const [dcOffsetV, setDcOffsetV] = useState<number>(0);

  const [resistanceOhm, setResistanceOhm] = useState<number>(initialPreset?.resistanceOhm ?? 1000);
  const [resistance2Ohm, setResistance2Ohm] = useState<number>(initialPreset?.resistance2Ohm ?? 1000);
  const [capacitanceUf, setCapacitanceUf] = useState<number>(initialPreset?.capacitanceUf ?? 0.33);
  const [inductanceMh, setInductanceMh] = useState<number>(initialPreset?.inductanceMh ?? 25);

  const [isRunning, setIsRunning] = useState<boolean>(true);
  const [showCh1, setShowCh1] = useState<boolean>(true);
  const [showCh2, setShowCh2] = useState<boolean>(true);
  const [viewMode, setViewMode] = useState<'scope' | 'bode'>('scope');
  const [timebaseMsPerDiv, setTimebaseMsPerDiv] = useState<number>(1.0);
  const [voltsPerDiv, setVoltsPerDiv] = useState<number>(2.5);
  const [hoverInfo, setHoverInfo] = useState<{ tMs: number; v1: number; v2: number } | null>(null);

  const scopeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const bodeCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseOffsetRef = useRef<number>(0);
  const lastSamplesRef = useRef<{ tMs: number; v1: number; v2: number }[]>([]);

  useEffect(() => {
    if (!initialPreset) return;
    if (initialPreset.topology) setTopology(initialPreset.topology);
    if (initialPreset.waveform) setWaveform(initialPreset.waveform);
    if (initialPreset.frequencyHz) setFrequencyHz(initialPreset.frequencyHz);
    if (initialPreset.amplitudeV) setAmplitudeV(initialPreset.amplitudeV);
    if (initialPreset.resistanceOhm) setResistanceOhm(initialPreset.resistanceOhm);
    if (initialPreset.capacitanceUf) setCapacitanceUf(initialPreset.capacitanceUf);
    if (initialPreset.inductanceMh) setInductanceMh(initialPreset.inductanceMh);
    if (initialPreset.resistance2Ohm) setResistance2Ohm(initialPreset.resistance2Ohm);
  }, [initialPreset]);

  const R = resistanceOhm;
  const R2 = resistance2Ohm;
  const C = capacitanceUf * 1e-6;
  const L = inductanceMh * 1e-3;
  const omega = 2 * Math.PI * frequencyHz;

  // Textbook analytical metrics
  const metrics = useMemo(() => {
    const xc = 1 / Math.max(omega * C, 1e-12);
    const xl = omega * L;
    let fcHz = 0;
    let gainLinear = 1;
    let phaseDeg = 0;
    let qFactor = 0;
    let zTotal = R;

    if (topology === 'rc-lowpass') {
      fcHz = 1 / (2 * Math.PI * R * C);
      const rcOmega = omega * R * C;
      gainLinear = 1 / Math.sqrt(1 + rcOmega * rcOmega);
      phaseDeg = (-Math.atan(rcOmega) * 180) / Math.PI;
      zTotal = Math.sqrt(R * R + xc * xc);
    } else if (topology === 'rc-highpass') {
      fcHz = 1 / (2 * Math.PI * R * C);
      const rcOmega = omega * R * C;
      gainLinear = rcOmega / Math.sqrt(1 + rcOmega * rcOmega);
      phaseDeg = (Math.atan(1 / Math.max(rcOmega, 1e-9)) * 180) / Math.PI;
      zTotal = Math.sqrt(R * R + xc * xc);
    } else if (topology === 'rlc-bandpass') {
      fcHz = 1 / (2 * Math.PI * Math.sqrt(L * C));
      const xNet = xl - xc;
      zTotal = Math.sqrt(R * R + xNet * xNet);
      gainLinear = R / Math.max(zTotal, 1e-9);
      phaseDeg = (-Math.atan2(xNet, R) * 180) / Math.PI;
      qFactor = (1 / R) * Math.sqrt(L / C);
    } else if (topology === 'diode-rectifier') {
      const vPeakOut = Math.max(0, amplitudeV + dcOffsetV - 0.7);
      const vRipple = vPeakOut / Math.max(frequencyHz * R * C, 1.5);
      gainLinear = amplitudeV > 0 ? vPeakOut / amplitudeV : 0;
      zTotal = R;
      return {
        fcHz: 1 / (2 * Math.PI * R * C),
        gainLinear,
        gainDb: 20 * Math.log10(Math.max(gainLinear, 1e-6)),
        phaseDeg: 0,
        qFactor: 0,
        zTotal,
        xc,
        xl,
        vInRms: amplitudeV / Math.SQRT2,
        vOutPeak: vPeakOut,
        vOutRms: Math.max(0, vPeakOut - vRipple / 2),
        currentMa: ((vPeakOut / Math.max(R, 1)) * 1000),
        rippleV: Math.min(vRipple, vPeakOut),
      };
    } else {
      gainLinear = R2 / (R + R2);
      zTotal = R + R2;
      phaseDeg = 0;
    }

    const vInRms =
      waveform === 'sine'
        ? Math.sqrt((amplitudeV * amplitudeV) / 2 + dcOffsetV * dcOffsetV)
        : waveform === 'square'
          ? Math.sqrt(amplitudeV * amplitudeV + dcOffsetV * dcOffsetV)
          : Math.sqrt((amplitudeV * amplitudeV) / 3 + dcOffsetV * dcOffsetV);

    const vOutRms = vInRms * gainLinear;
    const currentMa = (vInRms / Math.max(zTotal, 1e-6)) * 1000;

    return {
      fcHz,
      gainLinear,
      gainDb: 20 * Math.log10(Math.max(gainLinear, 1e-6)),
      phaseDeg,
      qFactor,
      zTotal,
      xc,
      xl,
      vInRms,
      vOutPeak: amplitudeV * gainLinear,
      vOutRms,
      currentMa,
      rippleV: 0,
    };
  }, [topology, R, R2, C, L, omega, amplitudeV, dcOffsetV, frequencyHz, waveform]);

  // Real-time ODE simulation + Oscilloscope Canvas
  useEffect(() => {
    if (viewMode !== 'scope') return;
    let rafId = 0;
    let lastTimestamp = performance.now();

    const drawFrame = (now: number) => {
      const dtReal = Math.min((now - lastTimestamp) / 1000, 0.05);
      lastTimestamp = now;

      if (isRunning) {
        phaseOffsetRef.current += dtReal * frequencyHz * 0.25;
      }

      const canvas = scopeCanvasRef.current;
      if (!canvas) {
        rafId = requestAnimationFrame(drawFrame);
        return;
      }
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) {
        rafId = requestAnimationFrame(drawFrame);
        return;
      }
      if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
        canvas.width = Math.round(rect.width * dpr);
        canvas.height = Math.round(rect.height * dpr);
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);
      const w = rect.width;
      const h = rect.height;

      // Oscilloscope deep slate background
      ctx.fillStyle = '#0B1120';
      ctx.fillRect(0, 0, w, h);

      // 10 x 8 graticule
      const cols = 10;
      const rows = 8;
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 1;
      for (let i = 1; i < cols; i++) {
        const x = (w / cols) * i;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      for (let j = 1; j < rows; j++) {
        const y = (h / rows) * j;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Center zero axes with subdivision ticks
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      ctx.stroke();

      // Simulate over pre-warm + visible window using backward-Euler ODE solver
      const totalTimeSec = (timebaseMsPerDiv * cols) / 1000;
      const visiblePoints = 480;
      const warmupCycles = 4;
      const warmupSec = Math.min(warmupCycles / Math.max(frequencyHz, 1), totalTimeSec * 2);
      const totalSteps = 1200;
      const dtSim = (totalTimeSec + warmupSec) / totalSteps;

      let vCap = 0;
      let iInd = 0;
      const samples: { tMs: number; v1: number; v2: number }[] = [];
      const phaseStart = phaseOffsetRef.current * 2 * Math.PI;

      for (let step = 0; step <= totalSteps; step++) {
        const t = -warmupSec + step * dtSim;
        const phase = 2 * Math.PI * frequencyHz * t + phaseStart;
        const vin = evalWaveform(waveform, phase, amplitudeV, dcOffsetV);
        let vout = vin;

        if (topology === 'rc-lowpass') {
          const tau = R * C;
          vCap = (vCap + (dtSim / tau) * vin) / (1 + dtSim / tau);
          vout = vCap;
        } else if (topology === 'rc-highpass') {
          const tau = R * C;
          vCap = (vCap + (dtSim / tau) * vin) / (1 + dtSim / tau);
          vout = vin - vCap;
        } else if (topology === 'rlc-bandpass') {
          // Series RLC, Vout across R = i * R
          const di = ((vin - iInd * R - vCap) / L) * dtSim;
          iInd += di;
          vCap += (iInd / C) * dtSim;
          vout = iInd * R;
        } else if (topology === 'diode-rectifier') {
          const vForward = 0.7;
          if (vin - vForward > vCap) {
            vCap = vin - vForward;
          } else {
            const tau = R * C;
            vCap = vCap * Math.exp(-dtSim / Math.max(tau, 1e-7));
          }
          vout = vCap;
        } else if (topology === 'voltage-divider') {
          vout = vin * (R2 / (R + R2));
        }

        if (t >= 0) {
          const sampleIdx = Math.floor((t / totalTimeSec) * visiblePoints);
          if (sampleIdx >= samples.length && samples.length < visiblePoints) {
            samples.push({ tMs: t * 1000, v1: vin, v2: vout });
          }
        }
      }

      lastSamplesRef.current = samples;
      const vFullScale = voltsPerDiv * (rows / 2);

      const mapY = (v: number) => h / 2 - (v / vFullScale) * (h / 2);

      // Draw CH1 (Input)
      if (showCh1 && samples.length > 1) {
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2;
        ctx.beginPath();
        samples.forEach((pt, idx) => {
          const x = (idx / (samples.length - 1)) * w;
          const y = mapY(pt.v1);
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      }

      // Draw CH2 (Output)
      if (showCh2 && samples.length > 1) {
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 2.25;
        ctx.beginPath();
        samples.forEach((pt, idx) => {
          const x = (idx / (samples.length - 1)) * w;
          const y = mapY(pt.v2);
          if (idx === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      }

      // Legend HUD inside canvas corner
      ctx.font = '500 11px "JetBrains Mono", monospace';
      if (showCh1) {
        ctx.fillStyle = '#38BDF8';
        ctx.fillText(`CH1 Vin  ${voltsPerDiv.toFixed(1)} V/div`, 12, 20);
      }
      if (showCh2) {
        ctx.fillStyle = '#F59E0B';
        ctx.fillText(`CH2 Vout ${voltsPerDiv.toFixed(1)} V/div`, 12, 38);
      }
      ctx.fillStyle = '#94A3B8';
      ctx.textAlign = 'right';
      ctx.fillText(`TIMEBASE ${timebaseMsPerDiv.toFixed(2)} ms/div`, w - 12, 20);
      ctx.restore();

      if (isRunning) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    rafId = requestAnimationFrame(drawFrame);
    return () => cancelAnimationFrame(rafId);
  }, [
    viewMode,
    isRunning,
    topology,
    waveform,
    frequencyHz,
    amplitudeV,
    dcOffsetV,
    R,
    R2,
    C,
    L,
    timebaseMsPerDiv,
    voltsPerDiv,
    showCh1,
    showCh2,
  ]);

  // Bode Magnitude Plot
  useEffect(() => {
    if (viewMode !== 'bode') return;
    const canvas = bodeCanvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.save();
    ctx.scale(dpr, dpr);
    const w = rect.width;
    const h = rect.height;
    const padL = 48;
    const padR = 20;
    const padT = 24;
    const padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    ctx.fillStyle = '#0B1120';
    ctx.fillRect(0, 0, w, h);

    // Grid lines: Decades 10 Hz -> 100 kHz (4 decades)
    const minExp = 1;
    const maxExp = 5;
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 1;
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.fillStyle = '#94A3B8';

    for (let exp = minExp; exp <= maxExp; exp++) {
      const x = padL + ((exp - minExp) / (maxExp - minExp)) * plotW;
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, padT + plotH);
      ctx.stroke();
      const label = exp >= 3 ? `${Math.pow(10, exp - 3)}kHz` : `${Math.pow(10, exp)}Hz`;
      ctx.textAlign = 'center';
      ctx.fillText(label, x, h - 12);
    }

    const dbLevels = [0, -10, -20, -30, -40];
    dbLevels.forEach((db) => {
      const y = padT + ((-db) / 45) * plotH;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
      ctx.textAlign = 'right';
      ctx.fillText(`${db} dB`, padL - 6, y + 3);
    });

    // -3dB reference line
    const y3db = padT + (3 / 45) * plotH;
    ctx.strokeStyle = '#475569';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(padL, y3db);
    ctx.lineTo(padL + plotW, y3db);
    ctx.stroke();
    ctx.setLineDash([]);

    // Magnitude curve
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2.25;
    ctx.beginPath();
    const steps = 240;
    for (let i = 0; i <= steps; i++) {
      const exp = minExp + (i / steps) * (maxExp - minExp);
      const f = Math.pow(10, exp);
      const wRad = 2 * Math.PI * f;
      let mag = 1;
      if (topology === 'rc-lowpass') {
        mag = 1 / Math.sqrt(1 + Math.pow(wRad * R * C, 2));
      } else if (topology === 'rc-highpass') {
        const rcw = wRad * R * C;
        mag = rcw / Math.sqrt(1 + rcw * rcw);
      } else if (topology === 'rlc-bandpass') {
        const xNet = wRad * L - 1 / Math.max(wRad * C, 1e-12);
        mag = R / Math.sqrt(R * R + xNet * xNet);
      } else if (topology === 'voltage-divider') {
        mag = R2 / (R + R2);
      } else {
        mag = Math.max(0.05, 1 - 0.7 / Math.max(amplitudeV, 1));
      }
      const db = Math.max(-45, Math.min(0, 20 * Math.log10(Math.max(mag, 1e-6))));
      const x = padL + (i / steps) * plotW;
      const y = padT + ((-db) / 45) * plotH;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Active frequency marker
    const curExp = Math.max(minExp, Math.min(maxExp, Math.log10(frequencyHz)));
    const curX = padL + ((curExp - minExp) / (maxExp - minExp)) * plotW;
    const curDb = Math.max(-45, Math.min(0, metrics.gainDb));
    const curY = padT + ((-curDb) / 45) * plotH;
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.arc(curX, curY, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(`Operating Point: ${frequencyHz} Hz (${curDb.toFixed(2)} dB)`, padL + 8, padT + 14);
    ctx.restore();
  }, [viewMode, topology, R, R2, C, L, frequencyHz, amplitudeV, metrics.gainDb]);

  const handleScopeMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const samples = lastSamplesRef.current;
    if (samples.length > 0) {
      const idx = Math.min(samples.length - 1, Math.floor(ratio * samples.length));
      setHoverInfo(samples[idx]);
    }
  };

  const activeTopologyMeta = TOPOLOGIES.find((t) => t.id === topology) ?? TOPOLOGIES[0];

  const handleReset = () => {
    setFrequencyHz(500);
    setAmplitudeV(5);
    setDcOffsetV(0);
    setResistanceOhm(1000);
    setResistance2Ohm(1000);
    setCapacitanceUf(0.33);
    setInductanceMh(25);
    setTimebaseMsPerDiv(1.0);
    setVoltsPerDiv(2.5);
    setIsRunning(true);
  };

  return (
    <div className="space-y-6">
      {/* Lab Header & Preset Selector */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Electronics Circuit & Oscilloscope Simulator
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Real-time ODE circuit solver · Dual-channel oscilloscope · Frequency response Bode plot
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setViewMode('scope')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'scope'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Oscilloscope
            </button>
            <button
              type="button"
              onClick={() => setViewMode('bode')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                viewMode === 'bode'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              Bode Plot
            </button>
          </div>

          <button
            type="button"
            onClick={() => setIsRunning((r) => !r)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-sky-600 hover:bg-sky-700 text-white transition-colors whitespace-nowrap shrink-0"
          >
            {isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isRunning ? 'Pause Trigger' : 'Run Trigger'}
          </button>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </div>

      {/* Asymmetric Split Console */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Control Column (4 cols) */}
        <div className="lg:col-span-4 space-y-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Circuit Topology
            </label>
            <select
              value={topology}
              onChange={(e) => setTopology(e.target.value as ElectronicsPresetId)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-sky-500"
            >
              {TOPOLOGIES.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
              {activeTopologyMeta.description}
            </p>
          </div>

          <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Function Generator
              </span>
              <span className="text-xs font-mono text-sky-600 dark:text-sky-400 tabular-nums">
                {frequencyHz} Hz · {amplitudeV.toFixed(1)} Vp
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
              {(['sine', 'square', 'triangle', 'sawtooth'] as WaveformType[]).map((wType) => (
                <button
                  key={wType}
                  type="button"
                  onClick={() => setWaveform(wType)}
                  className={`py-1.5 text-xs font-medium capitalize rounded-md transition-colors ${
                    waveform === wType
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  {wType}
                </button>
              ))}
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="freq-slider" className="text-slate-600 dark:text-slate-400">
                  Frequency
                </label>
                <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {frequencyHz} Hz
                </span>
              </div>
              <input
                id="freq-slider"
                type="range"
                min={20}
                max={5000}
                step={10}
                value={frequencyHz}
                onChange={(e) => setFrequencyHz(Number(e.target.value))}
                className="w-full lab-slider"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="amp-slider" className="text-slate-600 dark:text-slate-400">
                  Amplitude (Vp)
                </label>
                <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {amplitudeV.toFixed(1)} V
                </span>
              </div>
              <input
                id="amp-slider"
                type="range"
                min={1}
                max={12}
                step={0.5}
                value={amplitudeV}
                onChange={(e) => setAmplitudeV(Number(e.target.value))}
                className="w-full lab-slider"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="offset-slider" className="text-slate-600 dark:text-slate-400">
                  DC Offset
                </label>
                <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {dcOffsetV.toFixed(1)} V
                </span>
              </div>
              <input
                id="offset-slider"
                type="range"
                min={-4}
                max={4}
                step={0.5}
                value={dcOffsetV}
                onChange={(e) => setDcOffsetV(Number(e.target.value))}
                className="w-full lab-slider"
              />
            </div>
          </div>

          <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-4">
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Component Parameters
            </span>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="res-slider" className="text-slate-600 dark:text-slate-400">
                  {topology === 'voltage-divider' ? 'Resistor R1' : 'Resistance R'}
                </label>
                <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                  {resistanceOhm >= 1000 ? `${(resistanceOhm / 1000).toFixed(2)} kΩ` : `${resistanceOhm} Ω`}
                </span>
              </div>
              <input
                id="res-slider"
                type="range"
                min={100}
                max={10000}
                step={100}
                value={resistanceOhm}
                onChange={(e) => setResistanceOhm(Number(e.target.value))}
                className="w-full lab-slider"
              />
            </div>

            {topology === 'voltage-divider' ? (
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <label htmlFor="res2-slider" className="text-slate-600 dark:text-slate-400">
                    Resistor R2
                  </label>
                  <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                    {resistance2Ohm >= 1000 ? `${(resistance2Ohm / 1000).toFixed(2)} kΩ` : `${resistance2Ohm} Ω`}
                  </span>
                </div>
                <input
                  id="res2-slider"
                  type="range"
                  min={100}
                  max={10000}
                  step={100}
                  value={resistance2Ohm}
                  onChange={(e) => setResistance2Ohm(Number(e.target.value))}
                  className="w-full lab-slider"
                />
              </div>
            ) : (
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <label htmlFor="cap-slider" className="text-slate-600 dark:text-slate-400">
                    Capacitance C
                  </label>
                  <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                    {capacitanceUf.toFixed(2)} µF
                  </span>
                </div>
                <input
                  id="cap-slider"
                  type="range"
                  min={0.05}
                  max={10}
                  step={0.05}
                  value={capacitanceUf}
                  onChange={(e) => setCapacitanceUf(Number(e.target.value))}
                  className="w-full lab-slider"
                />
              </div>
            )}

            {topology === 'rlc-bandpass' && (
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <label htmlFor="ind-slider" className="text-slate-600 dark:text-slate-400">
                    Inductance L
                  </label>
                  <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                    {inductanceMh} mH
                  </span>
                </div>
                <input
                  id="ind-slider"
                  type="range"
                  min={1}
                  max={100}
                  step={1}
                  value={inductanceMh}
                  onChange={(e) => setInductanceMh(Number(e.target.value))}
                  className="w-full lab-slider"
                />
              </div>
            )}
          </div>

          <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-3">
            <span className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Scope Scaling
            </span>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Timebase (ms/div)
                </label>
                <select
                  value={timebaseMsPerDiv}
                  onChange={(e) => setTimebaseMsPerDiv(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  <option value={0.2}>0.20 ms/div</option>
                  <option value={0.5}>0.50 ms/div</option>
                  <option value={1.0}>1.00 ms/div</option>
                  <option value={2.0}>2.00 ms/div</option>
                  <option value={5.0}>5.00 ms/div</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                  Vertical (V/div)
                </label>
                <select
                  value={voltsPerDiv}
                  onChange={(e) => setVoltsPerDiv(Number(e.target.value))}
                  className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                >
                  <option value={1.0}>1.0 V/div</option>
                  <option value={2.5}>2.5 V/div</option>
                  <option value={5.0}>5.0 V/div</option>
                </select>
              </div>
            </div>
            <div className="flex items-center gap-4 pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showCh1}
                  onChange={(e) => setShowCh1(e.target.checked)}
                  className="rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                />
                CH1 Input (Sky)
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={showCh2}
                  onChange={(e) => setShowCh2(e.target.checked)}
                  className="rounded border-slate-300 text-amber-500 focus:ring-amber-500"
                />
                CH2 Output (Amber)
              </label>
            </div>
          </div>
        </div>

        {/* Main Viewport & Telemetry Column (8 cols) */}
        <div className="lg:col-span-8 space-y-5">
          {/* Interactive Schematic Card */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <Zap className="w-4 h-4 text-sky-600" />
                Live Circuit Schematic & Probe Nodes
              </div>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
                {activeTopologyMeta.formulaLabel}
              </span>
            </div>

            <div className="w-full overflow-x-auto">
              <svg viewBox="0 0 680 170" className="w-full h-40 text-slate-800 dark:text-slate-200">
                {/* Ground & Main Rails */}
                <line x1="60" y1="45" x2="120" y2="45" stroke="currentColor" strokeWidth="2" />
                <line x1="60" y1="135" x2="610" y2="135" stroke="currentColor" strokeWidth="2" />

                {/* AC / Function Generator Symbol */}
                <circle cx="60" cy="90" r="24" fill="none" stroke="#0284C7" strokeWidth="2.2" />
                <path d="M 48 90 Q 54 78 60 90 T 72 90" fill="none" stroke="#0284C7" strokeWidth="2" />
                <line x1="60" y1="45" x2="60" y2="66" stroke="currentColor" strokeWidth="2" />
                <line x1="60" y1="114" x2="60" y2="135" stroke="currentColor" strokeWidth="2" />
                <text x="60" y="156" textAnchor="middle" className="text-[11px] font-mono fill-sky-600 dark:fill-sky-400">
                  Vin ({amplitudeV.toFixed(1)}V)
                </text>

                {/* CH1 Probe Node */}
                <circle cx="110" cy="45" r="4" fill="#38BDF8" />
                <text x="110" y="30" textAnchor="middle" className="text-[10px] font-mono fill-sky-600 dark:fill-sky-400">
                  CH1
                </text>

                {/* Series Branch Elements */}
                {topology === 'rc-lowpass' && (
                  <>
                    {/* Resistor R */}
                    <path
                      d="M 120 45 L 155 45 L 163 33 L 177 57 L 191 33 L 205 57 L 219 33 L 227 45 L 360 45"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                    />
                    <text x="191" y="24" textAnchor="middle" className="text-[11px] font-mono fill-current">
                      R = {resistanceOhm} Ω
                    </text>
                    {/* Shunt Capacitor C */}
                    <line x1="360" y1="45" x2="360" y2="82" stroke="currentColor" strokeWidth="2" />
                    <line x1="340" y1="82" x2="380" y2="82" stroke="#0284C7" strokeWidth="2.5" />
                    <line x1="340" y1="94" x2="380" y2="94" stroke="#0284C7" strokeWidth="2.5" />
                    <line x1="360" y1="94" x2="360" y2="135" stroke="currentColor" strokeWidth="2" />
                    <text x="415" y="92" className="text-[11px] font-mono fill-current">
                      C = {capacitanceUf.toFixed(2)} µF
                    </text>
                  </>
                )}

                {topology === 'rc-highpass' && (
                  <>
                    {/* Series Capacitor C */}
                    <line x1="120" y1="45" x2="175" y2="45" stroke="currentColor" strokeWidth="2" />
                    <line x1="175" y1="28" x2="175" y2="62" stroke="#0284C7" strokeWidth="2.5" />
                    <line x1="187" y1="28" x2="187" y2="62" stroke="#0284C7" strokeWidth="2.5" />
                    <line x1="187" y1="45" x2="360" y2="45" stroke="currentColor" strokeWidth="2" />
                    <text x="181" y="20" textAnchor="middle" className="text-[11px] font-mono fill-current">
                      C = {capacitanceUf.toFixed(2)} µF
                    </text>
                    {/* Shunt Resistor R */}
                    <path
                      d="M 360 45 L 360 62 L 348 68 L 372 78 L 348 88 L 372 98 L 348 108 L 360 114 L 360 135"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                    />
                    <text x="415" y="92" className="text-[11px] font-mono fill-current">
                      R = {resistanceOhm} Ω
                    </text>
                  </>
                )}

                {topology === 'rlc-bandpass' && (
                  <>
                    {/* Inductor L */}
                    <path
                      d="M 120 45 L 145 45 C 150 28 162 28 167 45 C 172 28 184 28 189 45 C 194 28 206 28 211 45 L 245 45"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                    />
                    <text x="178" y="22" textAnchor="middle" className="text-[11px] font-mono fill-current">
                      L = {inductanceMh} mH
                    </text>
                    {/* Capacitor C */}
                    <line x1="265" y1="28" x2="265" y2="62" stroke="#0284C7" strokeWidth="2.5" />
                    <line x1="277" y1="28" x2="277" y2="62" stroke="#0284C7" strokeWidth="2.5" />
                    <line x1="245" y1="45" x2="265" y2="45" stroke="currentColor" strokeWidth="2" />
                    <line x1="277" y1="45" x2="360" y2="45" stroke="currentColor" strokeWidth="2" />
                    <text x="271" y="22" textAnchor="middle" className="text-[11px] font-mono fill-current">
                      C = {capacitanceUf.toFixed(2)} µF
                    </text>
                    {/* Shunt R */}
                    <path
                      d="M 360 45 L 360 62 L 348 68 L 372 78 L 348 88 L 372 98 L 348 108 L 360 114 L 360 135"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                    />
                    <text x="415" y="92" className="text-[11px] font-mono fill-current">
                      R = {resistanceOhm} Ω
                    </text>
                  </>
                )}

                {topology === 'diode-rectifier' && (
                  <>
                    {/* Silicon Diode */}
                    <line x1="120" y1="45" x2="180" y2="45" stroke="currentColor" strokeWidth="2" />
                    <polygon points="180,31 180,59 208,45" fill="#0284C7" />
                    <line x1="208" y1="30" x2="208" y2="60" stroke="#0284C7" strokeWidth="3" />
                    <line x1="208" y1="45" x2="460" y2="45" stroke="currentColor" strokeWidth="2" />
                    <text x="194" y="22" textAnchor="middle" className="text-[11px] font-mono fill-current">
                      1N4007 (Vf=0.7V)
                    </text>
                    {/* Smoothing Cap C */}
                    <line x1="320" y1="45" x2="320" y2="82" stroke="currentColor" strokeWidth="2" />
                    <line x1="304" y1="82" x2="336" y2="82" stroke="#0284C7" strokeWidth="2.5" />
                    <line x1="304" y1="94" x2="336" y2="94" stroke="#0284C7" strokeWidth="2.5" />
                    <line x1="320" y1="94" x2="320" y2="135" stroke="currentColor" strokeWidth="2" />
                    <text x="295" y="118" textAnchor="end" className="text-[10px] font-mono fill-current">
                      {capacitanceUf.toFixed(2)}µF
                    </text>
                    {/* Load R */}
                    <path
                      d="M 420 45 L 420 62 L 408 68 L 432 78 L 408 88 L 432 98 L 408 108 L 420 114 L 420 135"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                    />
                    <text x="445" y="92" className="text-[11px] font-mono fill-current">
                      RL = {resistanceOhm} Ω
                    </text>
                  </>
                )}

                {topology === 'voltage-divider' && (
                  <>
                    <path
                      d="M 120 45 L 155 45 L 163 33 L 177 57 L 191 33 L 205 57 L 219 33 L 227 45 L 360 45"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                    />
                    <text x="191" y="24" textAnchor="middle" className="text-[11px] font-mono fill-current">
                      R1 = {resistanceOhm} Ω
                    </text>
                    <path
                      d="M 360 45 L 360 62 L 348 68 L 372 78 L 348 88 L 372 98 L 348 108 L 360 114 L 360 135"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                    />
                    <text x="415" y="92" className="text-[11px] font-mono fill-current">
                      R2 = {resistance2Ohm} Ω
                    </text>
                  </>
                )}

                {/* CH2 Output Probe */}
                <line x1="360" y1="45" x2="555" y2="45" stroke="currentColor" strokeWidth="2" />
                <circle cx="555" cy="45" r="5" fill="#F59E0B" />
                <text x="555" y="30" textAnchor="middle" className="text-[10px] font-mono fill-amber-600 dark:fill-amber-400">
                  CH2 Vout
                </text>

                {/* Ground Symbol */}
                <line x1="555" y1="135" x2="555" y2="148" stroke="currentColor" strokeWidth="2" />
                <line x1="540" y1="148" x2="570" y2="148" stroke="currentColor" strokeWidth="2" />
                <line x1="546" y1="154" x2="564" y2="154" stroke="currentColor" strokeWidth="2" />
                <line x1="551" y1="160" x2="559" y2="160" stroke="currentColor" strokeWidth="2" />
              </svg>
            </div>
          </div>

          {/* Oscilloscope / Bode Canvas Viewport */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <Activity className="w-4 h-4 text-sky-600" />
                {viewMode === 'scope' ? 'Dual-Channel Digital Oscilloscope' : 'Frequency Response (Bode Magnitude)'}
              </div>
              <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {hoverInfo && viewMode === 'scope'
                  ? `Probe: t = ${hoverInfo.tMs.toFixed(2)} ms · V1 = ${hoverInfo.v1.toFixed(2)} V · V2 = ${hoverInfo.v2.toFixed(2)} V`
                  : isRunning
                    ? '● Live Sampling'
                    : '■ Trigger Paused'}
              </div>
            </div>

            {viewMode === 'scope' ? (
              <canvas
                ref={scopeCanvasRef}
                onMouseMove={handleScopeMouseMove}
                onMouseLeave={() => setHoverInfo(null)}
                className="w-full h-80 rounded-lg cursor-crosshair block"
              />
            ) : (
              <canvas ref={bodeCanvasRef} className="w-full h-80 rounded-lg cursor-crosshair block" />
            )}
          </div>

          {/* Live Readout Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Output RMS Voltage</div>
              <div className="text-xl font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                {metrics.vOutRms.toFixed(2)} <span className="text-xs font-normal text-slate-400">Vrms</span>
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {topology === 'rlc-bandpass' ? 'Resonant Freq f0' : 'Cutoff Freq fc'}
              </div>
              <div className="text-xl font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                {topology === 'voltage-divider'
                  ? 'DC/Flat'
                  : metrics.fcHz >= 1000
                    ? `${(metrics.fcHz / 1000).toFixed(2)} kHz`
                    : `${metrics.fcHz.toFixed(1)} Hz`}
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Gain / Phase Shift</div>
              <div className="text-xl font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                {metrics.gainDb.toFixed(1)} <span className="text-xs font-normal text-slate-400">dB</span>
                <span className="text-xs font-normal text-slate-500 ml-2">{metrics.phaseDeg.toFixed(1)}°</span>
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">Circuit Current</div>
              <div className="text-xl font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                {metrics.currentMa.toFixed(2)} <span className="text-xs font-normal text-slate-400">mA</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
