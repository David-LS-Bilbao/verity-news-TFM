'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { auth, getFirebaseConfigErrorMessage } from '@/lib/firebase';
import { useAuth } from '@/context/AuthContext';
import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  sendEmailVerification,
  validatePassword,
  reload,
  type User,
} from 'firebase/auth';

const MINIMUM_NEW_PASSWORD_LENGTH = 12;
const RESET_CONFIRMATION = 'Si existe una cuenta con ese correo, recibirás instrucciones para recuperar el acceso. Revisa también la carpeta de spam.';

function errorCode(error: unknown): string {
  return error && typeof error === 'object' && 'code' in error ? String(error.code) : '';
}

function authenticationError(error: unknown): string {
  const messages: Record<string, string> = {
    'auth/email-already-in-use': 'No se pudo crear la cuenta. Prueba a iniciar sesión o recuperar el acceso.',
    'auth/invalid-email': 'Introduce un correo válido.',
    'auth/operation-not-allowed': 'Este método de acceso todavía no está habilitado. Prueba con otro método.',
    'auth/weak-password': 'La contraseña no cumple los requisitos. Usa al menos 12 caracteres.',
    'auth/password-does-not-meet-requirements': 'La contraseña no cumple los requisitos de seguridad indicados.',
    'auth/user-disabled': 'No se pudo iniciar sesión. Revisa tus credenciales o recupera el acceso.',
    'auth/user-not-found': 'No se pudo iniciar sesión. Revisa tus credenciales o recupera el acceso.',
    'auth/wrong-password': 'No se pudo iniciar sesión. Revisa tus credenciales o recupera el acceso.',
    'auth/invalid-credential': 'No se pudo iniciar sesión. Revisa tus credenciales o recupera el acceso.',
    'auth/too-many-requests': 'Demasiados intentos. Espera unos minutos antes de volver a intentarlo.',
    'auth/network-request-failed': 'No se pudo conectar. Comprueba tu conexión e inténtalo de nuevo.',
    'auth/popup-closed-by-user': 'Ventana de inicio de sesión cerrada. Puedes volver a intentarlo.',
    'auth/cancelled-popup-request': 'Inicio de sesión cancelado.',
    'auth/popup-blocked': 'El navegador ha bloqueado la ventana. Permite ventanas emergentes para iniciar sesión con Google.',
    'auth/unauthorized-domain': 'Google no está disponible en esta dirección. El administrador debe autorizarla para el inicio de sesión.',
    'auth/invalid-oauth-client-id': 'El acceso con Google necesita configuración del administrador.',
    'auth/account-exists-with-different-credential': 'Usa el método con el que creaste tu cuenta antes de vincular Google.',
  };
  return messages[errorCode(error)] || 'No se pudo completar la operación. Inténtalo de nuevo.';
}

export default function LoginPage() {
  const router = useRouter();
  const { user, loading: authLoading, logout } = useAuth();
  const [isLogin, setIsLogin] = useState(true);
  const [isReset, setIsReset] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [registeredUser, setRegisteredUser] = useState<User | null>(null);
  const firebaseConfigError = getFirebaseConfigErrorMessage();
  const pendingVerification = registeredUser && !registeredUser.emailVerified
    ? registeredUser : user && !user.emailVerified ? user : null;

  useEffect(() => {
    if (!authLoading && user?.emailVerified) router.replace('/');
  }, [authLoading, user, router]);

  const changeMode = (login: boolean) => {
    setIsLogin(login);
    setIsReset(false);
    setPassword('');
    setError('');
    setNotice('');
  };

  const finishSignIn = (account: User) => {
    if (account.emailVerified) router.replace('/');
    else setRegisteredUser(account);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      if (!auth) { setError(firebaseConfigError || 'El inicio de sesión no está configurado.'); return; }
      if (isReset) {
        try {
          await sendPasswordResetEmail(auth, email.trim());
          setNotice(RESET_CONFIRMATION);
        } catch (failure) {
          // Older projects may return user-not-found despite enumeration protection.
          if (errorCode(failure) === 'auth/user-not-found') setNotice(RESET_CONFIRMATION);
          else throw failure;
        }
        return;
      }
      if (isLogin) {
        const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
        finishSignIn(credential.user);
        return;
      }
      if (password.length < MINIMUM_NEW_PASSWORD_LENGTH) {
        setError('La contraseña debe tener al menos 12 caracteres.');
        return;
      }
      const validation = await validatePassword(auth, password);
      if (!validation.isValid) {
        setError('La contraseña no cumple la política de seguridad. Usa al menos 12 caracteres y los tipos de caracteres requeridos.');
        return;
      }
      const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
      setRegisteredUser(credential.user);
      setPassword('');
      try {
        await sendEmailVerification(credential.user);
        setNotice('Te hemos enviado un correo de verificación. Abre el enlace y después comprueba la verificación aquí.');
      } catch {
        setError('Tu cuenta se ha creado, pero no se pudo enviar la verificación. Puedes volver a solicitarla.');
      }
    } catch (failure) {
      setError(authenticationError(failure));
    } finally { setLoading(false); }
  };

  const handleGoogleSignIn = async () => {
    setError(''); setNotice(''); setLoading(true);
    try {
      if (!auth) { setError(firebaseConfigError || 'El inicio de sesión no está configurado.'); return; }
      const provider = new GoogleAuthProvider();
      const credential = await signInWithPopup(auth, provider);
      finishSignIn(credential.user);
    } catch (failure) { setError(authenticationError(failure)); }
    finally { setLoading(false); }
  };

  const resendVerification = async () => {
    setError(''); setNotice(''); setLoading(true);
    try {
      if (!pendingVerification) return;
      await sendEmailVerification(pendingVerification);
      setNotice('Correo de verificación enviado. Revisa también la carpeta de spam.');
    } catch (failure) { setError(authenticationError(failure)); }
    finally { setLoading(false); }
  };

  const checkVerification = async () => {
    setError(''); setNotice(''); setLoading(true);
    try {
      if (!pendingVerification) return;
      await reload(pendingVerification);
      if (pendingVerification.emailVerified) {
        await pendingVerification.getIdToken(true);
        setRegisteredUser(null);
        router.replace('/');
      } else setNotice('El correo todavía no está verificado. Abre el enlace que te hemos enviado.');
    } catch (failure) { setError(authenticationError(failure)); }
    finally { setLoading(false); }
  };

  const useAnotherAccount = async () => {
    setError(''); setNotice(''); setLoading(true);
    try { await logout(); setRegisteredUser(null); setPassword(''); }
    catch (failure) { setError(authenticationError(failure)); }
    finally { setLoading(false); }
  };

  if (authLoading) return (
    <div className="min-h-screen bg-linear-to-br from-blue-50 via-white to-purple-50 flex items-center justify-center px-4">
      <div className="text-center"><div className="animate-spin rounded-full h-12 w-12 border-b-4 border-blue-600 mx-auto mb-4" />
        <p className="text-lg font-semibold text-gray-700">Verificando sesión...</p></div>
    </div>
  );

  return (
    <div className="min-h-screen bg-linear-to-br from-blue-50 via-white to-purple-50 flex items-center justify-center px-4 py-8">
      <div className="max-w-md w-full space-y-8">
        <div className="text-center">
          <h1 className="text-4xl font-bold bg-linear-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">Verity News</h1>
          <p className="mt-2 text-gray-600">Tu plataforma de análisis de noticias con IA</p>
        </div>
        <div className="bg-white rounded-2xl shadow-xl p-8 border border-gray-100">
          {pendingVerification ? (
            <div className="space-y-4">
              <h2 className="text-xl font-semibold text-gray-900">Verifica tu correo</h2>
              <p className="text-sm text-gray-600">Abre el enlace enviado a tu correo para confirmar que te pertenece. Puedes seguir consultando noticias mientras tanto.</p>
              <button type="button" disabled={loading} onClick={checkVerification} className="w-full rounded-lg bg-blue-600 px-4 py-3 font-medium text-white disabled:opacity-50">Ya he verificado mi correo</button>
              <button type="button" disabled={loading} onClick={resendVerification} className="w-full rounded-lg border border-gray-300 px-4 py-3 text-gray-700 disabled:opacity-50">Reenviar verificación</button>
              <button type="button" disabled={loading} onClick={useAnotherAccount} className="w-full text-sm text-blue-700 disabled:opacity-50">Usar otra cuenta</button>
              <button type="button" onClick={() => router.push('/')} className="w-full text-sm text-gray-600">Seguir leyendo noticias</button>
            </div>
          ) : (
            <>
              <div className="flex bg-gray-100 rounded-lg p-1 mb-6">
                <button type="button" disabled={loading} onClick={() => changeMode(true)} className={`flex-1 py-2 px-4 rounded-md text-sm font-medium ${isLogin ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-600'}`}>Iniciar Sesión</button>
                <button type="button" disabled={loading} onClick={() => changeMode(false)} className={`flex-1 py-2 px-4 rounded-md text-sm font-medium ${!isLogin ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-600'}`}>Registrarse</button>
              </div>
              {isReset && <h2 className="text-lg font-semibold mb-4 text-gray-900">Recuperar acceso</h2>}
              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                  <input id="email" type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500" placeholder="tu@email.com" />
                </div>
                {!isReset && <div>
                  <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1">Contraseña</label>
                  <input id="password" type="password" required autoComplete={isLogin ? 'current-password' : 'new-password'} value={password} onChange={(event) => setPassword(event.target.value)} className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500" placeholder="••••••••" minLength={isLogin ? undefined : MINIMUM_NEW_PASSWORD_LENGTH} aria-describedby={isLogin ? undefined : 'password-requirements'} />
                  {!isLogin && <p id="password-requirements" className="mt-1 text-xs text-gray-500">Mínimo 12 caracteres. Usa una contraseña larga y exclusiva para esta cuenta.</p>}
                </div>}
                <button type="submit" disabled={loading || Boolean(firebaseConfigError)} className="w-full bg-linear-to-r from-blue-600 to-purple-600 text-white py-3 rounded-lg font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed">
                  {loading ? 'Procesando...' : isReset ? 'Enviar instrucciones' : isLogin ? 'Iniciar Sesión' : 'Crear Cuenta'}
                </button>
              </form>
              {isLogin && !isReset && <button type="button" disabled={loading} onClick={() => { setIsReset(true); setError(''); setNotice(''); setPassword(''); }} className="mt-4 text-sm text-blue-700 disabled:opacity-50">¿Has olvidado tu contraseña?</button>}
              {isReset ? <button type="button" disabled={loading} onClick={() => changeMode(true)} className="mt-4 text-sm text-blue-700 disabled:opacity-50">Volver al inicio de sesión</button> : <>
                <div className="relative my-6"><div className="absolute inset-0 flex items-center"><div className="w-full border-t border-gray-200" /></div><div className="relative flex justify-center text-sm"><span className="px-4 bg-white text-gray-500">O continúa con</span></div></div>
                <button type="button" onClick={handleGoogleSignIn} disabled={loading || Boolean(firebaseConfigError)} className="w-full flex items-center justify-center gap-3 px-4 py-3 border border-gray-300 rounded-lg bg-white hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed">
                  <svg aria-hidden="true" className="w-5 h-5" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
                  </svg><span className="text-sm font-medium text-gray-700">{loading ? 'Conectando...' : 'Continuar con Google'}</span>
                </button>
              </>}
              <div className="mt-6 text-center"><button type="button" onClick={() => router.push('/')} className="text-sm text-gray-600 hover:text-gray-900">Continuar como invitado</button></div>
            </>
          )}
          {error && <div role="alert" className="mt-4 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-lg text-sm">{error}</div>}
          {notice && <div role="status" className="mt-4 bg-blue-50 border border-blue-200 text-blue-800 px-4 py-3 rounded-lg text-sm">{notice}</div>}
          {firebaseConfigError && !error && <div role="alert" className="mt-4 bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded-lg text-sm">{firebaseConfigError}</div>}
        </div>
      </div>
    </div>
  );
}
