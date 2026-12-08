import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { ElectronicsLab } from './labs/ElectronicsLab';
import { MechanicsLab } from './labs/MechanicsLab';
import { ArduinoLab } from './labs/ArduinoLab';
import { CalculatorsLab } from './labs/CalculatorsLab';
import { GuidedExperimentsLab } from './labs/GuidedExperimentsLab';
import { GitHubExportModal } from './components/GitHubExportModal';
import type {
  ArduinoPresetConfig,
  ElectronicsPresetConfig,
  LabId,
  LabLaunchRequest,
  MechanicsPresetConfig,
} from './types/lab';

const NAV_ITEMS: { id: LabId; label: string }[] = [
  { id: 'electronics', label: 'Electronics' },
  { id: 'mechanics', label: 'Mechanics' },
  { id: 'arduino', label: 'Arduino Uno' },
  { id: 'calculators', label: 'Calculators' },
  { id: 'guided', label: 'Guided Labs' },
];

export default function App() {
  const [activeLab, setActiveLab] = useState<LabId>('electronics');
  const [darkMode, setDarkMode] = useState<boolean>(false);
  const [exportOpen, setExportOpen] = useState<boolean>(false);

  const [electronicsPreset, setElectronicsPreset] = useState<Partial<ElectronicsPresetConfig> | undefined>();
  const [mechanicsPreset, setMechanicsPreset] = useState<Partial<MechanicsPresetConfig> | undefined>();
  const [arduinoPreset, setArduinoPreset] = useState<Partial<ArduinoPresetConfig> | undefined>();

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [darkMode]);

  const handleLaunchFromGuided = (req: LabLaunchRequest) => {
    if (req.electronics) setElectronicsPreset({ ...req.electronics });
    if (req.mechanics) setMechanicsPreset({ ...req.mechanics });
    if (req.arduino) setArduinoPreset({ ...req.arduino });
    setActiveLab(req.lab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors">
      {/* Strict 3-Zone Top Navigation Bar */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveLab('electronics')}
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0 text-left"
          >
            ElectroMech Pro
          </button>

          {/* Zone 2: 5 concise single-line navigation links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium" aria-label="Virtual Labs">
            {NAV_ITEMS.map((item) => {
              const active = activeLab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveLab(item.id)}
                  className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                    active
                      ? 'text-sky-600 dark:text-sky-400 border-sky-600 dark:border-sky-400'
                      : 'text-slate-600 dark:text-slate-400 border-transparent hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary CTA */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setExportOpen(true)}
              className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Export GitHub ZIP
            </button>
          </div>
        </div>

        {/* Mobile Lab Switcher (below main bar on small screens only) */}
        <div className="md:hidden border-t border-slate-100 dark:border-slate-800 px-4 py-2 flex items-center gap-2 overflow-x-auto">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveLab(item.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 ${
                activeLab === item.id
                  ? 'bg-sky-600 text-white'
                  : 'text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {/* Workspace Utility Strip (below top bar) */}
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>Browser-Based Engineering Workbench</span>
          <span aria-hidden="true">·</span>
          <span>Open 24/7</span>
          <span aria-hidden="true">·</span>
          <span>Zero Hardware Setup</span>
        </div>

        <button
          type="button"
          onClick={() => setDarkMode((d) => !d)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          {darkMode ? 'Light Lab' : 'Dark Workbench'}
        </button>
      </div>

      {/* Main Lab Stage */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">
        {activeLab === 'electronics' && <ElectronicsLab initialPreset={electronicsPreset} />}
        {activeLab === 'mechanics' && <MechanicsLab initialPreset={mechanicsPreset} />}
        {activeLab === 'arduino' && <ArduinoLab initialPreset={arduinoPreset} />}
        {activeLab === 'calculators' && <CalculatorsLab />}
        {activeLab === 'guided' && <GuidedExperimentsLab onLaunchLab={handleLaunchFromGuided} />}
      </main>

      {/* Quiet Footer with Standards & References */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div>
            ElectroMech Pro Virtual Lab · Closing the Engineering Lab Access Gap
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span>ASTM E8/E8M</span>
            <span aria-hidden="true">·</span>
            <span>Euler-Bernoulli Mechanics</span>
            <span aria-hidden="true">·</span>
            <span>MDN Canvas & Web Serial API</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setExportOpen(true)}
              className="text-sky-600 dark:text-sky-400 hover:underline font-medium"
            >
              Download GitHub Repository (.zip)
            </button>
          </div>
        </div>
      </footer>

      <GitHubExportModal isOpen={exportOpen} onClose={() => setExportOpen(false)} />
    </div>
  );
}
