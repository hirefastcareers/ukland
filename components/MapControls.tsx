"use client";

type Props = {
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
};

function CtrlBtn({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className="flex h-10 w-10 items-center justify-center border-b border-panel-border text-ink last:border-b-0 transition-colors hover:bg-land-hover hover:text-gold"
    >
      {children}
    </button>
  );
}

export default function MapControls({ onZoomIn, onZoomOut, onReset }: Props) {
  return (
    <div className="overflow-hidden border border-panel-border bg-panel/90 shadow-float backdrop-blur-md">
      <CtrlBtn label="Zoom in" onClick={onZoomIn}>
        <span className="text-lg leading-none" aria-hidden>
          +
        </span>
      </CtrlBtn>
      <CtrlBtn label="Zoom out" onClick={onZoomOut}>
        <span className="text-lg leading-none" aria-hidden>
          −
        </span>
      </CtrlBtn>
      <CtrlBtn label="Reset to world view" onClick={onReset}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" aria-hidden>
          <circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="1.6" />
          <path
            d="M4 12h16M12 4c2.5 2.8 2.5 13.2 0 16M12 4c-2.5 2.8-2.5 13.2 0 16"
            stroke="currentColor"
            strokeWidth="1.3"
          />
        </svg>
      </CtrlBtn>
    </div>
  );
}
