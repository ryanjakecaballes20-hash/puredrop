import React from 'react';

interface LogoProps {
  size?: number;
  showWordmark?: boolean;
  inverted?: boolean;
  onClick?: () => void;
}

export const Logo: React.FC<LogoProps> = ({
  size = 34,
  showWordmark = true,
  inverted = false,
  onClick,
}) => {
  return (
    <div
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
      className={`inline-flex items-center gap-2.5 select-none whitespace-nowrap shrink-0 ${
        onClick ? 'cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0066E6] rounded-lg' : ''
      }`}
    >
      <svg
        width={size}
        height={size}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="pdDropGrad" x1="8" y1="4" x2="32" y2="37" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="52%" stopColor="#0066E6" />
            <stop offset="100%" stopColor="#071A33" />
          </linearGradient>
          <linearGradient id="pdWaveGrad" x1="10" y1="22" x2="30" y2="35" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#BAE6FD" stopOpacity="0.65" />
          </linearGradient>
        </defs>

        {/* Rounded square shield backdrop in deep navy */}
        <rect
          x="2"
          y="2"
          width="36"
          height="36"
          rx="10"
          fill={inverted ? '#FFFFFF' : '#071A33'}
          className={inverted ? '' : 'dark:fill-[#0E294B]'}
        />

        {/* Outer precision water drop */}
        <path
          d="M20 7.5C20 7.5 11.2 17.3 11.2 23.8C11.2 28.66 15.14 32.5 20 32.5C24.86 32.5 28.8 28.66 28.8 23.8C28.8 17.3 20 7.5 20 7.5Z"
          fill="url(#pdDropGrad)"
        />

        {/* Internal horizon water ripple */}
        <path
          d="M12.3 24.4C14.4 22.8 16.9 22.8 19.6 24.1C22.2 25.4 24.9 25.4 27.6 23.5C27.4 27.8 24.1 31.3 20 31.3C15.8 31.3 12.4 28.1 12.3 24.4Z"
          fill="url(#pdWaveGrad)"
        />

        {/* Crisp white specular droplet highlight */}
        <path
          d="M16.2 17.1C15.1 19 14.4 20.9 14.3 22.4"
          stroke="#FFFFFF"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeOpacity="0.9"
        />
      </svg>

      {showWordmark && (
        <span
          className={`font-display text-lg font-extrabold tracking-tight whitespace-nowrap shrink-0 ${
            inverted ? 'text-white' : 'text-[#071A33] dark:text-white'
          }`}
        >
          Pure <span className={inverted ? 'text-[#7DD3FC]' : 'text-[#0066E6] dark:text-[#38BDF8]'}>Drop</span>
        </span>
      )}
    </div>
  );
};
