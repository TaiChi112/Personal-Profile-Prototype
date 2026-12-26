"use client";

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, Mail, MapPin, MessageSquare, Send } from 'lucide-react';
import { SectionBanner } from '../../components/section/SectionPrimitives';
import { MOCK_RESUME } from '../../data/content';
import type { StyleFactory, UILabels } from '../../models/theme/ThemeConfig';
import {
  CONTACT_EMAIL,
  ContactFormMediator,
} from '../../services/contact/ContactFormMediator';
import type { EventType } from '../../services/system/notification/NotificationBridge';

const LINKEDIN_URL = 'https://www.linkedin.com/in/anothai-vichapaiboon-a88790260/';

type ContactSectionProps = {
  readonly currentStyle: StyleFactory;
  readonly labels: UILabels;
  readonly onNotify: (message: string, level: EventType) => void;
};

export function ContactSection({ currentStyle, labels, onNotify }: ContactSectionProps) {
  const [formState, setFormState] = useState({ email: '', message: '', isSubmitDisabled: true });
  const [isCopied, setIsCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const mediator = useMemo(
    () => new ContactFormMediator(setFormState, (message, level) => onNotify(message, level)),
    [onNotify],
  );

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopyEmail = async () => {
    try {
      if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
        throw new Error('Clipboard API unavailable');
      }
      await navigator.clipboard.writeText(CONTACT_EMAIL);
      setIsCopied(true);
      onNotify('Email copied to clipboard', 'SUCCESS');
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => {
        setIsCopied(false);
      }, 2000);
    } catch {
      onNotify(`Copy unavailable. Reach out directly at ${CONTACT_EMAIL}`, 'WARNING');
    }
  };

  return (
    <div className="py-12 px-4 max-w-4xl mx-auto">
      <SectionBanner
        title={labels.sections.contact}
        description={labels.sections.contactDesc}
        currentStyle={currentStyle}
        className="mb-10"
      />
      <div className={`${currentStyle.getCardClass()} p-8 md:p-12 shadow-2xl overflow-hidden relative`}>
        <div className="absolute top-0 right-0 w-64 h-64 bg-linear-to-bl from-blue-100 to-transparent dark:from-blue-900/20 dark:to-transparent rounded-bl-full opacity-50 pointer-events-none" />
        <div className="grid grid-cols-1 md:grid-cols-2 gap-12 relative z-10">
          <div className="space-y-6">
            <h3 className="text-2xl font-bold dark:text-white flex items-center gap-2">
              <MessageSquare className="text-indigo-400" /> Let&apos;s Connect
            </h3>
            <p className="text-gray-700 dark:text-slate-300 leading-relaxed">
              Open to software engineering roles, MCP/agentic systems architecture, and technical collaboration.
            </p>
            <div className="space-y-4 pt-4">
              <div className="flex flex-wrap items-center gap-3 text-gray-700 dark:text-gray-300">
                <div className="w-10 h-10 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-blue-500 shrink-0">
                  <Mail size={18} />
                </div>
                <a
                  href={`mailto:${CONTACT_EMAIL}`}
                  className="text-sm font-medium hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors break-all"
                >
                  {CONTACT_EMAIL}
                </a>
                <button
                  type="button"
                  onClick={() => {
                    void handleCopyEmail();
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 transition-colors cursor-pointer"
                >
                  {isCopied ? <Check size={13} /> : <Copy size={13} />}
                  {isCopied ? 'Copied' : 'Copy Email'}
                </button>
              </div>
              <div className="flex items-center gap-4 text-gray-700 dark:text-gray-300">
                <div className="w-10 h-10 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-indigo-500 shrink-0">
                  <ExternalLink size={18} />
                </div>
                <a
                  href={LINKEDIN_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm font-medium hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                >
                  LinkedIn Profile
                </a>
              </div>
              <div className="flex items-center gap-4 text-gray-700 dark:text-gray-300">
                <div className="w-10 h-10 rounded-full bg-gray-100 dark:bg-gray-800 flex items-center justify-center text-green-500 shrink-0">
                  <MapPin size={18} />
                </div>
                <span className="text-sm">{MOCK_RESUME.contact.location}</span>
              </div>
            </div>
          </div>
          <div className="space-y-4">
            <div>
              <label
                htmlFor="contact-email-input"
                className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
              >
                Email
              </label>
              <div className="relative">
                <input
                  id="contact-email-input"
                  type="email"
                  value={formState.email}
                  onChange={(event) => mediator.email.setValue(event.target.value)}
                  className={`w-full pl-10 pr-4 py-2 rounded-lg border ${
                    formState.email.length > 0 && !formState.email.includes('@')
                      ? 'border-red-500 focus:ring-red-500'
                      : 'border-gray-300 dark:border-gray-600 focus:ring-blue-500'
                  } bg-white dark:bg-gray-900 focus:outline-none focus:ring-2 transition-all`}
                  placeholder="name@example.com"
                />
                <Mail className="absolute left-3 top-2.5 text-gray-400" size={18} />
              </div>
            </div>
            <div>
              <label
                htmlFor="contact-message-input"
                className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1"
              >
                Message
              </label>
              <textarea
                id="contact-message-input"
                rows={4}
                value={formState.message}
                onChange={(event) => mediator.message.setValue(event.target.value)}
                className="w-full px-4 py-2 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all"
                placeholder="Tell me about your project..."
              />
            </div>
            <button
              type="button"
              onClick={() => mediator.submitButton.click()}
              disabled={formState.isSubmitDisabled}
              className={`w-full py-3 rounded-lg font-bold flex items-center justify-center gap-2 transition-all ${currentStyle.getButtonClass('primary')}`}
            >
              <Send size={18} /> {labels.actions.submit}
            </button>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Submitting opens your default email client pre-filled with your draft so no inquiry is ever lost.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
