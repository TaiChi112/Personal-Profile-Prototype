import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { useSessionStore } from "../../app/store/useSessionStore";
import { LOCALES, STYLES } from "../../app/models/theme/ThemeConfig";
import {
  CONTACT_EMAIL,
  ContactFormMediator,
  buildContactMailtoHref,
  type ContactFormState,
} from "../../app/services/contact/ContactFormMediator";
import { SiteFooter } from "../../app/components/layout/SiteFooter";
import { ContactSection } from "../../app/features/sections/ContactSection";

const mockPush = mock(() => {});

mock.module("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
  }),
}));

mock.module("next/image", () => ({
  default: ({
    src,
    alt,
    className,
  }: {
    readonly src: string;
    readonly alt: string;
    readonly className?: string;
  }) => createElement("img", { src, alt, className }),
}));

import { HeroSection } from "../../app/features/sections/HeroSection";

describe("SiteFooter 3-column minimal layout", () => {
  beforeEach(() => {
    useSessionStore.setState({ isAdmin: false });
  });

  afterEach(() => {
    cleanup();
    useSessionStore.setState({ isAdmin: false });
  });

  it("renders all 3 columns, explore routes, RSS feed, flagship links, and hides Admin for non-admins", () => {
    const view = render(createElement(SiteFooter));
    const html = view.container.innerHTML;

    expect(html).toContain("print:hidden");
    expect(html).toContain("TaiChi112");
    expect(html).toContain(
      "Software Engineer &amp; AI Agentic Orchestrator — Bangkok",
    );

    expect(html).toContain('href="/projects"');
    expect(html).toContain('href="/en/docs"');
    expect(html).toContain('href="/articles"');
    expect(html).toContain('href="/resume"');
    expect(html).toContain('href="/contact"');
    expect(html).toContain('href="/feed.xml"');
    expect(html).toContain("RSS Feed");

    expect(html).toContain(
      'href="https://stateflow.taichi112.works/share/grsSItsmvWmVYRVb5mFb01okB-OQJXsu"',
    );
    expect(html).toContain('href="https://gatekeeper.taichi112.works"');
    expect(html).toContain(`href="mailto:${CONTACT_EMAIL}"`);
    expect(html).toContain('href="https://github.com/TaiChi112"');
    expect(html).toContain(
      'href="https://www.linkedin.com/in/anothai-vichapaiboon-a88790260/"',
    );
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');

    expect(html).not.toContain('href="/admin"');
    expect(html).not.toContain(">Admin<");
  });

  it("renders Admin link when session user is admin", () => {
    useSessionStore.setState({ isAdmin: true });
    const view = render(createElement(SiteFooter));
    const html = view.container.innerHTML;

    expect(html).toContain('href="/admin"');
    expect(html).toContain(">Admin<");
  });
});

describe("ContactFormMediator zero-loss mailto flow", () => {
  it("builds a URL-encoded mailto href targeting the canonical email", () => {
    const href = buildContactMailtoHref(
      "alice@example.com",
      "Hello! Let's discuss MCP & architecture.",
    );

    expect(href.startsWith(`mailto:${CONTACT_EMAIL}?subject=`)).toBe(true);
    expect(href).toContain(
      `subject=${encodeURIComponent("Portfolio Inquiry from alice@example.com")}`,
    );
    expect(href).toContain(
      `body=${encodeURIComponent("From: alice@example.com\n\nHello! Let's discuss MCP & architecture.")}`,
    );
  });

  it("validates email and >= 10 char message, then invokes onOpenMailto synchronously without fake setTimeout success", () => {
    let latestState: ContactFormState = {
      email: "",
      message: "",
      isSubmitDisabled: true,
    };
    const notifications: Array<{ message: string; level: string }> = [];
    const openedHrefs: string[] = [];

    const mediator = new ContactFormMediator(
      (state) => {
        latestState = state;
      },
      (message, level) => {
        notifications.push({ message, level });
      },
      (href) => {
        openedHrefs.push(href);
      },
    );

    mediator.email.setValue("invalid-email");
    mediator.message.setValue("short");
    expect(latestState.isSubmitDisabled).toBe(true);

    mediator.submitButton.click();
    expect(openedHrefs).toHaveLength(0);
    expect(notifications).toHaveLength(0);

    mediator.email.setValue("founder@company.io");
    mediator.message.setValue("We want to discuss an agentic workflow architecture.");
    expect(latestState.isSubmitDisabled).toBe(false);

    const originalSetTimeout = globalThis.setTimeout;
    const setTimeoutSpy = mock(() => 0 as unknown as ReturnType<typeof setTimeout>);
    globalThis.setTimeout = setTimeoutSpy as unknown as typeof setTimeout;

    try {
      mediator.submitButton.click();
    } finally {
      globalThis.setTimeout = originalSetTimeout;
    }

    expect(setTimeoutSpy).not.toHaveBeenCalled();
    expect(openedHrefs).toHaveLength(1);
    expect(openedHrefs[0]).toBe(
      buildContactMailtoHref(
        "founder@company.io",
        "We want to discuss an agentic workflow architecture.",
      ),
    );
    expect(notifications).toEqual([
      {
        message: "Opening your email client with your draft...",
        level: "INFO",
      },
    ]);
    expect(latestState.email).toBe("founder@company.io");
    expect(latestState.message).toBe(
      "We want to discuss an agentic workflow architecture.",
    );
  });
});

describe("ContactSection copy email and direct channels", () => {
  it("renders Copy Email button, LinkedIn link, helper copy, and copies email on click", async () => {
    const notifications: Array<{ message: string; level: string }> = [];
    const writeTextMock = mock(async (_value: string) => {});

    Object.defineProperty(globalThis.navigator, "clipboard", {
      value: { writeText: writeTextMock },
      configurable: true,
    });

    const view = render(
      createElement(ContactSection, {
        currentStyle: STYLES.modern,
        labels: LOCALES.en.getLabels(),
        onNotify: (message, level) => {
          notifications.push({ message, level });
        },
      }),
    );

    expect(view.container.innerHTML).toContain(`href="mailto:${CONTACT_EMAIL}"`);
    expect(view.container.innerHTML).toContain(
      'href="https://www.linkedin.com/in/anothai-vichapaiboon-a88790260/"',
    );
    expect(view.container.textContent).toContain("opens your default email client");

    const copyButton = view.getByRole("button", { name: "Copy Email" });
    fireEvent.click(copyButton);

    await waitFor(() => {
      expect(writeTextMock).toHaveBeenCalledWith(CONTACT_EMAIL);
      expect(view.getByRole("button", { name: "Copied" })).toBeTruthy();
    });

    expect(notifications).toContainEqual({
      message: "Email copied to clipboard",
      level: "SUCCESS",
    });
  });
});

describe("HeroSection End-of-Landing CTA Band", () => {
  it("renders Let's Build Together CTA Band with mailto, LinkedIn, and StateFlow Playground links", () => {
    const html = renderToStaticMarkup(
      createElement(HeroSection, {
        currentStyle: STYLES.modern,
        labels: LOCALES.en.getLabels(),
        articlesList: [],
      }),
    );

    expect(html).toContain("Let&#x27;s Build Together");
    expect(html).toContain(
      "mailto:contact.anothai.v@gmail.com?subject=Engineering%20or%20Architecture%20Inquiry",
    );
    expect(html).toContain("Email Directly");
    expect(html).toContain(
      'href="https://www.linkedin.com/in/anothai-vichapaiboon-a88790260/"',
    );
    expect(html).toContain(
      "https://stateflow.taichi112.works/playground?utm_source=taichi112_works&amp;utm_medium=portfolio&amp;utm_campaign=epic118_activation_w1&amp;utm_content=flagship1",
    );
    expect(html).toContain("Try StateFlow Playground");
  });
});
