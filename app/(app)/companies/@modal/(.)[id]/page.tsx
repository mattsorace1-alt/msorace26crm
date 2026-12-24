// Intercepts soft navigation from the Companies list to /companies/[id],
// rendering the same detail view in the @modal slot instead of replacing
// the page — so the list stays mounted (and blurred) behind it.
export { default } from "@/components/CompanyDetailView";
