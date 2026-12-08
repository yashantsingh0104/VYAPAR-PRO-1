import { useEffect } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { BRAND_NAME, BRAND_TAGLINE, useBrandLogo } from '../lib/brand.ts';

interface SplashScreenProps {
  onComplete: () => void;
  durationMs?: number;
}

export function SplashScreen({ onComplete, durationMs = 2500 }: SplashScreenProps) {
  const { logoUrl } = useBrandLogo();
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    const timer = window.setTimeout(onComplete, durationMs);
    return () => window.clearTimeout(timer);
  }, [onComplete, durationMs]);

  return (
    <motion.div
      key="spi-splash-screen"
      initial={{ opacity: 1 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: prefersReducedMotion ? 0.15 : 0.45, ease: [0.16, 1, 0.3, 1] } }}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-white px-6 select-none"
      role="status"
      aria-label={`${BRAND_NAME} — ${BRAND_TAGLINE}`}
    >
      <div className="flex flex-col items-center justify-center max-w-lg w-full text-center">
        <motion.div
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.93, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: prefersReducedMotion ? 0.2 : 0.7, ease: [0.16, 1, 0.3, 1] }}
          className="flex items-center justify-center w-full"
        >
          <img
            src={logoUrl}
            alt={BRAND_NAME}
            className="w-[300px] sm:w-[400px] md:w-[460px] max-w-[88vw] max-h-[54vh] h-auto object-contain select-none"
          />
        </motion.div>

        <motion.div
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scaleX: 0.3 }}
          animate={{ opacity: 1, scaleX: 1 }}
          transition={{ delay: prefersReducedMotion ? 0 : 0.35, duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          className="mt-5 h-[2px] w-32 bg-gradient-to-r from-[#0F294A] via-[#DC2626] to-[#64748B] rounded-full"
        />

        <motion.p
          initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: prefersReducedMotion ? 0 : 0.45, duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
          className="mt-3.5 font-display text-xs sm:text-sm font-semibold tracking-[0.18em] text-[#0F294A]"
        >
          {BRAND_TAGLINE}
        </motion.p>
      </div>

      {/* Subtle bottom loading bar */}
      <div className="absolute bottom-10 w-36 h-1 rounded-full bg-slate-200 overflow-hidden">
        <motion.div
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: durationMs / 1000, ease: 'linear' }}
          style={{ transformOrigin: 'left center' }}
          className="h-full w-full bg-gradient-to-r from-[#0F294A] to-[#DC2626]"
        />
      </div>
    </motion.div>
  );
}
