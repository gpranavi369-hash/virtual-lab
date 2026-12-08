import React, { useEffect, useRef, useState } from 'react';
import { Cpu, Play, Square, RotateCcw, Usb, Send, Trash2 } from 'lucide-react';
import type { ArduinoPresetConfig } from '../types/lab';

interface ArduinoSketchPreset {
  id: string;
  title: string;
  summary: string;
  code: string;
}

const SKETCH_PRESETS: ArduinoSketchPreset[] = [
  {
    id: 'servo-pot',
    title: 'Potentiometer → Servo Control',
    summary: 'Reads analog A0 (0–1023), maps to 0–180° on Servo D6, and updates LCD + Serial.',
    code: `#include <Servo.h>
Servo actuator;

void setup() {
  Serial.begin(9600);
  actuator.attach(6);
  pinMode(13, OUTPUT);
}

void loop() {
  int raw = analogRead(A0);
  int angle = map(raw, 0, 1023, 0, 180);
  actuator.write(angle);
  analogWrite(9, map(raw, 0, 1023, 0, 255));
  digitalWrite(13, angle > 90 ? HIGH : LOW);
  Serial.print("ADC="); Serial.print(raw);
  Serial.print(" | Angle="); Serial.println(angle);
  delay(100);
}`,
  },
  {
    id: 'ultrasonic-alarm',
    title: 'HC-SR04 Ultrasonic Proximity',
    summary: 'Measures target distance (cm) on D7/D8; triggers Red LED D12 when distance < 35 cm.',
    code: `const int TRIG = 7, ECHO = 8, ALARM_LED = 12;

void setup() {
  Serial.begin(9600);
  pinMode(TRIG, OUTPUT);
  pinMode(ECHO, INPUT);
  pinMode(ALARM_LED, OUTPUT);
}

void loop() {
  long duration = pulseIn(ECHO, HIGH);
  float distCm = duration * 0.034 / 2.0;
  digitalWrite(ALARM_LED, distCm < 35.0 ? HIGH : LOW);
  digitalWrite(10, distCm >= 35.0 ? HIGH : LOW);
  Serial.print("Distance_cm=");
  Serial.println(distCm, 1);
  delay(120);
}`,
  },
  {
    id: 'pwm-blink',
    title: 'PWM Breathing & Blink',
    summary: 'Drives D13 heartbeat LED at intervalMs and smooth sine PWM duty cycle on D9.',
    code: `int ledPin = 9;
int boardLed = 13;

void setup() {
  Serial.begin(9600);
  pinMode(ledPin, OUTPUT);
  pinMode(boardLed, OUTPUT);
}

void loop() {
  int pwm = (int)(127.5 * (1.0 + sin(millis() * 0.004)));
  analogWrite(ledPin, pwm);
  digitalWrite(boardLed, (millis() / 500) % 2);
  Serial.print("PWM_D9=");
  Serial.println(pwm);
  delay(60);
}`,
  },
  {
    id: 'traffic-fsm',
    title: 'Traffic Light State Machine',
    summary: 'Cycles Green (D10), Amber (D11), Red (D12); press Pushbutton D2 for pedestrian cross.',
    code: `void setup() {
  Serial.begin(9600);
  pinMode(2, INPUT_PULLUP);
  pinMode(10, OUTPUT); // Green
  pinMode(11, OUTPUT); // Amber
  pinMode(12, OUTPUT); // Red
}

void loop() {
  if (digitalRead(2) == LOW) {
    // Pedestrian request -> Red Hold
    setLights(LOW, LOW, HIGH);
  } else {
    // Normal timed cycle
    cycleTrafficLights();
  }
}`,
  },
];

interface SerialPortLike {
  open: (options: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
}

interface NavigatorWithSerial extends Navigator {
  serial?: {
    requestPort: () => Promise<SerialPortLike>;
  };
}

interface ArduinoLabProps {
  initialPreset?: Partial<ArduinoPresetConfig>;
}

export const ArduinoLab: React.FC<ArduinoLabProps> = ({ initialPreset }) => {
  const [presetId, setPresetId] = useState<string>(initialPreset?.presetId ?? 'servo-pot');
  const [sketchCode, setSketchCode] = useState<string>(
    () => (SKETCH_PRESETS.find((p) => p.id === (initialPreset?.presetId ?? 'servo-pot')) ?? SKETCH_PRESETS[0]).code
  );
  const [isRunning, setIsRunning] = useState<boolean>(true);
  const [tickCount, setTickCount] = useState<number>(0);

  // Virtual inputs
  const [potAdc, setPotAdc] = useState<number>(512);
  const [distanceCm, setDistanceCm] = useState<number>(65);
  const [buttonPressed, setButtonPressed] = useState<boolean>(false);
  const [blinkPeriodMs, setBlinkPeriodMs] = useState<number>(500);

  // Virtual pin outputs
  const [pinStates, setPinStates] = useState<Record<number, number>>({
    6: 90, // servo angle 0-180
    9: 128, // PWM 0-255
    10: 0, // Green
    11: 0, // Amber
    12: 0, // Red
    13: 0, // Onboard L
  });
  const [lcdLine1, setLcdLine1] = useState<string>('ELECTROMECH UNO');
  const [lcdLine2, setLcdLine2] = useState<string>('SERVO:  90 DEG');

  // Serial monitor & plotter
  const [serialLog, setSerialLog] = useState<string[]>([
    '[Virtual Uno] Ready · 9600 baud',
  ]);
  const [plotterValues, setPlotterValues] = useState<number[]>([]);
  const [serialInput, setSerialInput] = useState<string>('');

  // Web Serial hardware link
  const [serialSupported] = useState<boolean>(() => typeof navigator !== 'undefined' && 'serial' in navigator);
  const [baudRate, setBaudRate] = useState<number>(9600);
  const [hwConnected, setHwConnected] = useState<boolean>(false);
  const [hwStatus, setHwStatus] = useState<string>('Virtual Mode (No Physical Board)');
  const portRef = useRef<SerialPortLike | null>(null);
  const readerRef = useRef<ReadableStreamDefaultReader<Uint8Array> | null>(null);

  const plotterCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!initialPreset?.presetId) return;
    const found = SKETCH_PRESETS.find((p) => p.id === initialPreset.presetId);
    if (found) {
      setPresetId(found.id);
      setSketchCode(found.code);
    }
  }, [initialPreset]);

  const handleSelectPreset = (id: string) => {
    setPresetId(id);
    const found = SKETCH_PRESETS.find((p) => p.id === id);
    if (found) {
      setSketchCode(found.code);
      setSerialLog((prev) => [...prev.slice(-30), `[Sketch Loaded] ${found.title}`]);
    }
  };

  // Virtual MCU simulation loop
  useEffect(() => {
    if (!isRunning || hwConnected) return;

    const timer = window.setInterval(() => {
      setTickCount((c) => c + 1);
    }, 120);

    return () => window.clearInterval(timer);
  }, [isRunning, hwConnected]);

  useEffect(() => {
    if (!isRunning || hwConnected) return;

    const nowMs = tickCount * 120;
    let nextLog = '';
    let plotVal = 0;

    if (presetId === 'servo-pot') {
      const angle = Math.round((potAdc / 1023) * 180);
      const pwm = Math.round((potAdc / 1023) * 255);
      const led13 = angle > 90 ? 255 : 0;
      setPinStates({ 6: angle, 9: pwm, 10: 0, 11: 0, 12: 0, 13: led13 });
      setLcdLine1(`ADC A0: ${String(potAdc).padStart(4, ' ')}`);
      setLcdLine2(`SERVO:  ${String(angle).padStart(3, ' ')} DEG`);
      plotVal = angle;
      if (tickCount % 3 === 0) {
        nextLog = `ADC=${potAdc} | Angle=${angle} deg | PWM_D9=${pwm}`;
      }
    } else if (presetId === 'ultrasonic-alarm') {
      const alarm = distanceCm < 35;
      setPinStates({
        6: alarm ? 0 : 90,
        9: alarm ? 255 : 40,
        10: alarm ? 0 : 255,
        11: 0,
        12: alarm ? 255 : 0,
        13: alarm ? 255 : 0,
      });
      setLcdLine1(`DIST: ${distanceCm.toFixed(1).padStart(5, ' ')} cm`);
      setLcdLine2(alarm ? 'ALERT: OBSTACLE!' : 'STATUS: CLEAR   ');
      plotVal = distanceCm;
      if (tickCount % 3 === 0) {
        nextLog = `Distance_cm=${distanceCm.toFixed(1)} | Alarm=${alarm ? 'HIGH' : 'LOW'}`;
      }
    } else if (presetId === 'pwm-blink') {
      const pwm = Math.round(127.5 * (1 + Math.sin(nowMs * 0.005)));
      const blinkOn = Math.floor(nowMs / blinkPeriodMs) % 2 === 0;
      setPinStates({ 6: 90, 9: pwm, 10: 0, 11: 0, 12: 0, 13: blinkOn ? 255 : 0 });
      setLcdLine1('PWM BREATHING D9');
      setLcdLine2(`DUTY: ${Math.round((pwm / 255) * 100)}%  D13:${blinkOn ? 'ON ' : 'OFF'}`);
      plotVal = pwm;
      if (tickCount % 3 === 0) {
        nextLog = `PWM_D9=${pwm} | D13=${blinkOn ? 'HIGH' : 'LOW'}`;
      }
    } else if (presetId === 'traffic-fsm') {
      const phase = Math.floor(nowMs / 1000) % 10;
      let g = 0;
      let a = 0;
      let r = 0;
      let stateText = 'GREEN GO';
      if (buttonPressed) {
        r = 255;
        stateText = 'PEDESTRIAN CROSS';
      } else if (phase < 4) {
        g = 255;
        stateText = 'GREEN  (GO)     ';
      } else if (phase < 6) {
        a = 255;
        stateText = 'AMBER  (CAUTION)';
      } else {
        r = 255;
        stateText = 'RED    (STOP)   ';
      }
      setPinStates({ 6: r ? 0 : 90, 9: 0, 10: g, 11: a, 12: r, 13: buttonPressed ? 255 : 0 });
      setLcdLine1('TRAFFIC CTRL FSM');
      setLcdLine2(stateText);
      plotVal = r ? 3 : a ? 2 : 1;
      if (tickCount % 5 === 0) {
        nextLog = `FSM=${stateText.trim()} | D2_BTN=${buttonPressed ? 'LOW' : 'HIGH'}`;
      }
    }

    setPlotterValues((prev) => [...prev.slice(-99), plotVal]);
    if (nextLog) {
      setSerialLog((prev) => [...prev.slice(-39), nextLog]);
    }
  }, [tickCount, presetId, potAdc, distanceCm, buttonPressed, blinkPeriodMs, isRunning, hwConnected]);

  // Draw Serial Plotter Canvas
  useEffect(() => {
    const canvas = plotterCanvasRef.current;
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

    ctx.strokeStyle = '#1E293B';
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      const y = (h / 4) * i;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    if (plotterValues.length > 1) {
      const maxVal = Math.max(...plotterValues, 10);
      const minVal = Math.min(...plotterValues, 0);
      const span = Math.max(maxVal - minVal, 1);

      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      plotterValues.forEach((v, idx) => {
        const x = (idx / Math.max(plotterValues.length - 1, 1)) * w;
        const y = h - 10 - ((v - minVal) / span) * (h - 20);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();

      ctx.fillStyle = '#94A3B8';
      ctx.font = '500 10px "JetBrains Mono", monospace';
      ctx.fillText(`Latest: ${plotterValues[plotterValues.length - 1].toFixed(1)}`, 10, 16);
    }
    ctx.restore();
  }, [plotterValues]);

  // Web Serial API Real Hardware Connection
  const handleConnectWebSerial = async () => {
    const nav = navigator as NavigatorWithSerial;
    if (!nav.serial) {
      setHwStatus('Web Serial API unavailable in this browser (use Chrome/Edge on desktop)');
      return;
    }
    try {
      const port = await nav.serial.requestPort();
      await port.open({ baudRate });
      portRef.current = port;
      setHwConnected(true);
      setHwStatus(`● Connected via Web Serial (${baudRate} baud)`);
      setSerialLog((prev) => [...prev, `[Web Serial] Port opened at ${baudRate} baud`]);

      if (port.readable) {
        const reader = port.readable.getReader();
        readerRef.current = reader;
        const decoder = new TextDecoder();
        let buffer = '';
        (async () => {
          try {
            while (true) {
              const { value, done } = await reader.read();
              if (done) break;
              buffer += decoder.decode(value, { stream: true });
              const lines = buffer.split('\n');
              buffer = lines.pop() ?? '';
              lines.forEach((line) => {
                const clean = line.trim();
                if (!clean) return;
                setSerialLog((prev) => [...prev.slice(-39), `[HW] ${clean}`]);
                const numMatch = clean.match(/-?\d+(\.\d+)?/);
                if (numMatch) {
                  setPlotterValues((prev) => [...prev.slice(-99), Number(numMatch[0])]);
                }
              });
            }
          } catch {
            // Port closed or disconnected
          }
        })();
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Port selection cancelled';
      setHwStatus(`Virtual Mode (${message})`);
    }
  };

  const handleDisconnectWebSerial = async () => {
    try {
      if (readerRef.current) {
        await readerRef.current.cancel();
        readerRef.current = null;
      }
      if (portRef.current) {
        await portRef.current.close();
        portRef.current = null;
      }
    } catch {
      // ignore close errors
    }
    setHwConnected(false);
    setHwStatus('Virtual Mode (Disconnected)');
    setSerialLog((prev) => [...prev.slice(-39), '[Web Serial] Disconnected']);
  };

  const handleSendSerial = async (e: React.FormEvent) => {
    e.preventDefault();
    const cmd = serialInput.trim();
    if (!cmd) return;
    setSerialLog((prev) => [...prev.slice(-39), `> ${cmd}`]);
    setSerialInput('');

    if (hwConnected && portRef.current?.writable) {
      const writer = portRef.current.writable.getWriter();
      await writer.write(new TextEncoder().encode(cmd + '\n'));
      writer.releaseLock();
    } else {
      // Virtual command echo & response
      if (cmd.toUpperCase() === 'STATUS') {
        setSerialLog((prev) => [
          ...prev.slice(-39),
          `[Virtual Uno] A0=${potAdc}, D6=${pinStates[6]}deg, D9=${pinStates[9]}`,
        ]);
      }
    }
  };

  const servoAngle = pinStates[6] ?? 90;
  const pwmD9 = pinStates[9] ?? 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Arduino Uno Hardware Interfacing Workbench
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Virtual Uno R3 & Peripherals · Serial Monitor & Plotter · Optional Real Hardware via Web Serial API
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={baudRate}
            onChange={(e) => setBaudRate(Number(e.target.value))}
            disabled={hwConnected}
            aria-label="Serial baud rate"
            className="px-2.5 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200"
          >
            <option value={9600}>9600 baud</option>
            <option value={115200}>115200 baud</option>
          </select>

          {!hwConnected ? (
            <button
              type="button"
              onClick={handleConnectWebSerial}
              disabled={!serialSupported}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-sky-600 text-sky-700 dark:text-sky-300 bg-sky-50 dark:bg-sky-950/50 hover:bg-sky-100 dark:hover:bg-sky-900/60 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Usb className="w-3.5 h-3.5" />
              {serialSupported ? 'Connect Real Uno (USB)' : 'Web Serial Unsupported'}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleDisconnectWebSerial}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700 text-white transition-colors whitespace-nowrap shrink-0"
            >
              Disconnect USB
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsRunning((r) => !r)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-sky-600 hover:bg-sky-700 text-white transition-colors whitespace-nowrap shrink-0"
          >
            {isRunning ? <Square className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {isRunning ? 'Stop MCU' : 'Run Sketch'}
          </button>

          <button
            type="button"
            onClick={() => {
              setTickCount(0);
              setSerialLog(['[Virtual Uno] Reset complete · 9600 baud']);
              setPlotterValues([]);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Sketch Selector, Virtual Sensors & Firmware Code */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Sketch Preset
              </span>
              <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                {hwStatus}
              </span>
            </div>

            <select
              value={presetId}
              onChange={(e) => handleSelectPreset(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
            >
              {SKETCH_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
            </select>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {(SKETCH_PRESETS.find((p) => p.id === presetId) ?? SKETCH_PRESETS[0]).summary}
            </p>

            {/* Virtual Sensor Inputs */}
            <div className="border-t border-slate-100 dark:border-slate-800 pt-4 space-y-3.5">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Virtual Input Peripherals
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <label className="text-slate-600 dark:text-slate-400">Potentiometer (Pin A0)</label>
                  <span className="font-mono tabular-nums font-medium">
                    {potAdc} ADC ({((potAdc / 1023) * 5).toFixed(2)} V)
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1023}
                  value={potAdc}
                  onChange={(e) => setPotAdc(Number(e.target.value))}
                  className="w-full lab-slider"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <label className="text-slate-600 dark:text-slate-400">Ultrasonic Target (D7/D8)</label>
                  <span className="font-mono tabular-nums font-medium">{distanceCm} cm</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={250}
                  value={distanceCm}
                  onChange={(e) => setDistanceCm(Number(e.target.value))}
                  className="w-full lab-slider"
                />
              </div>

              {presetId === 'pwm-blink' && (
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <label className="text-slate-600 dark:text-slate-400">Blink Interval (D13)</label>
                    <span className="font-mono tabular-nums font-medium">{blinkPeriodMs} ms</span>
                  </div>
                  <input
                    type="range"
                    min={150}
                    max={1500}
                    step={50}
                    value={blinkPeriodMs}
                    onChange={(e) => setBlinkPeriodMs(Number(e.target.value))}
                    className="w-full lab-slider"
                  />
                </div>
              )}

              <div className="flex items-center justify-between pt-1">
                <span className="text-xs text-slate-600 dark:text-slate-400">Pushbutton (Pin D2)</span>
                <button
                  type="button"
                  onMouseDown={() => setButtonPressed(true)}
                  onMouseUp={() => setButtonPressed(false)}
                  onMouseLeave={() => setButtonPressed(false)}
                  onClick={() => setButtonPressed((b) => !b)}
                  className={`px-3 py-1.5 text-xs font-mono font-medium rounded-lg border transition-colors ${
                    buttonPressed
                      ? 'bg-amber-500 border-amber-600 text-slate-950'
                      : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {buttonPressed ? 'D2: PRESSED (LOW)' : 'D2: RELEASED (HIGH)'}
                </button>
              </div>
            </div>
          </div>

          {/* Arduino Sketch Code Viewer */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Arduino Sketch (.ino)
              </span>
              <span className="text-[11px] font-mono text-slate-400">ATmega328P · 16 MHz</span>
            </div>
            <textarea
              value={sketchCode}
              onChange={(e) => setSketchCode(e.target.value)}
              spellCheck={false}
              rows={11}
              className="w-full p-3 text-xs font-mono leading-relaxed rounded-lg bg-slate-950 text-sky-200 border border-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>
        </div>

        {/* Right: Virtual Uno R3 Board + Peripherals + Serial Console */}
        <div className="lg:col-span-7 space-y-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                <Cpu className="w-4 h-4 text-sky-600" />
                Virtual Arduino Uno R3 & Connected Peripherals
              </div>
              <span className="text-xs font-mono text-slate-500">
                {isRunning ? '● MCU Running' : '■ MCU Halted'}
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
              {/* Arduino Uno SVG */}
              <div className="md:col-span-7">
                <svg viewBox="0 0 380 245" className="w-full h-auto rounded-lg bg-slate-950 p-2">
                  {/* PCB Board */}
                  <rect x="20" y="18" width="330" height="210" rx="8" fill="#0E5A6F" stroke="#38BDF8" strokeWidth="1.5" />
                  {/* USB Port */}
                  <rect x="6" y="42" width="32" height="44" rx="3" fill="#94A3B8" stroke="#CBD5E1" strokeWidth="1" />
                  <text x="22" y="68" textAnchor="middle" className="text-[8px] font-mono fill-slate-900 font-bold">
                    USB
                  </text>
                  {/* Barrel Jack */}
                  <rect x="6" y="158" width="36" height="36" rx="3" fill="#1E293B" stroke="#475569" strokeWidth="1" />
                  {/* ATmega328P DIP Chip */}
                  <rect x="145" y="132" width="140" height="44" rx="3" fill="#111827" stroke="#475569" strokeWidth="1" />
                  <text x="215" y="158" textAnchor="middle" className="text-[9px] font-mono fill-slate-400">
                    ATMEGA328P-PU
                  </text>
                  <text x="90" y="102" className="text-[12px] font-sans font-bold fill-white">
                    UNO R3
                  </text>
                  <text x="90" y="116" className="text-[8px] font-mono fill-sky-200">
                    VIRTUAL WORKBENCH
                  </text>

                  {/* Top Digital Header Pins D13..D0 */}
                  {[13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2].map((pin, idx) => {
                    const px = 110 + idx * 19;
                    const active = (pinStates[pin] ?? 0) > 0;
                    return (
                      <g key={pin}>
                        <rect
                          x={px - 6}
                          y="24"
                          width="12"
                          height="16"
                          rx="2"
                          fill={active ? '#F59E0B' : '#0F172A'}
                          stroke="#94A3B8"
                          strokeWidth="1"
                        />
                        <text x={px} y="52" textAnchor="middle" className="text-[8px] font-mono fill-white">
                          {pin}
                        </text>
                      </g>
                    );
                  })}

                  {/* Onboard L LED (D13) */}
                  <circle
                    cx="112"
                    cy="74"
                    r="5.5"
                    fill={pinStates[13] > 0 ? '#FBBF24' : '#334155'}
                    stroke="#E2E8F0"
                    strokeWidth="1"
                  />
                  <text x="124" y="77" className="text-[8px] font-mono fill-white">
                    L (D13)
                  </text>

                  {/* Power ON LED */}
                  <circle cx="318" cy="74" r="5" fill={isRunning ? '#10B981' : '#334155'} />
                  <text x="295" y="77" className="text-[8px] font-mono fill-white">
                    ON
                  </text>

                  {/* Analog Header Pins A0..A5 */}
                  {[0, 1, 2, 3, 4, 5].map((aPin, idx) => {
                    const px = 212 + idx * 20;
                    return (
                      <g key={aPin}>
                        <rect
                          x={px - 6}
                          y="204"
                          width="12"
                          height="16"
                          rx="2"
                          fill={aPin === 0 ? '#0284C7' : '#0F172A'}
                          stroke="#94A3B8"
                          strokeWidth="1"
                        />
                        <text x={px} y="198" textAnchor="middle" className="text-[8px] font-mono fill-white">
                          A{aPin}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              {/* Virtual Peripheral Actuators */}
              <div className="md:col-span-5 space-y-3">
                {/* 16x2 LCD */}
                <div className="rounded-lg bg-emerald-950 border-2 border-slate-700 p-3 font-mono text-xs text-emerald-300 tracking-wider">
                  <div className="text-[10px] text-emerald-500/80 mb-1">16×2 I2C LCD</div>
                  <div className="whitespace-pre">{lcdLine1}</div>
                  <div className="whitespace-pre">{lcdLine2}</div>
                </div>

                {/* Servo Gauge */}
                <div className="rounded-lg bg-slate-950 border border-slate-800 p-3 flex items-center justify-between">
                  <div>
                    <div className="text-[11px] font-mono text-slate-400">SG90 Servo (D6)</div>
                    <div className="text-lg font-mono font-bold text-sky-400 tabular-nums">
                      {servoAngle}°
                    </div>
                  </div>
                  <svg viewBox="0 0 80 50" className="w-20 h-12">
                    <path d="M 10 42 A 30 30 0 0 1 70 42" fill="none" stroke="#334155" strokeWidth="4" />
                    <g transform={`translate(40,42) rotate(${servoAngle - 90})`}>
                      <line x1="0" y1="0" x2="0" y2="-28" stroke="#38BDF8" strokeWidth="4" strokeLinecap="round" />
                      <circle cx="0" cy="0" r="4" fill="#F8FAFC" />
                    </g>
                  </svg>
                </div>

                {/* LED Bank (D9 PWM + Traffic D10/D11/D12) */}
                <div className="rounded-lg bg-slate-950 border border-slate-800 p-3 flex items-center justify-around">
                  <div className="text-center">
                    <div
                      className="w-5 h-5 rounded-full mx-auto border border-slate-600"
                      style={{
                        backgroundColor: `rgba(56, 189, 248, ${Math.max(0.15, pwmD9 / 255)})`,
                      }}
                    />
                    <span className="text-[10px] font-mono text-slate-400 mt-1 block">D9 PWM</span>
                  </div>
                  <div className="text-center">
                    <div
                      className="w-5 h-5 rounded-full mx-auto border border-slate-600"
                      style={{ backgroundColor: pinStates[10] > 0 ? '#10B981' : '#1E293B' }}
                    />
                    <span className="text-[10px] font-mono text-slate-400 mt-1 block">D10 G</span>
                  </div>
                  <div className="text-center">
                    <div
                      className="w-5 h-5 rounded-full mx-auto border border-slate-600"
                      style={{ backgroundColor: pinStates[11] > 0 ? '#F59E0B' : '#1E293B' }}
                    />
                    <span className="text-[10px] font-mono text-slate-400 mt-1 block">D11 A</span>
                  </div>
                  <div className="text-center">
                    <div
                      className="w-5 h-5 rounded-full mx-auto border border-slate-600"
                      style={{ backgroundColor: pinStates[12] > 0 ? '#EF4444' : '#1E293B' }}
                    />
                    <span className="text-[10px] font-mono text-slate-400 mt-1 block">D12 R</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Serial Plotter + Serial Monitor */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                Live Serial Plotter
              </div>
              <canvas ref={plotterCanvasRef} className="w-full h-44 rounded-lg block" />
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Serial Monitor
                </span>
                <button
                  type="button"
                  onClick={() => setSerialLog([])}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear
                </button>
              </div>
              <div className="flex-1 h-32 overflow-y-auto rounded-lg bg-slate-950 p-2.5 font-mono text-[11px] text-slate-200 space-y-0.5">
                {serialLog.map((line, i) => (
                  <div key={i} className="truncate">
                    {line}
                  </div>
                ))}
              </div>
              <form onSubmit={handleSendSerial} className="mt-2 flex gap-1.5">
                <input
                  type="text"
                  value={serialInput}
                  onChange={(e) => setSerialInput(e.target.value)}
                  placeholder="Send command (e.g. STATUS)..."
                  className="flex-1 px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded-lg bg-slate-900 dark:bg-slate-700 text-white hover:bg-slate-800"
                >
                  <Send className="w-3 h-3" />
                  Send
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
