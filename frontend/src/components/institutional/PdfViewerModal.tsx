import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentLoadingTask, PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Maximize2,
  RefreshCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { api } from '../../api';
import { useBodyScrollLock } from '../../hooks/useBodyScrollLock';
import {
  formatPdfFileSize,
  InstitutionalPdfCategory,
  InstitutionalPdfDocument,
} from '../../types/institutionalPdf';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfViewerModalProps {
  doc: InstitutionalPdfDocument | null;
  category: InstitutionalPdfCategory;
  onClose: () => void;
}

const ZOOM_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2.0;
const ZOOM_STEP = 0.15;

interface PdfPageCanvasProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  scale: number;
  isCurrent: boolean;
  onRegisterNode: (pageNumber: number, el: HTMLDivElement | null) => void;
}

const PdfPageCanvas: React.FC<PdfPageCanvasProps> = ({
  pdfDoc,
  pageNumber,
  scale,
  isCurrent,
  onRegisterNode,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTaskRef = useRef<RenderTask | null>(null);
  const [isVisible, setIsVisible] = useState(pageNumber <= 2);
  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [cssSize, setCssSize] = useState<{ width: number; height: number } | null>(null);

  const setRefs = useCallback(
    (node: HTMLDivElement | null) => {
      wrapperRef.current = node;
      onRegisterNode(pageNumber, node);
    },
    [onRegisterNode, pageNumber]
  );

  useEffect(() => {
    const el = wrapperRef.current;
    if (!el || isVisible) return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setIsVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { rootMargin: '600px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [isVisible]);

  useEffect(() => {
    if (!isVisible) return;
    let cancelled = false;

    const renderPage = async () => {
      try {
        setRendering(true);
        setRenderError(null);
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const viewport = page.getViewport({ scale });
        setCssSize({
          width: Math.ceil(viewport.width),
          height: Math.ceil(viewport.height),
        });

        const canvas = canvasRef.current;
        if (!canvas) return;

        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch {
            // ignore cancellation race
          }
          renderTaskRef.current = null;
        }

        const outputScale = Math.min(window.devicePixelRatio || 1, 2.5);
        canvas.width = Math.max(1, Math.floor(viewport.width * outputScale));
        canvas.height = Math.max(1, Math.floor(viewport.height * outputScale));
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const task = page.render({
          canvas,
          canvasContext: ctx,
          viewport,
          transform: outputScale !== 1 ? [outputScale, 0, 0, outputScale, 0, 0] : undefined,
        });
        renderTaskRef.current = task;
        await task.promise;
        if (!cancelled) {
          renderTaskRef.current = null;
          setRendering(false);
        }
      } catch (err) {
        if (cancelled) return;
        const name = err instanceof Error ? err.name : '';
        if (name === 'RenderingCancelledException') return;
        setRenderError(err instanceof Error ? err.message : 'Failed to render page');
        setRendering(false);
      }
    };

    renderPage();

    return () => {
      cancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {
          // ignore
        }
        renderTaskRef.current = null;
      }
    };
  }, [pdfDoc, pageNumber, scale, isVisible]);

  return (
    <div
      ref={setRefs}
      data-page-number={pageNumber}
      className={`relative mx-auto rounded-lg bg-white shadow-lg ring-1 transition-shadow ${
        isCurrent
          ? 'ring-[#006784]/50 dark:ring-teal-400/50 shadow-xl'
          : 'ring-slate-300/80 dark:ring-slate-700/80'
      }`}
      style={{
        width: cssSize ? `${cssSize.width}px` : 'min(100%, 720px)',
        minHeight: cssSize ? `${cssSize.height}px` : '520px',
      }}
    >
      <canvas ref={canvasRef} className="block rounded-lg" />
      {(!isVisible || rendering) && !renderError && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-white/75 dark:bg-slate-900/75 rounded-lg">
          <Loader2 className="w-5 h-5 animate-spin text-[#006784] dark:text-teal-400" />
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Rendering page {pageNumber}...
          </span>
        </div>
      )}
      {renderError && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-center bg-rose-50/90 dark:bg-rose-950/60 rounded-lg">
          <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400" />
          <p className="text-xs font-medium text-rose-700 dark:text-rose-300">
            Unable to render page {pageNumber}: {renderError}
          </p>
        </div>
      )}
      <div className="absolute bottom-2 right-2.5 px-2 py-0.5 rounded-md bg-slate-900/70 text-white text-[10px] font-mono tabular-nums pointer-events-none">
        Page {pageNumber}
      </div>
    </div>
  );
};

export const PdfViewerModal: React.FC<PdfViewerModalProps> = ({
  doc,
  category,
  onClose,
}) => {
  const isOpen = Boolean(doc);
  useBodyScrollLock(isOpen);

  const viewportContainerRef = useRef<HTMLDivElement | null>(null);
  const pageNodeMapRef = useRef<Map<number, HTMLDivElement>>(new Map());

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [basePageWidth, setBasePageWidth] = useState<number>(612);
  const [containerWidth, setContainerWidth] = useState<number>(900);
  const [blobUrl, setBlobUrl] = useState<string | null>(null);

  const [zoomMode, setZoomMode] = useState<'fit-width' | 'custom'>('fit-width');
  const [customScale, setCustomScale] = useState<number>(1.0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageInput, setPageInput] = useState<string>('1');
  const [reloadNonce, setReloadNonce] = useState<number>(0);

  // Track viewport width for Fit Width scaling
  useEffect(() => {
    const el = viewportContainerRef.current;
    if (!el || !isOpen) return;

    const updateWidth = () => {
      setContainerWidth(el.clientWidth);
    };
    updateWidth();

    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isOpen]);

  const effectiveScale =
    zoomMode === 'fit-width'
      ? Math.min(
          MAX_ZOOM,
          Math.max(MIN_ZOOM, (Math.max(containerWidth - 48, 320)) / Math.max(basePageWidth, 1))
        )
      : customScale;

  // Fetch authenticated PDF binary & initialize PDF.js document
  useEffect(() => {
    if (!doc) return;

    let active = true;
    let activeBlobUrl: string | null = null;
    let activeLoadingTask: PDFDocumentLoadingTask | null = null;
    const controller = new AbortController();

    setLoading(true);
    setError(null);
    setPdfDoc(null);
    setNumPages(0);
    setCurrentPage(1);
    setPageInput('1');
    setZoomMode('fit-width');
    setCustomScale(1.0);
    setBlobUrl(null);
    pageNodeMapRef.current.clear();

    const loadPdf = async () => {
      try {
        const blob = await api.fetchInstitutionalPdfBlob(
          category,
          doc.id,
          false,
          controller.signal
        );
        if (!active) return;

        activeBlobUrl = URL.createObjectURL(blob);
        setBlobUrl(activeBlobUrl);

        const buffer = await blob.arrayBuffer();
        if (!active) return;

        const loadingTask = pdfjsLib.getDocument({
          data: new Uint8Array(buffer),
        });
        activeLoadingTask = loadingTask;
        const loaded = await loadingTask.promise;
        if (!active) {
          await loadingTask.destroy();
          return;
        }

        const firstPage = await loaded.getPage(1);
        const vp = firstPage.getViewport({ scale: 1 });
        if (!active) return;

        setBasePageWidth(vp.width || 612);
        setNumPages(loaded.numPages);
        setPdfDoc(loaded);
        setLoading(false);
      } catch (err) {
        if (!active) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setError(err instanceof Error ? err.message : 'Failed to load PDF document.');
        setLoading(false);
      }
    };

    loadPdf();

    return () => {
      active = false;
      controller.abort();
      if (activeBlobUrl) {
        URL.revokeObjectURL(activeBlobUrl);
      }
      if (activeLoadingTask) {
        activeLoadingTask.destroy().catch(() => {});
      }
    };
  }, [doc, category, reloadNonce]);

  const registerPageNode = useCallback((pageNumber: number, el: HTMLDivElement | null) => {
    if (el) {
      pageNodeMapRef.current.set(pageNumber, el);
    } else {
      pageNodeMapRef.current.delete(pageNumber);
    }
  }, []);

  // Track active page while scrolling
  useEffect(() => {
    const container = viewportContainerRef.current;
    if (!container || numPages === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        let bestPage: number | null = null;
        let bestRatio = 0;
        for (const entry of entries) {
          if (entry.isIntersecting && entry.intersectionRatio >= bestRatio) {
            const pg = Number((entry.target as HTMLElement).dataset.pageNumber);
            if (Number.isFinite(pg)) {
              bestRatio = entry.intersectionRatio;
              bestPage = pg;
            }
          }
        }
        if (bestPage !== null) {
          setCurrentPage(bestPage);
          setPageInput(String(bestPage));
        }
      },
      {
        root: container,
        threshold: [0.2, 0.5, 0.8],
      }
    );

    pageNodeMapRef.current.forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, [numPages, pdfDoc]);

  const scrollToPage = useCallback(
    (targetPage: number) => {
      const clamped = Math.min(Math.max(1, targetPage), Math.max(1, numPages));
      setCurrentPage(clamped);
      setPageInput(String(clamped));
      const node = pageNodeMapRef.current.get(clamped);
      if (node) {
        node.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    },
    [numPages]
  );

  const handleZoomIn = useCallback(() => {
    setZoomMode('custom');
    setCustomScale((prev) => {
      const base = zoomMode === 'fit-width' ? effectiveScale : prev;
      return Math.min(MAX_ZOOM, Math.round((base + ZOOM_STEP) * 100) / 100);
    });
  }, [zoomMode, effectiveScale]);

  const handleZoomOut = useCallback(() => {
    setZoomMode('custom');
    setCustomScale((prev) => {
      const base = zoomMode === 'fit-width' ? effectiveScale : prev;
      return Math.max(MIN_ZOOM, Math.round((base - ZOOM_STEP) * 100) / 100);
    });
  }, [zoomMode, effectiveScale]);

  const handleDownload = useCallback(async () => {
    if (!doc) return;
    try {
      const url = blobUrl ?? URL.createObjectURL(await api.fetchInstitutionalPdfBlob(category, doc.id, true));
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.original_filename || `${doc.title || doc.id}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      if (!blobUrl) {
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch {
      // handled gracefully if aborted
    }
  }, [doc, category, blobUrl]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName?.toLowerCase();
      const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select';

      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (isTyping) return;

      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        handleZoomIn();
      } else if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        handleZoomOut();
      } else if (e.key === '0') {
        e.preventDefault();
        setZoomMode('custom');
        setCustomScale(1.0);
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        scrollToPage(currentPage - 1);
      } else if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        scrollToPage(currentPage + 1);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose, handleZoomIn, handleZoomOut, scrollToPage, currentPage]);

  if (!doc) return null;

  const zoomPercent = Math.round(effectiveScale * 100);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`PDF Viewer: ${doc.title}`}
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/80 dark:bg-slate-950/90 backdrop-blur-sm"
    >
      {/* Top Interactive Toolbar */}
      <header className="shrink-0 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-3 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        {/* Document Metadata */}
        <div className="flex items-center gap-3 min-w-0 max-w-full sm:max-w-[40%]">
          <div className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200/80 dark:border-rose-800/60 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
            <FileText className="w-[18px] h-[18px]" strokeWidth={1.85} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              {doc.reference_no && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-teal-50 dark:bg-teal-950/50 text-[#006784] dark:text-teal-300 border border-teal-200 dark:border-teal-800/60 shrink-0">
                  {doc.reference_no}
                </span>
              )}
              <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {doc.date_issued} • {formatPdfFileSize(doc.file_size_bytes)}
              </span>
            </div>
            <h2
              title={doc.title}
              className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-white truncate mt-0.5"
            >
              {doc.title}
            </h2>
          </div>
        </div>

        {/* Center Page & Zoom Controls */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Page Navigation */}
          <div className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 p-0.5">
            <button
              type="button"
              onClick={() => scrollToPage(currentPage - 1)}
              disabled={numPages === 0 || currentPage <= 1}
              aria-label="Previous page"
              title="Previous page (Left Arrow)"
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const parsed = Number(pageInput);
                if (Number.isFinite(parsed)) {
                  scrollToPage(parsed);
                } else {
                  setPageInput(String(currentPage));
                }
              }}
              className="flex items-center gap-1 px-1.5 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200"
            >
              <input
                type="text"
                inputMode="numeric"
                aria-label="Current page number"
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                onBlur={() => {
                  const parsed = Number(pageInput);
                  if (Number.isFinite(parsed) && parsed >= 1 && parsed <= numPages) {
                    scrollToPage(parsed);
                  } else {
                    setPageInput(String(currentPage));
                  }
                }}
                disabled={numPages === 0}
                className="w-9 text-center py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:ring-1 focus:ring-[#006784]"
              />
              <span className="text-slate-400 dark:text-slate-500">/ {numPages || '—'}</span>
            </form>
            <button
              type="button"
              onClick={() => scrollToPage(currentPage + 1)}
              disabled={numPages === 0 || currentPage >= numPages}
              aria-label="Next page"
              title="Next page (Right Arrow)"
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Zoom Controls */}
          <div className="inline-flex items-center rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 p-0.5 gap-0.5">
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={!pdfDoc || effectiveScale <= MIN_ZOOM + 0.01}
              aria-label="Zoom out"
              title="Zoom out (-)"
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              <ZoomOut className="w-4 h-4" />
            </button>

            <select
              aria-label="Zoom level"
              value={zoomMode === 'fit-width' ? 'fit-width' : String(customScale)}
              onChange={(e) => {
                const val = e.target.value;
                if (val === 'fit-width') {
                  setZoomMode('fit-width');
                } else {
                  setZoomMode('custom');
                  setCustomScale(Number(val));
                }
              }}
              disabled={!pdfDoc}
              className="px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono tabular-nums text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#006784] cursor-pointer"
            >
              <option value="fit-width">Fit Width ({zoomPercent}%)</option>
              {ZOOM_PRESETS.map((preset) => (
                <option key={preset} value={String(preset)}>
                  {Math.round(preset * 100)}%
                </option>
              ))}
              {zoomMode === 'custom' &&
                !ZOOM_PRESETS.some((p) => Math.abs(p - customScale) < 0.001) && (
                  <option value={String(customScale)}>{zoomPercent}%</option>
                )}
            </select>

            <button
              type="button"
              onClick={handleZoomIn}
              disabled={!pdfDoc || effectiveScale >= MAX_ZOOM - 0.01}
              aria-label="Zoom in"
              title="Zoom in (+)"
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed transition-colors"
            >
              <ZoomIn className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setZoomMode('fit-width')}
              disabled={!pdfDoc}
              title="Fit page width"
              className={`hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                zoomMode === 'fit-width'
                  ? 'bg-[#006784] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700'
              }`}
            >
              <Maximize2 className="w-3 h-3" />
              Fit
            </button>
          </div>
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-2">
          {blobUrl && (
            <a
              href={blobUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              New Tab
            </a>
          )}
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#006784] hover:bg-[#004E64] text-white shadow-xs transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Download
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close PDF viewer"
            title="Close (Esc)"
            className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Scrollable PDF Canvas Stage */}
      <div
        ref={viewportContainerRef}
        className="flex-1 overflow-y-auto overflow-x-auto bg-slate-200/90 dark:bg-slate-950 p-4 sm:p-6 space-y-5"
      >
        {loading && (
          <div className="h-full min-h-[360px] flex flex-col items-center justify-center gap-3 text-slate-600 dark:text-slate-300">
            <Loader2 className="w-7 h-7 animate-spin text-[#006784] dark:text-teal-400" />
            <p className="text-xs font-medium">Loading PDF document securely...</p>
          </div>
        )}

        {error && !loading && (
          <div className="max-w-md mx-auto mt-16 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-900/50 text-center space-y-3 shadow-lg">
            <div className="w-10 h-10 rounded-full bg-rose-50 dark:bg-rose-950/60 text-rose-600 dark:text-rose-400 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Unable to Open PDF
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">{error}</p>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-[#006784] hover:bg-[#004E64] text-white cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Retry
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-xl text-xs font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}

        {!loading && !error && pdfDoc && numPages > 0 && (
          <div className="flex flex-col items-center gap-5 pb-8">
            {Array.from({ length: numPages }, (_, idx) => idx + 1).map((pg) => (
              <PdfPageCanvas
                key={pg}
                pdfDoc={pdfDoc}
                pageNumber={pg}
                scale={effectiveScale}
                isCurrent={currentPage === pg}
                onRegisterNode={registerPageNode}
              />
            ))}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
