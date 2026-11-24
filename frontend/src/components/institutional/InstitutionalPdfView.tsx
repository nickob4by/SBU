import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Calendar,
  Download,
  Eye,
  FileCheck,
  FileText,
  Filter,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  UploadCloud,
  User,
  X,
} from 'lucide-react';
import { api } from '../../api';
import { useNotification } from '../../context/NotificationContext';
import { PersonnelAccount } from '../../types/auth';
import {
  formatPdfFileSize,
  formatUploadedTimestamp,
  INSTITUTIONAL_PDF_CATEGORIES,
  InstitutionalPdfCategory,
  InstitutionalPdfDocument,
} from '../../types/institutionalPdf';
import { AdminDeleteConfirmModal } from '../common/AdminDeleteConfirmModal';
import { IconBox } from '../common/IconBox';
import {
  TABLE_BODY_CLASS,
  TableContainer,
  TableThead,
  getClickableRowProps,
  getTableRowClass,
} from '../common/TableContainer';
import { PdfUploadMetadataModal } from './PdfUploadMetadataModal';
import { PdfViewerModal } from './PdfViewerModal';

interface InstitutionalPdfViewProps {
  category: InstitutionalPdfCategory;
  currentUser?: PersonnelAccount | null;
}

type SortOption = 'date_desc' | 'date_asc' | 'title_asc';

const MAX_PDF_BYTES = 25 * 1024 * 1024;

export const InstitutionalPdfView: React.FC<InstitutionalPdfViewProps> = ({
  category,
  currentUser,
}) => {
  const notify = useNotification();
  const meta = INSTITUTIONAL_PDF_CATEGORIES[category];
  const isAdmin = Boolean(currentUser?.is_admin);
  const dropInputRef = useRef<HTMLInputElement | null>(null);

  const [documents, setDocuments] = useState<InstitutionalPdfDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedYear, setSelectedYear] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortOption>('date_desc');
  const [isDragging, setIsDragging] = useState(false);

  // Upload metadata modal state
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [stagedFile, setStagedFile] = useState<File | null>(null);

  // Viewer modal state
  const [viewerDoc, setViewerDoc] = useState<InstitutionalPdfDocument | null>(null);

  // Download spinner per doc ID
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // Admin delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<InstitutionalPdfDocument | null>(null);

  const fetchDocuments = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true);
      setLoadError(null);
      try {
        const list = await api.getInstitutionalPdfDocuments(category, signal);
        setDocuments(Array.isArray(list) ? list : []);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setLoadError(
          err instanceof Error ? err.message : 'Failed to load archived PDFs.'
        );
      } finally {
        if (!signal?.aborted) {
          setLoading(false);
        }
      }
    },
    [category]
  );

  useEffect(() => {
    const controller = new AbortController();
    void fetchDocuments(controller.signal);
    return () => controller.abort();
  }, [fetchDocuments]);

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    for (const doc of documents) {
      const yr = doc.date_issued?.slice(0, 4);
      if (yr && /^\d{4}$/.test(yr)) {
        years.add(yr);
      }
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [documents]);

  const effectiveYear =
    selectedYear === 'all' || availableYears.includes(selectedYear)
      ? selectedYear
      : 'all';

  const visibleDocuments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = documents.filter((doc) => {
      if (effectiveYear !== 'all' && !doc.date_issued.startsWith(effectiveYear)) {
        return false;
      }
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.original_filename.toLowerCase().includes(q) ||
        doc.date_issued.toLowerCase().includes(q) ||
        doc.uploaded_by_name.toLowerCase().includes(q)
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'date_asc') {
        return (
          a.date_issued.localeCompare(b.date_issued) ||
          a.uploaded_at.localeCompare(b.uploaded_at)
        );
      }
      if (sortBy === 'title_asc') {
        return (
          a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }) ||
          b.date_issued.localeCompare(a.date_issued)
        );
      }
      return (
        b.date_issued.localeCompare(a.date_issued) ||
        b.uploaded_at.localeCompare(a.uploaded_at)
      );
    });
  }, [documents, effectiveYear, searchQuery, sortBy]);

  const stageFileForUpload = (file: File | null | undefined) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      notify.error('Only .pdf documents can be archived in this repository.');
      return;
    }
    if (file.size === 0) {
      notify.error('The selected PDF file is empty.');
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      notify.error('Selected PDF exceeds the 25 MB maximum upload limit.');
      return;
    }
    setStagedFile(file);
    setUploadModalOpen(true);
  };

  const handleOpenUploadClick = () => {
    setStagedFile(null);
    setUploadModalOpen(true);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    stageFileForUpload(file);
  };

  const handleDownloadDoc = async (doc: InstitutionalPdfDocument) => {
    if (downloadingId) return;
    setDownloadingId(doc.id);
    try {
      const blob = await api.fetchInstitutionalPdfBlob(category, doc.id, true);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.original_filename || `${doc.title || doc.id}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      notify.error(
        err instanceof Error ? err.message : 'Failed to download PDF document.'
      );
    } finally {
      setDownloadingId(null);
    }
  };

  const handleConfirmAdminDelete = async (adminPassword: string) => {
    if (!deleteTarget) return;
    await api.deleteInstitutionalPdfDocument(category, deleteTarget.id, adminPassword);
    setDocuments((prev) => prev.filter((d) => d.id !== deleteTarget.id));
    notify.success(`Archived PDF "${deleteTarget.title}" permanently deleted.`);
  };

  const hasActiveFilters = Boolean(searchQuery.trim()) || effectiveYear !== 'all';

  return (
    <div className="p-5 sm:p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-4">
      {/* Header Row + Streamlined Slim Dropzone Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <IconBox variant="teal">
            <FileCheck className="w-[18px] h-[18px]" strokeWidth={1.85} />
          </IconBox>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-[15px] sm:text-base font-semibold tracking-[-0.01em] text-slate-800 dark:text-slate-100">
                {meta.title}
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-teal-50 dark:bg-teal-950/50 text-[#006784] dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/60 tabular-nums">
                {documents.length} {documents.length === 1 ? 'PDF' : 'PDFs'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 max-w-2xl">
              {meta.subtitle}
            </p>
          </div>
        </div>

        {/* Paired Slim Dropzone + Primary Upload CTA */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
          <input
            ref={dropInputRef}
            type="file"
            accept=".pdf,application/pdf"
            className="hidden"
            onChange={(e) => {
              stageFileForUpload(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <div
            role="button"
            tabIndex={0}
            aria-label={`Drop a PDF to upload to ${meta.title}`}
            onClick={() => dropInputRef.current?.click()}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                dropInputRef.current?.click();
              }
            }}
            onDragOver={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (!isDragging) setIsDragging(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setIsDragging(false);
            }}
            onDrop={handleDrop}
            className={`px-3.5 py-2 rounded-xl border border-dashed transition-colors cursor-pointer flex items-center justify-center gap-2 text-xs ${
              isDragging
                ? 'border-[#006784] dark:border-teal-400 bg-teal-50 dark:bg-teal-950/40 text-[#006784] dark:text-teal-300 font-semibold'
                : 'border-slate-300 dark:border-slate-700 hover:border-[#006784] dark:hover:border-teal-400 bg-slate-50/70 dark:bg-slate-950/40 text-slate-600 dark:text-slate-300'
            }`}
          >
            <UploadCloud className="w-4 h-4 text-[#006784] dark:text-teal-400 shrink-0" />
            <span className="whitespace-nowrap">
              {isDragging ? 'Drop PDF to archive' : 'Drop .pdf here (max 25 MB)'}
            </span>
          </div>

          <button
            type="button"
            onClick={handleOpenUploadClick}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#006784] hover:bg-[#004E64] text-white text-xs font-semibold shadow-xs transition-colors shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" strokeWidth={2.2} />
            Upload PDF
          </button>
        </div>
      </div>

      {/* Search, Year Filter, Sort Selector & Refresh Toolbar */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 flex-1">
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by title, filename, date, or uploader..."
              className="w-full pl-9 pr-8 py-2 rounded-xl text-xs bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-[#006784]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="p-1 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Year Filter Dropdown */}
          <div className="relative inline-flex items-center">
            <Filter className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
            <select
              aria-label="Filter by year issued"
              value={effectiveYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              className="w-full sm:w-auto pl-8 pr-7 py-2 rounded-xl text-xs font-medium bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#006784] cursor-pointer"
            >
              <option value="all">All Years</option>
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          {/* Sort Selector */}
          <div className="relative inline-flex items-center">
            <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 absolute left-3 pointer-events-none" />
            <select
              aria-label="Sort archived PDFs"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="w-full sm:w-auto pl-8 pr-7 py-2 rounded-xl text-xs font-medium bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-1 focus:ring-[#006784] cursor-pointer"
            >
              <option value="date_desc">Date Issued: Newest</option>
              <option value="date_asc">Date Issued: Oldest</option>
              <option value="title_asc">Title: A–Z</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-between md:justify-end gap-2.5 text-[11px] text-slate-500 dark:text-slate-400">
          <span className="tabular-nums">
            Showing <strong className="text-slate-700 dark:text-slate-200">{visibleDocuments.length}</strong> of{' '}
            {documents.length}
          </span>
          <button
            type="button"
            onClick={() => fetchDocuments()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Error State */}
      {loadError && (
        <div className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 flex items-center justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => fetchDocuments()}
            className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Searchable PDF Repository Table */}
      <TableContainer
        maxHeight="max-h-[560px]"
        tabIndex={0}
        role="region"
        aria-label={`${meta.title} table`}
      >
        <table className="w-full text-left text-xs">
          <TableThead>
            <tr>
              <th className="py-2.5 px-3.5 w-full">Document Title &amp; File</th>
              <th className="py-2.5 px-3.5 whitespace-nowrap">Date Issued</th>
              <th className="py-2.5 px-3.5 whitespace-nowrap">Archived By</th>
              <th className="py-2.5 px-3.5 text-right whitespace-nowrap">Actions</th>
            </tr>
          </TableThead>
          <tbody className={TABLE_BODY_CLASS}>
            {loading ? (
              <tr>
                <td colSpan={4} className="py-14 text-center text-slate-400 dark:text-slate-500">
                  <div className="inline-flex items-center gap-2 text-xs font-medium">
                    <Loader2 className="w-4 h-4 animate-spin text-[#006784] dark:text-teal-400" />
                    Loading archived PDFs...
                  </div>
                </td>
              </tr>
            ) : visibleDocuments.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-14 px-4 text-center">
                  <div className="max-w-md mx-auto space-y-1.5">
                    <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      {hasActiveFilters
                        ? 'No archived PDFs match your current search or year filter.'
                        : meta.emptyStateTitle}
                    </p>
                    <p className="text-[11px] text-slate-400 dark:text-slate-500">
                      {hasActiveFilters
                        ? 'Try clearing your search query or selecting All Years.'
                        : meta.emptyStateHint}
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              visibleDocuments.map((doc) => {
                const isDownloading = downloadingId === doc.id;
                return (
                  <tr
                    key={doc.id}
                    onClick={() => setViewerDoc(doc)}
                    {...getClickableRowProps(() => setViewerDoc(doc))}
                    title={`Click to view "${doc.title}"`}
                    className={`${getTableRowClass(true, false)} hover:bg-teal-50/40 dark:hover:bg-teal-950/20`}
                  >
                    <td className="py-3 px-3.5 align-top">
                      <div className="font-semibold text-slate-800 dark:text-slate-100 group-hover:text-[#006784] dark:group-hover:text-teal-300 transition-colors">
                        {doc.title}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide bg-rose-500/12 text-rose-700 dark:text-rose-300 border border-rose-500/25">
                          <FileText className="w-3 h-3" />
                          PDF
                        </span>
                        <span
                          title={doc.original_filename}
                          className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[340px]"
                        >
                          {doc.original_filename}
                        </span>
                        <span className="text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500">
                          ({formatPdfFileSize(doc.file_size_bytes)})
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-3.5 font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap align-top">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-slate-400" />
                        {doc.date_issued}
                      </span>
                    </td>
                    <td className="py-3 px-3.5 align-top whitespace-nowrap">
                      <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-200 font-medium">
                        <User className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{doc.uploaded_by_name}</span>
                      </div>
                      <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5 pl-5">
                        Uploaded {formatUploadedTimestamp(doc.uploaded_at)}
                      </div>
                    </td>
                    <td
                      className="py-3 px-3.5 text-right whitespace-nowrap align-top"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setViewerDoc(doc);
                          }}
                          aria-label={`View ${doc.title}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-[#006784] hover:bg-[#004E64] text-white transition-colors cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          View
                        </button>
                        <button
                          type="button"
                          disabled={isDownloading}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleDownloadDoc(doc);
                          }}
                          aria-label={`Download ${doc.title}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {isDownloading ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          Download
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setDeleteTarget(doc);
                            }}
                            title="Delete archived PDF (Admin only)"
                            aria-label={`Delete ${doc.title}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-rose-50 dark:bg-rose-950/40 hover:bg-rose-100 dark:hover:bg-rose-900/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </TableContainer>

      {/* Metadata Capture Modal before Finalizing PDF Upload */}
      <PdfUploadMetadataModal
        isOpen={uploadModalOpen}
        category={category}
        initialFile={stagedFile}
        onClose={() => {
          setUploadModalOpen(false);
          setStagedFile(null);
        }}
        onUploadSuccess={(created) => {
          setDocuments((prev) =>
            [created, ...prev].sort(
              (a, b) =>
                b.date_issued.localeCompare(a.date_issued) ||
                b.uploaded_at.localeCompare(a.uploaded_at)
            )
          );
          notify.success(`Archived "${created.title}".`);
        }}
      />

      {/* Full-Screen Portal PDF Viewer Modal */}
      <PdfViewerModal
        doc={viewerDoc}
        category={category}
        onClose={() => setViewerDoc(null)}
      />

      {/* Admin-Only Password-Protected Delete Confirmation Modal */}
      <AdminDeleteConfirmModal
        isOpen={Boolean(deleteTarget)}
        title={`Delete ${meta.badgeLabel}`}
        targetBadge={deleteTarget?.original_filename || ''}
        subtitle={deleteTarget?.date_issued}
        warningMessage={
          deleteTarget
            ? `You are about to permanently delete "${deleteTarget.title}" and remove its PDF file from institutional storage.\n\nThis action cannot be undone.`
            : ''
        }
        confirmLabel="Delete PDF Permanently"
        onClose={() => setDeleteTarget(null)}
        onConfirmDelete={handleConfirmAdminDelete}
      />
    </div>
  );
};
