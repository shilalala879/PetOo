import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../context/ThemeContext';

interface ThemeToggleButtonProps {
  compact?: boolean;
  className?: string;
}

export function ThemeToggleButton({ compact = false, className = '' }: ThemeToggleButtonProps) {
  const { isDark, toggleTheme } = useTheme();

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? 'Switch to light universe mode' : 'Switch to dark universe mode'}
      title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[#7151D9]/18 bg-white/85 px-3 py-2 text-xs font-semibold text-[#29243D] shadow-sm transition-all hover:border-[#7151D9]/40 hover:bg-[#E7DEFF]/60 dark:border-[#A78BFA]/25 dark:bg-[#201C35]/90 dark:text-[#F6F3FF] dark:hover:bg-[#30294B] cursor-pointer ${className}`}
    >
      {isDark ? (
        <>
          <Sun className="w-4 h-4 text-[#66D9E8]" />
          {!compact && <span>Light</span>}
        </>
      ) : (
        <>
          <Moon className="w-4 h-4 text-[#7151D9]" />
          {!compact && <span>Dark</span>}
        </>
      )}
    </button>
  );
}
