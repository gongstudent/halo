import type React from "react";

export interface BentoCardProps {
  readonly children: React.ReactNode;
  readonly className?: string;
  readonly interactive?: boolean;
  readonly onClick?: () => void;
}

export function BentoCard({
  children,
  className = "",
  interactive = false,
  onClick,
}: BentoCardProps) {
  return (
    <div
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`bento-card min-w-0 text-left ${
        interactive || onClick ? "bento-card-interactive cursor-pointer" : ""
      } ${className}`}
    >
      {children}
    </div>
  );
}

export default BentoCard;
