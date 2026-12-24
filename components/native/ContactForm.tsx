"use client";

// The site's contact form: a plain <form> that posts to this site's own
// Worker (POST /api/_site/contact), which stores the message in D1 and answers
// { ok }. The status line reports the outcome to the visitor (and to a screen
// reader, aria-live="polite"), so nothing is sent without visible feedback.
import { useState } from "react";

type SendState = { kind: "idle" | "sending" | "stored" | "error"; text: string };

export default function ContactForm({ title, body }: { title?: string; body?: string }) {
  const [state, setState] = useState<SendState>({ kind: "idle", text: "" });

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "").trim();
    const message = String(data.get("message") ?? "").trim();
    if (!message) {
      setState({ kind: "error", text: "Write your message first, then press Send message." });
      return;
    }
    setState({ kind: "sending", text: "Sending your message…" });
    try {
      const response = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, message }),
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      form.reset();
      setState({
        kind: "stored",
        text: "Your message was stored. The site owner reads every message before the next reply goes out.",
      });
    } catch {
      setState({
        kind: "error",
        text: "The message could not be sent right now. Try again in a moment, or write to hello@roas-calculator.net.",
      });
    }
  }

  return (
    <section className="rc-section rc-contact" id="send-message">
      <div className="rc-container">
        <div className="rc-card rc-card--panel">
          {title ? <h2 className="rc-section__title">{title}</h2> : null}
          {body ? <p className="rc-section__body">{body}</p> : null}
          <form
            data-shipsite-contact
            className="rc-fields"
            onSubmit={onSubmit}
            noValidate={false}
          >
            <label className="rc-field">
              <span className="rc-field__label">Your email address</span>
              <input
                className="rc-input"
                type="email"
                name="email"
                autoComplete="email"
                required
                placeholder="you@example.com"
              />
            </label>
            <label className="rc-field">
              <span className="rc-field__label">Message</span>
              <textarea
                className="rc-input rc-textarea"
                name="message"
                required
                rows={6}
                placeholder="What happened, the inputs you used, and what you expected."
              />
            </label>
            <div className="rc-field__row">
              <button
                className="rc-button rc-button--primary"
                type="submit"
                disabled={state.kind === "sending"}
              >
                {state.kind === "sending" ? "Sending…" : "Send message"}
              </button>
              <p
                data-shipsite-status
                role="status"
                aria-live="polite"
                className={`rc-form-status${state.kind === "error" ? " rc-form-status--error" : ""}`}
              >
                {state.text}
              </p>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}
