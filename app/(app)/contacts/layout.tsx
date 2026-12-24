// Declares the @modal parallel slot for this segment — needed so Next.js
// renders both the Contacts list (children) and, when a contact is opened
// via intercepted navigation, its detail overlay (modal) at the same time.
export default function ContactsLayout({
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
