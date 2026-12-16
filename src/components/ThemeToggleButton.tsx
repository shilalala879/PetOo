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
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      className={`inline-flex items-center justify-center gap-2 rounded-xl border border-[#E8D3BF] bg-[#FFF9F2] px-3 py-2 text-xs font-semibold text-[#60351F] shadow-xs transition-all hover:border-[#A95025]/45 hover:bg-[#F0DCC8] dark:border-[#57402F] dark:bg-[#302016] dark:text-[#FFF1E3] dark:hover:bg-[#402B1E] cursor-pointer ${className}`}
    >
      {isDark ? (
        <>
          <Sun className="w-4 h-4 text-[#E9B78F]" />
          {!compact && <span>Light</span>}
        </>
      ) : (
        <>
          <Moon className="w-4 h-4 text-[#A95025]" />
          {!compact && <span>Dark</span>}
        </>
      )}
    </button>
  );
}
