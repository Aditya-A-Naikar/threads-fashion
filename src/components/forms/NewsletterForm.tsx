import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { subscribeNewsletter } from '@/services/api';
import { EditorialButton } from '@/components/ui/EditorialButton';

const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

interface NewsletterFormProps {
  compact?: boolean;
  idPrefix?: string;
}

export function NewsletterForm({ compact = false, idPrefix = 'nl' }: NewsletterFormProps) {
  const [email, setEmail] = useState('');
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState(''); // Honeypot
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setFeedback('');

    const trimmed = email.trim();
    if (!trimmed || !EMAIL_RE.test(trimmed)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!consent) {
      setError('Please confirm subscription consent.');
      return;
    }

    setLoading(true);
    try {
      const res = await subscribeNewsletter({ email: trimmed, consent, website });
      if (res.status === 'already_subscribed') {
        setFeedback('You are already on the THREADZZ dispatch list.');
      } else if (res.status === 'resubscribed') {
        setFeedback('Welcome back—your editorial subscription is active again.');
      } else {
        setFeedback('Subscribed. Your email has been saved to the editorial dispatch.');
      }
      setEmail('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save subscription right now.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3" noValidate>
      {/* Hidden honeypot against automated spam */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor={`${idPrefix}-website`}>Website</label>
        <input
          id={`${idPrefix}-website`}
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>

      <div className={compact ? 'flex flex-col gap-2 sm:flex-row' : 'flex flex-col gap-3 sm:flex-row'}>
        <label htmlFor={`${idPrefix}-email`} className="sr-only">
          Email address
        </label>
        <input
          id={`${idPrefix}-email`}
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@domain.com"
          className="w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3.5 py-2.5 text-sm text-[#171717] placeholder:text-[#63605B] focus:border-[#171717] focus:outline-none"
        />
        <EditorialButton type="submit" disabled={loading} className="shrink-0">
          {loading ? 'Saving…' : 'Subscribe'}
        </EditorialButton>
      </div>

      <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-[#30302E]">
        <input
          type="checkbox"
          checked={consent}
          onChange={(e) => setConsent(e.target.checked)}
          className="mt-0.5 h-3.5 w-3.5 border border-[#63605B] accent-[#6E2530]"
        />
        <span>
          I agree to receive THREADZZ outfit dispatches and have read the{' '}
          <Link to="/privacy" className="underline hover:text-[#171717]">
            Privacy Policy
          </Link>
          .
        </span>
      </label>

      {error && (
        <p role="alert" className="font-mono text-[11px] text-[#6E2530]">
          {error}
        </p>
      )}
      {feedback && (
        <p role="status" className="font-mono text-[11px] text-[#171717]">
          {feedback}
        </p>
      )}
    </form>
  );
}
