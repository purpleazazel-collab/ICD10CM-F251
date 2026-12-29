import { useEffect, useState } from 'react';
import { Phone, Check } from 'lucide-react';
import {
  BEHAVIOR_OPTIONS,
  BehaviorKey,
  DailyEntry,
  MEDICATION_OPTIONS,
  MOOD_OPTIONS,
  MoodType,
  SLEEP_ISSUE_OPTIONS,
  SleepIssueKey,
  appendQuickTag,
  calculateCheckCount,
  calculateRawCheckCount,
  hasQuickTag,
  normalizeEntry,
  setSleepNormal,
  toggleSleepIssue,
} from '../utils/wellness';
import {
  BehaviorNoteIcon,
  CareNoteIcon,
  ExerciseSparkIcon,
  MoodCloudSunIcon,
  SleepMoonIcon,
  WarmHeartIcon,
} from './CuteIllustrations';

interface DailyFormProps {
  entry: DailyEntry;
  onChange: (next: DailyEntry) => void;
}

export function DailyForm({ entry, onChange }: DailyFormProps) {
  const [draft, setDraft] = useState<DailyEntry>(() => normalizeEntry(entry));

  // Explicit field synchronization whenever activeDate record updates via download, overwrite, import, or date switch
  useEffect(() => {
    setDraft(normalizeEntry(entry));
  }, [entry]);

  const commit = (next: DailyEntry) => {
    const normalized = normalizeEntry(next);
    setDraft(normalized);
    onChange(normalized);
  };

  const updateMood = (mood: MoodType) => {
    commit({ ...draft, mood });
  };

  const toggleBehavior = (key: BehaviorKey) => {
    const prev = draft.behaviors[key];
    commit({
      ...draft,
      behaviors: {
        ...draft.behaviors,
        [key]: { ...prev, checked: !prev.checked },
      },
    });
  };

  const updateBehaviorNote = (key: BehaviorKey, note: string) => {
    const prev = draft.behaviors[key];
    commit({
      ...draft,
      behaviors: {
        ...draft.behaviors,
        [key]: { ...prev, note },
      },
    });
  };

  const applyQuickTag = (key: BehaviorKey, tag: string) => {
    const prev = draft.behaviors[key];
    const nextNote = appendQuickTag(prev.note, tag);
    commit({
      ...draft,
      behaviors: {
        ...draft.behaviors,
        [key]: { ...prev, checked: true, note: nextNote },
      },
    });
  };

  const toggleExercised = () => {
    commit({ ...draft, exercised: !draft.exercised });
  };

  const rawCheckCount = calculateRawCheckCount(draft);
  const finalCheckCount = calculateCheckCount(draft);

  const updateBehaviorAmount = (amount: string) => {
    commit({
      ...draft,
      behaviors: {
        ...draft.behaviors,
        spending: { ...draft.behaviors.spending, amount },
      },
    });
  };

  const handleSleepNormal = () => {
    commit({
      ...draft,
      sleep: setSleepNormal(draft.sleep),
    });
  };

  const handleToggleSleepIssue = (issue: SleepIssueKey) => {
    commit({
      ...draft,
      sleep: toggleSleepIssue(draft.sleep, issue),
    });
  };

  const handleSleepHours = (raw: string) => {
    if (raw === '') {
      commit({ ...draft, sleep: { ...draft.sleep, hours: null } });
      return;
    }
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      const clamped = Math.max(0, Math.min(24, Math.round(parsed * 2) / 2));
      commit({ ...draft, sleep: { ...draft.sleep, hours: clamped } });
    }
  };

  return (
    <div className="space-y-5">
      {/* Section 1: 情緒 */}
      <section className="storybook-card p-5 sm:p-6" aria-labelledby="mood-heading">
        <div className="flex items-center gap-3 mb-4">
          <MoodCloudSunIcon className="w-11 h-11 shrink-0" />
          <div>
            <h2 id="mood-heading" className="text-lg sm:text-xl font-bold text-[#5C4B3B]">
              1. 情緒
            </h2>
            <p className="text-xs sm:text-sm text-[#7E6B58]">單選 · 挑選最貼近今天的感受</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" role="radiogroup" aria-labelledby="mood-heading">
          {MOOD_OPTIONS.map((opt) => {
            const active = draft.mood === opt.value;
            const styleMap: Record<MoodType, string> = {
              normal: active
                ? 'bg-[#DCEFFA] border-[#6BB8E2] text-[#1E5878]'
                : 'bg-[#FFFDF9] border-[#EADBC8] text-[#5C4B3B] hover:border-[#B6DCEF]',
              low: active
                ? 'bg-[#FFE2C7] border-[#ECA065] text-[#8E430F]'
                : 'bg-[#FFFDF9] border-[#EADBC8] text-[#5C4B3B] hover:border-[#F2CFAF]',
              crisis: active
                ? 'bg-[#FFD5E0] border-[#E67D9A] text-[#8A2442]'
                : 'bg-[#FFFDF9] border-[#EADBC8] text-[#5C4B3B] hover:border-[#F5B9C9]',
            };
            return (
              <button
                key={opt.value}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => updateMood(opt.value)}
                className={`btn-bouncy choice-lip min-h-[68px] px-4 py-3 rounded-2xl border-2 text-left flex flex-col justify-center ${styleMap[opt.value]}`}
              >
                <span className="flex items-center justify-between gap-2 w-full">
                  <span className="font-bold text-base">{opt.label}</span>
                  <span className="text-xs font-bold opacity-80 whitespace-nowrap shrink-0 tabular-nums">
                    {opt.points} 勾
                  </span>
                </span>
                <span className="text-xs opacity-80 mt-0.5">{opt.subtitle}</span>
              </button>
            );
          })}
        </div>

        {/* Toggle chip: 頭痛強度影響情緒 */}
        <div className="mt-3.5 pt-3.5 border-t border-dashed border-[#EADBC8] flex flex-wrap items-center gap-x-3 gap-y-2">
          <button
            type="button"
            aria-pressed={draft.moodHeadacheImpact}
            data-testid="toggle-mood-headache-impact"
            onClick={() =>
              commit({
                ...draft,
                moodHeadacheImpact: !draft.moodHeadacheImpact,
              })
            }
            className={`btn-bouncy min-h-[40px] px-3.5 py-1.5 rounded-full border-2 text-sm font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              draft.moodHeadacheImpact
                ? 'bg-[#FFE2C7] border-[#E89652] text-[#8E430F] shadow-[0_2px_0_rgba(142,67,15,0.2)]'
                : 'bg-[#FAF4EC] border-[#E5D3BC] text-[#5C4B3B] hover:border-[#D4BE9F]'
            }`}
          >
            {draft.moodHeadacheImpact ? (
              <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
            ) : (
              <span
                className="w-2.5 h-2.5 rounded-full bg-[#D9B99B] shrink-0"
                aria-hidden="true"
              />
            )}
            <span>頭痛強度影響情緒</span>
          </button>
          <p className="text-xs text-[#7E6B58] leading-relaxed">
            偏頭痛／頭痛加劇可能放大情緒波動與幻聽
          </p>
        </div>

        {/* Gentle crisis care reminder card */}
        {draft.mood === 'crisis' && (
          <div
            role="alert"
            className="animate-pop-in mt-4 p-4 sm:p-5 rounded-2xl bg-[#FFF0F4] border-2 border-[#F4A6BB] space-y-3"
          >
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <WarmHeartIcon className="w-12 h-12 shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-base sm:text-lg font-bold text-[#8A2442]">
                  你不是一個人，隨時可以找人聊聊
                </p>
                <p className="text-sm text-[#6E4551] mt-0.5">
                  此刻覺得很辛苦也沒關係，先深呼吸一口氣，願意的話也可以聯繫信任的親友或撥打 24 小時免費專線。
                </p>
              </div>
              <a
                href="tel:1925"
                className="btn-bouncy choice-lip min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#D95378] hover:bg-[#C64569] text-white font-bold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0"
              >
                <Phone className="w-4 h-4" aria-hidden="true" />
                台灣安心專線 1925
              </a>
            </div>

            <div>
              <label
                htmlFor="mood-trigger-input"
                className="block text-sm font-bold text-[#8A2442] mb-1.5"
              >
                當時的觸發事件（選填）
              </label>
              <textarea
                id="mood-trigger-input"
                rows={2}
                value={draft.moodTrigger}
                onChange={(e) => commit({ ...draft, moodTrigger: e.target.value })}
                placeholder="如果想記錄下來，可以簡單寫下剛才發生了什麼事……"
                className="w-full rounded-xl bg-[#FFFDFA] border-2 border-[#F0C2CE] px-3.5 py-2.5 text-sm text-[#5C4B3B] placeholder:text-[#A58E80] focus:border-[#D95378] focus:outline-none resize-y"
              />
            </div>
          </div>
        )}
      </section>

      {/* Section 2: 行為 */}
      <section className="storybook-card p-5 sm:p-6" aria-labelledby="behavior-heading">
        <div className="flex items-center gap-3 mb-4">
          <BehaviorNoteIcon className="w-11 h-11 shrink-0" />
          <div>
            <h2 id="behavior-heading" className="text-lg sm:text-xl font-bold text-[#5C4B3B]">
              2. 行為
            </h2>
            <p className="text-xs sm:text-sm text-[#7E6B58]">複選 · 每勾選一項計 1 勾，皆可選填補充內容</p>
          </div>
        </div>

        <div className="divide-y divide-[#F0E4D6]">
          {BEHAVIOR_OPTIONS.map((opt) => {
            const item = draft.behaviors[opt.key];
            const noteId = `behavior-note-${opt.key}`;
            return (
              <div key={opt.key} className="py-3.5 first:pt-1 last:pb-1">
                <div className="flex items-start gap-3">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={item.checked}
                    aria-labelledby={`label-${opt.key}`}
                    onClick={() => toggleBehavior(opt.key)}
                    className={`btn-bouncy mt-0.5 min-h-[44px] min-w-[44px] rounded-xl border-2 flex items-center justify-center shrink-0 ${
                      item.checked
                        ? 'bg-[#FFE2C7] border-[#E8985B] text-[#8E430F]'
                        : 'bg-[#FFFDF9] border-[#DEC9B1] text-transparent hover:border-[#E8B88E]'
                    }`}
                  >
                    <Check className="w-5 h-5 stroke-[3]" aria-hidden="true" />
                  </button>

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-baseline justify-between gap-2 min-h-[44px] pt-2.5">
                      <label
                        id={`label-${opt.key}`}
                        onClick={() => toggleBehavior(opt.key)}
                        className="text-base font-bold text-[#5C4B3B] cursor-pointer select-none"
                      >
                        {opt.label}
                      </label>
                      <span className="text-xs font-bold text-[#9C8269] whitespace-nowrap shrink-0 tabular-nums">
                        {item.checked ? '已計 1 勾' : '1 勾'}
                      </span>
                    </div>

                    <div className={opt.hasAmount ? 'grid grid-cols-1 sm:grid-cols-[1fr_170px] gap-2.5' : ''}>
                      <input
                        id={noteId}
                        type="text"
                        aria-label={`${opt.label} 內容`}
                        value={item.note}
                        onChange={(e) => updateBehaviorNote(opt.key, e.target.value)}
                        placeholder={opt.placeholder}
                        className="w-full min-h-[44px] rounded-xl bg-[#FAF4EC] border border-[#E5D3BC] px-3.5 py-2 text-sm text-[#5C4B3B] placeholder:text-[#A48F7C] focus:bg-[#FFFDFA] focus:border-[#D99D66] focus:outline-none transition-colors"
                      />

                      {opt.hasAmount && (
                        <div className="relative flex items-center">
                          <input
                            type="number"
                            inputMode="numeric"
                            min="0"
                            aria-label="亂花錢約略金額"
                            value={item.amount ?? ''}
                            onChange={(e) => updateBehaviorAmount(e.target.value)}
                            placeholder="約略金額"
                            className="w-full min-h-[44px] rounded-xl bg-[#FAF4EC] border border-[#E5D3BC] pl-3.5 pr-9 py-2 text-sm text-[#5C4B3B] placeholder:text-[#A48F7C] focus:bg-[#FFFDFA] focus:border-[#D99D66] focus:outline-none tabular-nums"
                          />
                          <span className="absolute right-3 text-xs font-bold text-[#8E7965] pointer-events-none">
                            元
                          </span>
                        </div>
                      )}
                    </div>

                    {opt.quickTags && opt.quickTags.length > 0 && (
                      <div
                        className="flex flex-wrap items-center gap-1.5 pt-0.5"
                        aria-label={`${opt.label} 常用選項`}
                      >
                        <span className="text-[11px] font-bold text-[#9C8269] mr-0.5">
                          常用：
                        </span>
                        {opt.quickTags.map((tag, idx) => {
                          const selected = hasQuickTag(item.note, tag);
                          const pastelStyles = [
                            selected
                              ? 'bg-[#DCEFFA] border-[#78BCE2] text-[#1E5878]'
                              : 'bg-[#F0F8FD] border-[#C5E3F5] text-[#2B6B8E] hover:bg-[#DCEFFA]',
                            selected
                              ? 'bg-[#FFE2C7] border-[#E8985B] text-[#8E430F]'
                              : 'bg-[#FFF3E8] border-[#F4D0B0] text-[#964912] hover:bg-[#FFE2C7]',
                            selected
                              ? 'bg-[#FFD5E0] border-[#E67D9A] text-[#8A2442]'
                              : 'bg-[#FFF0F4] border-[#F5C5D2] text-[#A03454] hover:bg-[#FFD5E0]',
                            selected
                              ? 'bg-[#D1F1E1] border-[#6CC499] text-[#1D5E40]'
                              : 'bg-[#EDF9F3] border-[#B8E6D0] text-[#236B4A] hover:bg-[#D1F1E1]',
                          ];
                          const tone = pastelStyles[idx % pastelStyles.length];
                          return (
                            <button
                              key={tag}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => applyQuickTag(opt.key, tag)}
                              className={`btn-bouncy min-h-[34px] px-3 py-1 rounded-full border text-xs font-bold whitespace-nowrap transition-colors ${tone}`}
                            >
                              {selected ? `✓ ${tag}` : `+ ${tag}`}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Section 3: 睡眠 */}
      <section className="storybook-card p-5 sm:p-6" aria-labelledby="sleep-heading">
        <div className="flex items-center gap-3 mb-4">
          <SleepMoonIcon className="w-11 h-11 shrink-0" />
          <div>
            <h2 id="sleep-heading" className="text-lg sm:text-xl font-bold text-[#5C4B3B]">
              3. 睡眠
            </h2>
            <p className="text-xs sm:text-sm text-[#7E6B58]">單選「正常」，或複選異常項目（每項計 1 勾）</p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <button
            type="button"
            role="radio"
            aria-checked={draft.sleep.normal}
            onClick={handleSleepNormal}
            className={`btn-bouncy choice-lip min-h-[54px] px-3 py-2.5 rounded-2xl border-2 text-center flex flex-col items-center justify-center ${
              draft.sleep.normal
                ? 'bg-[#D1F1E1] border-[#6CC499] text-[#1D5E40]'
                : 'bg-[#FFFDF9] border-[#EADBC8] text-[#5C4B3B] hover:border-[#A9DFC4]'
            }`}
          >
            <span className="font-bold text-sm sm:text-base whitespace-nowrap">正常</span>
            <span className="text-xs opacity-75 tabular-nums">0 勾</span>
          </button>

          {SLEEP_ISSUE_OPTIONS.map((opt) => {
            const checked = !draft.sleep.normal && draft.sleep.issues[opt.key];
            return (
              <button
                key={opt.key}
                type="button"
                role="checkbox"
                aria-checked={checked}
                onClick={() => handleToggleSleepIssue(opt.key)}
                className={`btn-bouncy choice-lip min-h-[54px] px-3 py-2.5 rounded-2xl border-2 text-center flex flex-col items-center justify-center ${
                  checked
                    ? 'bg-[#FFE2C7] border-[#E8985B] text-[#8E430F]'
                    : 'bg-[#FFFDF9] border-[#EADBC8] text-[#5C4B3B] hover:border-[#F2CFAF]'
                }`}
              >
                <span className="font-bold text-sm sm:text-base whitespace-nowrap">{opt.label}</span>
                <span className="text-xs opacity-75 tabular-nums">1 勾</span>
              </button>
            );
          })}
        </div>

        {/* Sleep hours slider + numeric input (0 checks) */}
        <div className="mt-5 pt-4 border-t border-[#F0E4D6]">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <label htmlFor="sleep-hours-range" className="text-sm font-bold text-[#5C4B3B]">
              大約睡了幾小時（不計勾）
            </label>
            <div className="flex items-center gap-2">
              <input
                id="sleep-hours-number"
                type="number"
                min="0"
                max="24"
                step="0.5"
                aria-label="睡眠時數"
                value={draft.sleep.hours ?? ''}
                onChange={(e) => handleSleepHours(e.target.value)}
                className="w-20 min-h-[40px] rounded-xl bg-[#FAF4EC] border border-[#E5D3BC] px-2.5 py-1 text-center font-bold text-sm text-[#5C4B3B] tabular-nums focus:bg-[#FFFDFA] focus:border-[#6AB3DA] focus:outline-none"
              />
              <span className="text-sm font-bold text-[#7E6B58]">小時</span>
            </div>
          </div>

          <input
            id="sleep-hours-range"
            type="range"
            min="0"
            max="16"
            step="0.5"
            value={draft.sleep.hours ?? 7}
            onChange={(e) => handleSleepHours(e.target.value)}
            className="sleep-slider w-full"
          />
          <div className="flex justify-between text-xs text-[#9C8269] mt-1 tabular-nums">
            <span>0 小時</span>
            <span>4</span>
            <span>8</span>
            <span>12</span>
            <span>16 小時</span>
          </div>
        </div>
      </section>

      {/* Exercise Offset Card (-1 check, clamped at 0) */}
      <section className="storybook-card p-5 sm:p-6" aria-labelledby="exercise-heading">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <ExerciseSparkIcon className="w-11 h-11 shrink-0" />
            <div className="min-w-0">
              <h2 id="exercise-heading" className="text-lg sm:text-xl font-bold text-[#5C4B3B]">
                運動抵消
              </h2>
              <p className="text-xs sm:text-sm text-[#7E6B58]">
                有運動就能幫身體加點分（最低為 0 勾）
              </p>
            </div>
          </div>

          <button
            type="button"
            role="checkbox"
            aria-checked={draft.exercised}
            data-testid="exercise-toggle"
            onClick={toggleExercised}
            className={`btn-bouncy choice-lip min-h-[50px] px-4 py-2.5 rounded-2xl border-2 text-sm font-bold inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 ${
              draft.exercised
                ? 'bg-[#D1F1E1] border-[#6CC499] text-[#1D5E40]'
                : 'bg-[#FFFDF9] border-[#EADBC8] text-[#5C4B3B] hover:border-[#A9DFC4]'
            }`}
          >
            <span
              className={`w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 ${
                draft.exercised
                  ? 'bg-[#FFFDFA] border-[#5BB68B] text-[#1D5E40]'
                  : 'bg-[#FAF4EC] border-[#DEC9B1] text-transparent'
              }`}
              aria-hidden="true"
            >
              <Check className="w-4 h-4 stroke-[3]" />
            </span>
            <span>今日有運動（可抵消 1 個異常勾勾）</span>
          </button>
        </div>

        {draft.exercised && (
          <p
            data-testid="exercise-offset-note"
            className="animate-pop-in mt-3 pt-3 border-t border-dashed border-[#CBE9D8] text-xs sm:text-sm font-bold text-[#236B4A] tabular-nums"
          >
            原 {rawCheckCount} 勾 → 最終 {finalCheckCount} 勾（含運動 -1 抵消）
          </p>
        )}
      </section>

      {/* Section 4: 藥物與回診備註 */}
      <section className="storybook-card p-5 sm:p-6" aria-labelledby="med-heading">
        <div className="flex items-center gap-3 mb-4">
          <CareNoteIcon className="w-11 h-11 shrink-0" />
          <div>
            <h2 id="med-heading" className="text-lg sm:text-xl font-bold text-[#5C4B3B]">
              4. 藥物與回診備註
            </h2>
            <p className="text-xs sm:text-sm text-[#7E6B58]">不計入異常勾數 · 方便回診時與醫師討論</p>
          </div>
        </div>

        <div>
          <p className="text-sm font-bold text-[#5C4B3B] mb-2.5">今日是否按時服藥</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5" role="radiogroup" aria-label="今日是否按時服藥">
            {MEDICATION_OPTIONS.map((opt) => {
              const active = draft.medication === opt.value;
              const styleMap = {
                onTime: active
                  ? 'bg-[#D1F1E1] border-[#6CC499] text-[#1D5E40]'
                  : 'bg-[#FFFDF9] border-[#EADBC8] text-[#5C4B3B] hover:border-[#A9DFC4]',
                missed: active
                  ? 'bg-[#FFE2C7] border-[#E8985B] text-[#8E430F]'
                  : 'bg-[#FFFDF9] border-[#EADBC8] text-[#5C4B3B] hover:border-[#F2CFAF]',
                sideEffect: active
                  ? 'bg-[#FFD5E0] border-[#E67D9A] text-[#8A2442]'
                  : 'bg-[#FFFDF9] border-[#EADBC8] text-[#5C4B3B] hover:border-[#F5B9C9]',
                unset: '',
              };
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() =>
                    commit({
                      ...draft,
                      medication: active ? 'unset' : opt.value,
                    })
                  }
                  className={`btn-bouncy choice-lip min-h-[48px] px-4 py-2.5 rounded-2xl border-2 text-sm font-bold whitespace-nowrap ${styleMap[opt.value]}`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4">
          <label htmlFor="daily-notes-input" className="block text-sm font-bold text-[#5C4B3B] mb-1.5">
            今日備註／想問醫生的話
          </label>
          <textarea
            id="daily-notes-input"
            rows={3}
            value={draft.notes}
            onChange={(e) => commit({ ...draft, notes: e.target.value })}
            placeholder="例如：今天下午有點頭痛、最近白天容易緊張、下次想問藥量能否微調……"
            className="w-full rounded-xl bg-[#FAF4EC] border border-[#E5D3BC] px-3.5 py-2.5 text-sm text-[#5C4B3B] placeholder:text-[#A48F7C] focus:bg-[#FFFDFA] focus:border-[#74BA99] focus:outline-none resize-y"
          />
        </div>
      </section>
    </div>
  );
}
