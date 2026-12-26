type NotifyLevel = 'SUCCESS' | 'WARNING' | 'INFO' | 'ERROR';

type NotifyFn = (message: string, level: NotifyLevel) => void;

type OpenMailtoFn = (href: string) => void;

export const CONTACT_EMAIL = 'contact.anothai.v@gmail.com';

export function buildContactMailtoHref(email: string, message: string): string {
  const trimmedEmail = email.trim();
  const trimmedMessage = message.trim();
  const subject = `Portfolio Inquiry from ${trimmedEmail || 'Visitor'}`;
  const body = `From: ${trimmedEmail}\n\n${trimmedMessage}`;
  return `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

interface IMediator {
  notify(sender: object, event: string): void;
}

class BaseComponent {
  protected mediator: IMediator;

  constructor(mediator?: IMediator) {
    this.mediator = mediator!;
  }

  setMediator(mediator: IMediator) {
    this.mediator = mediator;
  }
}

class ContactInput extends BaseComponent {
  constructor(public value = '', public name: string) {
    super();
  }

  setValue(value: string) {
    this.value = value;
    this.mediator.notify(this, 'change');
  }
}

class ContactButton extends BaseComponent {
  public disabled = true;

  click() {
    if (!this.disabled) {
      this.mediator.notify(this, 'click');
    }
  }

  setDisabled(isDisabled: boolean) {
    this.disabled = isDisabled;
  }
}

export interface ContactFormState {
  email: string;
  message: string;
  isSubmitDisabled: boolean;
}

export class ContactFormMediator implements IMediator {
  public email: ContactInput;
  public message: ContactInput;
  public submitButton: ContactButton;

  constructor(
    private readonly uiUpdater: (state: ContactFormState) => void,
    private readonly notifier: NotifyFn,
    private readonly onOpenMailto?: OpenMailtoFn,
  ) {
    this.email = new ContactInput('', 'email');
    this.email.setMediator(this);

    this.message = new ContactInput('', 'message');
    this.message.setMediator(this);

    this.submitButton = new ContactButton();
    this.submitButton.setMediator(this);
  }

  notify(_sender: object, event: string): void {
    if (event === 'change') {
      const trimmedEmail = this.email.value.trim();
      const isEmailValid = trimmedEmail.includes('@') && trimmedEmail.includes('.');
      const isMessageValid = this.message.value.trim().length >= 10;
      this.submitButton.setDisabled(!(isEmailValid && isMessageValid));
      this.syncState();
    }

    if (event === 'click') {
      const href = buildContactMailtoHref(this.email.value, this.message.value);
      this.openMailto(href);
      this.notifier('Opening your email client with your draft...', 'INFO');
    }
  }

  private openMailto(href: string): void {
    if (this.onOpenMailto) {
      this.onOpenMailto(href);
      return;
    }

    if (typeof window !== 'undefined') {
      window.location.href = href;
    }
  }

  private syncState() {
    this.uiUpdater({
      email: this.email.value,
      message: this.message.value,
      isSubmitDisabled: this.submitButton.disabled,
    });
  }
}
