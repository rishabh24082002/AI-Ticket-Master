import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from 'react-router';
import toast from 'react-hot-toast';
import { Sparkles } from 'lucide-react';
import { useCreateTicketMutation } from '../services/ticketsApi';
import { ticketSchema } from '../utils/schemas';
import { CATEGORIES, PRIORITIES } from '../utils/constants';
import { errorMessage } from '../utils/format';
import { PageHeader } from '../components/ui/PageHeader';
import { Card, CardBody } from '../components/ui/Card';
import { Input, Select, Textarea } from '../components/ui/Field';
import { Button } from '../components/ui/Button';

export default function NewTicketPage() {
  const navigate = useNavigate();
  const [createTicket, { isLoading }] = useCreateTicketMutation();
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(ticketSchema),
    defaultValues: { subject: '', description: '', category: '', priority: '' },
  });
  const descLength = useWatch({ control, name: 'description' })?.length ?? 0;

  const onSubmit = async (values) => {
    const body = { subject: values.subject, description: values.description };
    if (values.category) body.category = values.category;
    if (values.priority) body.priority = values.priority;
    try {
      const ticket = await createTicket(body).unwrap();
      toast.success(`Ticket ${ticket.ticketNumber} created`);
      navigate(`/tickets/${ticket._id}`);
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="New support ticket"
        description="Tell us what's going on - the more detail, the faster we can help."
      />
      <Card>
        <CardBody>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
            <Input
              label="Subject"
              placeholder="e.g. I was charged twice this month"
              error={errors.subject?.message}
              {...register('subject')}
            />
            <Textarea
              label="Description"
              rows={7}
              placeholder="What happened? What did you expect? Steps to reproduce, error messages, timestamps..."
              error={errors.description?.message}
              hint={`${descLength}/5000`}
              {...register('description')}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                label="Category (optional)"
                placeholder="Let AI decide"
                options={CATEGORIES}
                {...register('category')}
              />
              <Select
                label="Priority (optional)"
                placeholder="Let AI decide"
                options={PRIORITIES}
                {...register('priority')}
              />
            </div>
            <p className="flex items-start gap-2 rounded-lg bg-violet-50 px-3 py-2.5 text-sm text-violet-800">
              <Sparkles className="mt-0.5 h-4 w-4 shrink-0" />
              Our AI reads your ticket to route it to the right team and flag urgent issues automatically.
            </p>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => navigate(-1)}>
                Cancel
              </Button>
              <Button type="submit" loading={isLoading}>
                Submit ticket
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}
