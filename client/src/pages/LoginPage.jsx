import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'react-router';
import toast from 'react-hot-toast';
import { useLoginMutation } from '../services/authApi';
import { loginSchema } from '../utils/schemas';
import { errorMessage } from '../utils/format';
import { AuthLayout } from './AuthLayout';
import { Input } from '../components/ui/Field';
import { Button } from '../components/ui/Button';

const DEMO = [
  { role: 'Admin', email: 'admin@supportiq.dev', password: 'Admin@123' },
  { role: 'Agent', email: 'priya@supportiq.dev', password: 'Agent@123' },
  { role: 'Customer', email: 'john@example.com', password: 'Customer@123' },
];

export default function LoginPage() {
  const [login, { isLoading, error }] = useLoginMutation();
  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } });

  const onSubmit = async (values) => {
    try {
      const { user } = await login(values).unwrap();
      toast.success(`Welcome back, ${user.name.split(' ')[0]}!`);
    } catch {}
  };

  const fillDemo = (d) => {
    setValue('email', d.email, { shouldValidate: true });
    setValue('password', d.password, { shouldValidate: true });
  };

  return (
    <AuthLayout title="Sign in" subtitle="Welcome back! Sign in to your support workspace.">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {error && (
          <div className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
            {errorMessage(error)}
          </div>
        )}
        <Input
          label="Email"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email')}
        />
        <Input
          label="Password"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <Button type="submit" className="w-full" size="lg" loading={isLoading}>
          Sign in
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-slate-600">
        New customer?{' '}
        <Link to="/register" className="font-medium text-brand-700 hover:underline">
          Create an account
        </Link>
      </p>

      <div className="mt-8 rounded-xl border border-dashed border-slate-300 p-4">
        <p className="text-xs font-medium tracking-wide text-slate-500 uppercase">Demo accounts</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {DEMO.map((d) => (
            <button
              key={d.role}
              type="button"
              onClick={() => fillDemo(d)}
              className="rounded-lg border border-slate-200 bg-white px-2 py-2 text-sm font-medium text-slate-700 hover:border-brand-500 hover:text-brand-700"
            >
              {d.role}
            </button>
          ))}
        </div>
      </div>
    </AuthLayout>
  );
}
