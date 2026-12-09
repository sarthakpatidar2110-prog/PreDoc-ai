'use client';

import { Amplify } from 'aws-amplify';
import { Authenticator } from '@aws-amplify/ui-react';
import '@aws-amplify/ui-react/styles.css';
import outputs from '../amplify_outputs.json';

Amplify.configure(outputs);

const components = {
  Header() {
    return (
      <div className="flex flex-col items-center text-center pt-6 pb-3 px-4">
        <img
          src="/logo.png"
          alt="PreDoc AI Logo"
          className="h-24 w-auto object-contain mb-2"
        />
        <p className="text-xs font-semibold tracking-widest uppercase text-[#0099D6]">
          Pre-Visit Clinical Assistant &amp; Booking
        </p>
      </div>
    );
  },
};

export default function AuthenticatorWrapper({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-[#F4F8FB] via-white to-[#E6F6FA] flex items-center justify-center">
      <Authenticator components={components}>{children}</Authenticator>
    </div>
  );
}