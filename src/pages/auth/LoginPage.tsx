import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthLayout } from '@/layouts/AuthLayout';
import { FormField } from '@/components/FormField';
import { useAuth } from '@/contexts/AuthContext';

export default function LoginPage() {
  const { signIn } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [visible, setVisible] = useState(false);
  const [caps, setCaps] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    const { error: signInError } = await signIn(email, password);
    setSubmitting(false);

    if (signInError) {
      setError(signInError);
      return;
    }
    navigate('/');
  }

  return (
    <AuthLayout title="Sign in" subtitle="Welcome back to Cloud Exam System">
      <form onSubmit={handleSubmit} className="space-y-4">
        <FormField
          id="email"
          label="Email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <FormField
          id="password"
          label="Password"
          type={visible ? "text" : "password"}
          onKeyUp={e => setCaps(e.getModifierState("CapsLock"))}
          onBlur={() => setCaps(false)}
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <span role="status" style={{ fontSize: 13 }}>{caps && "Caps Lock is on"}</span>
          <button type="button" aria-controls="password" onClick={() => setVisible(!visible)}
            style={{ background: "transparent", border: 0, cursor: "pointer", fontSize: 14, fontWeight: 600, minHeight: 42, color: "inherit" }}>
            {visible ? "Hide password" : "Show password"}
          </button>
        </div>

        {error && (
          <p role="alert" className="text-sm text-red-600">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>

      <div className="mt-4 flex justify-between text-sm">
        <Link to="/register" className="text-brand-600 hover:underline">
          Create an account
        </Link>
        <Link to="/forgot-password" className="text-slate-500 hover:underline">
          Forgot password?
        </Link>
      </div>
    </AuthLayout>
  );
}
