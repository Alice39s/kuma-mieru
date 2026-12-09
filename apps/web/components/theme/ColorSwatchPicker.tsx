'use client';

import { contrastRatio, ensureContrastHex, isValidHex, normalizeHex } from '@/utils/theme/color';
import { Button } from '@heroui/react';
import { Sparkles } from 'lucide-react';
import { useState } from 'react';
import { HexColorPicker } from 'react-colorful';

interface ColorSwatchPickerProps {
  label: string;
  value: string;
  onChange: (nextHex: string) => void;
  contrastAgainst?: string;
  fixLabel?: string;
}

export function ColorSwatchPicker({
  label,
  value,
  onChange,
  contrastAgainst,
  fixLabel = 'Fix AA',
}: ColorSwatchPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);

  const safeHex = isValidHex(value) ? normalizeHex(value) : '#3b82f6';
  const inputValue = draft ?? value;
  const isDraftInvalid = draft !== null && !isValidHex(draft);
  const ratio =
    contrastAgainst && isValidHex(contrastAgainst)
      ? contrastRatio(safeHex, normalizeHex(contrastAgainst))
      : null;
  const displayRatio = ratio === null ? null : (Math.floor(ratio * 10) / 10).toFixed(1);
  const contrastGrade = ratio === null ? null : ratio >= 7 ? 'AAA' : ratio >= 4.5 ? 'AA' : 'LOW';

  const handleInputChange = (raw: string) => {
    setDraft(raw);
    if (isValidHex(raw)) {
      onChange(normalizeHex(raw));
    }
  };

  const handleBlur = () => {
    setDraft(null);
  };

  const handleFixContrast = () => {
    if (!contrastAgainst || !isValidHex(contrastAgainst)) return;
    const fixed = ensureContrastHex(safeHex, normalizeHex(contrastAgainst), 4.5);
    setDraft(null);
    onChange(fixed);
  };

  return (
    <div className="rounded-medium border border-divider bg-content2/60 p-2.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setIsOpen(prev => !prev)}
            aria-label={label}
            aria-expanded={isOpen}
            className="h-6 w-6 shrink-0 rounded-full border border-divider shadow-xs transition-transform hover:scale-105"
            style={{ backgroundColor: safeHex }}
          />
          <span className="truncate text-xs font-medium text-foreground">{label}</span>
        </div>

        <div className="flex items-center gap-1.5">
          {ratio !== null && contrastGrade ? (
            <span
              className={`km-numeric rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                contrastGrade === 'LOW'
                  ? 'bg-warning/20 text-warning'
                  : 'bg-success/15 text-success'
              }`}
              title={`WCAG ${ratio}:1`}
            >
              {contrastGrade} {displayRatio}
            </span>
          ) : null}

          {contrastGrade === 'LOW' ? (
            <Button
              size="sm"
              variant="flat"
              color="warning"
              className="h-6 min-w-0 px-2 text-[11px]"
              startContent={<Sparkles className="h-3 w-3" />}
              onPress={handleFixContrast}
            >
              {fixLabel}
            </Button>
          ) : null}

          <input
            type="text"
            value={inputValue}
            onChange={event => handleInputChange(event.target.value)}
            onBlur={handleBlur}
            aria-label={`${label} hex`}
            aria-invalid={isDraftInvalid}
            spellCheck={false}
            className={`font-mono w-[76px] rounded-small border bg-content1 px-1.5 py-1 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
              isDraftInvalid
                ? 'border-danger focus:border-danger'
                : 'border-divider focus:border-primary'
            }`}
          />
        </div>
      </div>

      {isOpen ? (
        <div className="mt-2.5 border-t border-divider pt-2.5 [&_.react-colorful]:h-36 [&_.react-colorful]:w-full">
          <HexColorPicker
            color={safeHex}
            onChange={next => {
              setDraft(null);
              onChange(next.toLowerCase());
            }}
          />
        </div>
      ) : null}
    </div>
  );
}
