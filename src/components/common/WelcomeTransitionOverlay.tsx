import React, { useEffect, useState, useRef } from 'react';
import { DEFAULT_LOGO_URL } from '../../lib/databaseState';
import { CheckCircle2, Sparkles } from 'lucide-react';

export const MARKET_BG_URL =
  'https://res.cloudinary.com/jellvthl/image/upload/v1796061226/pngtree-empty-shopping-basket-on-wood-table-over-grocery-store-supermarket-blur-image_15653639.jpg';

const SESSION_WELCOME_SHOWN_KEY = 'erp_pos_welcome_anim_shown_v1';

const isTestEnv = Boolean(
  (import.meta as { env?: { MODE?: string; VITEST?: unknown } })?.env?.VITEST ||
    (import.meta as { env?: { MODE?: string } })?.env?.MODE === 'test'
);

interface AppSplashScreenProps {
  message?: string;
  logoUrl?: string;
}

export const AppSplashScreen: React.FC<AppSplashScreenProps> = ({
  message = 'Cargando entorno seguro de ERP / POS Ecuador...',
  logoUrl = DEFAULT_LOGO_URL,
}) => (
  <div className="fixed inset-0 z-[100] bg-slate-950 flex flex-col items-center justify-center text-white overflow-hidden px-6">
    {/* Fondo difuminado del supermercado */}
    <div
      className="absolute inset-0 bg-cover bg-center scale-110 blur-md opacity-30 animate-ken-burns"
      style={{ backgroundImage: `url('${MARKET_BG_URL}')` }}
    />
    <div className="absolute inset-0 bg-gradient-to-br from-slate-950/90 via-slate-900/85 to-amber-950/80" />

    {/* Orbes de luz ambiental */}
    <div className="absolute -top-24 -left-24 w-80 h-80 rounded-full bg-orange-500/20 blur-3xl animate-float-orb" />
    <div
      className="absolute -bottom-24 -right-24 w-96 h-96 rounded-full bg-cyan-500/20 blur-3xl animate-float-orb"
      style={{ animationDelay: '-4s' }}
    />

    <div className="relative z-10 flex flex-col items-center text-center max-w-sm">
      {/* Medallón del logo con anillos orbitales */}
      <div className="relative flex items-center justify-center w-32 h-32 mb-6 animate-logo-pop">
        <div className="absolute inset-0 rounded-full border border-orange-400/35 border-t-orange-400 animate-ring-orbit" />
        <div className="absolute inset-2.5 rounded-full border border-cyan-400/25 border-b-cyan-300 animate-ring-orbit-reverse" />
        <div className="relative w-24 h-24 rounded-2xl overflow-hidden bg-white/10 backdrop-blur-xl p-1.5 ring-1 ring-white/25 shadow-2xl">
          <img
            src={logoUrl || DEFAULT_LOGO_URL}
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = '/pwa-icon-512.png';
            }}
            alt="ERP / POS Ecuador"
            className="w-full h-full object-contain rounded-xl"
          />
          <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
            <div className="w-1/2 h-full bg-gradient-to-r from-transparent via-white/35 to-transparent animate-sheen" />
          </div>
        </div>
      </div>

      <span className="text-[10px] font-bold uppercase tracking-[0.26em] text-orange-300/90 mb-2">
        ERP / POS ECUADOR
      </span>
      <p className="text-xs font-medium text-slate-300/90">{message}</p>

      <div className="w-48 h-1 rounded-full bg-white/10 overflow-hidden mt-5">
        <div className="h-full rounded-full bg-gradient-to-r from-orange-500 via-amber-300 to-cyan-400 animate-welcome-progress" />
      </div>
    </div>
  </div>
);

interface WelcomeTransitionOverlayProps {
  isAuthenticated: boolean;
  userName?: string;
  userRoleLabel?: string;
  logoUrl?: string;
}

export const WelcomeTransitionOverlay: React.FC<WelcomeTransitionOverlayProps> = ({
  isAuthenticated,
  userName,
  userRoleLabel,
  logoUrl = DEFAULT_LOGO_URL,
}) => {
  const [visible, setVisible] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [readyPhase, setReadyPhase] = useState(false);
  const prevAuthRef = useRef<boolean>(false);
  const timersRef = useRef<number[]>([]);

  const clearTimers = () => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
  };

  const triggerEntrance = () => {
    if (isTestEnv) return;
    clearTimers();
    setExiting(false);
    setReadyPhase(false);
    setVisible(true);

    try {
      sessionStorage.setItem(SESSION_WELCOME_SHOWN_KEY, '1');
    } catch {
      // Ignorar
    }

    const t1 = window.setTimeout(() => setReadyPhase(true), 880);
    const t2 = window.setTimeout(() => setExiting(true), 1450);
    const t3 = window.setTimeout(() => {
      setVisible(false);
      setExiting(false);
    }, 1980);

    timersRef.current = [t1, t2, t3];
  };

  useEffect(() => {
    if (isTestEnv) return;

    const wasAuth = prevAuthRef.current;
    prevAuthRef.current = isAuthenticated;

    // 1. Transición de login exitoso (no autenticado -> autenticado)
    if (!wasAuth && isAuthenticated) {
      let alreadyShownOnInitialBoot = false;
      try {
        alreadyShownOnInitialBoot = sessionStorage.getItem(SESSION_WELCOME_SHOWN_KEY) === '1';
      } catch {
        alreadyShownOnInitialBoot = false;
      }

      if (!alreadyShownOnInitialBoot) {
        triggerEntrance();
      }
    }

    // 2. Si el usuario cierra sesión, limpiar la marca para que la próxima entrada muestre la animación
    if (wasAuth && !isAuthenticated) {
      try {
        sessionStorage.removeItem(SESSION_WELCOME_SHOWN_KEY);
      } catch {
        // Ignorar
      }
    }
  }, [isAuthenticated]);

  // Escuchar evento explícito de login reciente para mostrar siempre la animación al iniciar sesión
  useEffect(() => {
    if (isTestEnv) return;
    const onLoginSuccess = () => {
      triggerEntrance();
    };
    window.addEventListener('app-login-welcome', onLoginSuccess);
    return () => {
      window.removeEventListener('app-login-welcome', onLoginSuccess);
      clearTimers();
    };
  }, []);

  if (!visible) return null;

  const firstName = (userName || 'Bienvenido').trim().split(/\s+/)[0];

  return (
    <div
      className={`fixed inset-0 z-[120] flex items-center justify-center overflow-hidden px-6 transition-all duration-500 ease-out ${
        exiting ? 'opacity-0 scale-105 pointer-events-none' : 'opacity-100 scale-100'
      }`}
      aria-live="polite"
    >
      {/* Fondo del supermercado con desenfoque suave y degradado elegante */}
      <div
        className="absolute inset-0 bg-cover bg-center scale-110 blur-md opacity-40 animate-ken-burns"
        style={{ backgroundImage: `url('${MARKET_BG_URL}')` }}
      />
      <div className="absolute inset-0 bg-gradient-to-br from-slate-950/90 via-slate-900/85 to-amber-950/80 backdrop-blur-xl" />

      {/* Luminosidad ambiental cálida y moderna */}
      <div className="absolute top-1/4 left-1/4 w-96 h-96 rounded-full bg-orange-500/20 blur-3xl animate-float-orb" />
      <div
        className="absolute bottom-1/4 right-1/4 w-96 h-96 rounded-full bg-cyan-500/20 blur-3xl animate-float-orb"
        style={{ animationDelay: '-5s' }}
      />

      {/* Contenido central */}
      <div className="relative z-10 flex flex-col items-center text-center max-w-md w-full">
        {/* Medallón animado del logo */}
        <div className="relative flex items-center justify-center w-36 h-36 mb-6 animate-logo-pop">
          <div className="absolute inset-0 rounded-full border border-orange-400/40 border-t-orange-400 border-r-amber-300/60 animate-ring-orbit" />
          <div className="absolute inset-3 rounded-full border border-cyan-400/30 border-b-cyan-300 border-l-emerald-400/50 animate-ring-orbit-reverse" />
          <div className="absolute inset-6 rounded-full bg-gradient-to-tr from-orange-500/20 to-cyan-400/20 blur-md" />

          <div className="relative w-24 h-24 rounded-2xl overflow-hidden bg-white/15 backdrop-blur-2xl p-1.5 ring-1 ring-white/30 shadow-[0_20px_50px_rgba(0,0,0,0.55)]">
            <img
              src={logoUrl || DEFAULT_LOGO_URL}
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = '/pwa-icon-512.png';
              }}
              alt="Logo Insignia ERP / POS Ecuador"
              className="w-full h-full object-contain rounded-xl"
            />
            <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
              <div className="w-1/2 h-full bg-gradient-to-r from-transparent via-white/40 to-transparent animate-sheen" />
            </div>
          </div>

          {/* Sello de verificación */}
          <div
            className={`absolute -bottom-1 right-3 w-8 h-8 rounded-full flex items-center justify-center shadow-lg transition-all duration-300 ${
              readyPhase
                ? 'bg-emerald-500 text-white scale-100 opacity-100 ring-4 ring-emerald-500/25'
                : 'bg-slate-800/80 text-orange-300 scale-90 opacity-90 ring-2 ring-white/20'
            }`}
          >
            {readyPhase ? (
              <CheckCircle2 className="w-4 h-4" />
            ) : (
              <Sparkles className="w-4 h-4 animate-pulse" />
            )}
          </div>
        </div>

        {/* Etiqueta superior */}
        <div
          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-white/15 backdrop-blur-md text-[10px] font-bold uppercase tracking-[0.22em] text-orange-300 mb-3 animate-hero-reveal"
          style={{ animationDelay: '100ms' }}
        >
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          <span>ERP / POS Ecuador • Acceso Seguro</span>
        </div>

        {/* Saludo personalizado */}
        <h2
          className="text-3xl sm:text-4xl font-black tracking-tight text-white drop-shadow-lg animate-hero-reveal"
          style={{ animationDelay: '180ms' }}
        >
          ¡Bienvenido, <span className="text-transparent bg-clip-text bg-gradient-to-r from-orange-300 via-amber-200 to-cyan-200">{firstName}</span>!
        </h2>

        {userRoleLabel && (
          <p
            className="text-xs font-semibold uppercase tracking-widest text-slate-300/90 mt-1.5 animate-hero-reveal"
            style={{ animationDelay: '240ms' }}
          >
            {userRoleLabel}
          </p>
        )}

        <p
          className="text-xs sm:text-sm text-slate-300/85 mt-3 animate-hero-reveal"
          style={{ animationDelay: '300ms' }}
        >
          {readyPhase
            ? 'Sistema listo. Ingresando a tu panel comercial...'
            : 'Sincronizando inventario, caja y facturación en tiempo real...'}
        </p>

        {/* Barra de progreso con brillo */}
        <div
          className="w-64 h-1.5 rounded-full bg-white/10 overflow-hidden mt-6 ring-1 ring-white/10 animate-hero-reveal"
          style={{ animationDelay: '340ms' }}
        >
          <div className="h-full rounded-full bg-gradient-to-r from-orange-500 via-amber-300 to-emerald-400 shadow-[0_0_16px_rgba(251,146,60,0.65)] animate-welcome-progress" />
        </div>
      </div>
    </div>
  );
};
