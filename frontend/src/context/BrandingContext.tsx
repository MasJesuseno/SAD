import React, { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../api/client';

export interface BrandingSettings {
  id: number;
  organizationName: string;
  shortName: string;
  tagline: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  logoUrl: string | null;
}

const DEFAULT_BRANDING: BrandingSettings = {
  id: 1,
  organizationName: 'LAZISMU',
  shortName: 'LAZISMU SAD',
  tagline: 'Memberi Untuk Negeri',
  address: null,
  phone: null,
  email: null,
  website: null,
  logoUrl: null,
};

interface BrandingContextValue {
  branding: BrandingSettings;
  refreshBranding: () => Promise<void>;
}

const BrandingContext = createContext<BrandingContextValue>({
  branding: DEFAULT_BRANDING,
  refreshBranding: async () => {},
});

export function BrandingProvider({ children }: { children: React.ReactNode }) {
  const [branding, setBranding] = useState<BrandingSettings>(DEFAULT_BRANDING);

  const refreshBranding = async () => {
    try {
      const res = await api.get('/branding');
      if (res.data) {
        setBranding(res.data);
        document.title = `${res.data.shortName || res.data.organizationName} — Sistem Manajemen Donasi`;
      }
    } catch {
      // Keep default branding if offline
    }
  };

  useEffect(() => {
    refreshBranding();
  }, []);

  return (
    <BrandingContext.Provider value={{ branding, refreshBranding }}>
      {children}
    </BrandingContext.Provider>
  );
}

export function useBranding() {
  return useContext(BrandingContext);
}
