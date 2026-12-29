import { Link } from 'react-router-dom';
import { AuthLayout } from '@/layouts/AuthLayout';

export default function ForgotPasswordPage() {
  return (
    <AuthLayout title="Get help signing in">
      <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
        Email recovery is unavailable. No reset link will be sent.
      </p>
      <ol className="my-4 list-decimal space-y-2 pl-5 text-sm text-slate-700">
        <li>Check the email you registered with and your saved passwords.</li>
        <li>If an exam is approaching, contact your exam coordinator with your registered email and exam name. Never send your password.</li>
      </ol>
      <Link to="/login" className="block rounded-lg bg-brand-600 px-4 py-3 text-center text-sm font-medium text-white">
        Back to sign in
      </Link>
    </AuthLayout>
  );
}
