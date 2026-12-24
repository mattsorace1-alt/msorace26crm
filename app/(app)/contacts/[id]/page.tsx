// Fallback full-page route for any entry into a contact's detail view that
// ISN'T a soft nav from within /contacts (direct link, refresh, a Link from
// a totally different section like Dashboard or another record's detail
// page). Next.js's intercepting-route convention only swaps in the overlay
// via @modal/(.)[id]/page.tsx when you're already rendering inside the
// /contacts segment — everywhere else lands here instead, and previously
// that meant no list was mounted behind the overlay at all (just blank
// page background, not a dimmed/blurred list like the "from the list"
// case). Rendering the list here too makes the blurred-list-behind-overlay
// look consistent no matter how you got to this contact.
import ContactsPage from "../page";
import ContactDetailView from "@/components/ContactDetailView";

export default function ContactDetailFallbackPage() {
  return (
    <>
      <ContactsPage />
      <ContactDetailView />
    </>
  );
}
