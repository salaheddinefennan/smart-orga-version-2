import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2, Lock, ShieldCheck } from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import { useSite } from '../context/SiteContext';
import { useAdminAuth } from './AdminAuthContext';

export const AdminLoginView: React.FC = () => {
  const { lang } = useSite();
  const { authState, login, claimFirstRun, requestPasswordReset } = useAdminAuth();

  const isFirstRun = Boolean(authState?.needsFirstRunSetup);
  const [email, setEmail] = useState(authState?.claimedEmail || 'contact@smartorga.ma');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetMode, setResetMode] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (resetMode) {
      setSubmitting(true);
      const res = await requestPasswordReset(email);
      setSubmitting(false);
      if (res.ok) setInfoMsg(res.message);
      else setErrorMsg(res.message);
      return;
    }

    if (isFirstRun) {
      if (password.length < 8) {
        setErrorMsg(
          lang === 'ar'
            ? 'يجب أن تتكون كلمة المرور من 8 أحرف على الأقل.'
            : 'Le mot de passe doit contenir au moins 8 caractères.',
        );
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg(
          lang === 'ar'
            ? 'كلمتا المرور غير متطابقتين.'
            : 'Les mots de passe ne correspondent pas.',
        );
        return;
      }
      setSubmitting(true);
      const res = await claimFirstRun(email, password);
      setSubmitting(false);
      if (!res.ok) setErrorMsg(res.error || 'Erreur d’initialisation.');
      return;
    }

    setSubmitting(true);
    const res = await login(email, password);
    setSubmitting(false);
    if (!res.ok) setErrorMsg(res.error || 'Identifiants invalides.');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-3">
          <div className="inline-flex justify-center">
            <BrandLogo className="h-10" />
          </div>
          <div>
            <h1 className="text-2xl font-extrabold text-slate-900">
              {isFirstRun
                ? lang === 'ar'
                  ? 'إعداد حساب المدير الأول'
                  : 'Initialisation Administrateur'
                : resetMode
                  ? lang === 'ar'
                    ? 'استعادة كلمة المرور'
                    : 'Récupération de mot de passe'
                  : lang === 'ar'
                    ? 'تسجيل الدخول للوحة التحكم'
                    : 'Espace Administration'}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {isFirstRun
                ? lang === 'ar'
                  ? 'أنشئ كلمة مرور قوية لتأمين لوحة التحكم (يتم تشفيرها على الخادم).'
                  : 'Créez votre mot de passe administrateur (haché de manière sécurisée côté serveur).'
                : authState?.mode === 'supabase'
                  ? 'Authentification Supabase Auth protégée par rôles (RBAC).'
                  : 'Accès réservé aux administrateurs Smart Orga.'}
            </p>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-6 sm:p-7 shadow-xs">
          {errorMsg && (
            <div
              role="alert"
              className="mb-4 flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-800"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {infoMsg && (
            <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-900">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{infoMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="adm-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                {lang === 'ar' ? 'البريد الإلكتروني للمدير' : 'Adresse e-mail administrateur'}
              </label>
              <input
                id="adm-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#2D73A5] focus:outline-none"
              />
            </div>

            {!resetMode && (
              <div>
                <label htmlFor="adm-pass" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {lang === 'ar' ? 'كلمة المرور' : 'Mot de passe'}
                </label>
                <input
                  id="adm-pass"
                  type="password"
                  required
                  minLength={isFirstRun ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#2D73A5] focus:outline-none"
                />
              </div>
            )}

            {isFirstRun && !resetMode && (
              <div>
                <label htmlFor="adm-pass2" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {lang === 'ar' ? 'تأكيد كلمة المرور' : 'Confirmer le mot de passe'}
                </label>
                <input
                  id="adm-pass2"
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#2D73A5] focus:outline-none"
                />
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#2D73A5] px-5 py-3 text-sm font-semibold text-white hover:bg-[#235D87] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : isFirstRun ? (
                <ShieldCheck className="w-4 h-4" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
              <span>
                {isFirstRun
                  ? lang === 'ar'
                    ? 'إنشاء وتفعيل الحساب'
                    : 'Créer le compte administrateur'
                  : resetMode
                    ? lang === 'ar'
                      ? 'إرسال رابط الاستعادة'
                      : 'Envoyer le lien de récupération'
                    : lang === 'ar'
                      ? 'تسجيل الدخول'
                      : 'Se connecter'}
              </span>
            </button>
          </form>

          {!isFirstRun && (
            <div className="mt-4 pt-4 border-t border-slate-100 text-center">
              <button
                type="button"
                onClick={() => {
                  setResetMode((v) => !v);
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className="text-xs font-medium text-[#2D73A5] hover:underline cursor-pointer"
              >
                {resetMode
                  ? lang === 'ar'
                    ? 'العودة لتسجيل الدخول'
                    : 'Retour à la connexion'
                  : lang === 'ar'
                    ? 'نسيت كلمة المرور؟'
                    : 'Mot de passe oublié ?'}
              </button>
            </div>
          )}
        </div>

        <div className="text-center">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{lang === 'ar' ? 'العودة إلى الموقع العام' : 'Retour au site public'}</span>
          </Link>
        </div>
      </div>
    </div>
  );
};
