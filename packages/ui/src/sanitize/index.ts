import sanitizeHtml from "sanitize-html";

/**
 * Defence in depth for activity descriptions rendered with
 * `dangerouslySetInnerHTML`. The API already sanitises on write; this runs on
 * every render so rows stored before that (or written by any other path) cannot
 * execute script. Uses sanitize-html rather than a DOM-based sanitiser so the
 * output is identical on the server and in the browser (no hydration mismatch,
 * no jsdom). Allow-list = what the TipTap editor emits.
 */
const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: [
    "p", "br", "hr", "strong", "b", "em", "i", "u", "s", "strike", "code", "pre",
    "blockquote", "ul", "ol", "li", "h1", "h2", "h3", "h4", "a",
  ],
  allowedAttributes: { a: ["href", "target", "rel"], ol: ["start"] },
  allowedSchemes: ["http", "https", "mailto"],
  allowedSchemesAppliedToAttributes: ["href"],
  allowProtocolRelative: false,
  nonTextTags: ["script", "style", "textarea", "option", "noscript", "iframe", "object", "embed"],
  transformTags: {
    a: (tagName, attribs) => ({
      tagName,
      attribs: {
        ...(attribs.href ? { href: attribs.href } : {}),
        target: "_blank",
        rel: "noopener noreferrer nofollow",
      },
    }),
  },
};

export function sanitizeRichHtml(html: string | null | undefined): string {
  return html ? sanitizeHtml(html, OPTIONS) : "";
}
