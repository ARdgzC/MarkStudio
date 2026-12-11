import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { VisualEditor } from './VisualEditor';
import { SLIDE_THEMES, type SlideThemeId } from './SlideDeckWorkspace';

interface PresentModalProps {
  slides: string[];
  initialIndex: number;
  docPath: string;
  theme: SlideThemeId;
  onClose: () => void;
}

export function PresentModal({
  slides,
  initialIndex,
  docPath,
  theme,
  onClose,
}: PresentModalProps) {
  const [index, setIndex] = useState(initialIndex);
  const currentTheme = SLIDE_THEMES[theme];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight' || e.key === ' ' || e.key === 'PageDown') {
        e.preventDefault();
        setIndex((i) => Math.min(slides.length - 1, i + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [slides.length, onClose]);

  const progress = ((index + 1) / Math.max(slides.length, 1)) * 100;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col">
      {/* Top Progress Bar */}
      <div className="h-1 bg-slate-800 w-full">
        <div
          className="h-full bg-indigo-500 transition-all duration-300"
          style={{ width: `${progress}%` }}
        />
      </div>

      {/* Slide Stage */}
      <div className="flex-1 flex items-center justify-center p-6 md:p-12 overflow-y-auto">
        <div
          className={`slide-canvas w-full max-w-6xl min-h-[75vh] rounded-2xl border shadow-2xl p-12 md:p-16 flex flex-col justify-center ${currentTheme.stageClass}`}
        >
          <VisualEditor
            key={index}
            markdown={slides[index] ?? ''}
            docPath={docPath}
            onChange={() => {}}
            editable={false}
          />
        </div>
      </div>

      {/* Bottom Controls */}
      <div className="px-6 py-3 bg-slate-900/90 border-t border-slate-800 flex items-center justify-between text-slate-300 text-xs">
        <div className="font-medium">
          Slide {index + 1} / {slides.length}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={index === 0}
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-35 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            Prev
          </button>
          <button
            type="button"
            disabled={index >= slides.length - 1}
            onClick={() => setIndex((i) => Math.min(slides.length - 1, i + 1))}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-35 cursor-pointer"
          >
            Next
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-rose-600 hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
          Exit (Esc)
        </button>
      </div>
    </div>
  );
}
