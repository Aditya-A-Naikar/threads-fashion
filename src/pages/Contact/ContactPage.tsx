import { useState, type FormEvent } from 'react';
import { submitContactMessage } from '@/services/api';
import { useSiteSettings } from '@/hooks/useSiteSettings';
import { SeoHead } from '@/components/editorial/SeoHead';
import { EditorialButton } from '@/components/ui/EditorialButton';

const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;

export function ContactPage() {
  const { settings } = useSiteSettings();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState(''); // Honeypot
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSent(false);

    if (!name.trim() || !email.trim() || !subject.trim() || !message.trim()) {
      setError('Please complete all required fields.');
      return;
    }
    if (!EMAIL_RE.test(email.trim())) {
      setError('Please enter a valid email address.');
      return;
    }

    setLoading(true);
    try {
      await submitContactMessage({ name, email, subject, message, website });
      setSent(true);
      setName('');
      setEmail('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <SeoHead
        title={`Contact — ${settings.brand_name || 'THREADZZ'}`}
        description="Reach the THREADZZ editorial desk for styling submissions, collaborations, and credit requests."
        path="/contact"
      />

      <div className="mx-auto max-w-editorial px-4 py-12 sm:px-6 lg:px-10 lg:py-16">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-5">
            <p className="editorial-label text-[#6E2530]">EDITORIAL DESK / CONTACT</p>
            <h1 className="font-editorial text-5xl text-[#171717]">Write to the archive.</h1>
            <p className="text-sm leading-relaxed text-[#30302E]">
              Send editorial pitches, lookbook collaborations, credit updates, or press inquiries
              directly to the studio inbox.
            </p>
            {settings.contact_email && (
              <div className="border-t border-[#D8D1C5] pt-4">
                <p className="editorial-label text-[#63605B]">DIRECT EMAIL</p>
                <a
                  href={`mailto:${settings.contact_email}`}
                  className="mt-1 inline-block text-sm font-medium text-[#171717] underline"
                >
                  {settings.contact_email}
                </a>
              </div>
            )}
          </div>

          <div className="lg:col-span-7">
            <form
              onSubmit={handleSubmit}
              className="space-y-5 border border-[#D8D1C5] bg-[#EAE5DC]/35 p-6 sm:p-8"
              noValidate
            >
              <div className="hidden" aria-hidden="true">
                <label htmlFor="contact-website">Website</label>
                <input
                  id="contact-website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <label htmlFor="contact-name" className="editorial-label block text-[#30302E]">
                    Name *
                  </label>
                  <input
                    id="contact-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1.5 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3.5 py-2.5 text-sm text-[#171717] focus:border-[#171717] focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="contact-email" className="editorial-label block text-[#30302E]">
                    Email *
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1.5 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3.5 py-2.5 text-sm text-[#171717] focus:border-[#171717] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="contact-subject" className="editorial-label block text-[#30302E]">
                  Subject *
                </label>
                <input
                  id="contact-subject"
                  type="text"
                  required
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  className="mt-1.5 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3.5 py-2.5 text-sm text-[#171717] focus:border-[#171717] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="contact-message" className="editorial-label block text-[#30302E]">
                  Message *
                </label>
                <textarea
                  id="contact-message"
                  rows={5}
                  required
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="mt-1.5 w-full border border-[#D8D1C5] bg-[#F5F2EC] px-3.5 py-2.5 text-sm text-[#171717] focus:border-[#171717] focus:outline-none"
                />
              </div>

              {error && (
                <p role="alert" className="font-mono text-xs text-[#6E2530]">
                  {error}
                </p>
              )}

              {sent && (
                <p role="status" className="border border-[#171717] bg-[#F5F2EC] p-3 font-mono text-xs text-[#171717]">
                  Message received. It has been logged securely in the editorial inbox.
                </p>
              )}

              <EditorialButton type="submit" size="lg" disabled={loading}>
                {loading ? 'Sending…' : 'Send Message'}
              </EditorialButton>
            </form>
          </div>
        </div>
      </div>
    </>
  );
}
