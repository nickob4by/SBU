import React, { useState, useEffect } from 'react';
import { Copy, Check } from 'lucide-react';

interface CopySerialButtonProps {
  value: string;
  className?: string;
  alwaysVisible?: boolean;
}

/** Inline monospace serial display with a copy-to-clipboard button. */
export const CopySerialButton: React.FC<CopySerialButtonProps> = ({
  value,
  className = '',
  alwaysVisible = false,
}) => {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = value;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
        setCopied(true);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  return (
    <span className={`group/copy inline-flex items-center gap-1.5 ${className}`}>
      <span className="font-mono tabular-nums">{value}</span>
      {value && (
        <button
          type="button"
          onClick={handleCopy}
          title={copied ? 'Copied!' : `Copy ${value}`}
          aria-label={copied ? `Copied ${value}` : `Copy ${value}`}
          className={`inline-flex items-center justify-center rounded p-1 transition-[opacity,background-color,color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
            copied
              ? 'opacity-100 text-emerald-600 dark:text-emerald-400 bg-emerald-500/10'
              : alwaysVisible
              ? 'opacity-80 hover:opacity-100 text-slate-400 hover:text-teal-700 dark:hover:text-teal-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              : 'opacity-0 group-hover/copy:opacity-100 focus-visible:opacity-100 [@media(hover:none)]:opacity-100 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          {copied ? <Check className="w-3 h-3" strokeWidth={2} /> : <Copy className="w-3 h-3" strokeWidth={2} />}
        </button>
      )}
    </span>
  );
};
