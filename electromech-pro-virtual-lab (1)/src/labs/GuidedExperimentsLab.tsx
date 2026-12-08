import React, { useEffect, useState } from 'react';
import { BookOpen, CheckCircle2, ArrowRight } from 'lucide-react';
import type { LabLaunchRequest } from '../types/lab';

interface GuidedExperiment {
  id: string;
  title: string;
  discipline: string;
  objective: string;
  formula: string;
  expectedResult: string;
  steps: string[];
  launch: LabLaunchRequest;
  quiz: {
    question: string;
    options: string[];
    correctIdx: number;
    explanation: string;
  };
}

const EXPERIMENTS: GuidedExperiment[] = [
  {
    id: 'exp-rc-cutoff',
    title: '01. RC Low-Pass Filter Cut-Off Verification',
    discipline: 'Electronics Lab',
    objective:
      'Verify the −3 dB cut-off frequency fc = 1 / (2πRC) and observe −45° phase lag on the dual-channel oscilloscope.',
    formula: 'fc = 1 / (2π × 1000 Ω × 0.33 µF) = 482.3 Hz',
    expectedResult: 'At f ≈ 482 Hz, Vout/Vin = 0.707 (−3.01 dB) and phase shift = −45.0°.',
    steps: [
      'Launch the RC Low-Pass preset (R = 1 kΩ, C = 0.33 µF).',
      'Set the function generator frequency to 480 Hz (near fc).',
      'Switch to Bode Plot to verify the −3 dB marker intersects the curve.',
      'Return to Oscilloscope and confirm CH2 lags CH1 by 1/8th of a period (45°).',
    ],
    launch: {
      lab: 'electronics',
      electronics: {
        topology: 'rc-lowpass',
        waveform: 'sine',
        frequencyHz: 480,
        amplitudeV: 5,
        resistanceOhm: 1000,
        capacitanceUf: 0.33,
      },
    },
    quiz: {
      question: 'At the cut-off frequency fc of a first-order RC low-pass filter, what is the output-to-input voltage gain?',
      options: ['0.500 (−6.02 dB)', '0.707 (−3.01 dB)', '0.866 (−1.25 dB)', '1.000 (0.00 dB)'],
      correctIdx: 1,
      explanation: 'At ω = 1/RC, |H(jω)| = 1 / √(1 + 1²) = 1/√2 ≈ 0.7071, which equals −3.01 dB.',
    },
  },
  {
    id: 'exp-astm-steel',
    title: '02. ASTM A36 Steel Yield, Necking & Fracture',
    discipline: 'Mechanics UTM Lab',
    objective:
      'Observe linear Hooke’s law behavior, 250 MPa yield point, strain hardening to 450 MPa UTS, and ductile necking.',
    formula: 'E = σ / ε = 200 GPa · σ = F / A0',
    expectedResult: 'Elastic limit at ε = 0.125%, UTS = 450 MPa, fracture near ε = 24%.',
    steps: [
      'Open ASTM A36 Structural Steel in the Tensile UTM simulator.',
      'Press Start Tensile Test and watch the stress–strain curve trace linearly up to 250 MPa.',
      'Observe the cross-sectional necking in the virtual rig past 450 MPa UTS.',
      'Compare brittle Cast Iron behavior by switching materials and re-running.',
    ],
    launch: {
      lab: 'mechanics',
      mechanics: {
        mode: 'utm',
        materialId: 'steel-a36',
      },
    },
    quiz: {
      question: 'Which stress point marks the onset of localized cross-sectional necking in a ductile steel tensile test?',
      options: [
        'Proportional Limit',
        '0.2% Offset Yield Strength (σy)',
        'Ultimate Tensile Strength (σUTS)',
        'Fracture Point',
      ],
      correctIdx: 2,
      explanation: 'Uniform elongation continues up to σUTS; beyond UTS, deformation localizes into a neck.',
    },
  },
  {
    id: 'exp-cantilever-beam',
    title: '03. Cantilever Beam Bending & Deflection Check',
    discipline: 'Mechanics Beam Lab',
    objective:
      'Validate Euler-Bernoulli cantilever deflection δmax = PL³/(3EI) and inspect fixed-end maximum bending moment.',
    formula: 'Mmax = P·L + w·L²/2 · δmax,P = PL³ / (3EI)',
    expectedResult: 'Maximum shear & moment occur at the fixed wall (x = 0); deflection peaks at the free tip (x = L).',
    steps: [
      'Open the Cantilever preset (L = 4.0 m, P = 12 kN at tip, UDL = 0 kN/m).',
      'Hover at x = 0.0 m on the diagram to read peak moment Mmax = −48.0 kN·m.',
      'Check the Safety Factor readout against ASTM A36 yield strength.',
    ],
    launch: {
      lab: 'mechanics',
      mechanics: {
        mode: 'beam',
        beamType: 'cantilever',
        spanM: 4.0,
        pointLoadKn: 12,
        udlKnPerM: 0,
      },
    },
    quiz: {
      question: 'If the span L of a cantilever beam with a tip point load is doubled, by what factor does the tip deflection increase?',
      options: ['2×', '4×', '8×', '16×'],
      correctIdx: 2,
      explanation: 'Since δmax = PL³ / (3EI), deflection scales with L³; doubling L increases δmax by 2³ = 8×.',
    },
  },
  {
    id: 'exp-arduino-servo',
    title: '04. Analog ADC to Servo PWM Mapping',
    discipline: 'Arduino Workbench',
    objective:
      'Map 10-bit analog readings (0–1023) from pin A0 to a 0–180° SG90 servo actuator on PWM pin D6.',
    formula: 'angle = round((ADC / 1023) × 180°)',
    expectedResult: 'At 2.50 V (ADC ≈ 512), servo rotates to 90° and Serial Plotter stabilizes at 90.',
    steps: [
      'Launch the Potentiometer → Servo Control sketch in the Arduino Workbench.',
      'Sweep the A0 Potentiometer slider from 0 to 1023.',
      'Observe the SG90 servo horn, 16×2 LCD readout, and Serial Plotter trace.',
    ],
    launch: {
      lab: 'arduino',
      arduino: {
        presetId: 'servo-pot',
      },
    },
    quiz: {
      question: 'What is the maximum integer value returned by analogRead(A0) on an Arduino Uno’s 10-bit ADC?',
      options: ['255', '512', '1023', '4095'],
      correctIdx: 2,
      explanation: 'A 10-bit ADC resolves 2¹⁰ = 1024 discrete levels spanning 0 to 1023.',
    },
  },
];

interface GuidedExperimentsLabProps {
  onLaunchLab: (req: LabLaunchRequest) => void;
}

const STORAGE_KEY = 'electromech_guided_progress_v1';

export const GuidedExperimentsLab: React.FC<GuidedExperimentsLabProps> = ({ onLaunchLab }) => {
  const [completedSteps, setCompletedSteps] = useState<Record<string, boolean>>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(completedSteps));
    } catch {
      // ignore storage quota errors
    }
  }, [completedSteps]);

  const toggleStep = (key: string) => {
    setCompletedSteps((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="space-y-6">
      <div className="pb-4 border-b border-slate-200 dark:border-slate-800">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Guided Experiments & Self-Check Quizzes
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Textbook-validated procedures · Step-by-step checklists · Instant simulator launch
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {EXPERIMENTS.map((exp) => {
          const selectedOption = quizAnswers[exp.id];
          const isCorrect = selectedOption === exp.quiz.correctIdx;

          return (
            <div
              key={exp.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between space-y-5"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-xs font-medium text-sky-600 dark:text-sky-400">
                      {exp.discipline}
                    </div>
                    <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                      {exp.title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => onLaunchLab(exp.launch)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-sky-600 hover:bg-sky-700 text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    Open in Lab
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  {exp.objective}
                </p>

                <div className="rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 p-3 space-y-1">
                  <div className="text-xs font-mono font-semibold text-slate-800 dark:text-slate-200">
                    {exp.formula}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-400">
                    Expected: {exp.expectedResult}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-sky-600" />
                    Lab Procedure Checklist
                  </div>
                  {exp.steps.map((step, idx) => {
                    const key = `${exp.id}:${idx}`;
                    const checked = Boolean(completedSteps[key]);
                    return (
                      <label
                        key={key}
                        className="flex items-start gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleStep(key)}
                          className="mt-0.5 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                        />
                        <span className={checked ? 'line-through text-slate-400' : ''}>{step}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Self-check quiz */}
              <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-3">
                <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  Self-Check: {exp.quiz.question}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {exp.quiz.options.map((opt, idx) => {
                    const isPicked = selectedOption === idx;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setQuizAnswers((prev) => ({ ...prev, [exp.id]: idx }))}
                        className={`text-left px-3 py-2 text-xs rounded-lg border transition-colors ${
                          isPicked
                            ? idx === exp.quiz.correctIdx
                              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-800 dark:text-emerald-200 font-medium'
                              : 'bg-rose-50 dark:bg-rose-950/50 border-rose-500 text-rose-800 dark:text-rose-200 font-medium'
                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
                {selectedOption !== undefined && (
                  <div
                    className={`flex items-start gap-2 text-xs p-2.5 rounded-lg ${
                      isCorrect
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200'
                        : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200'
                    }`}
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>
                      {isCorrect ? 'Correct. ' : 'Review: '}
                      {exp.quiz.explanation}
                    </span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
