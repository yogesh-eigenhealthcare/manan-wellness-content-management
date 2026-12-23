import { PLATFORM_OPTIONS, type PostPlatform } from "@/types/content";

interface PlatformPickerProps {
  value: PostPlatform[];
  onChange: (value: PostPlatform[]) => void;
}

export function PlatformPicker({ value, onChange }: PlatformPickerProps) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {PLATFORM_OPTIONS.map((opt) => {
        const active = value.includes(opt.value);
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() =>
              onChange(
                active ? value.filter((v) => v !== opt.value) : [...value, opt.value]
              )
            }
            className={`h-8 rounded-full border px-3 text-xs transition-colors ${
              active
                ? "border-[var(--accent-border)] bg-[var(--accent)] font-medium text-[var(--accent-ink)]"
                : "studio-surface text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
