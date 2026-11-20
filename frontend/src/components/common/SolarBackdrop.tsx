import React, { useId } from 'react';

/**
 * Shared atmospheric solar glow orbs and masked 40x40 architectural grid backdrop
 * used uniformly on both the login page and authenticated portal views.
 * Isolated on its own GPU compositor layer using radial gradients (no CSS blur filters)
 * so scrolling never triggers expensive backdrop repaints.
 */
export const SolarBackdrop: React.FC = () => {
  const gridPatternId = useId();

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 overflow-hidden -z-10 transform-gpu [contain:strict]"
    >
      {/* Soft Atmospheric Solar Orbs (radial gradients without blur-3xl filter passes) */}
      <div className="absolute -top-40 -right-40 w-[32rem] h-[32rem] rounded-full bg-[radial-gradient(circle,rgba(247,208,2,0.16)_0%,rgba(247,208,2,0.05)_42%,transparent_72%)] dark:bg-[radial-gradient(circle,rgba(247,208,2,0.1)_0%,rgba(247,208,2,0.03)_42%,transparent_72%)]" />
      <div className="absolute -bottom-44 -left-44 w-[36rem] h-[36rem] rounded-full bg-[radial-gradient(circle,rgba(0,103,132,0.14)_0%,rgba(0,103,132,0.04)_44%,transparent_72%)] dark:bg-[radial-gradient(circle,rgba(0,103,132,0.22)_0%,rgba(0,103,132,0.07)_44%,transparent_72%)]" />
      <div className="absolute bottom-6 left-1/4 w-[24rem] h-[24rem] rounded-full bg-[radial-gradient(circle,rgba(0,168,120,0.1)_0%,rgba(0,168,120,0.03)_45%,transparent_72%)] dark:bg-[radial-gradient(circle,rgba(0,168,120,0.14)_0%,rgba(0,168,120,0.04)_45%,transparent_72%)]" />

      {/* Architectural 40x40 Solar Grid Pattern */}
      <svg
        className="absolute inset-0 h-full w-full stroke-slate-200/75 dark:stroke-slate-800/75 [mask-image:radial-gradient(100%_100%_at_top_center,white,transparent)]"
        aria-hidden="true"
      >
        <defs>
          <pattern id={gridPatternId} width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M.5 40V.5H40" fill="none" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" strokeWidth="0" fill={`url(#${gridPatternId})`} />
      </svg>
    </div>
  );
};
