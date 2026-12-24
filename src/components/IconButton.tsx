import type { LucideIcon } from 'lucide-react';

interface IconButtonProps {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  pressed?: boolean;
  disabled?: boolean;
}

export function IconButton({ icon: Icon, label, onClick, pressed, disabled }: IconButtonProps) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={onClick}
      className="grid size-11 shrink-0 place-items-center rounded-full text-dim active:bg-raised disabled:opacity-35 aria-pressed:text-moon"
    >
      <Icon className={`size-5 ${pressed ? 'fill-current' : ''}`} aria-hidden />
    </button>
  );
}
