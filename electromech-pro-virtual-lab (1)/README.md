# ElectroMech Pro Virtual Lab

An all-in-one, browser-based virtual engineering laboratory designed to close the engineering lab access gap. Built with React, TypeScript, Tailwind CSS, HTML5 Canvas/SVG, and the Web Serial API—zero server setup required.

## Core Modules

1. **Electronics Circuit & Oscilloscope Simulator (`src/labs/ElectronicsLab.tsx`)**
   - Real-time numerical ODE solver for RC Low-Pass, RC High-Pass, Series RLC Resonance, Half-Wave Diode Rectifier, and Loaded Voltage Divider circuits.
   - Dual-channel HTML5 Canvas digital oscilloscope with live cursor probing, timebase/gain scaling, and Bode magnitude plot.

2. **Mechanical Testing Machine & Beam Simulator (`src/labs/MechanicsLab.tsx`)**
   - **Tensile UTM (ASTM E8/E8M)**: Interactive dog-bone specimen rig with live elastic/plastic/necking/fracture animation and stress–strain ($\sigma\text{–}\varepsilon$) curve across Structural Steel, Aluminum 6061-T6, Copper, Brass, Cast Iron, and Titanium.
   - **Euler-Bernoulli Beam Bending**: Cantilever and simply supported beam deflection profile, Shear Force Diagram (SFD), and Bending Moment Diagram (BMD) with safety factor readout.

3. **Arduino Uno Hardware Interfacing Workbench (`src/labs/ArduinoLab.tsx`)**
   - Interactive virtual Uno R3 board with SG90 Servo, 16×2 I2C LCD, HC-SR04 Ultrasonic sensor, Potentiometer ADC, Pushbutton, LED bank, Serial Monitor, and live Serial Plotter.
   - Optional physical Arduino Uno connection over USB via the browser **Web Serial API** (`navigator.serial`).

4. **Engineering Calculators Suite (`src/labs/CalculatorsLab.tsx`)**
   - 4-Band Resistor Color Code Decoder, Series/Parallel Ohm's Law Solver, 555 Timer Astable Designer, Shaft Torsion Calculator, and Engineering Unit Converter.

5. **Guided Experiments & Self-Check Quizzes (`src/labs/GuidedExperimentsLab.tsx`)**
   - Textbook-validated procedures with persisted checklists, simulator deep-links, and interactive self-check quizzes.

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser. For physical Arduino USB connectivity via Web Serial API, use a Chromium-based desktop browser (Chrome or Edge).

## Build for Production

```bash
npm run build
npm run preview
```

## References

- Virtual Labs, Ministry of Education, India (`vlab.co.in`)
- PhET Interactive Simulations, University of Colorado Boulder (`phet.colorado.edu`)
- MDN Web Docs: Canvas API & Web Serial API
- Arduino Documentation (`docs.arduino.cc`)
- ASTM E8/E8M: Standard Test Methods for Tension Testing of Metallic Materials

## License

MIT License — see [LICENSE](./LICENSE).
