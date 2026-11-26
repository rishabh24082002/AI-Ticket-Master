import { Headset, MessagesSquare, ShieldCheck, Sparkles } from 'lucide-react';

const FEATURES = [
  { icon: Sparkles, text: 'AI triage: category, priority & sentiment on every ticket' },
  { icon: MessagesSquare, text: 'Real-time conversations with typing indicators' },
  { icon: ShieldCheck, text: 'Role-based access for admins, agents and customers' },
];

export function AuthLayout({ title, subtitle, children }) {
  return (
    <div className="grid min-h-full lg:grid-cols-2">
      <div className="hidden flex-col justify-between bg-gradient-to-br from-brand-700 to-indigo-900 p-12 text-white lg:flex">
        <div className="flex items-center gap-2 text-xl font-semibold">
          <Headset className="h-7 w-7" /> SupportIQ
        </div>
        <div>
          <h2 className="text-3xl leading-tight font-semibold">
            Customer support,
            <br />
            with intelligence built in.
          </h2>
          <ul className="mt-8 space-y-4">
            {FEATURES.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-blue-100">
                <span className="rounded-lg bg-white/10 p-2">
                  <Icon className="h-5 w-5" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-sm text-blue-200">© {new Date().getFullYear()} SupportIQ</p>
      </div>
      <div className="flex items-center justify-center px-4 py-12 sm:px-8">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-2 text-lg font-semibold lg:hidden">
            <span className="rounded-lg bg-brand-600 p-1.5 text-white">
              <Headset className="h-5 w-5" />
            </span>
            SupportIQ
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
          <div className="mt-8">{children}</div>
        </div>
      </div>
    </div>
  );
}
