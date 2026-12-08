import React, { useState } from 'react';
import { X, Download, Copy, Check, FolderGit2 } from 'lucide-react';

interface GitHubExportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const REPO_FILES = [
  'index.html',
  'package.json',
  'tsconfig.json',
  'vite.config.ts',
  'README.md',
  'LICENSE',
  '.gitignore',
  '.env.example',
  'src/main.tsx',
  'src/App.tsx',
  'src/index.css',
  'src/types/lab.ts',
  'src/labs/ElectronicsLab.tsx',
  'src/labs/MechanicsLab.tsx',
  'src/labs/ArduinoLab.tsx',
  'src/labs/CalculatorsLab.tsx',
  'src/labs/GuidedExperimentsLab.tsx',
  'src/components/GitHubExportModal.tsx',
];

const GIT_COMMANDS = `unzip electromech-pro-virtual-lab.zip -d electromech-pro-virtual-lab
cd electromech-pro-virtual-lab
npm install
git init
git add .
git commit -m "Initial commit: ElectroMech Pro Virtual Lab"
git branch -M main
git remote add origin https://github.com/<your-username>/electromech-pro-virtual-lab.git
git push -u origin main`;

export const GitHubExportModal: React.FC<GitHubExportModalProps> = ({ isOpen, onClose }) => {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(GIT_COMMANDS);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // clipboard blocked
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="github-export-title"
    >
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <FolderGit2 className="w-5 h-5 text-sky-600" />
            <h2 id="github-export-title" className="text-base font-bold text-slate-900 dark:text-slate-100">
              Export GitHub Repository (.zip)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                electromech-pro-virtual-lab.zip
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Clean source archive · Includes README.md, MIT LICENSE, and all 5 lab modules
              </div>
            </div>
            <a
              href="/electromech-pro-virtual-lab.zip"
              download="electromech-pro-virtual-lab.zip"
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-sky-600 hover:bg-sky-700 text-white transition-colors whitespace-nowrap shrink-0"
            >
              <Download className="w-4 h-4" />
              Download ZIP
            </a>
          </div>

          <div>
            <div className="text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
              Included Repository Files ({REPO_FILES.length})
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-600 dark:text-slate-400">
              {REPO_FILES.map((file) => (
                <div key={file} className="truncate">
                  {file}
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Push to GitHub Commands
              </span>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 text-xs font-medium text-sky-600 hover:text-sky-700"
              >
                {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy commands'}
              </button>
            </div>
            <pre className="p-3.5 rounded-lg bg-slate-950 text-sky-200 text-xs font-mono overflow-x-auto leading-relaxed">
              {GIT_COMMANDS}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
};
