export interface Dodavatel {
  jmeno: string;
  ulice: string;
  mesto: string;
  ico: string;
  dic: string;
  registrace: string;
}

export interface Odberatel {
  jmeno: string;
  ulice: string;
  mesto: string;
  ico: string;
  dic: string;
}

export interface PlatebniUdaje {
  cisloUctu: string;
  iban: string;
  swift: string;
  variabilniSymbol: string;
  konstantniSymbol: string;
  specifickySymbol: string;
  mena: string;
}

export interface Terminy {
  datumVystaveni: string;
  datumZdanitelnehoPlneni: string; // DUZP
  datumSplatnosti: string;
}

export interface Polozka {
  id: string;
  popis: string;
  pocet: number;
  jednotka: string; // e.g. "hod", "ks", "m%"
  cenaZaJednotku: number; // without VAT
  sazbaDph: number; // e.g. 21, 12, 0
}

export interface Faktura {
  cisloFaktury: string;
  dodavatel: Dodavatel;
  odberatel: Odberatel;
  payment: PlatebniUdaje;
  terminy: Terminy;
  polozky: Polozka[];
  poznamka: string;
  showVat?: boolean;
}

export interface InvoiceTemplate {
  id: string;
  name: string;
  faktura: Faktura;
}

export interface SavedFaktura {
  id: string;
  faktura: Faktura;
  isPaid: boolean;
  createdAt: string;
  totalAmount: number;
}

export interface BankAccountInfo {
  id: string;
  cisloUctu: string;
  iban: string;
  swift: string;
  bankPrefix?: string;
  bankNumber?: string;
  selectedBankCode?: string;
  label?: string;
  mena?: string;
}

export interface Contact {
  id: string;
  type: 'dodavatel' | 'odberatel';
  jmeno: string;
  ulice: string;
  mesto: string;
  ico: string;
  dic: string;
  registrace?: string;
  bankAccounts?: BankAccountInfo[];
  showVat?: boolean;
  poznamka?: string;
  defaultPolozky?: Polozka[];
}

export interface ConfirmModalState {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  confirmVariant?: 'danger' | 'warning' | 'primary';
  onConfirm: () => void;
}

