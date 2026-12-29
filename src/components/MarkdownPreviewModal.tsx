import { useEffect, useState } from 'react';
import { Check, CloudUpload, Copy, Download, X } from 'lucide-react';
import { WeeklyStats } from '../utils/wellness';

interface MarkdownPreviewModalProps {
  open: boolean;
  onClose: () => void;
  filename: string;
  content: string;
  stats: WeeklyStats;
  startDate: string;
  endDate: string;
  onDownload: () => void;
  onUpload: () => void;
  uploading: boolean;
  uploadNotice: { ok: boolean; message: string } | null;
}

export function MarkdownPreviewModal({
  open,
  onClose,
  filename,
  content,
  stats,
  startDate,
  endDate,
  onDownload,
  onUpload,
  uploading,
  uploadNotice,
}: MarkdownPreviewModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) {
      setCopied(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = content;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#5C4B3B]/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="md-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-pop-in storybook-card w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 p-5 border-b border-[#EFE3D3]">
          <div className="min-w-0">
            <h2 id="md-modal-title" className="text-lg sm:text-xl font-bold text-[#5C4B3B]">
              每週 Markdown 報表預覽
            </h2>
            <p className="text-xs sm:text-sm text-[#7E6B58] mt-1 break-all">
              檔名：{filename}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="關閉預覽視窗"
            className="btn-bouncy min-h-[44px] min-w-[44px] rounded-xl bg-[#F5EBDE] hover:bg-[#EADBC8] text-[#5C4B3B] flex items-center justify-center shrink-0"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Summary strip */}
        <div className="px-5 py-3.5 bg-[#FFF6EA] border-b border-[#EFE3D3] grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm tabular-nums">
          <div>
            <p className="text-xs text-[#7E6B58]">統計區間</p>
            <p className="font-bold text-[#5C4B3B] text-xs sm:text-sm">
              {startDate.slice(5)} ～ {endDate.slice(5)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#7E6B58]">已紀錄天數</p>
            <p className="font-bold text-[#5C4B3B]">{stats.recordedDays} / 7 天</p>
          </div>
          <div>
            <p className="text-xs text-[#7E6B58]">平均睡眠</p>
            <p className="font-bold text-[#5C4B3B]">
              {stats.avgSleepHours !== null ? `${stats.avgSleepHours} 小時` : '尚無資料'}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#7E6B58]">最高異常勾數</p>
            <p className="font-bold text-[#5C4B3B]">
              {stats.recordedDays > 0 ? `${stats.maxChecks} 勾` : '—'}
            </p>
          </div>
        </div>

        {/* Markdown text body */}
        <div className="flex-1 overflow-auto p-5 bg-[#FFFDFA]">
          <pre className="whitespace-pre overflow-x-auto text-xs sm:text-sm leading-relaxed text-[#5C4B3B] font-mono bg-[#FAF4EC] border border-[#E5D3BC] rounded-2xl p-4">
            {content}
          </pre>

          {uploadNotice && (
            <div
              role="status"
              className={`mt-3 px-4 py-2.5 rounded-xl text-sm font-bold ${
                uploadNotice.ok
                  ? 'bg-[#E8F8F0] text-[#236B4A] border border-[#96DAB8]'
                  : 'bg-[#FFEBF0] text-[#942B49] border border-[#F2A3B8]'
              }`}
            >
              {uploadNotice.message}
            </div>
          )}
        </div>

        {/* Action footer */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 p-4 sm:p-5 border-t border-[#EFE3D3] bg-[#FFFDF9]">
          <button
            type="button"
            onClick={handleCopy}
            className="btn-bouncy choice-lip min-h-[44px] px-4 py-2 rounded-2xl bg-[#FFF0C2] border-2 border-[#E6C56B] text-[#6B5215] font-bold text-sm inline-flex items-center gap-2 whitespace-nowrap"
          >
            {copied ? <Check className="w-4 h-4" aria-hidden="true" /> : <Copy className="w-4 h-4" aria-hidden="true" />}
            {copied ? '已複製內容' : '複製 Markdown'}
          </button>

          <button
            type="button"
            onClick={onDownload}
            className="btn-bouncy choice-lip min-h-[44px] px-4 py-2 rounded-2xl bg-[#DCEFFA] border-2 border-[#8DC9EA] text-[#235F80] font-bold text-sm inline-flex items-center gap-2 whitespace-nowrap"
          >
            <Download className="w-4 h-4" aria-hidden="true" />
            下載 .md 檔案
          </button>

          <button
            type="button"
            disabled={uploading}
            onClick={onUpload}
            className="btn-bouncy choice-lip min-h-[44px] px-4 py-2 rounded-2xl bg-[#B8E6D0] border-2 border-[#76C9A2] text-[#1E5C3E] font-bold text-sm inline-flex items-center gap-2 whitespace-nowrap disabled:opacity-60"
          >
            <CloudUpload className="w-4 h-4" aria-hidden="true" />
            {uploading ? '上傳中……' : '上傳至 Google 雲端硬碟'}
          </button>
        </div>
      </div>
    </div>
  );
}
