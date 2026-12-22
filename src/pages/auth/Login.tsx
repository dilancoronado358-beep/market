import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Eye, EyeOff, Mail, Loader2, FileText, ShieldCheck, Scale, CheckCircle2 } from 'lucide-react';
import { Button } from '../../components/common/Button';
import { Input } from '../../components/common/Input';
import { Modal } from '../../components/common/Modal';
import { MARKET_BG_URL } from '../../components/common/WelcomeTransitionOverlay';
import { toast } from 'sonner';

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

      {/* Capa ejecutiva oscura de alto contraste para legibilidad institucional */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#060B14]/92 via-[#0A1221]/82 to-[#060B14]/92 backdrop-blur-[2px]" />

      {/* Destellos ambientales sobrios corporativos */}
      <div className="pointer-events-none absolute -top-24 -left-24 w-96 h-96 rounded-full bg-blue-900/20 blur-3xl animate-float-orb" />
      <div
        className="pointer-events-none absolute -bottom-28 -right-20 w-[28rem] h-[28rem] rounded-full bg-slate-700/15 blur-3xl animate-float-orb"
        style={{ animationDelay: '-5s' }}
      />

      {/* Contenedor Principal de Dos Columnas */}
      <div className="relative z-10 w-full max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-16 items-center">
        
        {/* Columna Izquierda: Identidad Corporativa */}
        <div className="lg:col-span-6 space-y-5 sm:space-y-6 text-white text-left">
          {/* Logo Corporativo */}
          <div
            className="flex items-center gap-3.5 animate-hero-reveal"
            style={{ animationDelay: '60ms' }}
          >
            <div className="relative w-12 h-12 sm:w-14 sm:h-14 rounded-lg overflow-hidden shadow-xl border border-white/20 bg-slate-900 shrink-0">
              <img
                src="https://res.cloudinary.com/jellvthl/image/upload/v1794883973/ENSING_PNG_LOGO.jpg"
                onError={(e) => {
                  e.currentTarget.onerror = null;
                  e.currentTarget.src = '/pwa-icon-512.png';
                }}
                alt="ERP / POS Ecuador"
                className="w-full h-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-lg">
                <div className="w-1/2 h-full bg-gradient-to-r from-transparent via-white/20 to-transparent animate-sheen" />
              </div>
            </div>
            <div>
              <span className="text-lg sm:text-xl font-semibold tracking-tight text-white block">
                ERP / POS Ecuador
              </span>
              <span className="text-[11px] uppercase tracking-[0.14em] font-medium text-blue-300">
                Plataforma Empresarial &amp; SRI
              </span>
            </div>
          </div>

          {/* Titular Institucional */}
          <h1
            className="text-3xl sm:text-4xl lg:text-5xl font-semibold text-white tracking-tight leading-[1.12] animate-hero-reveal"
            style={{ animationDelay: '140ms' }}
          >
            Gestión Comercial<br />
            de Nivel Empresarial
          </h1>

          {/* Descripción Corporativa */}
          <p
            className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-lg animate-hero-reveal"
            style={{ animationDelay: '220ms' }}
          >
            Control centralizado de punto de venta, inventario con Kardex auditable, gestión de proveedores, arqueo de caja y facturación electrónica conforme a normativa SRI.
          </p>

          {/* Indicadores de Confianza Institucional */}
          <div
            className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-white/10 max-w-lg animate-hero-reveal"
            style={{ animationDelay: '300ms' }}
          >
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-300">Aislamiento</p>
              <p className="text-xs text-slate-300">Multi-organización 100% privada</p>
            </div>
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-300">Facturación</p>
              <p className="text-xs text-slate-300">Comprobantes electrónicos SRI</p>
            </div>
            <div className="space-y-0.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-300">Auditoría</p>
              <p className="text-xs text-slate-300">Respaldo continuo en la nube</p>
            </div>
          </div>
        </div>

        {/* Columna Derecha: Panel de Acceso Corporativo */}
        <div
          className="lg:col-span-6 w-full max-w-md mx-auto lg:ml-auto animate-hero-reveal"
          style={{ animationDelay: '180ms' }}
        >
          <div className="space-y-6 p-6 sm:p-8 rounded-lg bg-[#0B1220]/90 backdrop-blur-md border border-white/15 shadow-[0_24px_64px_rgba(0,0,0,0.55)]">
            <div className="space-y-1 border-b border-white/10 pb-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-blue-400">
                Acceso Autorizado
              </p>
              <h2 className="text-2xl font-semibold text-white tracking-tight">
                Iniciar Sesión
              </h2>
            </div>

            {/* Alerta de Error */}
            {errorMessage && (
              <div className="p-3.5 rounded-md bg-rose-950/90 border border-rose-700 text-rose-100 text-xs font-medium animate-fade-in">
                {errorMessage}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Campo Correo Electrónico */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1.5 uppercase tracking-[0.08em]">
                  Correo Corporativo
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="usuario@empresa.com"
                  required
                  className="w-full px-3.5 py-2.5 bg-[#070C16] text-white rounded-md text-sm font-medium border border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 placeholder:text-slate-500 transition-colors"
                />
              </div>

              {/* Campo Contraseña */}
              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1.5 uppercase tracking-[0.08em]">
                  Contraseña
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••••••"
                    required
                    className="w-full px-3.5 py-2.5 bg-[#070C16] text-white rounded-md text-sm font-medium border border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 placeholder:text-slate-500 pr-11 transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 p-1"
                    title={showPassword ? 'Ocultar contraseña' : 'Ver contraseña'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {/* Recordar mi sesión + Olvidó contraseña */}
              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="rememberMe"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-600 bg-[#070C16] cursor-pointer"
                  />
                  <label
                    htmlFor="rememberMe"
                    className="text-xs text-slate-300 font-medium cursor-pointer select-none"
                  >
                    Recordar mi sesión
                  </label>
                </div>

                <button
                  type="button"
                  onClick={() => setIsResetOpen(true)}
                  className="text-xs text-blue-300 hover:text-white transition-colors font-medium"
                >
                  ¿Olvidó su contraseña?
                </button>
              </div>

              {/* Botón Corporativo de Acceso */}
              <button
                type="submit"
                disabled={isLoading}
                className="w-full px-6 py-2.5 rounded-md bg-[#1D4ED8] hover:bg-[#1E40AF] active:bg-[#1E3A8A] text-white font-semibold text-sm tracking-wide shadow-md border border-blue-500/40 transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" /> Verificando credenciales...
                  </>
                ) : (
                  'Ingresar al Sistema'
                )}
              </button>

              {/* Aviso Legal de Términos de Servicio y Privacidad */}
              <div className="pt-2 border-t border-white/10">
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  Al iniciar sesión, usted acepta nuestros{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setLegalTab('terms');
                      setIsLegalOpen(true);
                    }}
                    className="underline text-slate-200 hover:text-white font-medium transition-colors cursor-pointer"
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
                    className="underline text-slate-200 hover:text-white font-medium transition-colors cursor-pointer"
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
