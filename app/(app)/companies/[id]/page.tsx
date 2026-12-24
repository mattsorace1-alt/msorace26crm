// Fallback full-page route for direct navigation (refresh, external link,
// or any entry point outside the Companies list). When navigated to via a
// soft nav from within /companies, the intercepting route at
// @modal/(.)[id]/page.tsx renders this same view as an overlay instead,
// keeping the companies list mounted (and blurred) behind it.
export { default } from "@/components/CompanyDetailView";
