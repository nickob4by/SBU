import React, { useId, useRef, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  FileText,
  Loader2,
  UploadCloud,
  X,
} from 'lucide-react';
import { api } from '../../api';
import {
  formatPdfFileSize,
  INSTITUTIONAL_PDF_CATEGORIES,
  InstitutionalPdfCategory,
  InstitutionalPdfDocument,
} from '../../types/institutionalPdf';
import { IconBox } from '../common/IconBox';
import { NativeModalDialog } from '../common/NativeModalDialog';

interface PdfUploadMetadataModalProps {
  isOpen: boolean;
  category: InstitutionalPdfCategory;
  initialFile: File | null;
  onClose: () => void;
  onUploadSuccess: (doc: InstitutionalPdfDocument) => void;
}

const MAX_PDF_BYTES = 25 * 1024 * 1024;

function deriveTitleFromFilename(filename: string): string {
  return filename
    .replace(/\.pdf$/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

interface PdfUploadFormBodyProps {
  headingId: string;
  category: InstitutionalPdfCategory;
  initialFile: File | null;
  submitting: boolean;
  setSubmitting: (v: boolean) => void;
  onClose: () => void;
  onUploadSuccess: (doc: InstitutionalPdfDocument) => void;
}

const PdfUploadFormBody: React.FC<PdfUploadFormBodyProps> = ({
  headingId,
  category,
  initialFile,
  submitting,
  setSubmitting,
  onClose,
  onUploadSuccess,
}) => {
  const titleInputId = useId();
  const dateInputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const meta = INSTITUTIONAL_PDF_CATEGORIES[category];

  const [selectedFile, setSelectedFile] = useState<File | null>(initialFile);
  const [title, setTitle] = useState(() =>
    initialFile ? deriveTitleFromFilename(initialFile.name) : ''
  );
  const [dateIssued, setDateIssued] = useState(getTodayDateString);
  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSelectFile = (file: File | null | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      setError('Only PDF (.pdf) documents are allowed.');
      return;
    }
    if (file.size === 0) {
      setError('The selected PDF file is empty.');
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      setError('PDF exceeds the 25 MB maximum upload limit.');
      return;
    }
    setError(null);
    setSelectedFile(file);
    if (!title.trim()) {
      setTitle(deriveTitleFromFilename(file.name));
    }
  };

  const handleFileDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingOver(false);
    if (submitting) return;
    handleSelectFile(e.dataTransfer.files?.[0]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    if (!selectedFile) {
      setError('Please select or drop a .pdf file to upload.');
      return;
    }
    if (!title.trim()) {
      setError('Document Title is required.');
      return;
    }
    if (!dateIssued.trim()) {
      setError('Date Issued is required.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const created = await api.uploadInstitutionalPdfDocument(category, {
        title: title.trim(),
        date_issued: dateIssued.trim(),
        file: selectedFile,
      });
      onUploadSuccess(created);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to upload PDF document.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {/* Modal Header */}
      <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-950/40">
        <div className="flex items-center gap-3 min-w-0">
          <IconBox variant="teal">
            <UploadCloud className="w-[18px] h-[18px]" strokeWidth={1.85} />
          </IconBox>
          <div className="min-w-0">
            <span className="text-[11px] font-medium text-[#006784] dark:text-teal-400 block">
              {meta.badgeLabel}
            </span>
            <h3
              id={headingId}
              className="font-display text-sm sm:text-base font-semibold text-slate-900 dark:text-white truncate"
            >
              Archive PDF Document
            </h3>
          </div>
        </div>
        <button
          type="button"
          disabled={submitting}
          onClick={onClose}
          aria-label="Close upload modal"
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Form Body */}
      <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 overflow-y-auto">
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,application/pdf"
          className="hidden"
          onChange={(e) => {
            handleSelectFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />

        {/* Selected-file Pill or Dropzone Picker */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!submitting && !isDraggingOver) setIsDraggingOver(true);
          }}
          onDragLeave={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setIsDraggingOver(false);
          }}
          onDrop={handleFileDrop}
        >
          {selectedFile ? (
            <div
              className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-colors ${
                isDraggingOver
                  ? 'bg-teal-50 dark:bg-teal-950/50 border-[#006784] dark:border-teal-400'
                  : 'bg-teal-50/60 dark:bg-teal-950/30 border-teal-200/80 dark:border-teal-800/60'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wide bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/25 shrink-0">
                  <FileText className="w-3.5 h-3.5" />
                  PDF
                </span>
                <div className="min-w-0">
                  <p
                    title={selectedFile.name}
                    className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate"
                  >
                    {selectedFile.name}
                  </p>
                  <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {formatPdfFileSize(selectedFile.size)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => fileInputRef.current?.click()}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors shrink-0 cursor-pointer disabled:opacity-50"
              >
                Change file
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={submitting}
              onClick={() => fileInputRef.current?.click()}
              className={`w-full p-5 rounded-xl border-2 border-dashed flex flex-col items-center justify-center gap-1.5 text-center transition-colors cursor-pointer ${
                isDraggingOver
                  ? 'border-[#006784] dark:border-teal-400 bg-teal-50/70 dark:bg-teal-950/40'
                  : 'border-slate-300 dark:border-slate-700 hover:border-[#006784] dark:hover:border-teal-400 bg-slate-50/60 dark:bg-slate-950/30'
              }`}
            >
              <UploadCloud className="w-6 h-6 text-[#006784] dark:text-teal-400" />
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isDraggingOver
                  ? 'Drop .pdf file here'
                  : 'Drop a .pdf file here or click to browse'}
              </span>
              <span className="text-[11px] text-slate-400 dark:text-slate-500">
                Document Title will auto-fill from the filename • Max 25 MB
              </span>
            </button>
          )}
        </div>

        {/* Document Title */}
        <div className="space-y-1.5">
          <label
            htmlFor={titleInputId}
            className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
          >
            <FileText className="w-3.5 h-3.5 text-slate-400" />
            Document Title <span className="text-rose-500">*</span>
          </label>
          <input
            id={titleInputId}
            type="text"
            maxLength={240}
            value={title}
            onChange={(e) => {
              setTitle(e.target.value);
              if (error) setError(null);
            }}
            placeholder="Enter official document title or subject"
            className="w-full px-3.5 py-2 rounded-lg text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-[#006784]"
          />
        </div>

        {/* Date Issued */}
        <div className="space-y-1.5">
          <label
            htmlFor={dateInputId}
            className="text-xs font-medium text-slate-700 dark:text-slate-300 flex items-center gap-1.5"
          >
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            Date Issued <span className="text-rose-500">*</span>
          </label>
          <input
            id={dateInputId}
            type="date"
            value={dateIssued}
            onChange={(e) => {
              setDateIssued(e.target.value);
              if (error) setError(null);
            }}
            className="w-full px-3.5 py-2 rounded-lg text-xs font-mono bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-[#006784]"
          />
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-xs font-medium text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Modal Footer */}
        <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#006784] hover:bg-[#004E64] text-white shadow-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Archiving PDF...
              </>
            ) : (
              <>
                <UploadCloud className="w-3.5 h-3.5" />
                Save &amp; Archive PDF
              </>
            )}
          </button>
        </div>
      </form>
    </>
  );
};

export const PdfUploadMetadataModal: React.FC<PdfUploadMetadataModalProps> = ({
  isOpen,
  category,
  initialFile,
  onClose,
  onUploadSuccess,
}) => {
  const headingId = useId();
  const [submitting, setSubmitting] = useState(false);

  const formKey = `${isOpen ? 'open' : 'closed'}:${category}:${initialFile?.name || 'none'}:${initialFile?.size || 0}:${initialFile?.lastModified || 0}`;

  return (
    <NativeModalDialog
      isOpen={isOpen}
      onRequestClose={() => {
        if (!submitting) onClose();
      }}
      labelledBy={headingId}
      maxWidthClass="w-full sm:max-w-lg"
    >
      <PdfUploadFormBody
        key={formKey}
        headingId={headingId}
        category={category}
        initialFile={initialFile}
        submitting={submitting}
        setSubmitting={setSubmitting}
        onClose={onClose}
        onUploadSuccess={onUploadSuccess}
      />
    </NativeModalDialog>
  );
};
