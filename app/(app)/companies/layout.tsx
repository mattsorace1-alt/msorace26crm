// Declares the @modal parallel slot for this segment — needed so Next.js
// renders both the Companies list (children) and, when an account is opened
// via intercepted navigation, its detail overlay (modal) at the same time.
export default function CompaniesLayout({
  children,
  modal,
}: {
  children: React.ReactNode;
  modal: React.ReactNode;
}) {
  return (
    <>
      {children}
      {modal}
    </>
  );
}
