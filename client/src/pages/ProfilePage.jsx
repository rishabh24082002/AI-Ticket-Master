import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import { useChangePasswordMutation, useUpdateProfileMutation } from '../services/authApi';
import { selectUser } from '../features/auth/authSlice';
import { passwordSchema, profileSchema } from '../utils/schemas';
import { errorMessage, formatDateTime } from '../utils/format';
import { PageHeader } from '../components/ui/PageHeader';
import { Card, CardBody, CardHeader } from '../components/ui/Card';
import { Input } from '../components/ui/Field';
import { Button } from '../components/ui/Button';
import { Avatar } from '../components/ui/Avatar';

export default function ProfilePage() {
  const user = useSelector(selectUser);
  const [updateProfile, { isLoading: saving }] = useUpdateProfileMutation();
  const [changePassword, { isLoading: changing }] = useChangePasswordMutation();

  const profileForm = useForm({ resolver: zodResolver(profileSchema), defaultValues: { name: user.name } });
  const pwForm = useForm({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const saveProfile = async (values) => {
    try {
      await updateProfile(values).unwrap();
      toast.success('Profile updated');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const savePassword = async ({ currentPassword, newPassword }) => {
    try {
      await changePassword({ currentPassword, newPassword }).unwrap();
      pwForm.reset();
      toast.success('Password changed. Other sessions were signed out.');
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Profile" description="Manage your account details and security" />
      <div className="space-y-6">
        <Card>
          <CardBody className="flex items-center gap-4">
            <Avatar name={user.name} size="lg" />
            <div>
              <p className="text-lg font-semibold">{user.name}</p>
              <p className="text-sm text-slate-500">
                {user.email} · <span className="capitalize">{user.role}</span>
              </p>
              {user.createdAt && (
                <p className="text-xs text-slate-400">Member since {formatDateTime(user.createdAt)}</p>
              )}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Personal information" />
          <CardBody>
            <form onSubmit={profileForm.handleSubmit(saveProfile)} className="space-y-4" noValidate>
              <Input
                label="Full name"
                error={profileForm.formState.errors.name?.message}
                {...profileForm.register('name')}
              />
              <Input
                label="Email"
                value={user.email}
                disabled
                hint="Contact an administrator to change your email."
                readOnly
              />
              <div className="flex justify-end">
                <Button type="submit" loading={saving}>
                  Save changes
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>

        <Card>
          <CardHeader
            title="Change password"
            subtitle="Changing your password signs you out on other devices."
          />
          <CardBody>
            <form onSubmit={pwForm.handleSubmit(savePassword)} className="space-y-4" noValidate>
              <Input
                label="Current password"
                type="password"
                autoComplete="current-password"
                error={pwForm.formState.errors.currentPassword?.message}
                {...pwForm.register('currentPassword')}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <Input
                  label="New password"
                  type="password"
                  autoComplete="new-password"
                  error={pwForm.formState.errors.newPassword?.message}
                  {...pwForm.register('newPassword')}
                />
                <Input
                  label="Confirm new password"
                  type="password"
                  autoComplete="new-password"
                  error={pwForm.formState.errors.confirmPassword?.message}
                  {...pwForm.register('confirmPassword')}
                />
              </div>
              <div className="flex justify-end">
                <Button type="submit" loading={changing}>
                  Update password
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
