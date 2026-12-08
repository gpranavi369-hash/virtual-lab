import React, { useMemo, useState } from 'react';
import { Calculator } from 'lucide-react';

type CalcTab = 'resistor' | 'ohms' | 'timer555' | 'torsion' | 'units';

interface BandColor {
  name: string;
  digit: number | null;
  mult: number | null;
  tol: string | null;
  hex: string;
}

const BAND_COLORS: BandColor[] = [
  { name: 'Black', digit: 0, mult: 1, tol: null, hex: '#1E293B' },
  { name: 'Brown', digit: 1, mult: 10, tol: '±1%', hex: '#78350F' },
  { name: 'Red', digit: 2, mult: 100, tol: '±2%', hex: '#DC2626' },
  { name: 'Orange', digit: 3, mult: 1000, tol: null, hex: '#EA580C' },
  { name: 'Yellow', digit: 4, mult: 10000, tol: null, hex: '#EAB308' },
  { name: 'Green', digit: 5, mult: 100000, tol: '±0.5%', hex: '#16A34A' },
  { name: 'Blue', digit: 6, mult: 1000000, tol: '±0.25%', hex: '#2563EB' },
  { name: 'Violet', digit: 7, mult: 10000000, tol: '±0.1%', hex: '#7C3AED' },
  { name: 'Grey', digit: 8, mult: null, tol: '±0.05%', hex: '#64748B' },
  { name: 'White', digit: 9, mult: null, tol: null, hex: '#F8FAFC' },
  { name: 'Gold', digit: null, mult: 0.1, tol: '±5%', hex: '#D97706' },
  { name: 'Silver', digit: null, mult: 0.01, tol: '±10%', hex: '#94A3B8' },
];

function formatOhms(val: number): string {
  if (val >= 1e6) return `${(val / 1e6).toFixed(2)} MΩ`;
  if (val >= 1e3) return `${(val / 1e3).toFixed(2)} kΩ`;
  return `${val.toFixed(2)} Ω`;
}

export const CalculatorsLab: React.FC = () => {
  const [activeTab, setActiveTab] = useState<CalcTab>('resistor');

  // 1. Resistor bands
  const [band1, setBand1] = useState<number>(1); // Brown
  const [band2, setBand2] = useState<number>(0); // Black
  const [bandMult, setBandMult] = useState<number>(2); // Red (100)
  const [bandTol, setBandTol] = useState<number>(10); // Gold (±5%)

  const resistorValue = useMemo(() => {
    const d1 = BAND_COLORS[band1]?.digit ?? 1;
    const d2 = BAND_COLORS[band2]?.digit ?? 0;
    const mult = BAND_COLORS[bandMult]?.mult ?? 1;
    const tol = BAND_COLORS[bandTol]?.tol ?? '±5%';
    return { ohms: (d1 * 10 + d2) * mult, tol };
  }, [band1, band2, bandMult, bandTol]);

  // 2. Ohm's Law & Network
  const [voltageV, setVoltageV] = useState<number>(12);
  const [resistanceNetwork, setResistanceNetwork] = useState<string>('1000, 2200, 4700');

  const networkStats = useMemo(() => {
    const vals = resistanceNetwork
      .split(',')
      .map((s) => parseFloat(s.trim()))
      .filter((n) => !Number.isNaN(n) && n > 0);
    if (vals.length === 0) return { rSeries: 0, rParallel: 0, iSeriesMa: 0, iParallelMa: 0, pSeriesW: 0, pParallelW: 0 };
    const rSeries = vals.reduce((a, b) => a + b, 0);
    const invSum = vals.reduce((a, b) => a + 1 / b, 0);
    const rParallel = 1 / invSum;
    return {
      rSeries,
      rParallel,
      iSeriesMa: (voltageV / rSeries) * 1000,
      iParallelMa: (voltageV / rParallel) * 1000,
      pSeriesW: (voltageV * voltageV) / rSeries,
      pParallelW: (voltageV * voltageV) / rParallel,
    };
  }, [voltageV, resistanceNetwork]);

  // 3. 555 Timer Astable
  const [r1Ohm, setR1Ohm] = useState<number>(1000);
  const [r2Ohm, setR2Ohm] = useState<number>(10000);
  const [cap555Uf, setCap555Uf] = useState<number>(10);

  const timer555Stats = useMemo(() => {
    const c = cap555Uf * 1e-6;
    const tHigh = 0.693 * (r1Ohm + r2Ohm) * c;
    const tLow = 0.693 * r2Ohm * c;
    const period = tHigh + tLow;
    const freqHz = period > 0 ? 1 / period : 0;
    const dutyPct = period > 0 ? (tHigh / period) * 100 : 0;
    return { tHighMs: tHigh * 1000, tLowMs: tLow * 1000, periodMs: period * 1000, freqHz, dutyPct };
  }, [r1Ohm, r2Ohm, cap555Uf]);

  // 4. Shaft Torsion
  const [torqueNm, setTorqueNm] = useState<number>(450);
  const [shaftDiaMm, setShaftDiaMm] = useState<number>(35);
  const [shaftLenM, setShaftLenM] = useState<number>(1.2);
  const [shearModGpa, setShearModGpa] = useState<number>(79);

  const torsionStats = useMemo(() => {
    const r = (shaftDiaMm / 1000) / 2;
    const J = (Math.PI * Math.pow(shaftDiaMm / 1000, 4)) / 32;
    const tauMaxMpa = ((torqueNm * r) / J) / 1e6;
    const G = shearModGpa * 1e9;
    const twistRad = (torqueNm * shaftLenM) / (J * G);
    const twistDeg = (twistRad * 180) / Math.PI;
    return { jMm4: J * 1e12, tauMaxMpa, twistDeg };
  }, [torqueNm, shaftDiaMm, shaftLenM, shearModGpa]);

  // 5. Unit Converter
  const [unitCategory, setUnitCategory] = useState<'pressure' | 'torque' | 'power' | 'force'>('pressure');
  const [unitInput, setUnitInput] = useState<number>(250);

  const convertedUnits = useMemo(() => {
    switch (unitCategory) {
      case 'pressure':
        return [
          { label: 'Megapascal (MPa)', value: unitInput },
          { label: 'Bar', value: unitInput * 10 },
          { label: 'psi (lbf/in²)', value: unitInput * 145.0377 },
          { label: 'Atmosphere (atm)', value: unitInput * 9.8692 },
        ];
      case 'torque':
        return [
          { label: 'Newton-meter (N·m)', value: unitInput },
          { label: 'Pound-foot (lb·ft)', value: unitInput * 0.73756 },
          { label: 'Kilogram-force·cm', value: unitInput * 10.1972 },
          { label: 'Inch-pound (in·lbf)', value: unitInput * 8.8507 },
        ];
      case 'power':
        return [
          { label: 'Kilowatt (kW)', value: unitInput },
          { label: 'Horsepower (HP mech)', value: unitInput * 1.34102 },
          { label: 'BTU / hour', value: unitInput * 3412.14 },
          { label: 'Watts (W)', value: unitInput * 1000 },
        ];
      case 'force':
        return [
          { label: 'Kilonewton (kN)', value: unitInput },
          { label: 'Newton (N)', value: unitInput * 1000 },
          { label: 'Pound-force (lbf)', value: unitInput * 224.809 },
          { label: 'Kilogram-force (kgf)', value: unitInput * 101.972 },
        ];
    }
  }, [unitCategory, unitInput]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Engineering Calculators Suite
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Resistor Color Decoder · Network Solver · 555 Timer Designer · Shaft Torsion · Unit Converter
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg border border-slate-200 dark:border-slate-700">
          {(
            [
              ['resistor', 'Resistor Code'],
              ['ohms', 'Ohm & Network'],
              ['timer555', '555 Timer'],
              ['torsion', 'Shaft Torsion'],
              ['units', 'Units'],
            ] as [CalcTab, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === id
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {activeTab === 'resistor' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <Calculator className="w-4 h-4 text-sky-600" />
              4-Band Color Ring Selector
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Band 1 (1st Digit)</label>
                <select
                  value={band1}
                  onChange={(e) => setBand1(Number(e.target.value))}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {BAND_COLORS.map((c, idx) =>
                    c.digit !== null && c.digit > 0 ? (
                      <option key={c.name} value={idx}>
                        {c.name} ({c.digit})
                      </option>
                    ) : null
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Band 2 (2nd Digit)</label>
                <select
                  value={band2}
                  onChange={(e) => setBand2(Number(e.target.value))}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {BAND_COLORS.map((c, idx) =>
                    c.digit !== null ? (
                      <option key={c.name} value={idx}>
                        {c.name} ({c.digit})
                      </option>
                    ) : null
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Multiplier</label>
                <select
                  value={bandMult}
                  onChange={(e) => setBandMult(Number(e.target.value))}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {BAND_COLORS.map((c, idx) =>
                    c.mult !== null ? (
                      <option key={c.name} value={idx}>
                        {c.name} (×{c.mult})
                      </option>
                    ) : null
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Tolerance</label>
                <select
                  value={bandTol}
                  onChange={(e) => setBandTol(Number(e.target.value))}
                  className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {BAND_COLORS.map((c, idx) =>
                    c.tol !== null ? (
                      <option key={c.name} value={idx}>
                        {c.name} ({c.tol})
                      </option>
                    ) : null
                  )}
                </select>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between space-y-6">
            <svg viewBox="0 0 460 120" className="w-full h-32">
              <line x1="20" y1="60" x2="110" y2="60" stroke="#94A3B8" strokeWidth="6" />
              <line x1="350" y1="60" x2="440" y2="60" stroke="#94A3B8" strokeWidth="6" />
              <rect x="110" y="30" width="240" height="60" rx="18" fill="#E7D3B0" stroke="#B49A74" strokeWidth="2" />
              <rect x="148" y="30" width="18" height="60" fill={BAND_COLORS[band1]?.hex} />
              <rect x="188" y="30" width="18" height="60" fill={BAND_COLORS[band2]?.hex} />
              <rect x="228" y="30" width="18" height="60" fill={BAND_COLORS[bandMult]?.hex} />
              <rect x="294" y="30" width="18" height="60" fill={BAND_COLORS[bandTol]?.hex} />
            </svg>

            <div className="grid grid-cols-2 gap-4 border-t border-slate-100 dark:border-slate-800 pt-4">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Nominal Resistance</div>
                <div className="text-3xl font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                  {formatOhms(resistorValue.ohms)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Tolerance Band</div>
                <div className="text-3xl font-mono font-bold tabular-nums text-sky-600 dark:text-sky-400 mt-1">
                  {resistorValue.tol}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'ohms' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Supply Voltage (V)
              </label>
              <input
                type="number"
                min={0.1}
                step={0.5}
                value={voltageV}
                onChange={(e) => setVoltageV(Math.max(0.1, Number(e.target.value)))}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Resistor Values (Ω, comma-separated)
              </label>
              <input
                type="text"
                value={resistanceNetwork}
                onChange={(e) => setResistanceNetwork(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
              <p className="text-xs text-slate-500 mt-1.5">
                Computes exact equivalent resistance, current, and power for both series and parallel branches.
              </p>
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="text-xs font-semibold text-sky-600 dark:text-sky-400">Series Network (Req = ΣRi)</div>
              <div className="text-2xl font-mono font-bold tabular-nums">{formatOhms(networkStats.rSeries)}</div>
              <div className="text-xs font-mono text-slate-600 dark:text-slate-400 space-y-1">
                <div>Current I = {networkStats.iSeriesMa.toFixed(2)} mA</div>
                <div>Power P = {networkStats.pSeriesW.toFixed(4)} W</div>
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <div className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                Parallel Network (1/Req = Σ 1/Ri)
              </div>
              <div className="text-2xl font-mono font-bold tabular-nums">{formatOhms(networkStats.rParallel)}</div>
              <div className="text-xs font-mono text-slate-600 dark:text-slate-400 space-y-1">
                <div>Current I = {networkStats.iParallelMa.toFixed(2)} mA</div>
                <div>Power P = {networkStats.pParallelW.toFixed(4)} W</div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'timer555' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-600 dark:text-slate-400">Resistor R1</span>
                <span className="font-mono font-medium">{formatOhms(r1Ohm)}</span>
              </div>
              <input
                type="range"
                min={100}
                max={50000}
                step={100}
                value={r1Ohm}
                onChange={(e) => setR1Ohm(Number(e.target.value))}
                className="w-full lab-slider"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-600 dark:text-slate-400">Resistor R2</span>
                <span className="font-mono font-medium">{formatOhms(r2Ohm)}</span>
              </div>
              <input
                type="range"
                min={100}
                max={100000}
                step={100}
                value={r2Ohm}
                onChange={(e) => setR2Ohm(Number(e.target.value))}
                className="w-full lab-slider"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-600 dark:text-slate-400">Timing Capacitor C</span>
                <span className="font-mono font-medium">{cap555Uf.toFixed(1)} µF</span>
              </div>
              <input
                type="range"
                min={0.1}
                max={100}
                step={0.1}
                value={cap555Uf}
                onChange={(e) => setCap555Uf(Number(e.target.value))}
                className="w-full lab-slider"
              />
            </div>
          </div>

          <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <div className="text-xs text-slate-500">Frequency f</div>
                <div className="text-xl font-mono font-bold tabular-nums mt-1">
                  {timer555Stats.freqHz.toFixed(2)} Hz
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Duty Cycle</div>
                <div className="text-xl font-mono font-bold tabular-nums text-sky-600 mt-1">
                  {timer555Stats.dutyPct.toFixed(1)}%
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Time High (TH)</div>
                <div className="text-xl font-mono font-bold tabular-nums mt-1">
                  {timer555Stats.tHighMs.toFixed(1)} ms
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Time Low (TL)</div>
                <div className="text-xl font-mono font-bold tabular-nums mt-1">
                  {timer555Stats.tLowMs.toFixed(1)} ms
                </div>
              </div>
            </div>

            {/* Duty cycle SVG preview */}
            <svg viewBox="0 0 420 90" className="w-full h-24 rounded-lg bg-slate-950 p-2">
              {(() => {
                const dutyFrac = timer555Stats.dutyPct / 100;
                const cycleW = 120;
                const highW = cycleW * dutyFrac;
                const pts = [0, 1, 2].map((k) => {
                  const x0 = 20 + k * cycleW;
                  return `M ${x0} 65 L ${x0} 25 L ${x0 + highW} 25 L ${x0 + highW} 65 L ${x0 + cycleW} 65`;
                });
                return <path d={pts.join(' ')} fill="none" stroke="#38BDF8" strokeWidth="2.5" />;
              })()}
            </svg>
          </div>
        </div>
      )}

      {activeTab === 'torsion' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span>Applied Torque T</span>
                <span className="font-mono font-medium">{torqueNm} N·m</span>
              </div>
              <input
                type="range"
                min={50}
                max={2500}
                step={25}
                value={torqueNm}
                onChange={(e) => setTorqueNm(Number(e.target.value))}
                className="w-full lab-slider"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span>Solid Shaft Diameter d</span>
                <span className="font-mono font-medium">{shaftDiaMm} mm</span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                step={1}
                value={shaftDiaMm}
                onChange={(e) => setShaftDiaMm(Number(e.target.value))}
                className="w-full lab-slider"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span>Shaft Length L</span>
                <span className="font-mono font-medium">{shaftLenM.toFixed(1)} m</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={4}
                step={0.1}
                value={shaftLenM}
                onChange={(e) => setShaftLenM(Number(e.target.value))}
                className="w-full lab-slider"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span>Shear Modulus G (Steel=79, Al=26)</span>
                <span className="font-mono font-medium">{shearModGpa} GPa</span>
              </div>
              <input
                type="range"
                min={20}
                max={100}
                step={1}
                value={shearModGpa}
                onChange={(e) => setShearModGpa(Number(e.target.value))}
                className="w-full lab-slider"
              />
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-4 items-start">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="text-xs text-slate-500">Polar Moment J</div>
              <div className="text-xl font-mono font-bold tabular-nums mt-1">
                {(torsionStats.jMm4 / 1000).toFixed(2)} <span className="text-xs font-normal">×10³ mm⁴</span>
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="text-xs text-slate-500">Max Shear Stress τmax</div>
              <div className="text-xl font-mono font-bold tabular-nums text-amber-600 mt-1">
                {torsionStats.tauMaxMpa.toFixed(2)} <span className="text-xs font-normal">MPa</span>
              </div>
            </div>
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="text-xs text-slate-500">Angle of Twist θ</div>
              <div className="text-xl font-mono font-bold tabular-nums text-sky-600 mt-1">
                {torsionStats.twistDeg.toFixed(3)}°
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'units' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Engineering Quantity
            </label>
            <select
              value={unitCategory}
              onChange={(e) => setUnitCategory(e.target.value as typeof unitCategory)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
            >
              <option value="pressure">Stress / Pressure (from MPa)</option>
              <option value="torque">Torque (from N·m)</option>
              <option value="power">Power (from kW)</option>
              <option value="force">Force (from kN)</option>
            </select>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Base Input Value</label>
              <input
                type="number"
                value={unitInput}
                onChange={(e) => setUnitInput(Number(e.target.value) || 0)}
                className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </div>
          </div>

          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {convertedUnits.map((u) => (
              <div
                key={u.label}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5"
              >
                <div className="text-xs text-slate-500 dark:text-slate-400">{u.label}</div>
                <div className="text-2xl font-mono font-bold tabular-nums text-slate-900 dark:text-slate-100 mt-1">
                  {u.value.toLocaleString(undefined, { maximumFractionDigits: 4 })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
