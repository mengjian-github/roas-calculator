import type { PageContent, PageSection } from "../../lib/content";
import ContentPage from "./ContentPage";
import { ContentSections } from "./ContentSections";
import ContactForm from "./ContactForm";
import type { NativeRouteProps } from "./registry";

// /contact/ — the copy's own section order plus the contact form the plan
// requires on this page (form data-shipsite-contact posting to the site's own
// Worker at POST /api/_site/contact, with its status line). The "form" section
// carries the approved body; the form renders beside it, as that body says.
const FORM_SECTION = "form";

export default function ContactPage(props: NativeRouteProps) {
  const page: PageContent = props.content;
  const sections: PageSection[] = page.sections ?? [];
  const formIndex = sections.findIndex((section) => section.id === FORM_SECTION);

  const before = formIndex >= 0 ? sections.slice(0, formIndex) : sections;
  const formSection = formIndex >= 0 ? sections[formIndex] : null;
  const after = formIndex >= 0 ? sections.slice(formIndex + 1) : [];

  const body = (
    <>
      <ContentSections sections={before} />
      {formSection ? (
        <ContactForm title={formSection.title} body={formSection.body} />
      ) : (
        <ContactForm />
      )}
      <ContentSections sections={after} />
    </>
  );

  return <ContentPage {...props} sectionsOnly>{body}</ContentPage>;
}
