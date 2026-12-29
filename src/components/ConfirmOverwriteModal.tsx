import { useEffect } from 'react';
import { AlertTriangle, CloudUpload, X } from 'lucide-react';
import {
  DailyEntry,
  formatChineseDate,
  summarizeEntryBrief,
} from '../utils/wellness';

interface ConfirmOverwriteModalProps {
  open: boolean;
  entry: DailyEntry | null;
  submitting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmOverwriteModal({
  open,
  entry,
  submitting,
  onCancel,
  onConfirm,
}: ConfirmOverwriteModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onCancel]);

  if (!open || !entry) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#5C4B3B]/45 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="overwrite-modal-title"
      data-testid="confirm-overwrite-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onCancel();
      }}
    >
      <div className="animate-pop-in storybook-card w-full max-w-md overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4 bg-[#FFF0E2] border-b border-[#F0C195]">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle
              className="w-5 h-5 text-[#B0561B] shrink-0"
              aria-hidden="true"
            />
            <h2
              id="overwrite-modal-title"
              className="text-base sm:text-lg font-black text-[#964912] truncate"
            >
              確認覆蓋舊日期紀錄？
            </h2>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onCancel}
            aria-label="取消覆蓋"
            className="btn-bouncy min-h-[40px] min-w-[40px] rounded-xl bg-[#FFFDFA] text-[#7E6B58] hover:text-[#5C4B3B] flex items-center justify-center shrink-0 disabled:opacity-50"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-sm leading-relaxed text-[#5C4B3B]">
            您即將把下列歷史日期的內容上傳至雲端，並覆蓋雲端{' '}
            <span className="font-mono text-xs bg-[#F5EBDE] px-1.5 py-0.5 rounded-md">
              mind_tracker_records.json
            </span>{' '}
            中<strong>這一天</strong>的紀錄（其他日期會完整保留，不受影響）。
          </p>

          <div className="rounded-2xl bg-[#FAF4EC] border-2 border-[#E5D3BC] p-4 space-y-1.5">
            <p
              data-testid="overwrite-modal-date"
              className="text-base font-black text-[#5C4B3B] tabular-nums"
            >
              {formatChineseDate(entry.date)}
            </p>
            <p
              data-testid="overwrite-modal-summary"
              className="text-sm text-[#7E6B58] leading-relaxed break-words"
            >
              {summarizeEntryBrief(entry)}
            </p>
            {entry.notes.trim() ? (
              <p className="text-xs text-[#7E6B58] pt-1.5 border-t border-dashed border-[#DEC9B1] break-words">
                備註：{entry.notes.trim()}
              </p>
            ) : null}
          </div>

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={onCancel}
              className="btn-bouncy min-h-[44px] px-4 py-2 rounded-2xl bg-[#F5EBDE] border-2 border-[#DEC9B1] text-[#5C4B3B] font-bold text-sm disabled:opacity-50"
            >
              先不要，返回修改
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={onConfirm}
              data-testid="confirm-overwrite-submit"
              className="btn-bouncy choice-lip min-h-[44px] px-5 py-2 rounded-2xl bg-[#FFD3B0] border-2 border-[#E69B5C] text-[#7D3A0C] font-bold text-sm inline-flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <CloudUpload className="w-4 h-4" aria-hidden="true" />
              {submitting ? '上傳覆蓋中……' : '確認上傳並覆蓋'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
