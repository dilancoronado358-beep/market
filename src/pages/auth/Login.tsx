import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Eye, EyeOff, Mail, Loader2, FileText, ShieldCheck, Scale, CheckCircle2 } from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Modal } from '../../components/common/Modal';
import { MARKET_BG_URL } from '../../components/common/WelcomeTransitionOverlay';
import { toast } from 'sonner';

// Iconos de redes sociales / contacto
const FacebookIcon = () => (
  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
    <path d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.991 22 12z" />
  </svg>
);

const TwitterIcon = () => (
  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
  </svg>
);

const InstagramIcon = () => (
  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
    <path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z" />
  </svg>
);

const YoutubeIcon = () => (
  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
    <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z" />
  </svg>
);

export const Login: React.FC = () => {
  const { login, resetPassword } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  // Modal de recuperación
  const [isResetOpen, setIsResetOpen] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [isResetting, setIsResetting] = useState(false);

  // Modal de Términos de Servicio y Política de Privacidad
  const [isLegalOpen, setIsLegalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<'terms' | 'privacy'>('terms');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!email.trim()) {
      setErrorMessage('Por favor ingrese su correo electrónico.');
      return;
    }

    setIsLoading(true);
    const result = await login(email, password);
    setIsLoading(false);

    if (!result.success) {
      setErrorMessage(result.error || 'Credenciales inválidas. Verifique su correo o contraseña.');
    } else {
      window.dispatchEvent(new CustomEvent('app-login-welcome'));
      toast.success('Bienvenido al Sistema de Gestión Comercial');
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetEmail) {
      toast.error('Ingrese el correo para recuperar su contraseña');
      return;
    }
    setIsResetting(true);
    const res = await resetPassword(resetEmail);
    setIsResetting(false);
    if (res.success) {
      toast.success('Se ha enviado la solicitud de recuperación a la cola de correos.');
      setIsResetOpen(false);
    } else {
      toast.error(res.error || 'No se pudo enviar el correo.');
    }
  };



  return (
    <div className="min-h-screen w-full relative flex items-center justify-center p-4 sm:p-10 lg:p-16 font-sans overflow-hidden bg-slate-950">
      {/* Imagen de fondo del supermercado con movimiento cinematográfico Ken Burns */}
      <div
        className="absolute inset-0 bg-cover bg-center bg-no-repeat animate-ken-burns"
        style={{
          backgroundImage: `url('${MARKET_BG_URL}')`,
        }}
      />

      {/* Capa de oscurecimiento elegante y cálida para alto contraste y legibilidad */}
      <div className="absolute inset-0 bg-gradient-to-r from-slate-950/85 via-slate-950/60 to-slate-950/80 backdrop-blur-[1.5px]" />

      {/* Destellos ambientales sutiles */}
      <div className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-orange-500/20 blur-3xl animate-float-orb" />
      <div
        className="pointer-events-none absolute -bottom-28 -right-20 w-[28rem] h-[28rem] rounded-full bg-cyan-500/15 blur-3xl animate-float-orb"
        style={{ animationDelay: '-5s' }}
      />

      {/* Contenedor Principal de Dos Columnas */}
      <div className="relative z-10 w-full max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-16 items-center">
        
        {/* Columna Izquierda: Mensaje de Bienvenida y Marca */}
        <div className="lg:col-span-6 space-y-4 sm:space-y-6 text-white text-left">
          {/* Logo Corporativo */}
          <div
            className="flex items-center gap-3.5 animate-hero-reveal"
            style={{ animationDelay: '60ms' }}
          >
            <div className="relative w-12 h-12 sm:w-16 sm:h-16 rounded-2xl overflow-hidden shadow-xl ring-2 ring-white/30 bg-white/10 backdrop-blur-md p-0.5 shrink-0">
              <img
                src="https://res.cloudinary.com/jellvthl/image/upload/v1794883973/ENSING_PNG_LOGO.jpg"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = '/pwa-icon-512.png';
                }}
                alt="ERP / POS Ecuador"
                className="w-full h-full object-cover rounded-xl"
              />
              <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl">
                <div className="w-1/2 h-full bg-gradient-to-r from-transparent via-white/30 to-transparent animate-sheen" />
              </div>
            </div>
            <div>
              <span className="text-lg sm:text-2xl font-black tracking-tight text-white block drop-shadow">
                ERP / POS Ecuador
              </span>
              <span className="text-[11px] sm:text-xs uppercase tracking-widest font-semibold text-orange-400">
                Sistema Comercial & SRI
              </span>
            </div>
          </div>

          {/* Gran Título Estilo Referencia */}
          <h1
            className="text-3xl sm:text-5xl lg:text-6xl font-black text-white tracking-tight leading-[1.05] drop-shadow-lg animate-hero-reveal"
            style={{ animationDelay: '140ms' }}
          >
            Bienvenido<br />
            de Nuevo
          </h1>

          {/* Párrafo Descriptivo en Español */}
          <p
            className="text-sm sm:text-base text-slate-100/90 leading-relaxed max-w-lg font-light drop-shadow animate-hero-reveal"
            style={{ animationDelay: '220ms' }}
          >
            Plataforma integral de gestión comercial, control de inventario en tiempo real, punto de venta y facturación electrónica autorizada por el SRI de Ecuador.
          </p>

          {/* Iconos de Redes / Contacto */}
          <div
            className="flex items-center gap-3 pt-3 animate-hero-reveal"
            style={{ animationDelay: '300ms' }}
          >
            <a
              href="#facebook"
              aria-label="Facebook"
              className="w-10 h-10 rounded-full bg-white/20 hover:bg-white/35 hover:-translate-y-0.5 text-white flex items-center justify-center transition-all backdrop-blur-sm shadow-md"
            >
              <FacebookIcon />
            </a>
            <a
              href="#twitter"
              aria-label="Twitter / X"
              className="w-10 h-10 rounded-full bg-white/20 hover:bg-white/35 hover:-translate-y-0.5 text-white flex items-center justify-center transition-all backdrop-blur-sm shadow-md"
            >
              <TwitterIcon />
            </a>
            <a
              href="#instagram"
              aria-label="Instagram"
              className="w-10 h-10 rounded-full bg-white/20 hover:bg-white/35 hover:-translate-y-0.5 text-white flex items-center justify-center transition-all backdrop-blur-sm shadow-md"
            >
              <InstagramIcon />
            </a>
            <a
              href="#youtube"
              aria-label="YouTube"
              className="w-10 h-10 rounded-full bg-white/20 hover:bg-white/35 hover:-translate-y-0.5 text-white flex items-center justify-center transition-all backdrop-blur-sm shadow-md"
            >
              <YoutubeIcon />
            </a>
          </div>
        </div>

        {/* Columna Derecha: Formulario de Inicio de Sesión */}
        <div
          className="lg:col-span-6 w-full max-w-md mx-auto lg:ml-auto animate-hero-reveal"
          style={{ animationDelay: '180ms' }}
        >
          <div className="space-y-6 p-6 sm:p-8 rounded-2xl bg-slate-950/45 backdrop-blur-md border border-white/15 shadow-[0_24px_64px_rgba(0,0,0,0.45)]">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight drop-shadow-md">
              Iniciar Sesión
            </h2>

            {/* Alerta de Error */}
            {errorMessage && (
              <div className="p-3.5 rounded-lg bg-rose-600/90 border border-rose-500 text-white text-xs font-medium shadow-lg animate-fade-in">
                {errorMessage}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Campo Correo Electrónico */}
              <div>
                <label className="block text-xs font-semibold text-white/95 mb-1.5 drop-shadow uppercase tracking-wider">
                  Correo Electrónico
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@erpposecuador.com"
                  required
                  className="w-full px-4 py-3 bg-white text-slate-900 rounded-md text-sm font-medium shadow-md focus:outline-none focus:ring-2 focus:ring-orange-500 border-0 placeholder:text-slate-400 transition-all"
                />
              </div>

              {/* Campo Contraseña */}
              <div>
                <label className="block text-xs font-semibold text-white/95 mb-1.5 drop-shadow uppercase tracking-wider">
                  Contraseña
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    required
                    className="w-full px-4 py-3 bg-white text-slate-900 rounded-md text-sm font-medium shadow-md focus:outline-none focus:ring-2 focus:ring-orange-500 border-0 placeholder:text-slate-400 pr-11 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 p-1"
                    title={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Recordar mi sesión */}
              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="rememberMe"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 rounded text-orange-600 focus:ring-orange-500 border-white/40 bg-white/20 checked:bg-orange-600 cursor-pointer"
                />
                <label
                  htmlFor="rememberMe"
                  className="text-xs text-white/90 font-medium cursor-pointer drop-shadow select-none"
                >
                  Recordar mi sesión
                </label>
              </div>

              {/* Botón de Inicio de Sesión Naranja con destello estético */}
              <button
                type="submit"
                disabled={isLoading}
                className="group relative overflow-hidden px-8 py-3 rounded-lg bg-gradient-to-r from-[#e05626] to-[#ea6830] hover:from-[#cf4a1c] hover:to-[#e05626] active:scale-[0.99] text-white font-bold text-sm tracking-wide shadow-lg shadow-orange-950/50 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <span className="pointer-events-none absolute inset-0 overflow-hidden rounded-lg opacity-0 group-hover:opacity-100 transition-opacity">
                  <span className="block w-1/2 h-full bg-gradient-to-r from-transparent via-white/30 to-transparent animate-sheen" />
                </span>
                <span className="relative z-10 flex items-center gap-2">
                  {isLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" /> Verificando...
                    </>
                  ) : (
                    'Iniciar Sesión Ahora'
                  )}
                </span>
              </button>

              {/* Enlace de Olvido de Contraseña */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setIsResetOpen(true)}
                  className="text-xs text-white/90 hover:text-white underline underline-offset-4 transition-colors font-medium drop-shadow"
                >
                  ¿Olvidó su contraseña?
                </button>
              </div>

              {/* Aviso Legal de Términos de Servicio y Privacidad */}
              <div className="pt-2">
                <p className="text-[11px] text-white/80 leading-relaxed drop-shadow">
                  Al iniciar sesión, usted acepta nuestros{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setLegalTab('terms');
                      setIsLegalOpen(true);
                    }}
                    className="underline text-orange-300 hover:text-white font-medium transition-colors cursor-pointer"
                  >
                    Términos de Servicio
                  </button>{' '}
                  y nuestra{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setLegalTab('privacy');
                      setIsLegalOpen(true);
                    }}
                    className="underline text-orange-300 hover:text-white font-medium transition-colors cursor-pointer"
                  >
                    Política de Privacidad
                  </button>
                  .
                </p>
              </div>
            </form>
          </div>
        </div>
      </div>

      {/* Modal de Recuperación de Contraseña */}
      <Modal
        isOpen={isResetOpen}
        onClose={() => setIsResetOpen(false)}
        title="Recuperación de Contraseña"
        subtitle="Le enviaremos un enlace seguro para restablecer su acceso"
        maxWidth="md"
        footer={
          <>
            <Button variant="secondary" onClick={() => setIsResetOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleResetPassword} isLoading={isResetting}>
              Enviar Solicitud
            </Button>
          </>
        }
      >
        <div className="space-y-4 py-2">
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Ingrese el correo electrónico registrado en su cuenta de ERP / POS Ecuador. El sistema generará una notificación interna y despachará las instrucciones a la cola de correos.
          </p>
          <Input
            label="Correo Corporativo"
            type="email"
            value={resetEmail}
            onChange={(e) => setResetEmail(e.target.value)}
            placeholder="admin@erpposecuador.com"
            leftIcon={<Mail className="w-4 h-4" />}
          />
        </div>
      </Modal>

      {/* Modal de Información Legal: Términos de Servicio y Política de Privacidad */}
      <Modal
        isOpen={isLegalOpen}
        onClose={() => setIsLegalOpen(false)}
        title={legalTab === 'terms' ? 'Términos y Condiciones de Servicio' : 'Política de Privacidad y Tratamiento de Datos'}
        subtitle="ERP / POS Ecuador — Marco Legal Comercial, Facturación Electrónica SRI y LOPDP"
        maxWidth="md"
        footer={
          <div className="w-full flex flex-col sm:flex-row items-center justify-between gap-3">
            <span className="text-[11px] text-slate-500 dark:text-slate-400 text-center sm:text-left">
              Vigencia 2026 • República del Ecuador • SRI & LOPDP
            </span>
            <Button variant="primary" onClick={() => setIsLegalOpen(false)}>
              <CheckCircle2 className="w-4 h-4 mr-1.5" />
              Entendido y Conforme
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          {/* Navegación por Pestañas */}
          <div className="flex border-b border-slate-200 dark:border-slate-700 gap-2 pb-1">
            <button
              type="button"
              onClick={() => setLegalTab('terms')}
              className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                legalTab === 'terms'
                  ? 'bg-orange-50 text-orange-700 dark:bg-orange-950/60 dark:text-orange-300 border border-orange-200 dark:border-orange-800'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <FileText className="w-4 h-4" />
              Términos de Servicio
            </button>
            <button
              type="button"
              onClick={() => setLegalTab('privacy')}
              className={`flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-all cursor-pointer ${
                legalTab === 'privacy'
                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <ShieldCheck className="w-4 h-4" />
              Política de Privacidad (LOPDP)
            </button>
          </div>

          {/* Contenido: Términos de Servicio */}
          {legalTab === 'terms' && (
            <div className="space-y-4 text-xs text-slate-700 dark:text-slate-300 leading-relaxed pr-1">
              <div className="p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 rounded-lg flex items-start gap-2.5">
                <Scale className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                <p className="text-[11px] text-amber-900 dark:text-amber-200">
                  El uso de este sistema está reservado exclusivamente para personal autorizado de la empresa o establecimiento comercial registrado bajo las regulaciones fiscales del Servicio de Rentas Internas (SRI) del Ecuador.
                </p>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 dark:text-white text-sm mb-1.5 flex items-center gap-1.5">
                  1. Objeto y Alcance del Software
                </h4>
                <p>
                  ERP / POS Ecuador es un software empresarial especializado en la gestión de puntos de venta (POS), control de inventarios, movimientos de kardex, administración de compras, clientes, cierres de caja y emisión de comprobantes electrónicos autorizados por el SRI.
                </p>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 dark:text-white text-sm mb-1.5 flex items-center gap-1.5">
                  2. Responsabilidad sobre Facturación Electrónica SRI
                </h4>
                <ul className="list-disc pl-5 space-y-1 text-slate-600 dark:text-slate-400">
                  <li>
                    <strong>Validez de comprobantes:</strong> La exactitud de los datos emitidos (RUC, razón social, tarifas de IVA 15%, 5%, 0%, retenciones y subtotales) es de entera responsabilidad tributaria del emisor registrado.
                  </li>
                  <li>
                    <strong>Custodia de Firma Electrónica (.p12):</strong> El usuario debe mantener en estricta reserva su clave de firma digital. El sistema la procesa de forma cifrada únicamente para autorizaciones ante el web service del SRI.
                  </li>
                  <li>
                    <strong>Secuenciales y Establecimientos:</strong> Los códigos de punto de emisión y establecimiento configurados deben coincidir con los registrados en el RUC ante la autoridad tributaria.
                  </li>
                </ul>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 dark:text-white text-sm mb-1.5 flex items-center gap-1.5">
                  3. Obligaciones y Seguridad de Credenciales
                </h4>
                <p>
                  Cada usuario registrado dispone de un perfil de acceso exclusivo y personal. Queda terminantemente prohibido ceder, transferir o compartir contraseñas de acceso. Toda transacción queda registrada con su respectivo identificador en el módulo de Auditoría del sistema.
                </p>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 dark:text-white text-sm mb-1.5 flex items-center gap-1.5">
                  4. Conservación de Registros y Auditoría
                </h4>
                <p>
                  Conforme al Código Tributario ecuatoriano, las facturas electrónicas, notas de crédito, retenciones y reportes de cierre de caja generados deben ser respaldados por un período mínimo de 7 años. El sistema provee herramientas de respaldo y exportación de archivos XML y RIDE autorizados.
                </p>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 dark:text-white text-sm mb-1.5 flex items-center gap-1.5">
                  5. Jurisdicción y Legislación Aplicable
                </h4>
                <p>
                  Las presentes condiciones se rigen e interpretan de acuerdo con las leyes vigentes de la República del Ecuador. Cualquier desacuerdo o litigio que surja del uso del software será sometido a los juzgados de lo civil y mercantil competentes del territorio ecuatoriano.
                </p>
              </div>
            </div>
          )}

          {/* Contenido: Política de Privacidad */}
          {legalTab === 'privacy' && (
            <div className="space-y-4 text-xs text-slate-700 dark:text-slate-300 leading-relaxed pr-1">
              <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg flex items-start gap-2.5">
                <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <p className="text-[11px] text-emerald-900 dark:text-emerald-200">
                  Este sistema procesa información de acuerdo con la <strong>Ley Orgánica de Protección de Datos Personales (LOPDP)</strong> de la República del Ecuador, garantizando la seguridad, confidencialidad e integridad de la información comercial y tributaria.
                </p>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 dark:text-white text-sm mb-1.5">
                  1. Información Recopilada y Fuentes
                </h4>
                <p className="mb-1 text-slate-600 dark:text-slate-400">
                  El sistema recopila únicamente los datos estrictamente indispensables para la operatividad comercial y contable:
                </p>
                <ul className="list-disc pl-5 space-y-1 text-slate-600 dark:text-slate-400">
                  <li><strong>Datos de Usuarios:</strong> Nombre, correo electrónico, rol funcional, horario y registros de sesión.</li>
                  <li><strong>Datos de Clientes y Proveedores:</strong> Cédula, RUC o Pasaporte, nombres o razón social, dirección, teléfono y correo electrónico para envío de facturas autorizadas (RIDE/XML).</li>
                  <li><strong>Datos Transaccionales:</strong> Detalle de compras, ventas, cobros, formas de pago y arqueos de caja.</li>
                </ul>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 dark:text-white text-sm mb-1.5">
                  2. Finalidad del Tratamiento de Datos
                </h4>
                <p className="text-slate-600 dark:text-slate-400">
                  Los datos personales y comerciales se utilizan con los siguientes propósitos legítimos:
                </p>
                <ul className="list-disc pl-5 space-y-1 text-slate-600 dark:text-slate-400 mt-1">
                  <li>Emisión y validación de comprobantes electrónicos ante los servidores del SRI.</li>
                  <li>Despacho automatizado de comprobantes digitales a los correos de los compradores.</li>
                  <li>Control interno de inventarios, márgenes comerciales y reportería financiera.</li>
                  <li>Trazabilidad y prevención de fraudes mediante el registro de auditoría.</li>
                </ul>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 dark:text-white text-sm mb-1.5">
                  3. Medidas de Seguridad y Cifrado
                </h4>
                <p className="text-slate-600 dark:text-slate-400">
                  Toda la comunicación entre su navegador y los servidores se encuentra protegida con cifrado <strong>TLS 1.3 / HTTPS</strong> de 256 bits. Las contraseñas de usuarios están protegidas con algoritmos de hashing criptográfico unidireccional y las credenciales del SRI se almacenan en bóvedas seguras.
                </p>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 dark:text-white text-sm mb-1.5">
                  4. No Cesión a Terceros
                </h4>
                <p className="text-slate-600 dark:text-slate-400">
                  Bajo ninguna circunstancia los datos registrados en este ERP serán vendidos, alquilados ni transferidos a empresas de publicidad o intermediarios no autorizados. La información solo se comparte con entidades públicas cuando la ley ecuatoriana lo exija expresamente (como el SRI).
                </p>
              </div>

              <div>
                <h4 className="font-bold text-slate-900 dark:text-white text-sm mb-1.5">
                  5. Derechos de los Titulares (Derechos ARCO)
                </h4>
                <p className="text-slate-600 dark:text-slate-400">
                  Conforme a los artículos 12 al 16 de la LOPDP, los titulares de los datos tienen derecho a solicitar el <strong>Acceso, Rectificación, Cancelación y Oposición</strong> de sus datos personales. Para ejercer estos derechos, puede dirigirse al oficial de datos de la empresa o escribir a: <span className="font-mono text-orange-600 dark:text-orange-400 font-semibold">privacidad@erpposecuador.com</span>.
                </p>
              </div>
            </div>
          )}
        </div>
      </Modal>
    </div>
  );
};
