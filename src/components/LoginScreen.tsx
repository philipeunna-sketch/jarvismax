import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Info,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
} from 'lucide-react';
import { ParticleBrainCanvas } from './ParticleBrainCanvas';
import type { UserSession } from '../types/jarvis';
import { validateLoginCredentials } from '../utils/jarvisLogic';
import {
  fetchAuthStatus,
  loginWithCredentials,
  setupAdminCredentials,
  type AuthStatusResponse,
} from '../services/jarvisApi';

interface LoginScreenProps {
  onLoginSuccess: (session: UserSession) => void;
}

export function LoginScreen({ onLoginSuccess }: LoginScreenProps) {
  const [authStatus, setAuthStatus] = useState<AuthStatusResponse | null>(null);
  const [isLoadingStatus, setIsLoadingStatus] = useState(true);

  const [email, setEmail] = useState('philipeuna@gmail.com');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showForgotNotice, setShowForgotNotice] = useState(false);

  useEffect(() => {
    let active = true;
    fetchAuthStatus()
      .then((status) => {
        if (!active) return;
        setAuthStatus(status);
        setEmail(status.adminEmail);
      })
      .catch(() => {
        if (!active) return;
        setAuthStatus({
          configured: true,
          adminEmail: 'philipeuna@gmail.com',
          source: 'env',
        });
      })
      .finally(() => {
        if (active) setIsLoadingStatus(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const isFirstRunSetup = authStatus !== null && !authStatus.configured;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setServerError(null);

    const result = validateLoginCredentials(email, password);
    setEmailError(result.emailError);
    setPasswordError(result.passwordError);
    setConfirmError(null);

    if (!result.valid) return;

    if (isFirstRunSetup) {
      if (password.trim().length < 6) {
        setPasswordError('A senha deve conter pelo menos 6 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setConfirmError('A confirmação de senha não confere.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const session = isFirstRunSetup
        ? await setupAdminCredentials(email, password)
        : await loginWithCredentials(email, password);
      onLoginSuccess(session);
    } catch (error) {
      setServerError(
        error instanceof Error
          ? error.message
          : 'Não foi possível validar suas credenciais.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="min-h-screen w-full bg-[#060A12] text-slate-100 flex flex-col lg:flex-row">
      {/* Left atmospheric neural stage */}
      <section className="relative flex-1 flex flex-col justify-between p-8 lg:p-14 border-b lg:border-b-0 lg:border-r border-slate-800/70 overflow-hidden">
        <div className="relative z-10 flex items-center justify-between">
          <span className="font-display text-xl font-bold tracking-[0.22em] text-slate-100">
            JARVIS
          </span>
          <span className="text-xs font-mono text-slate-400">
            Assistente Pessoal
          </span>
        </div>

        <div className="relative my-6 lg:my-0 flex flex-col items-center justify-center">
          <div className="w-full max-w-[360px] aspect-square lg:max-w-[440px]">
            <ParticleBrainCanvas state="idle" />
          </div>
          <div className="mt-4 max-w-md text-center space-y-2">
            <h1 className="font-display text-3xl lg:text-4xl font-semibold tracking-tight text-white">
              Inteligência pessoal por voz e texto
            </h1>
            <p className="text-sm lg:text-base text-slate-400 leading-relaxed">
              Converse em tempo real por voz ou texto com saudação proativa,
              conecte sua URL Base ou Kiro IA (Claude, ChatGPT e outros modelos)
              e gere imagens e vídeos em um único painel.
            </p>
          </div>
        </div>

        <div className="relative z-10 flex flex-wrap items-center justify-center lg:justify-start gap-x-4 gap-y-1 text-xs text-slate-500">
          <span>URL Base e Kiro IA</span>
          <span aria-hidden="true">·</span>
          <span>Claude, ChatGPT, NVIDIA e Gemini</span>
          <span aria-hidden="true">·</span>
          <span>Voz Proativa e Estúdio Sora</span>
        </div>
      </section>

      {/* Right authentication panel */}
      <section className="w-full lg:w-[500px] xl:w-[540px] shrink-0 flex items-center justify-center p-6 sm:p-10 lg:p-14 bg-[#080E1A]">
        <div className="w-full max-w-md space-y-7">
          {isLoadingStatus ? (
            <div className="flex items-center gap-3 text-sm text-slate-400 py-10">
              <Loader2 className="h-4 w-4 animate-spin text-cyan-400" />
              <span>Verificando estado de autenticação...</span>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <h2 className="font-display text-2xl font-semibold text-white">
                  {isFirstRunSetup
                    ? 'Configurar acesso do administrador'
                    : 'Entrar no sistema'}
                </h2>
                <p className="text-sm text-slate-400">
                  {isFirstRunSetup
                    ? `Defina a senha inicial da conta autorizada (${authStatus.adminEmail}). A senha será protegida com hash no servidor.`
                    : 'Informe o e-mail e a senha autorizados para acessar o painel do JARVIS.'}
                </p>
              </div>

              {isFirstRunSetup && (
                <div className="rounded-xl bg-[#0D1629] border border-cyan-500/30 p-3.5 flex items-start gap-2.5 text-xs text-slate-300">
                  <ShieldCheck
                    aria-hidden="true"
                    className="h-4 w-4 text-cyan-400 shrink-0 mt-0.5"
                  />
                  <p className="leading-relaxed">
                    Primeiro acesso detectado. Esta configuração é única e pode
                    ser substituída permanentemente definindo{' '}
                    <code className="font-mono text-cyan-300">
                      JARVIS_AUTH_PASSWORD
                    </code>{' '}
                    em <strong>Settings &gt; Secrets</strong>.
                  </p>
                </div>
              )}

              <form onSubmit={handleSubmit} noValidate className="space-y-5">
                <div className="space-y-2">
                  <label
                    htmlFor="login-email"
                    className="block text-sm font-medium text-slate-200"
                  >
                    E-mail
                  </label>
                  <div className="relative">
                    <Mail
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                    />
                    <input
                      id="login-email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      placeholder="philipeuna@gmail.com"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (emailError) setEmailError(null);
                        if (serverError) setServerError(null);
                      }}
                      aria-invalid={Boolean(emailError)}
                      aria-describedby={
                        emailError ? 'login-email-error' : undefined
                      }
                      className="w-full rounded-xl bg-[#0D1526] border border-slate-700/80 pl-10 pr-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition-colors"
                    />
                  </div>
                  {emailError && (
                    <p
                      id="login-email-error"
                      role="alert"
                      className="text-xs text-rose-400"
                    >
                      {emailError}
                    </p>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="login-password"
                      className="block text-sm font-medium text-slate-200"
                    >
                      {isFirstRunSetup ? 'Definir senha' : 'Senha'}
                    </label>
                    {!isFirstRunSetup && (
                      <button
                        type="button"
                        onClick={() => setShowForgotNotice((prev) => !prev)}
                        className="text-xs font-medium text-cyan-400 hover:text-cyan-300 focus-visible:outline-none focus-visible:underline transition-colors cursor-pointer"
                      >
                        Esqueceu a senha?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock
                      aria-hidden="true"
                      className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                    />
                    <input
                      id="login-password"
                      name="password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={
                        isFirstRunSetup ? 'new-password' : 'current-password'
                      }
                      placeholder={
                        isFirstRunSetup
                          ? 'Digite sua senha de acesso'
                          : 'Digite sua senha'
                      }
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (passwordError) setPasswordError(null);
                        if (serverError) setServerError(null);
                      }}
                      aria-invalid={Boolean(passwordError)}
                      aria-describedby={
                        passwordError ? 'login-password-error' : undefined
                      }
                      className="w-full rounded-xl bg-[#0D1526] border border-slate-700/80 pl-10 pr-11 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition-colors"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={
                        showPassword ? 'Ocultar senha' : 'Mostrar senha'
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 cursor-pointer"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                  {passwordError && (
                    <p
                      id="login-password-error"
                      role="alert"
                      className="text-xs text-rose-400"
                    >
                      {passwordError}
                    </p>
                  )}
                </div>

                {isFirstRunSetup && (
                  <div className="space-y-2">
                    <label
                      htmlFor="login-password-confirm"
                      className="block text-sm font-medium text-slate-200"
                    >
                      Confirmar senha
                    </label>
                    <div className="relative">
                      <Lock
                        aria-hidden="true"
                        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                      />
                      <input
                        id="login-password-confirm"
                        name="confirmPassword"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="new-password"
                        placeholder="Repita a senha"
                        value={confirmPassword}
                        onChange={(e) => {
                          setConfirmPassword(e.target.value);
                          if (confirmError) setConfirmError(null);
                          if (serverError) setServerError(null);
                        }}
                        aria-invalid={Boolean(confirmError)}
                        aria-describedby={
                          confirmError ? 'login-confirm-error' : undefined
                        }
                        className="w-full rounded-xl bg-[#0D1526] border border-slate-700/80 pl-10 pr-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20 transition-colors"
                      />
                    </div>
                    {confirmError && (
                      <p
                        id="login-confirm-error"
                        role="alert"
                        className="text-xs text-rose-400"
                      >
                        {confirmError}
                      </p>
                    )}
                  </div>
                )}

                {serverError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3.5 flex items-start gap-2.5 text-xs text-rose-200"
                  >
                    <AlertCircle
                      aria-hidden="true"
                      className="h-4 w-4 text-rose-400 shrink-0 mt-0.5"
                    />
                    <span>{serverError}</span>
                  </div>
                )}

                {showForgotNotice && !isFirstRunSetup && (
                  <div
                    role="status"
                    className="rounded-xl bg-[#0D1629] border border-cyan-500/30 p-4 text-xs text-slate-300 space-y-2"
                  >
                    <div className="flex items-start gap-2.5">
                      <Info
                        aria-hidden="true"
                        className="h-4 w-4 text-cyan-400 shrink-0 mt-0.5"
                      />
                      <div className="space-y-1">
                        <p className="font-medium text-slate-100">
                          Redefinição de senha pelo servidor
                        </p>
                        <p className="text-slate-400 leading-relaxed">
                          Para alterar sua senha de acesso, atualize o segredo{' '}
                          <code className="font-mono text-slate-200">
                            JARVIS_AUTH_PASSWORD
                          </code>{' '}
                          no painel <strong>Settings &gt; Secrets</strong>.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full flex items-center justify-center gap-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 active:bg-cyan-500 disabled:opacity-60 text-slate-950 font-semibold text-sm py-3 px-5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#080E1A] cursor-pointer"
                >
                  {isSubmitting ? (
                    <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                  ) : null}
                  <span>
                    {isFirstRunSetup ? 'Salvar senha e entrar' : 'Entrar'}
                  </span>
                  {!isSubmitting && (
                    <ArrowRight aria-hidden="true" className="h-4 w-4" />
                  )}
                </button>
              </form>

              <div className="pt-5 border-t border-slate-800/80 text-xs text-slate-400 leading-relaxed">
                <strong className="font-medium text-slate-300">
                  Segurança de acesso:
                </strong>{' '}
                a senha é verificada exclusivamente no servidor com hash{' '}
                <code className="font-mono text-slate-300">scrypt</code> e a
                sessão utiliza token Bearer mantido apenas em memória.
              </div>
            </>
          )}
        </div>
      </section>
    </main>
  );
}
