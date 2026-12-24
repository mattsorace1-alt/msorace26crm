// Fallback full-page route for direct navigation (refresh, external link,
// or any entry point outside the Contacts list). When navigated to via a
// soft nav from within /contacts, the intercepting route at
// @modal/(.)[id]/page.tsx renders this same view as an overlay instead,
// keeping the contacts list mounted (and blurred) behind it.
export { default } from "@/components/ContactDetailView";
