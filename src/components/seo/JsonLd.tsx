// Structured data (schema.org JSON-LD) for search engines. Not executed by the browser, so the
// CSP is unaffected. "<" is escaped so user-written text can never close the script element.
export function JsonLd({ data }: { data: Record<string, unknown> }) {
  const json = JSON.stringify(data).replace(/</g, "\\u003c");
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />;
}
