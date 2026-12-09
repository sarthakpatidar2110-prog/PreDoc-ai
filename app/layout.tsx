import './globals.css';
import AuthenticatorWrapper from './AuthenticatorWrapper'

export const metadata = {
  title: 'Predoc AI — Smart Pre-Consultation & Doctor Booking',
  description: 'AI-powered pre-visit health preparation and specialist booking built on AWS Amplify.',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-slate-50 text-slate-900">
        <AuthenticatorWrapper>{children}</AuthenticatorWrapper>
      </body>
    </html>
  );
}
