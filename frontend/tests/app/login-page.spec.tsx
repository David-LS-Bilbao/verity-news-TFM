import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import LoginPage from '@/app/login/page';

const sdk = vi.hoisted(() => ({
  auth: {}, user: null as null | { uid: string; emailVerified: boolean; getIdToken: ReturnType<typeof vi.fn> },
  loading: false, configurationError: '', replace: vi.fn(), push: vi.fn(), logout: vi.fn(),
  login: vi.fn(), register: vi.fn(), popup: vi.fn(), reset: vi.fn(), verify: vi.fn(), policy: vi.fn(), reload: vi.fn(),
}));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: sdk.replace, push: sdk.push }) }));
vi.mock('@/lib/firebase', () => ({ auth: sdk.auth, getFirebaseConfigErrorMessage: () => sdk.configurationError }));
vi.mock('@/context/AuthContext', () => ({ useAuth: () => ({ user: sdk.user, loading: sdk.loading, logout: sdk.logout }) }));
vi.mock('firebase/auth', () => ({
  signInWithEmailAndPassword: sdk.login, createUserWithEmailAndPassword: sdk.register, signInWithPopup: sdk.popup,
  GoogleAuthProvider: class GoogleAuthProvider {}, sendPasswordResetEmail: sdk.reset, sendEmailVerification: sdk.verify,
  validatePassword: sdk.policy, reload: sdk.reload,
}));
const account = (verified = true) => ({ uid: 'unit-reader', emailVerified: verified, getIdToken: vi.fn().mockResolvedValue('unit-token') });
function submit(email = 'reader@example.invalid', password = 'a-long-passphrase') {
  fireEvent.change(screen.getByLabelText('Email', { exact: true }), { target: { value: email } });
  const field = screen.queryByLabelText('Contraseña', { exact: true });
  if (field) fireEvent.change(field, { target: { value: password } });
  fireEvent.submit(document.querySelector('form')!);
}
function register() { fireEvent.click(screen.getByRole('button', { name: 'Registrarse' })); }
function reset() { fireEvent.click(screen.getByRole('button', { name: '¿Has olvidado tu contraseña?' })); }

describe('Login UI (unit Firebase doubles; no OAuth or email delivery)', () => {
  beforeEach(() => {
    vi.resetAllMocks(); sdk.user = null; sdk.loading = false; sdk.configurationError = '';
    sdk.login.mockResolvedValue({ user: account() }); sdk.register.mockResolvedValue({ user: account(false) });
    sdk.popup.mockResolvedValue({ user: account() }); sdk.policy.mockResolvedValue({ isValid: true });
    sdk.reset.mockResolvedValue(undefined); sdk.verify.mockResolvedValue(undefined); sdk.reload.mockResolvedValue(undefined);
    sdk.logout.mockResolvedValue(undefined);
  });

  it('waits for the initial auth state before displaying controls', () => {
    sdk.loading = true; render(<LoginPage />); expect(screen.getByText('Verificando sesión...')).toBeVisible();
    expect(screen.queryByLabelText('Email')).toBeNull();
  });
  it('redirects an existing verified session', () => {
    sdk.user = account(); render(<LoginPage />); expect(sdk.replace).toHaveBeenCalledWith('/');
  });
  it('signs in with an existing shorter password without applying registration policy', async () => {
    render(<LoginPage />); expect(screen.getByLabelText('Contraseña')).not.toHaveAttribute('minlength');
    submit('reader@example.invalid', 'old123');
    await waitFor(() => expect(sdk.replace).toHaveBeenCalledWith('/'));
    expect(sdk.login).toHaveBeenCalledWith(sdk.auth, 'reader@example.invalid', 'old123'); expect(sdk.policy).not.toHaveBeenCalled();
  });
  it.each(['auth/wrong-password', 'auth/user-not-found', 'auth/invalid-credential', 'auth/user-disabled'])('uses a generic login rejection for %s', async (code) => {
    sdk.login.mockRejectedValue({ code }); render(<LoginPage />); submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('Revisa tus credenciales o recupera el acceso'); expect(sdk.replace).not.toHaveBeenCalled();
  });
  it('creates an account and offers verification without an immediate redirect', async () => {
    render(<LoginPage />); register(); submit();
    expect(await screen.findByRole('heading', { name: 'Verifica tu correo' })).toBeVisible();
    await waitFor(() => expect(sdk.verify).toHaveBeenCalledOnce()); expect(sdk.policy).toHaveBeenCalledWith(sdk.auth, 'a-long-passphrase');
    expect(sdk.register).toHaveBeenCalledWith(sdk.auth, 'reader@example.invalid', 'a-long-passphrase'); expect(sdk.replace).not.toHaveBeenCalled();
  });
  it('rejects short registration passwords before calling Firebase', async () => {
    render(<LoginPage />); register(); submit('reader@example.invalid', 'short');
    expect(await screen.findByRole('alert')).toHaveTextContent('al menos 12'); expect(sdk.policy).not.toHaveBeenCalled(); expect(sdk.register).not.toHaveBeenCalled();
  });
  it('respects additional project password-policy requirements', async () => {
    sdk.policy.mockResolvedValue({ isValid: false }); render(<LoginPage />); register(); submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('política de seguridad'); expect(sdk.register).not.toHaveBeenCalled();
  });
  it('keeps the created account recoverable if sending verification fails', async () => {
    sdk.verify.mockRejectedValue({ code: 'auth/too-many-requests' }); render(<LoginPage />); register(); submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('Tu cuenta se ha creado'); expect(screen.getByRole('button', { name: 'Reenviar verificación' })).toBeVisible();
  });
  it('does not hide verification behind the automatic login redirect', async () => {
    sdk.user = account(false); render(<LoginPage />);
    expect(screen.getByRole('heading', { name: 'Verifica tu correo' })).toBeVisible(); expect(sdk.replace).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Reenviar verificación' }));
    await waitFor(() => expect(sdk.verify).toHaveBeenCalledWith(sdk.user));
  });
  it('renews the token after a genuinely verified account is reloaded', async () => {
    const current = account(false); sdk.user = current; sdk.reload.mockImplementation(async () => { current.emailVerified = true; });
    render(<LoginPage />); fireEvent.click(screen.getByRole('button', { name: 'Ya he verificado mi correo' }));
    await waitFor(() => expect(current.getIdToken).toHaveBeenCalledWith(true)); expect(sdk.replace).toHaveBeenCalledWith('/');
  });
  it('does not claim verification succeeded if Firebase still says false', async () => {
    sdk.user = account(false); render(<LoginPage />); fireEvent.click(screen.getByRole('button', { name: 'Ya he verificado mi correo' }));
    expect(await screen.findByRole('status')).toHaveTextContent('todavía no está verificado'); expect(sdk.replace).not.toHaveBeenCalled();
  });
  it('lets an unverified reader continue reading without changing API authorization', () => {
    sdk.user = account(false); render(<LoginPage />); fireEvent.click(screen.getByRole('button', { name: 'Seguir leyendo noticias' })); expect(sdk.push).toHaveBeenCalledWith('/');
  });
  it.each([undefined, 'auth/user-not-found'])('returns the same password-reset confirmation with status %s', async (code) => {
    if (code) sdk.reset.mockRejectedValue({ code }); render(<LoginPage />); reset();
    expect(screen.queryByLabelText('Contraseña')).toBeNull(); submit();
    expect(await screen.findByRole('status')).toHaveTextContent('Si existe una cuenta con ese correo'); expect(sdk.reset).toHaveBeenCalledWith(sdk.auth, 'reader@example.invalid');
  });
  it('shows a real network failure rather than falsely confirming reset delivery', async () => {
    sdk.reset.mockRejectedValue({ code: 'auth/network-request-failed' }); render(<LoginPage />); reset(); submit();
    expect(await screen.findByRole('alert')).toHaveTextContent('Comprueba tu conexión'); expect(screen.queryByRole('status')).toBeNull();
  });
  it('uses the real Google popup SDK entry point', async () => {
    render(<LoginPage />); fireEvent.click(screen.getByRole('button', { name: 'Continuar con Google' }));
    await waitFor(() => expect(sdk.replace).toHaveBeenCalledWith('/')); expect(sdk.popup).toHaveBeenCalledWith(sdk.auth, expect.anything());
  });
  it.each([
    ['auth/operation-not-allowed', 'todavía no está habilitado'], ['auth/unauthorized-domain', 'autorizarla'],
    ['auth/popup-blocked', 'ventanas emergentes'], ['auth/network-request-failed', 'Comprueba tu conexión'],
  ])('explains Google failure %s without raw provider errors', async (code, message) => {
    sdk.popup.mockRejectedValue({ code, message: 'raw secret-like error must not render' }); render(<LoginPage />);
    fireEvent.click(screen.getByRole('button', { name: 'Continuar con Google' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(message); expect(screen.queryByText(/raw secret-like/)).toBeNull(); expect(sdk.replace).not.toHaveBeenCalled();
  });
  it('disables authentication actions when explicit Firebase configuration is missing', () => {
    sdk.configurationError = 'Falta la configuración pública de Firebase'; render(<LoginPage />);
    expect(screen.getByRole('button', { name: 'Continuar con Google' })).toBeDisabled(); expect(document.querySelector('form button[type=submit]')).toBeDisabled();
  });
});
