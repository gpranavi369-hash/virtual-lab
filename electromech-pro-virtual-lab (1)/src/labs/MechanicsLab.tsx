import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Hammer, Ruler } from 'lucide-react';
import type { MechanicsPresetConfig } from '../types/lab';

interface MaterialSpec {
  id: string;
  name: string;
  eGpa: number;
  yieldMpa: number;
  utsMpa: number;
  fractureStrain: number;
  brittle?: boolean;
  color: string;
}

const MATERIALS: MaterialSpec[] = [
  {
    id: 'steel-a36',
    name: 'ASTM A36 Structural Steel',
    eGpa: 200,
    yieldMpa: 250,
    utsMpa: 450,
    fractureStrain: 0.24,
    color: '#64748B',
  },
  {
    id: 'al-6061',
    name: 'Aluminum 6061-T6',
    eGpa: 69,
    yieldMpa: 276,
    utsMpa: 310,
    fractureStrain: 0.14,
    color: '#94A3B8',
  },
  {
    id: 'copper-c110',
    name: 'Copper C11000',
    eGpa: 117,
    yieldMpa: 210,
    utsMpa: 260,
    fractureStrain: 0.28,
    color: '#D97706',
  },
  {
    id: 'brass-c360',
    name: 'Brass C36000',
    eGpa: 97,
    yieldMpa: 290,
    utsMpa: 385,
    fractureStrain: 0.20,
    color: '#CA8A04',
  },
  {
    id: 'cast-iron',
    name: 'Gray Cast Iron (Brittle)',
    eGpa: 105,
    yieldMpa: 200,
    utsMpa: 220,
    fractureStrain: 0.012,
    brittle: true,
    color: '#475569',
  },
  {
    id: 'ti-6al4v',
    name: 'Titanium Ti-6Al-4V',
    eGpa: 114,
    yieldMpa: 880,
    utsMpa: 950,
    fractureStrain: 0.12,
    color: '#78716C',
  },
];

function computeStressAtStrain(eps: number, mat: MaterialSpec): number {
  const eMpa = mat.eGpa * 1000;
  const epsYield = mat.yieldMpa / eMpa;
  if (eps <= 0) return 0;
  if (eps <= epsYield) {
    return eps * eMpa;
  }
  if (mat.brittle) {
    const t = Math.min(1, (eps - epsYield) / Math.max(mat.fractureStrain - epsYield, 0.001));
    return mat.yieldMpa + (mat.utsMpa - mat.yieldMpa) * Math.pow(t, 0.6);
  }
  const epsUts = mat.fractureStrain * 0.62;
  if (eps <= epsUts) {
    const t = (eps - epsYield) / Math.max(epsUts - epsYield, 0.001);
    // Smooth Hollomon-inspired hardening
    return mat.yieldMpa + (mat.utsMpa - mat.yieldMpa) * Math.sin((t * Math.PI) / 2);
  }
  // Necking drop until fracture
  const tNeck = (eps - epsUts) / Math.max(mat.fractureStrain - epsUts, 0.001);
  const fractureStress = mat.utsMpa * 0.78;
  return mat.utsMpa - (mat.utsMpa - fractureStress) * Math.pow(Math.min(1, tNeck), 1.4);
}

interface MechanicsLabProps {
  initialPreset?: Partial<MechanicsPresetConfig>;
}

export const MechanicsLab: React.FC<MechanicsLabProps> = ({ initialPreset }) => {
  const [subMode, setSubMode] = useState<'utm' | 'beam'>(initialPreset?.mode ?? 'utm');

  // UTM state
  const [materialId, setMaterialId] = useState<string>(initialPreset?.materialId ?? 'steel-a36');
  const [gaugeLengthMm, setGaugeLengthMm] = useState<number>(50);
  const [diameterMm, setDiameterMm] = useState<number>(12.5);
  const [testProgress, setTestProgress] = useState<number>(0); // 0 to 1
  const [utmRunning, setUtmRunning] = useState<boolean>(false);

  // Beam state
  const [beamType, setBeamType] = useState<'cantilever' | 'simply-supported'>(
    initialPreset?.beamType ?? 'cantilever'
  );
  const [spanM, setSpanM] = useState<number>(initialPreset?.spanM ?? 4.0);
  const [pointLoadKn, setPointLoadKn] = useState<number>(initialPreset?.pointLoadKn ?? 12);
  const [loadPosRatio, setLoadPosRatio] = useState<number>(1.0);
  const [udlKnPerM, setUdlKnPerM] = useState<number>(initialPreset?.udlKnPerM ?? 2.0);
  const [beamWidthMm, setBeamWidthMm] = useState<number>(120);
  const [beamHeightMm, setBeamHeightMm] = useState<number>(220);
  const [beamMaterialId, setBeamMaterialId] = useState<string>('steel-a36');
  const [beamHoverX, setBeamHoverX] = useState<number | null>(null);

  const utmRigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const utmCurveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const beamCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!initialPreset) return;
    if (initialPreset.mode) setSubMode(initialPreset.mode);
    if (initialPreset.materialId) {
      setMaterialId(initialPreset.materialId);
      setBeamMaterialId(initialPreset.materialId);
    }
    if (initialPreset.beamType) setBeamType(initialPreset.beamType);
    if (initialPreset.spanM !== undefined) setSpanM(initialPreset.spanM);
    if (initialPreset.pointLoadKn !== undefined) setPointLoadKn(initialPreset.pointLoadKn);
    if (initialPreset.udlKnPerM !== undefined) setUdlKnPerM(initialPreset.udlKnPerM);
  }, [initialPreset]);

  const material = useMemo(
    () => MATERIALS.find((m) => m.id === materialId) ?? MATERIALS[0],
    [materialId]
  );

  // Auto-advance UTM tensile pull
  useEffect(() => {
    if (!utmRunning || subMode !== 'utm') return;
    let rafId = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      setTestProgress((prev) => {
        const next = prev + dt * 0.14;
        if (next >= 1) {
          setUtmRunning(false);
          return 1;
        }
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [utmRunning, subMode]);

  const utmReadout = useMemo(() => {
    const areaMm2 = Math.PI * Math.pow(diameterMm / 2, 2);
    const currentStrain = testProgress * material.fractureStrain;
    const isFractured = testProgress >= 0.995;
    const currentStressMpa = isFractured ? 0 : computeStressAtStrain(currentStrain, material);
    const forceKn = (currentStressMpa * areaMm2) / 1000;
    const elongationMm = currentStrain * gaugeLengthMm;

    const eMpa = material.eGpa * 1000;
    const epsYield = material.yieldMpa / eMpa;
    const epsUts = material.brittle ? material.fractureStrain : material.fractureStrain * 0.62;

    let stageLabel = '● Elastic Region (Linear Hooke’s Law)';
    let stageTone = 'text-sky-600 dark:text-sky-400';
    if (isFractured) {
      stageLabel = '✖ Specimen Fractured';
      stageTone = 'text-rose-600 dark:text-rose-400';
    } else if (currentStrain > epsUts) {
      stageLabel = '▲ Necking & Instability';
      stageTone = 'text-amber-600 dark:text-amber-400';
    } else if (currentStrain > epsYield) {
      stageLabel = '▲ Plastic Strain Hardening';
      stageTone = 'text-amber-600 dark:text-amber-400';
    } else if (testProgress === 0) {
      stageLabel = '● Zero Load (Pre-Tension)';
      stageTone = 'text-slate-500 dark:text-slate-400';
    }

    return {
      areaMm2,
      currentStrain,
      currentStressMpa,
      forceKn,
      elongationMm,
      isFractured,
      stageLabel,
      stageTone,
    };
  }, [testProgress, material, diameterMm, gaugeLengthMm]);

  // Draw UTM Rig Animation
  useEffect(() => {
    if (subMode !== 'utm') return;
    const canvas = utmRigCanvasRef.current;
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

    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, w, h);

    // Machine Frame Columns
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(28, 22, 16, h - 44);
    ctx.fillRect(w - 44, 22, 16, h - 44);
    ctx.fillRect(20, 14, w - 40, 18); // Top crosshead
    ctx.fillRect(20, h - 32, w - 40, 18); // Base platen

    // Moving crosshead displacement
    const stretchPx = testProgress * 38;
    const topGripY = 74 - stretchPx * 0.55;
    const botGripY = h - 76 + stretchPx * 0.15;

    // Moving hydraulic crosshead bar
    ctx.fillStyle = '#334155';
    ctx.fillRect(44, topGripY - 26, w - 88, 16);

    // Grips
    const cx = w / 2;
    ctx.fillStyle = '#475569';
    ctx.fillRect(cx - 22, topGripY - 10, 44, 24);
    ctx.fillRect(cx - 22, botGripY - 14, 44, 24);

    // Dog-bone specimen
    const specTop = topGripY + 14;
    const specBot = botGripY - 14;
    const specMid = (specTop + specBot) / 2;
    const baseHalfW = Math.max(7, Math.min(14, diameterMm * 0.7));
    const neckRatio =
      !material.brittle && testProgress > 0.62
        ? 1 - 0.42 * ((testProgress - 0.62) / 0.38)
        : 1 - testProgress * 0.08;
    const midHalfW = baseHalfW * neckRatio;

    ctx.fillStyle = material.color;
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 1.2;

    if (!utmReadout.isFractured) {
      ctx.beginPath();
      ctx.moveTo(cx - baseHalfW - 4, specTop);
      ctx.lineTo(cx + baseHalfW + 4, specTop);
      ctx.quadraticCurveTo(cx + midHalfW, specMid, cx + baseHalfW + 4, specBot);
      ctx.lineTo(cx - baseHalfW - 4, specBot);
      ctx.quadraticCurveTo(cx - midHalfW, specMid, cx - baseHalfW - 4, specTop);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      // Fractured two halves with jagged gap
      const gap = 8;
      ctx.beginPath();
      ctx.moveTo(cx - baseHalfW - 4, specTop);
      ctx.lineTo(cx + baseHalfW + 4, specTop);
      ctx.lineTo(cx + midHalfW, specMid - gap);
      ctx.lineTo(cx, specMid - gap - 3);
      ctx.lineTo(cx - midHalfW, specMid - gap);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(cx - midHalfW, specMid + gap);
      ctx.lineTo(cx, specMid + gap - 3);
      ctx.lineTo(cx + midHalfW, specMid + gap);
      ctx.lineTo(cx + baseHalfW + 4, specBot);
      ctx.lineTo(cx - baseHalfW - 4, specBot);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Load vector arrow
    ctx.strokeStyle = '#38BDF8';
    ctx.fillStyle = '#38BDF8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, 34);
    ctx.lineTo(cx, topGripY - 28);
    ctx.stroke();
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(`F = ${utmReadout.forceKn.toFixed(2)} kN`, cx, 48);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.fillText(`ΔL = +${utmReadout.elongationMm.toFixed(2)} mm`, cx, h - 42);
    ctx.restore();
  }, [subMode, testProgress, material, diameterMm, utmReadout]);

  // Draw Stress-Strain Curve Canvas
  useEffect(() => {
    if (subMode !== 'utm') return;
    const canvas = utmCurveCanvasRef.current;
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
    const padL = 56;
    const padR = 24;
    const padT = 26;
    const padB = 40;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    ctx.fillStyle = '#0B1120';
    ctx.fillRect(0, 0, w, h);

    const maxStrain = Math.max(material.fractureStrain * 1.15, 0.02);
    const maxStress = material.utsMpa * 1.15;

    // Grid
    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 1;
    ctx.font = '500 10px "JetBrains Mono", monospace';
    ctx.fillStyle = '#94A3B8';

    for (let i = 0; i <= 5; i++) {
      const x = padL + (i / 5) * plotW;
      ctx.beginPath();
      ctx.moveTo(x, padT);
      ctx.lineTo(x, padT + plotH);
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillText(`${((i / 5) * maxStrain * 100).toFixed(1)}%`, x, h - 16);
    }

    for (let j = 0; j <= 5; j++) {
      const y = padT + plotH - (j / 5) * plotH;
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(padL + plotW, y);
      ctx.stroke();
      ctx.textAlign = 'right';
      ctx.fillText(`${Math.round((j / 5) * maxStress)}`, padL - 8, y + 3);
    }

    // Axis titles
    ctx.textAlign = 'center';
    ctx.fillText('Engineering Strain ε (%)', padL + plotW / 2, h - 3);
    ctx.save();
    ctx.translate(14, padT + plotH / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText('Engineering Stress σ (MPa)', 0, 0);
    ctx.restore();

    // Theoretical ghost curve
    ctx.strokeStyle = '#334155';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const steps = 160;
    for (let i = 0; i <= steps; i++) {
      const eps = (i / steps) * material.fractureStrain;
      const sig = computeStressAtStrain(eps, material);
      const x = padL + (eps / maxStrain) * plotW;
      const y = padT + plotH - (sig / maxStress) * plotH;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Active traced curve up to testProgress
    if (testProgress > 0) {
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      const activeSteps = Math.max(2, Math.round(testProgress * steps));
      for (let i = 0; i <= activeSteps; i++) {
        const eps = (i / steps) * material.fractureStrain;
        const sig = computeStressAtStrain(eps, material);
        const x = padL + (eps / maxStrain) * plotW;
        const y = padT + plotH - (sig / maxStress) * plotH;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Current point marker
      const curX = padL + (utmReadout.currentStrain / maxStrain) * plotW;
      const curY = padT + plotH - (utmReadout.currentStressMpa / maxStress) * plotH;
      ctx.fillStyle = utmReadout.isFractured ? '#F43F5E' : '#F59E0B';
      ctx.beginPath();
      ctx.arc(curX, curY, 5, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = '#E2E8F0';
    ctx.fillText(
      `ASTM E8/E8M · Yield σy = ${material.yieldMpa} MPa · UTS = ${material.utsMpa} MPa`,
      padL + 8,
      padT + 14
    );
    ctx.restore();
  }, [subMode, material, testProgress, utmReadout]);

  // Beam Analysis Data
  const beamAnalysis = useMemo(() => {
    const beamMat = MATERIALS.find((m) => m.id === beamMaterialId) ?? MATERIALS[0];
    const E = beamMat.eGpa * 1e9; // Pa
    const b = beamWidthMm / 1000;
    const h = beamHeightMm / 1000;
    const I = (b * Math.pow(h, 3)) / 12; // m^4
    const EI = E * I;

    const L = spanM;
    const a = beamType === 'cantilever' ? Math.max(0.1 * L, loadPosRatio * L) : Math.max(0.05 * L, Math.min(0.95 * L, loadPosRatio * L));
    const bDist = L - a;
    const P = pointLoadKn * 1000; // N
    const w = udlKnPerM * 1000; // N/m

    const nPts = 200;
    const pts: { x: number; shearKn: number; momentKnm: number; deflectionMm: number }[] = [];

    let maxShearKn = 0;
    let maxMomentKnm = 0;
    let maxDeflectionMm = 0;

    for (let i = 0; i <= nPts; i++) {
      const x = (i / nPts) * L;
      let V = 0;
      let M = 0;
      let y = 0;

      if (beamType === 'cantilever') {
        const vp = x <= a ? P : 0;
        const vw = w * (L - x);
        V = vp + vw;

        const mp = x <= a ? -P * (a - x) : 0;
        const mw = (-w * Math.pow(L - x, 2)) / 2;
        M = mp + mw;

        const yp =
          x <= a
            ? -(P * x * x * (3 * a - x)) / (6 * EI)
            : -(P * a * a * (3 * x - a)) / (6 * EI);
        const yw = -(w * x * x * (6 * L * L - 4 * L * x + x * x)) / (24 * EI);
        y = yp + yw;
      } else {
        const RaP = (P * bDist) / L;
        const RbP = (P * a) / L;
        const vp = x < a ? RaP : -RbP;
        const vw = w * (L / 2 - x);
        V = vp + vw;

        const mp = x <= a ? RaP * x : RbP * (L - x);
        const mw = (w * x * (L - x)) / 2;
        M = mp + mw;

        const yp =
          x <= a
            ? -(P * bDist * x * (L * L - bDist * bDist - x * x)) / (6 * EI * L)
            : -(P * a * (L - x) * (L * L - a * a - Math.pow(L - x, 2))) / (6 * EI * L);
        const yw = -(w * x * (L * L * L - 2 * L * x * x + x * x * x)) / (24 * EI);
        y = yp + yw;
      }

      const shearKn = V / 1000;
      const momentKnm = M / 1000;
      const deflectionMm = y * 1000;

      maxShearKn = Math.max(maxShearKn, Math.abs(shearKn));
      maxMomentKnm = Math.max(maxMomentKnm, Math.abs(momentKnm));
      if (Math.abs(deflectionMm) > Math.abs(maxDeflectionMm)) {
        maxDeflectionMm = deflectionMm;
      }
      pts.push({ x, shearKn, momentKnm, deflectionMm });
    }

    const maxBendingStressMpa = ((maxMomentKnm * 1000) * (h / 2)) / I / 1e6;
    const safetyFactor = beamMat.yieldMpa / Math.max(maxBendingStressMpa, 0.01);

    const raKn =
      beamType === 'cantilever'
        ? pointLoadKn + udlKnPerM * L
        : (pointLoadKn * bDist) / L + (udlKnPerM * L) / 2;
    const rbKn = beamType === 'cantilever' ? 0 : pointLoadKn + udlKnPerM * L - raKn;

    return {
      pts,
      a,
      maxShearKn,
      maxMomentKnm,
      maxDeflectionMm,
      maxBendingStressMpa,
      safetyFactor,
      raKn,
      rbKn,
      beamMat,
    };
  }, [beamMaterialId, beamWidthMm, beamHeightMm, spanM, beamType, loadPosRatio, pointLoadKn, udlKnPerM]);

  // Draw Beam + SFD + BMD Canvas
  useEffect(() => {
    if (subMode !== 'beam') return;
    const canvas = beamCanvasRef.current;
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

    ctx.fillStyle = '#0B1120';
    ctx.fillRect(0, 0, w, h);

    const padL = 56;
    const padR = 28;
    const plotW = w - padL - padR;

    const beamY = 82;
    const sfdY = 200;
    const bmdY = 320;
    const halfBand = 44;

    const mapX = (xM: number) => padL + (xM / spanM) * plotW;

    // 1. Beam & Deflected Shape
    ctx.font = '600 11px "JetBrains Mono", monospace';
    ctx.fillStyle = '#94A3B8';
    ctx.textAlign = 'left';
    ctx.fillText('DEFLECTED BEAM PROFILE (EXAGGERATED)', padL, 22);

    // Supports
    ctx.strokeStyle = '#64748B';
    ctx.fillStyle = '#334155';
    ctx.lineWidth = 2;
    if (beamType === 'cantilever') {
      ctx.fillRect(padL - 12, beamY - 26, 12, 52);
      ctx.strokeRect(padL - 12, beamY - 26, 12, 52);
    } else {
      // Pin at left
      ctx.beginPath();
      ctx.moveTo(padL, beamY + 4);
      ctx.lineTo(padL - 10, beamY + 22);
      ctx.lineTo(padL + 10, beamY + 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Roller at right
      ctx.beginPath();
      ctx.arc(padL + plotW, beamY + 13, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Undeformed reference
    ctx.strokeStyle = '#334155';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(padL, beamY);
    ctx.lineTo(padL + plotW, beamY);
    ctx.stroke();
    ctx.setLineDash([]);

    // UDL Load arrows
    if (udlKnPerM > 0) {
      ctx.strokeStyle = '#0EA5E9';
      ctx.lineWidth = 1.2;
      const nArrows = 12;
      for (let i = 0; i <= nArrows; i++) {
        const ax = padL + (i / nArrows) * plotW;
        ctx.beginPath();
        ctx.moveTo(ax, beamY - 26);
        ctx.lineTo(ax, beamY - 6);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(padL, beamY - 26);
      ctx.lineTo(padL + plotW, beamY - 26);
      ctx.stroke();
    }

    // Point Load arrow
    if (pointLoadKn > 0) {
      const px = mapX(beamAnalysis.a);
      ctx.strokeStyle = '#F59E0B';
      ctx.fillStyle = '#F59E0B';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(px, beamY - 46);
      ctx.lineTo(px, beamY - 6);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(px, beamY - 3);
      ctx.lineTo(px - 5, beamY - 12);
      ctx.lineTo(px + 5, beamY - 12);
      ctx.closePath();
      ctx.fill();
      ctx.textAlign = 'center';
      ctx.fillText(`P=${pointLoadKn}kN`, px, beamY - 50);
    }

    // Deflected Curve
    const maxAbsDef = Math.max(Math.abs(beamAnalysis.maxDeflectionMm), 0.001);
    const defScale = 28 / maxAbsDef;
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    beamAnalysis.pts.forEach((pt, idx) => {
      const x = mapX(pt.x);
      const y = beamY - pt.deflectionMm * defScale; // negative deflection goes down (+y)
      if (idx === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    // 2. Shear Force Diagram (SFD)
    ctx.fillStyle = '#94A3B8';
    ctx.textAlign = 'left';
    ctx.fillText('SHEAR FORCE DIAGRAM V(x) [kN]', padL, sfdY - halfBand - 6);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, sfdY);
    ctx.lineTo(padL + plotW, sfdY);
    ctx.stroke();

    const sScale = halfBand / Math.max(beamAnalysis.maxShearKn, 0.1);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padL, sfdY);
    beamAnalysis.pts.forEach((pt) => {
      ctx.lineTo(mapX(pt.x), sfdY - pt.shearKn * sScale);
    });
    ctx.lineTo(padL + plotW, sfdY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 3. Bending Moment Diagram (BMD)
    ctx.fillStyle = '#94A3B8';
    ctx.textAlign = 'left';
    ctx.fillText('BENDING MOMENT DIAGRAM M(x) [kN·m]', padL, bmdY - halfBand - 6);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padL, bmdY);
    ctx.lineTo(padL + plotW, bmdY);
    ctx.stroke();

    const mScale = halfBand / Math.max(beamAnalysis.maxMomentKnm, 0.1);
    ctx.fillStyle = 'rgba(245, 158, 11, 0.16)';
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padL, bmdY);
    beamAnalysis.pts.forEach((pt) => {
      ctx.lineTo(mapX(pt.x), bmdY - pt.momentKnm * mScale);
    });
    ctx.lineTo(padL + plotW, bmdY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hover crosshair
    if (beamHoverX !== null) {
      const cx = mapX(beamHoverX);
      ctx.strokeStyle = '#E2E8F0';
      ctx.setLineDash([3, 3]);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, 30);
      ctx.lineTo(cx, h - 18);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    ctx.restore();
  }, [subMode, beamType, spanM, pointLoadKn, udlKnPerM, beamAnalysis, beamHoverX]);

  const hoveredBeamPoint = useMemo(() => {
    if (beamHoverX === null) return null;
    const idx = Math.min(
      beamAnalysis.pts.length - 1,
      Math.max(0, Math.round((beamHoverX / spanM) * (beamAnalysis.pts.length - 1)))
    );
    return beamAnalysis.pts[idx];
  }, [beamHoverX, beamAnalysis.pts, spanM]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Mechanical Testing Machine & Beam Simulator
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            ASTM E8/E8M Tensile Testing Rig · Euler-Bernoulli SFD, BMD & Deflection Solver
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg border border-slate-200 dark:border-slate-700 self-start">
          <button
            type="button"
            onClick={() => setSubMode('utm')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subMode === 'utm'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Hammer className="w-3.5 h-3.5" />
            Tensile UTM
          </button>
          <button
            type="button"
            onClick={() => setSubMode('beam')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              subMode === 'beam'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Ruler className="w-3.5 h-3.5" />
            Beam Bending
          </button>
        </div>
      </div>

      {subMode === 'utm' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* UTM Controls */}
          <div className="lg:col-span-4 space-y-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Specimen Material
              </label>
              <select
                value={materialId}
                onChange={(e) => {
                  setMaterialId(e.target.value);
                  setTestProgress(0);
                  setUtmRunning(false);
                }}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {MATERIALS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-4">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <label className="text-slate-600 dark:text-slate-400">Gauge Length L0</label>
                  <span className="font-mono tabular-nums font-medium">{gaugeLengthMm} mm</span>
                </div>
                <input
                  type="range"
                  min={25}
                  max={100}
                  step={5}
                  value={gaugeLengthMm}
                  onChange={(e) => setGaugeLengthMm(Number(e.target.value))}
                  className="w-full lab-slider"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <label className="text-slate-600 dark:text-slate-400">Specimen Diameter d0</label>
                  <span className="font-mono tabular-nums font-medium">{diameterMm.toFixed(1)} mm</span>
                </div>
                <input
                  type="range"
                  min={6}
                  max={20}
                  step={0.5}
                  value={diameterMm}
                  onChange={(e) => setDiameterMm(Number(e.target.value))}
                  className="w-full lab-slider"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <label className="text-slate-600 dark:text-slate-400">Crosshead Travel (Scrub)</label>
                  <span className="font-mono tabular-nums font-medium">{(testProgress * 100).toFixed(0)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={testProgress}
                  onChange={(e) => {
                    setUtmRunning(false);
                    setTestProgress(Number(e.target.value));
                  }}
                  className="w-full lab-slider"
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  if (testProgress >= 0.995) setTestProgress(0);
                  setUtmRunning((r) => !r);
                }}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-sky-600 hover:bg-sky-700 text-white transition-colors"
              >
                {utmRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {utmRunning ? 'Pause Pull' : testProgress >= 0.995 ? 'Reload & Pull' : 'Start Tensile Test'}
              </button>
              <button
                type="button"
                onClick={() => {
                  setUtmRunning(false);
                  setTestProgress(0);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            </div>

            <div className="border-t border-slate-100 dark:border-slate-800 pt-4 text-xs space-y-1.5">
              <div className="font-semibold text-slate-700 dark:text-slate-300">Specimen State</div>
              <div className={`font-mono font-medium ${utmReadout.stageTone}`}>{utmReadout.stageLabel}</div>
            </div>
          </div>

          {/* UTM Stage + Curve */}
          <div className="lg:col-span-8 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
              <div className="md:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-3">
                  Hydraulic Grip & Specimen Rig
                </div>
                <canvas ref={utmRigCanvasRef} className="w-full h-72 rounded-lg block" />
              </div>

              <div className="md:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-3">
                  Live Stress–Strain (σ–ε) Curve
                </div>
                <canvas ref={utmCurveCanvasRef} className="w-full h-72 rounded-lg block" />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">Young’s Modulus E</div>
                <div className="text-xl font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                  {material.eGpa} <span className="text-xs font-normal text-slate-400">GPa</span>
                </div>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">Engineering Stress σ</div>
                <div className="text-xl font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                  {utmReadout.currentStressMpa.toFixed(1)} <span className="text-xs font-normal text-slate-400">MPa</span>
                </div>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">Applied Force F</div>
                <div className="text-xl font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                  {utmReadout.forceKn.toFixed(2)} <span className="text-xs font-normal text-slate-400">kN</span>
                </div>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">Strain ε / ΔL</div>
                <div className="text-xl font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                  {(utmReadout.currentStrain * 100).toFixed(2)}%
                  <span className="text-xs font-normal text-slate-400 ml-1.5">
                    ({utmReadout.elongationMm.toFixed(2)}mm)
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Beam Controls */}
          <div className="lg:col-span-4 space-y-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Support Configuration
              </label>
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
                <button
                  type="button"
                  onClick={() => setBeamType('cantilever')}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                    beamType === 'cantilever'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Cantilever
                </button>
                <button
                  type="button"
                  onClick={() => setBeamType('simply-supported')}
                  className={`py-1.5 text-xs font-medium rounded-md transition-colors ${
                    beamType === 'simply-supported'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Simply Supported
                </button>
              </div>
            </div>

            <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-4">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <label className="text-slate-600 dark:text-slate-400">Beam Span L</label>
                  <span className="font-mono tabular-nums font-medium">{spanM.toFixed(1)} m</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={8}
                  step={0.5}
                  value={spanM}
                  onChange={(e) => setSpanM(Number(e.target.value))}
                  className="w-full lab-slider"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <label className="text-slate-600 dark:text-slate-400">Point Load P</label>
                  <span className="font-mono tabular-nums font-medium">{pointLoadKn} kN</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={40}
                  step={1}
                  value={pointLoadKn}
                  onChange={(e) => setPointLoadKn(Number(e.target.value))}
                  className="w-full lab-slider"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <label className="text-slate-600 dark:text-slate-400">Point Load Position a</label>
                  <span className="font-mono tabular-nums font-medium">
                    {beamAnalysis.a.toFixed(2)} m ({Math.round(loadPosRatio * 100)}%)
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={loadPosRatio}
                  onChange={(e) => setLoadPosRatio(Number(e.target.value))}
                  className="w-full lab-slider"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <label className="text-slate-600 dark:text-slate-400">Distributed Load w (UDL)</label>
                  <span className="font-mono tabular-nums font-medium">{udlKnPerM.toFixed(1)} kN/m</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={15}
                  step={0.5}
                  value={udlKnPerM}
                  onChange={(e) => setUdlKnPerM(Number(e.target.value))}
                  className="w-full lab-slider"
                />
              </div>
            </div>

            <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-3">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Cross-Section & Material
              </label>
              <select
                value={beamMaterialId}
                onChange={(e) => setBeamMaterialId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
              >
                {MATERIALS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} (E={m.eGpa} GPa)
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-slate-500">Width b</span>
                    <span className="font-mono">{beamWidthMm}mm</span>
                  </div>
                  <input
                    type="range"
                    min={50}
                    max={300}
                    step={10}
                    value={beamWidthMm}
                    onChange={(e) => setBeamWidthMm(Number(e.target.value))}
                    className="w-full lab-slider"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-slate-500">Depth h</span>
                    <span className="font-mono">{beamHeightMm}mm</span>
                  </div>
                  <input
                    type="range"
                    min={80}
                    max={400}
                    step={10}
                    value={beamHeightMm}
                    onChange={(e) => setBeamHeightMm(Number(e.target.value))}
                    className="w-full lab-slider"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Beam Diagrams */}
          <div className="lg:col-span-8 space-y-5">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Deflection, Shear Force (SFD) & Bending Moment (BMD)
                </div>
                <div className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {hoveredBeamPoint
                    ? `x=${hoveredBeamPoint.x.toFixed(2)}m · V=${hoveredBeamPoint.shearKn.toFixed(2)}kN · M=${hoveredBeamPoint.momentKnm.toFixed(2)}kN·m · δ=${hoveredBeamPoint.deflectionMm.toFixed(2)}mm`
                    : 'Hover diagram to inspect x-coordinate values'}
                </div>
              </div>
              <canvas
                ref={beamCanvasRef}
                onMouseMove={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const padL = 56;
                  const padR = 28;
                  const plotW = rect.width - padL - padR;
                  const ratio = (e.clientX - rect.left - padL) / plotW;
                  if (ratio >= 0 && ratio <= 1) {
                    setBeamHoverX(ratio * spanM);
                  } else {
                    setBeamHoverX(null);
                  }
                }}
                onMouseLeave={() => setBeamHoverX(null)}
                className="w-full h-[390px] rounded-lg cursor-crosshair block"
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">Max Deflection δmax</div>
                <div className="text-xl font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                  {Math.abs(beamAnalysis.maxDeflectionMm).toFixed(3)}{' '}
                  <span className="text-xs font-normal text-slate-400">mm</span>
                </div>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">Max Moment Mmax</div>
                <div className="text-xl font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                  {beamAnalysis.maxMomentKnm.toFixed(2)}{' '}
                  <span className="text-xs font-normal text-slate-400">kN·m</span>
                </div>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">Bending Stress σmax</div>
                <div className="text-xl font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                  {beamAnalysis.maxBendingStressMpa.toFixed(1)}{' '}
                  <span className="text-xs font-normal text-slate-400">MPa</span>
                </div>
              </div>
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
                <div className="text-xs text-slate-500 dark:text-slate-400">Safety Factor (SF)</div>
                <div
                  className={`text-xl font-mono font-bold tabular-nums mt-1 ${
                    beamAnalysis.safetyFactor < 1.2
                      ? 'text-rose-600 dark:text-rose-400'
                      : beamAnalysis.safetyFactor < 2
                        ? 'text-amber-600 dark:text-amber-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {beamAnalysis.safetyFactor >= 99 ? '>99' : beamAnalysis.safetyFactor.toFixed(2)}×
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
