import React, { useState, useRef, useEffect } from 'react';
import { 
  FileText, 
  Building, 
  User, 
  CreditCard, 
  Calendar, 
  Plus, 
  Trash2, 
  Printer, 
  Save, 
  RotateCcw, 
  FileDown, 
  Check, 
  Info, 
  Sparkles, 
  RefreshCw, 
  PenTool, 
  Eye, 
  EyeOff, 
  CheckCircle2, 
  X,
  ArrowLeft,
  ExternalLink,
  Bookmark,
  Percent,
  AlertTriangle
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { Faktura, Polozka, Dodavatel, Odberatel, SavedFaktura, Contact, BankAccountInfo, ConfirmModalState } from './types';
import { 
  CZECH_BANKS, 
  calculateCzechIban, 
  formatIbanWithSpaces, 
  formatCzechAccountNumber, 
  validateCzechIco 
} from './utils/czechUtils';
import { getDefaultInvoice } from './utils/defaultData';

export default function App() {
  // Confirmation modal dialog state
  const [confirmModal, setConfirmModal] = useState<ConfirmModalState | null>(null);

  // Initialize state with default data or localstorage
  const [faktura, setFaktura] = useState<Faktura>(() => {
    const stored = localStorage.getItem('faktura_default_profile');
    const defaultData = getDefaultInvoice();
    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        return {
          ...defaultData,
          dodavatel: { ...defaultData.dodavatel, ...parsed.dodavatel },
          payment: { ...defaultData.payment, ...parsed.payment },
          polozky: (parsed.defaultPolozky && parsed.defaultPolozky.length > 0) ? parsed.defaultPolozky : defaultData.polozky,
          showVat: parsed.showVat !== undefined ? parsed.showVat : defaultData.showVat,
          poznamka: parsed.poznamka !== undefined ? parsed.poznamka : defaultData.poznamka
        };
      } catch (e) {
        console.error('Failed to parse stored profile:', e);
      }
    }
    return defaultData;
  });

  // Navigation steps for Editor form
  const [activeTab, setActiveTab] = useState<'dodavatel' | 'odberatel' | 'platba' | 'polozky' | 'podpis'>('dodavatel');
  
  // App views: "edit-preview" (split), "form-only", "preview-only"
  const [viewMode, setViewMode] = useState<'split' | 'form' | 'preview'>('split');
  
  // Success alerts
  const [alertMsg, setAlertMsg] = useState<{ type: 'success' | 'error', text: string } | null>(null);

  // ARES states
  const [isAresLoading, setIsAresLoading] = useState<'dodavatel' | 'odberatel' | null>(null);

  // Bank form state helper for automatic IBAN generation
  const [bankPrefix, setBankPrefix] = useState('');
  const [bankNumber, setBankNumber] = useState('1234567890');
  const [selectedBankCode, setSelectedBankCode] = useState('2010');
  const [bankAccountLabelInput, setBankAccountLabelInput] = useState('');

  // Signature Canvas Ref
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(null);
  
  // QR Payment QR URL State
  const [qrCodeUrl, setQrCodeUrl] = useState<string>('');

  // --- Back-end simulated LocalStorage models ---
  // View screen: 'dashboard' or 'editor'
  const [currentScreen, setCurrentScreen] = useState<'dashboard' | 'editor'>('dashboard');

  // ID of the invoice currently being edited (null if creating a new one)
  const [editingInvoiceId, setEditingInvoiceId] = useState<string | null>(null);

  // Invoices history database
  const [historyInvoices, setHistoryInvoices] = useState<SavedFaktura[]>(() => {
    const stored = localStorage.getItem('faktura_history_list');
    if (stored) {
      try {
        return JSON.parse(stored);
      } catch (e) {
        console.error('Failed to parse historyInvoices:', e);
      }
    }
    return [];
  });

  // Contacts database
  const [contacts, setContacts] = useState<Contact[]>(() => {
    const stored = localStorage.getItem('faktura_contacts_list');
    if (stored) {
      try {
        return JSON.parse(stored);
      } catch (e) {
        console.error('Failed to parse contacts:', e);
      }
    }
    return [];
  });

  // Save current supplier/buyer to contact list book
  const saveContact = (type: 'dodavatel' | 'odberatel', data: any) => {
    if (!data.jmeno || !data.jmeno.trim()) {
      setAlertMsg({ type: 'error', text: 'Zadejte prosím název firmy nebo jméno před uložením.' });
      return;
    }
    
    const contactId = data.ico ? `ico-${data.ico}` : `id-${Date.now()}`;

    setContacts(prev => {
      const existing = prev.find(c => c.id === contactId || (c.jmeno.toLowerCase().trim() === data.jmeno.toLowerCase().trim() && c.type === type));
      let existingBankAccounts = existing?.bankAccounts || [];

      if (type === 'dodavatel' && faktura.payment.cisloUctu && faktura.payment.cisloUctu.trim()) {
        const matchedBank = CZECH_BANKS.find(b => b.code === selectedBankCode);
        const currentBankInfo: BankAccountInfo = {
          id: `bank-${Date.now()}`,
          cisloUctu: faktura.payment.cisloUctu,
          iban: faktura.payment.iban,
          swift: faktura.payment.swift,
          bankPrefix,
          bankNumber,
          selectedBankCode,
          label: matchedBank ? matchedBank.name : `Účet ${faktura.payment.cisloUctu}`,
          mena: faktura.payment.mena
        };
        if (!existingBankAccounts.some(b => b.cisloUctu === currentBankInfo.cisloUctu)) {
          existingBankAccounts = [...existingBankAccounts, currentBankInfo];
        }
      }

      const newContact: Contact = {
        id: existing?.id || contactId,
        type,
        jmeno: data.jmeno,
        ulice: data.ulice || '',
        mesto: data.mesto || '',
        ico: data.ico || '',
        dic: data.dic || '',
        registrace: type === 'dodavatel' ? data.registrace || '' : undefined,
        bankAccounts: existingBankAccounts.length > 0 ? existingBankAccounts : undefined,
        showVat: type === 'dodavatel' ? (faktura.showVat !== false) : existing?.showVat,
        poznamka: type === 'dodavatel' ? (faktura.poznamka || existing?.poznamka) : existing?.poznamka,
        defaultPolozky: type === 'dodavatel' ? (faktura.polozky || existing?.defaultPolozky) : existing?.defaultPolozky
      };

      const filtered = prev.filter(c => c.id !== newContact.id && !(c.jmeno.toLowerCase() === newContact.jmeno.toLowerCase() && c.type === type));
      const updated = [newContact, ...filtered];
      localStorage.setItem('faktura_contacts_list', JSON.stringify(updated));
      return updated;
    });

    setAlertMsg({ type: 'success', text: `Kontakt "${data.jmeno}" byl uložen do adresáře.` });
  };

  // Delete a saved contact from database
  const deleteContact = (id: string) => {
    setContacts(prev => {
      const updated = prev.filter(c => c.id !== id);
      localStorage.setItem('faktura_contacts_list', JSON.stringify(updated));
      return updated;
    });
    setAlertMsg({ type: 'success', text: 'Kontakt byl odstraněn z adresáře.' });
  };

  // Save current invoice form into our persistent history database
  const handleSaveInvoiceToHistory = () => {
    if (!faktura.cisloFaktury || !faktura.cisloFaktury.trim()) {
      setAlertMsg({ type: 'error', text: 'Chyba: Faktura musí mít zadané evidenční číslo.' });
      return;
    }
    if (!faktura.dodavatel.jmeno || !faktura.dodavatel.jmeno.trim()) {
      setAlertMsg({ type: 'error', text: 'Chyba: Vyplňte název dodavatele před uložením.' });
      return;
    }
    if (!faktura.odberatel.jmeno || !faktura.odberatel.jmeno.trim()) {
      setAlertMsg({ type: 'error', text: 'Chyba: Vyplňte název odběratele před uložením.' });
      return;
    }

    const matchedId = editingInvoiceId || `invoice-${Date.now()}`;
    
    const isPaidCurrentVal = historyInvoices.find(item => item.id === matchedId)?.isPaid || false;

    const newSaved: SavedFaktura = {
      id: matchedId,
      faktura: { ...faktura },
      isPaid: isPaidCurrentVal,
      createdAt: faktura.terminy.datumVystaveni || new Date().toISOString().split('T')[0],
      totalAmount: grandTotalSum
    };

    setHistoryInvoices(prev => {
      const filtered = prev.filter(item => item.id !== matchedId);
      const updated = [newSaved, ...filtered].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      localStorage.setItem('faktura_history_list', JSON.stringify(updated));
      return updated;
    });

    setEditingInvoiceId(matchedId);
    setAlertMsg({ type: 'success', text: `Faktura č. ${faktura.cisloFaktury} byla uložena do historie.` });
  };

  // Set selected invoice for editing and switch screens
  const handleEditInvoice = (item: SavedFaktura) => {
    setFaktura(item.faktura);
    setEditingInvoiceId(item.id);
    setCurrentScreen('editor');
    setAlertMsg({ type: 'success', text: `Načtena faktura č. ${item.faktura.cisloFaktury}.` });
  };

  // Toggle paid status checkbox manually in the rows
  const handleTogglePaid = (id: string, e?: React.MouseEvent) => {
    if (e) {
      e.stopPropagation();
    }
    setHistoryInvoices(prev => {
      const updated = prev.map(item => {
        if (item.id === id) {
          return { ...item, isPaid: !item.isPaid };
        }
        return item;
      });
      localStorage.setItem('faktura_history_list', JSON.stringify(updated));
      return updated;
    });
    setAlertMsg({ type: 'success', text: 'Stav platby byl úspěšně aktualizován.' });
  };

  // Delete invoice permanently from history db
  const handleDeleteInvoice = (id: string, cislo: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setConfirmModal({
      isOpen: true,
      title: 'Smazat fakturu z historie',
      message: `Opravdu si přejete trvale smazat z historie fakturu č. ${cislo}?`,
      confirmLabel: 'Smazat fakturu',
      confirmVariant: 'danger',
      onConfirm: () => {
        setHistoryInvoices(prev => {
          const updated = prev.filter(item => item.id !== id);
          localStorage.setItem('faktura_history_list', JSON.stringify(updated));
          return updated;
        });
        if (editingInvoiceId === id) {
          setEditingInvoiceId(null);
        }
        setAlertMsg({ type: 'success', text: `Faktura č. ${cislo} byla smazána z historie.` });
      }
    });
  };

  // Create a clean invoice skeleton for creating a new document (restoring entrepreneur profile defaults)
  const handleCreateNewClick = () => {
    setEditingInvoiceId(null);
    const defaultData = getDefaultInvoice();
    const stored = localStorage.getItem('faktura_default_profile');
    const newInvoiceNumber = '2026' + String(Date.now()).slice(-4);
    
    let baseDodavatel = defaultData.dodavatel;
    let basePayment = defaultData.payment;
    let basePolozky = defaultData.polozky;
    let baseShowVat = defaultData.showVat !== false;
    let basePoznamka = defaultData.poznamka || '';

    if (stored) {
      try {
        const parsed = JSON.parse(stored);
        if (parsed.dodavatel) baseDodavatel = { ...baseDodavatel, ...parsed.dodavatel };
        if (parsed.payment) basePayment = { ...basePayment, ...parsed.payment };
        if (parsed.defaultPolozky && parsed.defaultPolozky.length > 0) basePolozky = parsed.defaultPolozky;
        if (parsed.showVat !== undefined) baseShowVat = parsed.showVat;
        if (parsed.poznamka !== undefined) basePoznamka = parsed.poznamka;
      } catch (err) {
        console.error(err);
      }
    } else {
      // Fallback to saved supplier from contacts list if default profile is not set yet
      const storedContactsJson = localStorage.getItem('faktura_contacts_list');
      if (storedContactsJson) {
        try {
          const contactsList: Contact[] = JSON.parse(storedContactsJson);
          const firstDodavatel = contactsList.find(c => c.type === 'dodavatel');
          if (firstDodavatel) {
            baseDodavatel = {
              jmeno: firstDodavatel.jmeno,
              ulice: firstDodavatel.ulice || '',
              mesto: firstDodavatel.mesto || '',
              ico: firstDodavatel.ico || '',
              dic: firstDodavatel.dic || '',
              registrace: firstDodavatel.registrace || ''
            };
            if (firstDodavatel.bankAccounts && firstDodavatel.bankAccounts.length > 0) {
              const mainBank = firstDodavatel.bankAccounts[0];
              basePayment = {
                ...basePayment,
                cisloUctu: mainBank.cisloUctu,
                iban: mainBank.iban,
                swift: mainBank.swift,
                mena: mainBank.mena || 'CZK'
              };
            }
            if (firstDodavatel.defaultPolozky && firstDodavatel.defaultPolozky.length > 0) {
              basePolozky = firstDodavatel.defaultPolozky;
            }
            if (firstDodavatel.showVat !== undefined) {
              baseShowVat = firstDodavatel.showVat;
            }
            if (firstDodavatel.poznamka !== undefined) {
              basePoznamka = firstDodavatel.poznamka;
            }
          }
        } catch (e) {
          console.error(e);
        }
      }
    }

    setFaktura({
      ...defaultData,
      cisloFaktury: newInvoiceNumber,
      dodavatel: baseDodavatel,
      payment: { ...basePayment, variabilniSymbol: newInvoiceNumber },
      terminy: {
        datumVystaveni: new Date().toISOString().split('T')[0],
        datumZdanitelnehoPlneni: new Date().toISOString().split('T')[0],
        datumSplatnosti: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
      },
      polozky: basePolozky,
      showVat: baseShowVat,
      poznamka: basePoznamka
    });
    setCurrentScreen('editor');
  };

  // Auto-sync entrepreneur profile defaults (items, DPH mode, notes) into local storage
  useEffect(() => {
    if (!faktura.dodavatel.jmeno || !faktura.dodavatel.jmeno.trim()) return;

    const timer = setTimeout(() => {
      const profileToStore = {
        dodavatel: faktura.dodavatel,
        payment: faktura.payment,
        defaultPolozky: faktura.polozky,
        showVat: faktura.showVat !== false,
        poznamka: faktura.poznamka
      };
      localStorage.setItem('faktura_default_profile', JSON.stringify(profileToStore));

      setContacts(prev => {
        const existingIndex = prev.findIndex(c => 
          c.type === 'dodavatel' && (
            (c.ico && faktura.dodavatel.ico && c.ico === faktura.dodavatel.ico) ||
            (c.jmeno.toLowerCase().trim() === faktura.dodavatel.jmeno.toLowerCase().trim())
          )
        );

        if (existingIndex < 0) return prev;

        const existingContact = prev[existingIndex];
        const updatedContact: Contact = {
          ...existingContact,
          jmeno: faktura.dodavatel.jmeno,
          ulice: faktura.dodavatel.ulice || existingContact.ulice,
          mesto: faktura.dodavatel.mesto || existingContact.mesto,
          ico: faktura.dodavatel.ico || existingContact.ico,
          dic: faktura.dodavatel.dic || existingContact.dic,
          registrace: faktura.dodavatel.registrace || existingContact.registrace,
          showVat: faktura.showVat !== false,
          poznamka: faktura.poznamka,
          defaultPolozky: faktura.polozky
        };

        const updated = [...prev];
        updated[existingIndex] = updatedContact;
        localStorage.setItem('faktura_contacts_list', JSON.stringify(updated));
        return updated;
      });
    }, 400);

    return () => clearTimeout(timer);
  }, [faktura.dodavatel, faktura.payment, faktura.polozky, faktura.showVat, faktura.poznamka]);

  // Auto-clear alert
  useEffect(() => {
    if (alertMsg) {
      const timer = setTimeout(() => setAlertMsg(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [alertMsg]);

  // Sync bank helper prefix/number if the main invoice bank account changes
  useEffect(() => {
    const acc = faktura.payment.cisloUctu;
    if (acc.includes('/')) {
      const [numPart, codePart] = acc.split('/');
      setSelectedBankCode(codePart || '2010');
      if (numPart.includes('-')) {
        const [pref, num] = numPart.split('-');
        setBankPrefix(pref || '');
        setBankNumber(num || '');
      } else {
        setBankPrefix('');
        setBankNumber(numPart || '');
      }
    }
  }, []);

  // Recalculating totals and regenerating payments/QR payments when values pivot
  const itemsCalculated = faktura.polozky.map(item => {
    const q = Number(item.pocet) || 0;
    const p = Number(item.cenaZaJednotku) || 0;
    const vat = (faktura.showVat !== false) ? (Number(item.sazbaDph) || 0) : 0;

    const base = q * p;
    const vatAmount = base * (vat / 100);
    const withVat = base + vatAmount;

    return {
      ...item,
      base,
      vatAmount,
      withVat
    };
  });

  const totalBaseSum = itemsCalculated.reduce((acc, curr) => acc + curr.base, 0);
  const totalVatSum = itemsCalculated.reduce((acc, curr) => acc + curr.vatAmount, 0);
  const grandTotalSum = itemsCalculated.reduce((acc, curr) => acc + curr.withVat, 0);

  // Group items by VAT rates
  const vatRatesGrouped = itemsCalculated.reduce((acc, curr) => {
    const rate = curr.sazbaDph;
    if (!acc[rate]) {
      acc[rate] = { rate, base: 0, vat: 0, total: 0 };
    }
    acc[rate].base += curr.base;
    acc[rate].vat += curr.vatAmount;
    acc[rate].total += curr.withVat;
    return acc;
  }, {} as Record<number, { rate: number, base: number, vat: number, total: number }>);

  const vatSummaryList = (Object.values(vatRatesGrouped) as { rate: number; base: number; vat: number; total: number }[]).sort((a, b) => b.rate - a.rate);

  // Generate standard QR code URL for instant scan (Czech "QR Platba")
  useEffect(() => {
    if (!faktura.payment.iban) {
      setQrCodeUrl('');
      return;
    }
    const cleanIban = faktura.payment.iban.replace(/\s+/g, '');
    const amount = grandTotalSum.toFixed(2);
    const currency = faktura.payment.mena || 'CZK';
    const vs = faktura.payment.variabilniSymbol.replace(/\D/g, '').slice(0, 10);
    const ss = faktura.payment.specifickySymbol.replace(/\D/g, '').slice(0, 10);
    const ks = faktura.payment.konstantniSymbol.replace(/\D/g, '').slice(0, 4);

    // Standard SPAYD (Short Payment Descriptor) string format
    // SPD*1.0*ACC:iban*AM:amount*CC:currency*VS:val*SS:spec*KS:konst*MSG:invoice_nr*
    let spayd = `SPD*1.0*ACC:${cleanIban}*AM:${amount}*CC:${currency}`;
    if (vs) spayd += `*VS:${vs}`;
    if (ss) spayd += `*SS:${ss}`;
    if (ks) spayd += `*KS:${ks}`;
    spayd += `*MSG:Faktura ${faktura.cisloFaktury}`;

    // Generate QR code safely using fully open direct service
    const apiLink = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&margin=10&data=${encodeURIComponent(spayd)}`;
    setQrCodeUrl(apiLink);
  }, [
    faktura.payment.iban,
    faktura.payment.mena,
    faktura.payment.variabilniSymbol,
    faktura.payment.specifickySymbol,
    faktura.payment.konstantniSymbol,
    faktura.cisloFaktury,
    grandTotalSum
  ]);

  // Monitor window resize to safely switch default screen split layout
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth < 1024) {
        if (viewMode === 'split') {
          setViewMode('form');
        }
      }
    };
    window.addEventListener('resize', handleResize);
    handleResize();
    return () => window.removeEventListener('resize', handleResize);
  }, [viewMode]);

  // Handle bank input elements updates
  const handleBankFormChange = (prefixVal: string, numVal: string, bankVal: string) => {
    const cleanPre = prefixVal.replace(/\D/g, '');
    const cleanNum = numVal.replace(/\D/g, '');
    
    setBankPrefix(cleanPre);
    setBankNumber(cleanNum);
    setSelectedBankCode(bankVal);

    const fullAccFormat = formatCzechAccountNumber(cleanPre, cleanNum, bankVal);
    const iban = calculateCzechIban(cleanPre, cleanNum, bankVal);
    
    const matchedBank = CZECH_BANKS.find(b => b.code === bankVal);
    const updatedSwift = matchedBank ? matchedBank.swift : '';

    setFaktura(prev => ({
      ...prev,
      payment: {
        ...prev.payment,
        cisloUctu: fullAccFormat,
        iban: iban,
        swift: updatedSwift
      }
    }));
  };

  // Apply a BankAccountInfo object to form state
  const applyBankAccountToForm = (bank: BankAccountInfo) => {
    if (bank.bankPrefix !== undefined && bank.bankNumber !== undefined && bank.selectedBankCode !== undefined && bank.bankNumber) {
      setBankPrefix(bank.bankPrefix || '');
      setBankNumber(bank.bankNumber || '');
      setSelectedBankCode(bank.selectedBankCode || '2010');
    } else {
      // Try parsing cisloUctu e.g. "123-4567890/2010" or "1234567890/2010"
      const parts = (bank.cisloUctu || '').split('/');
      if (parts.length === 2) {
        const bankCode = parts[1].trim();
        const numParts = parts[0].split('-');
        if (numParts.length === 2) {
          setBankPrefix(numParts[0].trim());
          setBankNumber(numParts[1].trim());
        } else {
          setBankPrefix('');
          setBankNumber(parts[0].trim());
        }
        setSelectedBankCode(bankCode);
      }
    }

    setFaktura(prev => ({
      ...prev,
      payment: {
        ...prev.payment,
        cisloUctu: bank.cisloUctu,
        iban: bank.iban,
        swift: bank.swift,
        mena: bank.mena || prev.payment.mena
      }
    }));
  };

  // Save current bank information in step 3 to active entrepreneur
  const saveBankAccountToEntrepreneur = (accountLabel?: string) => {
    const currentDodavatel = faktura.dodavatel;
    if (!currentDodavatel.jmeno || !currentDodavatel.jmeno.trim()) {
      setAlertMsg({ type: 'error', text: 'Nejprve vyplňte název dodavatele v 1. kroku.' });
      return;
    }

    if (!faktura.payment.cisloUctu || !faktura.payment.cisloUctu.trim()) {
      setAlertMsg({ type: 'error', text: 'Zadejte číslo bankovního účtu k uložení.' });
      return;
    }

    const matchedBank = CZECH_BANKS.find(b => b.code === selectedBankCode);

    const newBankInfo: BankAccountInfo = {
      id: `bank-${Date.now()}`,
      cisloUctu: faktura.payment.cisloUctu,
      iban: faktura.payment.iban,
      swift: faktura.payment.swift,
      bankPrefix,
      bankNumber,
      selectedBankCode,
      label: accountLabel && accountLabel.trim() ? accountLabel.trim() : (matchedBank ? `${matchedBank.name}` : `Účet ${faktura.payment.cisloUctu}`),
      mena: faktura.payment.mena
    };

    setContacts(prev => {
      // Find matching contact for current dodavatel
      const contactIndex = prev.findIndex(c => 
        c.type === 'dodavatel' && (
          (c.ico && currentDodavatel.ico && c.ico === currentDodavatel.ico) ||
          (c.jmeno.toLowerCase().trim() === currentDodavatel.jmeno.toLowerCase().trim())
        )
      );

      let updated: Contact[];
      if (contactIndex >= 0) {
        const existingContact = prev[contactIndex];
        const existingAccounts = existingContact.bankAccounts || [];
        
        // Prevent exact duplicates by cisloUctu
        const isDup = existingAccounts.some(b => b.cisloUctu === newBankInfo.cisloUctu);
        const updatedAccounts = isDup 
          ? existingAccounts.map(b => (b.cisloUctu === newBankInfo.cisloUctu ? { ...b, ...newBankInfo, id: b.id } : b))
          : [...existingAccounts, newBankInfo];

        const updatedContact: Contact = {
          ...existingContact,
          jmeno: currentDodavatel.jmeno,
          ulice: currentDodavatel.ulice || existingContact.ulice,
          mesto: currentDodavatel.mesto || existingContact.mesto,
          ico: currentDodavatel.ico || existingContact.ico,
          dic: currentDodavatel.dic || existingContact.dic,
          registrace: currentDodavatel.registrace || existingContact.registrace,
          bankAccounts: updatedAccounts,
          showVat: faktura.showVat !== false,
          poznamka: faktura.poznamka,
          defaultPolozky: faktura.polozky
        };
        updated = [...prev];
        updated[contactIndex] = updatedContact;
      } else {
        // Create new contact with this bank account
        const contactId = currentDodavatel.ico ? `ico-${currentDodavatel.ico}` : `id-${Date.now()}`;
        const newContact: Contact = {
          id: contactId,
          type: 'dodavatel',
          jmeno: currentDodavatel.jmeno,
          ulice: currentDodavatel.ulice || '',
          mesto: currentDodavatel.mesto || '',
          ico: currentDodavatel.ico || '',
          dic: currentDodavatel.dic || '',
          registrace: currentDodavatel.registrace || '',
          bankAccounts: [newBankInfo],
          showVat: faktura.showVat !== false,
          poznamka: faktura.poznamka,
          defaultPolozky: faktura.polozky
        };
        updated = [newContact, ...prev];
      }

      localStorage.setItem('faktura_contacts_list', JSON.stringify(updated));
      return updated;
    });

    setBankAccountLabelInput('');
    setAlertMsg({ 
      type: 'success', 
      text: `Bankovní účet (${faktura.payment.cisloUctu}) byl uložen k dodavateli "${currentDodavatel.jmeno}".` 
    });
  };

  // Apply a selected entrepreneur contact into form state (including Step 4 defaults)
  const applyDodavatelContact = (c: Contact, specificBank?: BankAccountInfo) => {
    setFaktura(prev => ({
      ...prev,
      dodavatel: {
        jmeno: c.jmeno,
        ulice: c.ulice,
        mesto: c.mesto,
        ico: c.ico,
        dic: c.dic,
        registrace: c.registrace || prev.dodavatel.registrace
      },
      showVat: c.showVat !== undefined ? c.showVat : prev.showVat,
      poznamka: c.poznamka !== undefined ? c.poznamka : prev.poznamka,
      polozky: (c.defaultPolozky && c.defaultPolozky.length > 0) ? c.defaultPolozky : prev.polozky
    }));

    const bankToApply = specificBank || (c.bankAccounts && c.bankAccounts.length > 0 ? c.bankAccounts[0] : undefined);
    if (bankToApply) {
      applyBankAccountToForm(bankToApply);
    }

    const vatText = c.showVat === false ? 'Neplátce DPH' : 'Plátce DPH';
    const itemsCount = c.defaultPolozky ? c.defaultPolozky.length : 0;
    const itemsText = itemsCount > 0 ? `${itemsCount} ${itemsCount === 1 ? 'položka' : itemsCount < 5 ? 'položky' : 'položek'}` : 'položky';
    const bankText = bankToApply ? `, účet ${bankToApply.cisloUctu}` : '';

    setAlertMsg({ 
      type: 'success', 
      text: `Načten dodavatel "${c.jmeno}" (${vatText}, ${itemsText}${bankText}). Údaje pro 4. krok byly automaticky doplněny.` 
    });
  };

  // Save current step 4 field values (DPH mode, items, notes) to active entrepreneur contact
  const saveStep4ToEntrepreneur = () => {
    const currentDodavatel = faktura.dodavatel;
    if (!currentDodavatel.jmeno || !currentDodavatel.jmeno.trim()) {
      setAlertMsg({ type: 'error', text: 'Nejprve vyplňte název dodavatele v 1. kroku.' });
      return;
    }

    setContacts(prev => {
      const contactIndex = prev.findIndex(c => 
        c.type === 'dodavatel' && (
          (c.ico && currentDodavatel.ico && c.ico === currentDodavatel.ico) ||
          (c.jmeno.toLowerCase().trim() === currentDodavatel.jmeno.toLowerCase().trim())
        )
      );

      let updated: Contact[];
      if (contactIndex >= 0) {
        const existingContact = prev[contactIndex];
        const updatedContact: Contact = {
          ...existingContact,
          jmeno: currentDodavatel.jmeno,
          ulice: currentDodavatel.ulice || existingContact.ulice,
          mesto: currentDodavatel.mesto || existingContact.mesto,
          ico: currentDodavatel.ico || existingContact.ico,
          dic: currentDodavatel.dic || existingContact.dic,
          registrace: currentDodavatel.registrace || existingContact.registrace,
          showVat: faktura.showVat !== false,
          poznamka: faktura.poznamka,
          defaultPolozky: faktura.polozky
        };
        updated = [...prev];
        updated[contactIndex] = updatedContact;
      } else {
        const contactId = currentDodavatel.ico ? `ico-${currentDodavatel.ico}` : `id-${Date.now()}`;
        const newContact: Contact = {
          id: contactId,
          type: 'dodavatel',
          jmeno: currentDodavatel.jmeno,
          ulice: currentDodavatel.ulice || '',
          mesto: currentDodavatel.mesto || '',
          ico: currentDodavatel.ico || '',
          dic: currentDodavatel.dic || '',
          registrace: currentDodavatel.registrace || '',
          showVat: faktura.showVat !== false,
          poznamka: faktura.poznamka,
          defaultPolozky: faktura.polozky
        };
        updated = [newContact, ...prev];
      }

      localStorage.setItem('faktura_contacts_list', JSON.stringify(updated));
      return updated;
    });

    setAlertMsg({ 
      type: 'success', 
      text: `Položky (${faktura.polozky.length}), režim DPH (${faktura.showVat !== false ? 'Plátce' : 'Neplátce'}) a poznámka byly uloženy k profilu dodavatele "${currentDodavatel.jmeno}".` 
    });
  };

  // Delete a specific bank account from entrepreneur contact
  const deleteBankAccountFromEntrepreneur = (contactId: string, bankId: string) => {
    setContacts(prev => {
      const updated = prev.map(c => {
        if (c.id === contactId && c.bankAccounts) {
          return {
            ...c,
            bankAccounts: c.bankAccounts.filter(b => b.id !== bankId)
          };
        }
        return c;
      });
      localStorage.setItem('faktura_contacts_list', JSON.stringify(updated));
      return updated;
    });
    setAlertMsg({ type: 'success', text: 'Bankovní účet byl odebrán z profilu dodavatele.' });
  };

  // Run official ARES register search for quick business detail discovery
  const runAresLookup = async (target: 'dodavatel' | 'odberatel') => {
    const currentIco = target === 'dodavatel' ? faktura.dodavatel.ico : faktura.odberatel.ico;
    const cleanIco = currentIco.replace(/\s+/g, '');

    if (!cleanIco) {
      setAlertMsg({ type: 'error', text: 'Zadejte prosím IČO k vyhledání.' });
      return;
    }

    if (!/^\d{8}$/.test(cleanIco)) {
      setAlertMsg({ type: 'error', text: 'IČO musí obsahovat přesně 8 číslic.' });
      return;
    }

    setIsAresLoading(target);
    setAlertMsg(null);

    try {
      // official REST database endpoint of Czech government
      const response = await fetch(`https://ares.gov.cz/ekonomicke-subjekty-v-be/rest/ekonomicke-subjekty/${cleanIco}`);
      
      if (!response.ok) {
        if (response.status === 404) {
          throw new Error('Subjekt se zadaným IČO nebyl v registru ARES nalezen.');
        }
        throw new Error('Nepodařilo se navázat spojení s registrem ARES (Chyba serveru).');
      }

      const data = await response.json();
      
      // Extract properties safely
      const name = data.obchodniJmeno || '';
      const dic = data.dic || '';
      
      let street = '';
      let city = '';

      if (data.sidlo) {
        const s = data.sidlo;
        const streetName = s.nazevUlice || s.nazevObce || '';
        const hn = s.cisloPopisne ? String(s.cisloPopisne) : '';
        const on = s.cisloOrientacni ? `/${s.cisloOrientacni}` : '';
        
        street = streetName;
        if (hn) {
          street += ` ${hn}${on}`;
        }
        
        const rawPsc = s.psc ? String(s.psc).replace(/\s/g, '') : '';
        const formattedPsc = rawPsc ? `${rawPsc.slice(0, 3)} ${rawPsc.slice(3)}` : '';
        const obec = s.nazevObce || '';
        city = `${formattedPsc} ${obec}`.trim();
      }

      // Update appropriate entity
      setFaktura(prev => {
        if (target === 'dodavatel') {
          return {
            ...prev,
            dodavatel: {
              ...prev.dodavatel,
              jmeno: name,
              ulice: street,
              mesto: city,
              dic: dic || prev.dodavatel.dic || `CZ${cleanIco}`
            }
          };
        } else {
          return {
            ...prev,
            odberatel: {
              ...prev.odberatel,
              jmeno: name,
              ulice: street,
              mesto: city,
              dic: dic || `CZ${cleanIco}`
            }
          };
        }
      });

      setAlertMsg({ type: 'success', text: `Údaje pro "${name}" byly úspěšně načteny z registru ARES.` });

    } catch (err: any) {
      console.error(err);
      setAlertMsg({ type: 'error', text: err.message || 'Chyba připojení k ARES.' });
    } finally {
      setIsAresLoading(null);
    }
  };

  // State handles for fast item fields
  const handleItemUpdate = (id: string, field: keyof Polozka, val: any) => {
    setFaktura(prev => ({
      ...prev,
      polozky: prev.polozky.map(item => {
        if (item.id === id) {
          const updated = { ...item, [field]: val };
          return updated;
        }
        return item;
      })
    }));
  };

  const handleAddItem = () => {
    const newId = String(Date.now());
    const newItem: Polozka = {
      id: newId,
      popis: 'Nová položka (Služby / Práce)',
      pocet: 1,
      jednotka: 'hod',
      cenaZaJednotku: 500,
      sazbaDph: 21
    };
    setFaktura(prev => ({
      ...prev,
      polozky: [...prev.polozky, newItem]
    }));
  };

  const handleRemoveItem = (id: string) => {
    if (faktura.polozky.length <= 1) {
      setAlertMsg({ type: 'error', text: 'Faktura musí obsahovat alespoň jednu položku.' });
      return;
    }
    setFaktura(prev => ({
      ...prev,
      polozky: prev.polozky.filter(it => it.id !== id)
    }));
  };

  // Reset/draft utilities
  const handleResetToDefault = () => {
    setConfirmModal({
      isOpen: true,
      title: 'Obnovit výchozí ukázková data',
      message: 'Opravdu si přejete obnovit výchozí ukázková data? Vaše neuložené změny ve formuláři budou přepsány.',
      confirmLabel: 'Obnovit výchozí data',
      confirmVariant: 'warning',
      onConfirm: () => {
        setFaktura(getDefaultInvoice());
        setSignatureDataUrl(null);
        setAlertMsg({ type: 'success', text: 'Obnovena výchozí ukázková faktura.' });
      }
    });
  };

  const handleClearAll = () => {
    setConfirmModal({
      isOpen: true,
      title: 'Vymazat celý formulář',
      message: 'Opravdu si přejete vymazat celý formulář faktury? Všechny neuložené údaje ve formuláři budou smazány.',
      confirmLabel: 'Vymazat formulář',
      confirmVariant: 'danger',
      onConfirm: () => {
        setFaktura({
          cisloFaktury: '2026' + String(Date.now()).slice(-4),
          dodavatel: { jmeno: '', ulice: '', mesto: '', ico: '', dic: '', registrace: '' },
          odberatel: { jmeno: '', ulice: '', mesto: '', ico: '', dic: '' },
          payment: { cisloUctu: '', iban: '', swift: '', variabilniSymbol: '', konstantniSymbol: '', specifickySymbol: '', mena: 'CZK' },
          terminy: {
            datumVystaveni: new Date().toISOString().split('T')[0],
            datumZdanitelnehoPlneni: new Date().toISOString().split('T')[0],
            datumSplatnosti: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
          },
          polozky: [
            { id: '1', popis: 'Položka faktury', pocet: 1, jednotka: 'hod', cenaZaJednotku: 0, sazbaDph: 21 }
          ],
          poznamka: '',
          showVat: true
        });
        setSignatureDataUrl(null);
        setAlertMsg({ type: 'success', text: 'Formulář byl kompletně vymazán.' });
      }
    });
  };

  // Store profile to local storage as future default
  const handleSaveProfile = () => {
    const profileToStore = {
      dodavatel: faktura.dodavatel,
      payment: faktura.payment,
      defaultPolozky: faktura.polozky,
      showVat: faktura.showVat !== false,
      poznamka: faktura.poznamka
    };
    localStorage.setItem('faktura_default_profile', JSON.stringify(profileToStore));
    if (faktura.dodavatel.jmeno) {
      saveContact('dodavatel', faktura.dodavatel);
    }
    setAlertMsg({ type: 'success', text: 'Váš dodavatelský profil, položky, DPH režim a bankovní údaje byly uloženy pro příští návštěvy.' });
  };

  // Canvas drawing event handlers for interactive signature pad
  const getCanvasCoordinates = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    
    let clientX = 0;
    let clientY = 0;

    if ('touches' in e) {
      if (e.touches.length === 0) return { x: 0, y: 0 };
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    // Scale back to real resolution
    const x = ((clientX - rect.left) / rect.width) * canvas.width;
    const y = ((clientY - rect.top) / rect.height) * canvas.height;
    return { x, y };
  };

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { x, y } = getCanvasCoordinates(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    setIsDrawing(true);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    e.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const { x, y } = getCanvasCoordinates(e);
    ctx.lineTo(x, y);
    ctx.strokeStyle = '#0f172a'; // Deep charcoal stroke
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  };

  const stopDrawing = () => {
    if (isDrawing) {
      setIsDrawing(false);
      saveCanvasData();
    }
  };

  const clearSignatureCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setSignatureDataUrl(null);
  };

  const saveCanvasData = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    // Check if canvas is completely blank before saving
    const buffer = new Uint32Array(canvas.getContext('2d')!.getImageData(0, 0, canvas.width, canvas.height).data.buffer);
    const hasDrawn = buffer.some(color => color !== 0);
    
    if (hasDrawn) {
      const url = canvas.toDataURL('image/png');
      setSignatureDataUrl(url);
    } else {
      setSignatureDataUrl(null);
    }
  };

  // Format Helper for Currency Display (Czech style)
  const formatCzechCurrency = (value: number, currencyCode = 'CZK') => {
    return value.toLocaleString('cs-CZ', {
      style: 'currency',
      currency: currencyCode,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  };

  // Format numbers without currency suffix
  const formatCzechNumberOnly = (value: number) => {
    return value.toLocaleString('cs-CZ', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
  };

  // Standard short date display (DD.MM.YYYY)
  const formatInputToCzechDate = (isoString: string) => {
    if (!isoString) return '';
    const parts = isoString.split('-');
    if (parts.length !== 3) return isoString;
    return `${parts[2]}.${parts[1]}.${parts[0]}`;
  };

  // Safe window printing action
  const handleTriggerPrint = () => {
    // Save to history list to auto-persist changes before printing
    try {
      handleSaveInvoiceToHistory();
    } catch (err) {
      console.warn("Failed automatic history save on print:", err);
    }

    const printContent = document.getElementById('faktura-sheet-preview');
    if (!printContent) {
      window.focus();
      window.print();
      return;
    }

    try {
      let printFrame = document.getElementById('print-iframe') as HTMLIFrameElement;
      if (!printFrame) {
        printFrame = document.createElement('iframe');
        printFrame.id = 'print-iframe';
        printFrame.style.position = 'fixed';
        printFrame.style.right = '0';
        printFrame.style.bottom = '0';
        printFrame.style.width = '0';
        printFrame.style.height = '0';
        printFrame.style.border = '0';
        printFrame.style.zIndex = '-9999';
        document.body.appendChild(printFrame);
      }
      
      const frameDoc = printFrame.contentDocument || printFrame.contentWindow?.document;
      if (frameDoc) {
        frameDoc.open();
        frameDoc.write(`
          <!DOCTYPE html>
          <html>
            <head>
              <title>Faktura - ${faktura.cisloFaktury || 'Tisk'}</title>
              <meta charset="UTF-8" />
            </head>
            <body class="bg-white">
              <div class="faktura-paper font-sans">
                ${printContent.innerHTML}
              </div>
            </body>
          </html>
        `);
        frameDoc.close();

        // Copy styles/links from parent head so tailwind compile looks identical
        const parentStyles = document.querySelectorAll('head style, head link');
        const frameHead = frameDoc.querySelector('head');
        if (frameHead) {
          parentStyles.forEach(styleNode => {
            frameHead.appendChild(styleNode.cloneNode(true));
          });
          
          // Inject bespoke print rules for perfect full resolution A4 sheet PDF formatting
          const extraStyle = frameDoc.createElement('style');
          extraStyle.textContent = `
            @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@400;500;700&display=swap');
            body {
              background-color: #ffffff !important;
              color: #000000 !important;
              font-family: 'Inter', system-ui, -apple-system, sans-serif !important;
              padding: 0 !important;
              margin: 0 !important;
            }
            .faktura-paper {
              box-shadow: none !important;
              border: none !important;
              padding: 0 !important;
              margin: 0 !important;
              width: 100% !important;
              max-width: 100% !important;
              height: auto !important;
              min-height: auto !important;
              background-color: #ffffff !important;
            }
            .no-print, [id*="btn-"], button {
              display: none !important;
            }
            @page {
              size: A4;
              margin: 1.5cm;
            }
          `;
          frameHead.appendChild(extraStyle);
        }

        // Wait brief moment then fire native iframe trigger
        setTimeout(() => {
          printFrame.contentWindow?.focus();
          printFrame.contentWindow?.print();
        }, 500);
      }
    } catch (e) {
      console.error('Sandboxed iframe printing failed, relying on fallback print:', e);
      window.focus();
      window.print();
    }
  };

  if (currentScreen === 'dashboard') {
    const totalVolume = historyInvoices.reduce((sum, item) => sum + item.totalAmount, 0);
    const paidVolume = historyInvoices.filter(item => item.isPaid).reduce((sum, item) => sum + item.totalAmount, 0);
    const unpaidVolume = historyInvoices.filter(item => !item.isPaid).reduce((sum, item) => sum + item.totalAmount, 0);

    return (
      <div className="min-h-screen bg-[#F1F5F9] text-slate-900 antialiased flex flex-col">
        {/* Dashboard Header */}
        <header className="border-b border-slate-200 bg-white shadow-xs sticky top-0 z-30">
          <div className="max-w-7xl mx-auto px-4 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center text-white font-bold text-xl shadow-sm">
                F
              </div>
              <div>
                <h1 className="text-sm font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                  Factura.cz <span className="bg-blue-50 text-blue-700 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border border-blue-100">Klientská sekce</span>
                </h1>
                <p className="text-[10px] text-slate-500 font-medium">Správa a přehled vytvořených faktur pro OSVČ</p>
              </div>
            </div>

            <button
              onClick={handleCreateNewClick}
              className="inline-flex items-center gap-1.5 px-4.5 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow-sm transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Vytvořit novou fakturu</span>
            </button>
          </div>
        </header>

        {/* Global Notification Alerts */}
        <AnimatePresence>
          {alertMsg && (
            <motion.div 
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className={`border-t text-xs font-medium py-2.5 px-4 transition-all text-center ${
                alertMsg.type === 'success' ? 'bg-blue-50 text-blue-800 border-blue-100' : 'bg-rose-50 text-rose-800 border-rose-100'
              }`}
            >
              <div className="max-w-7xl mx-auto flex items-center justify-center gap-2">
                {alertMsg.type === 'success' ? <Check className="w-4 h-4 text-blue-600" /> : <X className="w-4 h-4 text-rose-600" />}
                <span>{alertMsg.text}</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Dashboard Main Stats Panel */}
        <div className="max-w-7xl w-full mx-auto px-4 pt-6 pb-2">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            
            {/* Stat 1: Total volume */}
            <div className="bg-white border border-slate-200 rounded-xl p-4.5 shadow-2xs flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Celkový fakturovaný objem</span>
                <p className="text-xl font-bold text-slate-800 mt-1">{formatCzechCurrency(totalVolume, 'CZK')}</p>
                <span className="text-[10px] text-slate-500 font-medium block mt-0.5 font-sans">Celkem {historyInvoices.length} faktur</span>
              </div>
              <div className="w-10 h-10 rounded-full bg-slate-50 flex items-center justify-center text-slate-600">
                <FileText className="w-5 h-5 text-slate-400" />
              </div>
            </div>

            {/* Stat 2: Paid Volume */}
            <div className="bg-white border border-slate-200 rounded-xl p-4.5 shadow-2xs flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Zaplacené faktury</span>
                <p className="text-xl font-bold text-emerald-600 mt-1">{formatCzechCurrency(paidVolume, 'CZK')}</p>
                <span className="text-[10px] text-emerald-600/85 font-medium block mt-0.5 font-sans">{historyInvoices.filter(it => it.isPaid).length} uhrazeno</span>
              </div>
              <div className="w-10 h-10 rounded-full bg-emerald-50 flex items-center justify-center text-emerald-600">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </div>

            {/* Stat 3: Unpaid Volume */}
            <div className="bg-white border border-slate-200 rounded-xl p-4.5 shadow-2xs flex items-center justify-between">
              <div>
                <span className="text-[10px] uppercase font-bold tracking-wider text-slate-400">Nezaplacené / K úhradě</span>
                <p className="text-xl font-bold text-rose-600 mt-1">{formatCzechCurrency(unpaidVolume, 'CZK')}</p>
                <span className="text-[10px] text-rose-500 font-medium block mt-0.5 font-sans">{historyInvoices.filter(it => !it.isPaid).length} čeká na platbu</span>
              </div>
              <div className="w-10 h-10 rounded-full bg-rose-50 flex items-center justify-center text-rose-500">
                <Info className="w-5 h-5" />
              </div>
            </div>

          </div>
        </div>

        {/* History table list */}
        <main className="max-w-7xl w-full mx-auto px-4 py-4 grow">
          <div className="bg-white border border-slate-200 rounded-xl shadow-xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex items-center justify-between flex-wrap gap-2.5">
              <div>
                <h2 className="text-sm font-bold text-slate-800">Historie vytvořených faktur</h2>
                <p className="text-[11px] text-slate-400 font-medium font-sans">Seznam všech dokumentů a jejich platební stavy</p>
              </div>
              
              <div className="text-[11px] text-slate-500 font-medium font-sans bg-slate-50 px-3 py-1 rounded border border-slate-100">
                Data jsou bezpečně uchována ve vašem prohlížeči (LocalStorage).
              </div>
            </div>

            {historyInvoices.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-450 uppercase tracking-wider font-bold text-[10px] border-b border-slate-150">
                      <th className="py-3 px-4 font-sans text-slate-500">Číslo faktury</th>
                      <th className="py-3 px-4 font-sans text-slate-500">Odběratel</th>
                      <th className="py-3 px-4 font-sans text-slate-500">Datum vystavení</th>
                      <th className="py-3 px-4 font-sans text-slate-500">Částka</th>
                      <th className="py-3 px-4 text-center font-sans text-slate-500">Stav platby</th>
                      <th className="py-3 px-4 text-right font-sans text-slate-500">Akce</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {historyInvoices.map((item) => (
                      <tr 
                        key={item.id} 
                        className="hover:bg-slate-50/50 transition-colors group cursor-pointer"
                        onClick={() => handleEditInvoice(item)}
                      >
                        {/* ID / Code */}
                        <td className="py-3.5 px-4 font-mono font-bold text-slate-800">
                          {item.faktura.cisloFaktury}
                        </td>
                        
                        {/* Customer */}
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-slate-800">{item.faktura.odberatel.jmeno || <span className="italic text-slate-300">Příjemce bez názvu</span>}</div>
                          {item.faktura.odberatel.ico && <div className="text-[10px] text-slate-400 font-mono mt-0.5 font-sans">IČO: {item.faktura.odberatel.ico}</div>}
                        </td>

                        {/* Created At */}
                        <td className="py-3.5 px-4 text-slate-500 font-medium font-sans">
                          {formatInputToCzechDate(item.createdAt)}
                        </td>

                        {/* Amount */}
                        <td className="py-3.5 px-4 font-bold text-slate-800 font-sans">
                          {formatCzechCurrency(item.totalAmount, item.faktura.payment.mena)}
                        </td>

                        {/* Paid Toggle Status */}
                        <td className="py-3.5 px-4 text-center">
                          <button
                            type="button"
                            onClick={(e) => handleTogglePaid(item.id, e)}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider cursor-pointer transition-all border ${
                              item.isPaid 
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200/60' 
                                : 'bg-amber-50 text-amber-600 border-amber-200/60'
                            }`}
                          >
                            <span className={`w-1.5 h-1.5 rounded-full ${item.isPaid ? 'bg-emerald-600' : 'bg-amber-500'}`}></span>
                            <span>{item.isPaid ? 'Zaplaceno' : 'Uhradit / Nezaplaceno'}</span>
                          </button>
                        </td>

                        {/* Actions row */}
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5" onClick={e => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => handleEditInvoice(item)}
                              className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-md transition-colors cursor-pointer"
                              title="Upravit fakturu"
                            >
                              <PenTool className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setFaktura(item.faktura);
                                setEditingInvoiceId(item.id);
                                setTimeout(() => {
                                  handleTriggerPrint();
                                }, 300);
                              }}
                              className="p-1.5 bg-slate-105 hover:bg-slate-200 text-slate-600 rounded-md transition-colors cursor-pointer"
                              title="Rychlý tisk"
                            >
                              <Printer className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleDeleteInvoice(item.id, item.faktura.cisloFaktury, e)}
                              className="p-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 rounded-md transition-colors border border-rose-100 cursor-pointer"
                              title="Odstranit"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="text-center py-20 px-4">
                <div className="w-16 h-16 bg-blue-50 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-4 border border-blue-100">
                  <FileText className="w-8 h-8" />
                </div>
                <h3 className="text-sm font-bold text-slate-800">Zatím nemáte vytvořené žádné faktury</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 mb-6 font-sans">
                  Vytvořte svou první profesionální DPH fakturu. Veškeré údaje se bezpečně uloží do historie.
                </p>
                <button
                  onClick={handleCreateNewClick}
                  className="inline-flex items-center gap-1.5 px-4.5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg shadow-sm transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Vytvořit první fakturu</span>
                </button>
              </div>
            )}
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F1F5F9] text-slate-900 antialiased flex flex-col">
      
      {/* Top Banner & Control Board (Hides during native print) */}
      <header id="control-panel-header" className="no-print border-b border-slate-200 bg-white shadow-xs sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 py-3.5 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          
          {/* Logo & Headline */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center text-white font-bold text-xl shadow-sm">
              F
            </div>
            <div>
              <h1 className="text-sm font-bold uppercase tracking-wider text-slate-800 flex items-center gap-2">
                Factura.cz <span className="bg-blue-50 text-blue-700 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border border-blue-100">Pro OSVČ</span>
              </h1>
              <p className="text-[10px] text-slate-500 font-medium">Inteligentní fakturační nástroj pro plátce i neplátce DPH</p>
            </div>
          </div>

          {/* Core App Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setCurrentScreen('dashboard')}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-lg transition-colors cursor-pointer"
              title="Návrat na přehled vytvořených faktur"
              id="btn-back-dashboard"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-slate-505" />
              <span>Zpět na přehled</span>
            </button>

            <button
              onClick={handleSaveInvoiceToHistory}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-50 hover:bg-blue-100/80 text-blue-700 border border-blue-100 text-xs font-bold rounded-lg transition-colors cursor-pointer shadow-2xs"
              title="Uloží rozpracovanou fakturu do přehledu historie"
              id="btn-save-invoice"
            >
              <Save className="w-3.5 h-3.5 text-blue-600" />
              <span>Uložit do historie</span>
            </button>

            <div className="h-6 w-[1px] bg-slate-200 hidden md:block"></div>

            <button
              onClick={handleSaveProfile}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer"
              title="Uloží Dodavatele a Bankovní spojení jako Váš výchozí profil"
              id="btn-save-profile"
            >
              <span>Uložit jako prof.</span>
            </button>

            <button
              onClick={handleResetToDefault}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-slate-200 hover:bg-slate-50 text-slate-600 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer"
              id="btn-reset-default"
            >
              <span>Výchozí data</span>
            </button>

            <button
              onClick={handleClearAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-50/50 hover:bg-rose-100/50 border border-rose-100 text-rose-600 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer"
              id="btn-clear-all"
            >
              <span>Smazat vše</span>
            </button>

            <div className="h-6 w-[1px] bg-slate-200 hidden md:block"></div>

            <button
              onClick={handleTriggerPrint}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-slate-800 hover:bg-black text-white text-xs font-bold rounded-lg shadow-sm transition-colors cursor-pointer"
              id="btn-print-invoice"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Vytisknout / PDF</span>
            </button>
          </div>
        </div>

        {/* Global Notification Alerts */}
        <AnimatePresence>
          {alertMsg && (
            <motion.div 
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className={`border-t text-xs font-medium py-2.5 px-4 transition-all text-center ${
                alertMsg.type === 'success' ? 'bg-blue-50 text-blue-800 border-blue-100' : 'bg-rose-50 text-rose-800 border-rose-100'
              }`}
              id="global-alert-box"
            >
              <div className="max-w-7xl mx-auto flex items-center justify-center gap-2">
                {alertMsg.type === 'success' ? <Check className="w-4 h-4 text-blue-600" /> : <X className="w-4 h-4 text-rose-600" />}
                <span>{alertMsg.text}</span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Layout Mode Control Box */}
        <div className="bg-slate-50 border-t border-slate-200 px-4 py-2">
          <div className="max-w-7xl mx-auto flex items-center justify-between">
            <div className="flex bg-slate-200/70 p-0.5 rounded-lg text-xs" id="view-mode-tabs">
              <button
                onClick={() => setViewMode('form')}
                className={`px-3 py-1.5 rounded-md font-semibold transition-all cursor-pointer ${viewMode === 'form' ? 'bg-white text-slate-800 shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
                id="tab-view-form"
              >
                Upravit formulář
              </button>
              <button
                onClick={() => setViewMode('split')}
                className={`hidden lg:block px-3 py-1.5 rounded-md font-semibold transition-all cursor-pointer ${viewMode === 'split' ? 'bg-white text-slate-800 shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
                id="tab-view-split"
              >
                Rozdělená obrazovka
              </button>
              <button
                onClick={() => setViewMode('preview')}
                className={`px-3 py-1.5 rounded-md font-semibold transition-all cursor-pointer ${viewMode === 'preview' ? 'bg-white text-slate-800 shadow-xs' : 'text-slate-500 hover:text-slate-800'}`}
                id="tab-view-preview"
              >
                Náhled a Tisk (A4)
              </button>
            </div>

            <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400 hidden sm:flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-blue-600" />
              <span>Automatické zaokrouhlování na 2 desetinná místa dle českých standardů DPH</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Grid Viewport */}
      <main className="grow flex flex-col lg:flex-row max-w-7xl w-full mx-auto p-4 gap-6 relative">
        
        {/* LEFT COLUMN: EDITOR FORM */}
        <div id="invoice-editor-section" className={`no-print flex-col ${
          viewMode === 'form' ? 'w-full flex' : viewMode === 'split' ? 'w-full lg:w-1/2 flex' : 'hidden'
        }`}>
          <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden flex flex-col">
            
            {/* Step Selection Header */}
            <div className="flex border-b border-slate-200 overflow-x-auto scrollbar-none bg-slate-50/50">
              <button
                onClick={() => setActiveTab('dodavatel')}
                className={`flex items-center gap-1.5 px-4 py-3 text-xs font-semibold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'dodavatel' ? 'border-slate-800 text-slate-900 bg-white' : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
                id="step-tab-dodavatel"
              >
                <Building className="w-3.5 h-3.5" />
                <span>1. Dodavatel</span>
              </button>
              <button
                onClick={() => setActiveTab('odberatel')}
                className={`flex items-center gap-1.5 px-4 py-3 text-xs font-semibold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'odberatel' ? 'border-slate-800 text-slate-900 bg-white' : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
                id="step-tab-odberatel"
              >
                <User className="w-3.5 h-3.5" />
                <span>2. Odběratel</span>
              </button>
              <button
                onClick={() => setActiveTab('platba')}
                className={`flex items-center gap-1.5 px-4 py-3 text-xs font-semibold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'platba' ? 'border-slate-800 text-slate-900 bg-white' : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
                id="step-tab-platba"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>3. Platba & Banka</span>
              </button>
              <button
                onClick={() => setActiveTab('polozky')}
                className={`flex items-center gap-1.5 px-4 py-3 text-xs font-semibold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'polozky' ? 'border-slate-800 text-slate-900 bg-white' : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
                id="step-tab-polozky"
              >
                <Trash2 className="w-3.5 h-3.5 text-slate-400" />
                <span>4. Položky & Termíny</span>
              </button>
              <button
                onClick={() => setActiveTab('podpis')}
                className={`flex items-center gap-1.5 px-4 py-3 text-xs font-semibold border-b-2 transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'podpis' ? 'border-slate-800 text-slate-900 bg-white' : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
                id="step-tab-podpis"
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>5. Razítko & Podpis</span>
              </button>
            </div>

            {/* Tab Form Body */}
            <div className="p-5 grow overflow-y-auto max-h-[calc(100vh-280px)]">
              
              {/* TAB 1: DODAVATEL */}
              {activeTab === 'dodavatel' && (
                <div className="space-y-4" id="form-dodavatel-pane">
                  <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 flex items-start gap-2.5">
                    <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                    <p className="text-xs text-slate-600 leading-normal">
                      Zadejte identifikační číslo (IČO). Stisknutím tlačítka <strong>Vyhledat v registru ARES</strong> můžete automaticky načíst název firmy, DIČ a oficiální sídlo.
                    </p>
                  </div>

                  {/* Contacts directory widget */}
                  <div className="bg-blue-50/40 p-3 rounded-lg border border-blue-100/50 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Bookmark className="w-3.5 h-3.5 text-blue-600" />
                        <span>Adresář dodavatelů (Rychlé načtení)</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => saveContact('dodavatel', faktura.dodavatel)}
                        className="text-[10px] text-blue-700 bg-white hover:bg-blue-50 border border-blue-200 px-2 py-1 rounded font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        title="Uloží aktuální údaje dodavatele do Vašeho adresáře"
                      >
                        <Save className="w-3 h-3 text-blue-600" />
                        <span>Uložit aktuální</span>
                      </button>
                    </div>
                    
                    {contacts.filter(c => c.type === 'dodavatel').length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                        {contacts.filter(c => c.type === 'dodavatel').map(c => {
                          const hasBanks = c.bankAccounts && c.bankAccounts.length > 0;
                          const isNonVat = c.showVat === false;
                          const itemsCount = c.defaultPolozky ? c.defaultPolozky.length : 0;

                          return (
                            <div key={c.id} className="bg-white border border-slate-200 hover:border-blue-400 p-2.5 rounded-lg text-xs text-slate-700 transition-all shadow-2xs flex flex-col justify-between gap-1.5">
                              <div className="flex items-start justify-between gap-1">
                                <button
                                  type="button"
                                  onClick={() => applyDodavatelContact(c)}
                                  className="font-bold text-slate-800 hover:text-blue-600 transition-colors text-left cursor-pointer flex-1 line-clamp-1"
                                  title="Načíst dodavatele i s položkami a nastavením DPH do formuláře"
                                >
                                  {c.jmeno} {c.ico ? <span className="text-slate-400 font-mono font-normal">({c.ico})</span> : ''}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => deleteContact(c.id)}
                                  className="text-slate-400 hover:text-rose-600 p-0.5 rounded transition-colors cursor-pointer shrink-0"
                                  title="Smazat kontakt"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              {/* Badges for Step 4 defaults (DPH mode & Items) */}
                              <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
                                <span className={`px-1.5 py-0.2 rounded font-bold ${isNonVat ? 'bg-amber-50 text-amber-700 border border-amber-200' : 'bg-emerald-50 text-emerald-700 border border-emerald-200'}`}>
                                  {isNonVat ? 'Neplátce DPH' : 'Plátce DPH'}
                                </span>
                                {itemsCount > 0 && (
                                  <span className="bg-slate-100 text-slate-600 px-1.5 py-0.2 rounded border border-slate-200 font-medium">
                                    {itemsCount} {itemsCount === 1 ? 'položka' : itemsCount < 5 ? 'položky' : 'položek'}
                                  </span>
                                )}
                              </div>

                              {/* Bank accounts list under entrepreneur info */}
                              {hasBanks ? (
                                <div className="mt-0.5 pt-1 border-t border-slate-100 flex flex-wrap gap-1 items-center">
                                  <span className="text-[10px] font-medium text-slate-500 flex items-center gap-0.5">
                                    <CreditCard className="w-3 h-3 text-blue-600" />
                                    <span>{c.bankAccounts!.length === 1 ? 'Účet:' : 'Účty:'}</span>
                                  </span>
                                  {c.bankAccounts!.map(b => (
                                    <button
                                      type="button"
                                      key={b.id} 
                                      className="text-[10px] font-mono bg-blue-50/80 text-blue-800 border border-blue-200/80 px-1.5 py-0.2 rounded font-semibold cursor-pointer hover:bg-blue-100 transition-colors"
                                      onClick={() => applyDodavatelContact(c, b)}
                                      title={`Načíst profil dodavatele s účtem ${b.cisloUctu}`}
                                    >
                                      {b.cisloUctu}
                                    </button>
                                  ))}
                                </div>
                              ) : (
                                <div className="text-[10px] text-slate-400 italic">
                                  Bez uloženého účtu (přidejte v 3. kroku)
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-[10px] text-slate-500 italic">Zatím nemáte v adresáři žádné dodavatele. Vyplňte formulář a klikněte na "Uložit aktuální" pro rychlé načtení příště.</p>
                    )}
                  </div>

                  {/* Factura Number */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Číslo faktury (Evidenční číslo)</label>
                      <input
                        type="text"
                        value={faktura.cisloFaktury}
                        onChange={e => {
                          const val = e.target.value;
                          setFaktura(prev => ({ 
                            ...prev, 
                            cisloFaktury: val,
                            payment: { ...prev.payment, variabilniSymbol: val } // auto-mirror variable symbol as standard
                          }));
                        }}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600"
                        placeholder="Např. 20260015"
                        id="input-cislo-faktury"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Variabilní symbol (obvykle shodný s číslem f.)</label>
                      <input
                        type="text"
                        value={faktura.payment.variabilniSymbol}
                        onChange={e => setFaktura(prev => ({ 
                          ...prev, 
                          payment: { ...prev.payment, variabilniSymbol: e.target.value }
                        }))}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-mono"
                        placeholder="Při prázdném použije číslo f."
                        id="input-variabilni-symbol"
                      />
                    </div>
                  </div>

                  <div className="border-t border-slate-100 my-2"></div>

                  {/* ICO Search */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">IČO dodavatele</label>
                    <div className="flex gap-2">
                      <div className="relative grow">
                        <input
                          type="text"
                          value={faktura.dodavatel.ico}
                          onChange={e => setFaktura(prev => ({ 
                            ...prev, 
                            dodavatel: { ...prev.dodavatel, ico: e.target.value } 
                          }))}
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-mono"
                          placeholder="Např. 09482156"
                          id="input-dodavatel-ico"
                        />
                        {faktura.dodavatel.ico && (
                          <div className="absolute right-2.5 top-2.5">
                            {validateCzechIco(faktura.dodavatel.ico) ? (
                              <span className="text-[10px] text-blue-600 font-bold bg-blue-50 px-1.5 py-0.5 rounded border border-blue-100">Validní</span>
                            ) : (
                              <span className="text-[10px] text-rose-500 font-semibold bg-rose-50 px-1.5 py-0.5 rounded border border-rose-100">Nevalidní</span>
                            )}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => runAresLookup('dodavatel')}
                        disabled={isAresLoading !== null}
                        className="px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        id="btn-ares-dodavatel"
                      >
                        {isAresLoading === 'dodavatel' ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )}
                        <span>ARES</span>
                      </button>
                    </div>
                  </div>

                  {/* Supplier Info */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Název firmy nebo Jméno</label>
                    <input
                      type="text"
                      value={faktura.dodavatel.jmeno}
                      onChange={e => setFaktura(prev => ({ ...prev, dodavatel: { ...prev.dodavatel, jmeno: e.target.value } }))}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600"
                      placeholder="Jméno příjmení nebo obchodní název"
                      id="input-dodavatel-jmeno"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">DIČ dodavatele (Povinné pro plátce DPH)</label>
                      <input
                        type="text"
                        value={faktura.dodavatel.dic}
                        onChange={e => setFaktura(prev => ({ ...prev, dodavatel: { ...prev.dodavatel, dic: e.target.value } }))}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-mono"
                        placeholder="Např. CZ12345678"
                        id="input-dodavatel-dic"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Ulice a číslo popisné</label>
                      <input
                        type="text"
                        value={faktura.dodavatel.ulice}
                        onChange={e => setFaktura(prev => ({ ...prev, dodavatel: { ...prev.dodavatel, ulice: e.target.value } }))}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600"
                        placeholder="Např. Nádražní 116/24"
                        id="input-dodavatel-ulice"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">PSČ a Město</label>
                      <input
                        type="text"
                        value={faktura.dodavatel.mesto}
                        onChange={e => setFaktura(prev => ({ ...prev, dodavatel: { ...prev.dodavatel, mesto: e.target.value } }))}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600"
                        placeholder="Např. 150 00 Praha 5 - Smíchov"
                        id="input-dodavatel-mesto"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Registrační doložka (živnostenský úřad atd.)</label>
                      <input
                        type="text"
                        value={faktura.dodavatel.registrace}
                        onChange={e => setFaktura(prev => ({ ...prev, dodavatel: { ...prev.dodavatel, registrace: e.target.value } }))}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 text-xs"
                        placeholder="Zapsán v Živnostenském rejstříku..."
                        id="input-dodavatel-registrace"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: ODBĚRATEL */}
              {activeTab === 'odberatel' && (
                <div className="space-y-4" id="form-odberatel-pane">
                  <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 flex items-start gap-2.5">
                    <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                    <p className="text-xs text-slate-600 leading-normal">
                      Zadejte IČO odběratele (klienta). Stisknutím tlačítka <strong>Vyhledat v registru ARES</strong> můžete okamžitě načíst data firmy přímo z registru podnikatelů Ministerstva financí ČR.
                    </p>
                  </div>

                  {/* Contacts directory widget */}
                  <div className="bg-blue-50/40 p-3 rounded-lg border border-blue-100/50 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Bookmark className="w-3.5 h-3.5 text-blue-600" />
                        <span>Adresář odběratelů / Klientů</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => saveContact('odberatel', faktura.odberatel)}
                        className="text-[10px] text-blue-700 bg-white hover:bg-blue-50 border border-blue-200 px-2 py-1 rounded font-bold flex items-center gap-1 cursor-pointer transition-colors"
                        title="Uloží aktuální údaje klienta do Vašeho adresáře"
                      >
                        <Save className="w-3 h-3 text-blue-600" />
                        <span>Uložit aktuální</span>
                      </button>
                    </div>
                    
                    {contacts.filter(c => c.type === 'odberatel').length > 0 ? (
                      <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
                        {contacts.filter(c => c.type === 'odberatel').map(c => (
                          <div key={c.id} className="inline-flex items-center gap-1.5 bg-white border border-slate-200 hover:border-blue-400 pl-2 pr-1 py-0.5 rounded-md text-[11px] text-slate-700 transition-all shadow-2xs">
                            <button
                              type="button"
                              onClick={() => {
                                setFaktura(prev => ({
                                  ...prev,
                                  odberatel: {
                                    jmeno: c.jmeno,
                                    ulice: c.ulice,
                                    mesto: c.mesto,
                                    ico: c.ico,
                                    dic: c.dic
                                  }
                                }));
                                setAlertMsg({ type: 'success', text: `Údaje odběratele "${c.jmeno}" byly načteny.` });
                              }}
                              className="font-semibold hover:text-blue-600 transition-colors text-left cursor-pointer"
                              title="Načíst do formuláře"
                            >
                              {c.jmeno.slice(0, 22)}{c.jmeno.length > 22 ? '...' : ''} {c.ico ? `(${c.ico})` : ''}
                            </button>
                            <button
                              type="button"
                              onClick={() => deleteContact(c.id)}
                              className="text-slate-400 hover:text-rose-600 p-0.5 rounded transition-colors cursor-pointer"
                              title="Smazat kontakt"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[10px] text-slate-500 italic">Zatím nemáte v adresáři žádné odběratele. Vyplňte formulář a klikněte na "Uložit aktuální" pro rychlé načtení příště.</p>
                    )}
                  </div>

                  {/* Client ICO */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">IČO odběratele (Klienta)</label>
                    <div className="flex gap-2">
                      <div className="relative grow">
                        <input
                          type="text"
                          value={faktura.odberatel.ico}
                          onChange={e => setFaktura(prev => ({ 
                            ...prev, 
                            odberatel: { ...prev.odberatel, ico: e.target.value } 
                          }))}
                          className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-mono"
                          placeholder="Např. 24128563"
                          id="input-odberatel-ico"
                        />
                        {faktura.odberatel.ico && (
                          <div className="absolute right-2.5 top-2.5">
                            {validateCzechIco(faktura.odberatel.ico) ? (
                              <span className="text-[10px] text-blue-600 font-bold bg-blue-50 px-1.5 py-0.5 rounded border border-blue-100">Validní</span>
                            ) : (
                              <span className="text-[10px] text-rose-500 font-semibold bg-rose-50 px-1.5 py-0.5 rounded border border-rose-100">Nevalidní</span>
                            )}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => runAresLookup('odberatel')}
                        disabled={isAresLoading !== null}
                        className="px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                        id="btn-ares-odberatel"
                      >
                        {isAresLoading === 'odberatel' ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )}
                        <span>ARES</span>
                      </button>
                    </div>
                  </div>

                  {/* Client Name */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Název společnosti / Jméno klienta</label>
                    <input
                      type="text"
                      value={faktura.odberatel.jmeno}
                      onChange={e => setFaktura(prev => ({ ...prev, odberatel: { ...prev.odberatel, jmeno: e.target.value } }))}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600"
                      placeholder="Jméno a příjmení / Název s.r.o., a.s."
                      id="input-odberatel-jmeno"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">DIČ odběratele (Oprávněný plátce)</label>
                      <input
                        type="text"
                        value={faktura.odberatel.dic}
                        onChange={e => setFaktura(prev => ({ ...prev, odberatel: { ...prev.odberatel, dic: e.target.value } }))}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-mono"
                        placeholder="Např. CZ12345678 (Nechte prázdné pokud není plátce)"
                        id="input-odberatel-dic"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Ulice a číslo popisné</label>
                      <input
                        type="text"
                        value={faktura.odberatel.ulice}
                        onChange={e => setFaktura(prev => ({ ...prev, odberatel: { ...prev.odberatel, ulice: e.target.value } }))}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600"
                        placeholder="Ulice a č.p., č.o."
                        id="input-odberatel-ulice"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">PSČ a Město odběratele</label>
                    <input
                      type="text"
                      value={faktura.odberatel.mesto}
                      onChange={e => setFaktura(prev => ({ ...prev, odberatel: { ...prev.odberatel, mesto: e.target.value } }))}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600"
                      placeholder="Např. 110 00 Praha 1 - Nové Město"
                      id="input-odberatel-mesto"
                    />
                  </div>
                </div>
              )}

              {/* TAB 3: PLATBA & BANKA */}
              {activeTab === 'platba' && (
                <div className="space-y-4" id="form-platba-pane">
                  <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 flex items-start gap-2.5">
                    <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                    <p className="text-xs text-slate-600 leading-normal">
                      Zadejte standardní český účet a vyberte banku. Naše aplikace <strong>automaticky vygeneruje IBAN a SWIFT (BIC)</strong> potřebný pro QR tuzemské platby i zahraniční transakce.
                    </p>
                  </div>

                  {/* SECTION: Stored Bank Accounts for Active Entrepreneur */}
                  {(() => {
                    const activeDodavatelName = faktura.dodavatel.jmeno;
                    const activeDodavatelIco = faktura.dodavatel.ico;
                    const matchedContact = contacts.find(c => 
                      c.type === 'dodavatel' && (
                        (c.ico && activeDodavatelIco && c.ico === activeDodavatelIco) ||
                        (activeDodavatelName && c.jmeno.toLowerCase().trim() === activeDodavatelName.toLowerCase().trim())
                      )
                    );
                    const savedAccounts = matchedContact?.bankAccounts || [];

                    return (
                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3 shadow-2xs">
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-200 pb-2">
                          <div className="flex items-center gap-2">
                            <div className="p-1.5 bg-blue-100 text-blue-700 rounded-lg">
                              <CreditCard className="w-4 h-4" />
                            </div>
                            <div>
                              <h3 className="text-xs font-bold text-slate-900">
                                Uložené bankovní účty dodavatele
                              </h3>
                              <p className="text-[10px] text-slate-500">
                                {activeDodavatelName ? (
                                  <span>Profil: <strong>{activeDodavatelName}</strong></span>
                                ) : (
                                  <span className="text-amber-600 font-medium">Vyplňte nejprve dodavatele v 1. kroku</span>
                                )}
                              </p>
                            </div>
                          </div>

                          {savedAccounts.length > 0 && (
                            <span className="text-[10px] bg-blue-100 text-blue-800 font-bold px-2.5 py-0.5 rounded-full self-start sm:self-center">
                              {savedAccounts.length} {savedAccounts.length === 1 ? 'uložený účet' : savedAccounts.length < 5 ? 'uložené účty' : 'uložených účtů'}
                            </span>
                          )}
                        </div>

                        {/* Options list if accounts exist */}
                        {savedAccounts.length > 0 ? (
                          <div className="space-y-2">
                            <p className="text-[11px] font-medium text-slate-600">
                              {savedAccounts.length === 1 
                                ? 'Načtený nebo dostupný bankovní účet dodavatele:' 
                                : 'Vyberte požadovaný bankovní účet pro tuto fakturu:'
                              }
                            </p>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {savedAccounts.map(b => {
                                const isCurrent = faktura.payment.cisloUctu === b.cisloUctu;
                                return (
                                  <div 
                                    key={b.id}
                                    className={`p-2.5 rounded-lg border transition-all text-left flex flex-col justify-between gap-2 relative ${
                                      isCurrent 
                                        ? 'bg-blue-50/90 border-blue-400 ring-1 ring-blue-400 shadow-2xs' 
                                        : 'bg-white border-slate-200 hover:border-slate-300'
                                    }`}
                                  >
                                    <div>
                                      <div className="flex items-center justify-between gap-1 mb-1">
                                        <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                          <span>{b.label || 'Bankovní účet'}</span>
                                          {isCurrent && (
                                            <span className="text-[9px] bg-blue-600 text-white font-black uppercase px-1.5 py-0.2 rounded-full flex items-center gap-0.5">
                                              <Check className="w-2.5 h-2.5" /> Aktivní
                                            </span>
                                          )}
                                        </span>
                                        {matchedContact && (
                                          <button
                                            type="button"
                                            onClick={() => deleteBankAccountFromEntrepreneur(matchedContact.id, b.id)}
                                            className="text-slate-400 hover:text-rose-600 p-1 rounded transition-colors cursor-pointer"
                                            title="Smazat účet z profilu dodavatele"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                      </div>
                                      <div className="text-xs font-mono font-bold text-slate-900">
                                        {b.cisloUctu}
                                      </div>
                                      {b.iban && (
                                        <div className="text-[10px] font-mono text-slate-500 truncate">
                                          IBAN: {b.iban}
                                        </div>
                                      )}
                                    </div>

                                    <button
                                      type="button"
                                      onClick={() => {
                                        applyBankAccountToForm(b);
                                        setAlertMsg({ type: 'success', text: `Načten bankovní účet ${b.cisloUctu}.` });
                                      }}
                                      className={`text-[11px] font-bold py-1 px-2.5 rounded-md transition-colors cursor-pointer text-center ${
                                        isCurrent
                                          ? 'bg-blue-600 text-white hover:bg-blue-700'
                                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
                                      }`}
                                    >
                                      {isCurrent ? 'Aktivní účet' : 'Použít tento účet'}
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        ) : (
                          <p className="text-[11px] text-slate-500 italic">
                            Pro tohoto dodavatele zatím nemáte uložený žádný bankovní účet. Zadejte údaje níže a klikněte na "Uložit účet k dodavateli".
                          </p>
                        )}

                        {/* Box to Save Current Bank Account to Entrepreneur */}
                        <div className="pt-2 border-t border-slate-200/70 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                          <input
                            type="text"
                            value={bankAccountLabelInput}
                            onChange={e => setBankAccountLabelInput(e.target.value)}
                            placeholder="Pojmenování účtu (např. Hlavní CZK, Fio banka...)"
                            className="px-2.5 py-1.5 text-xs border border-slate-200 bg-white rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 flex-1"
                          />
                          <button
                            type="button"
                            onClick={() => saveBankAccountToEntrepreneur(bankAccountLabelInput)}
                            className="text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 px-3 py-1.5 rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-2xs"
                            title="Uložit tento bankovní účet k profilu aktuálního dodavatele"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>Uložit účet k dodavateli</span>
                          </button>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Bank Account Generator Box */}
                  <div className="p-3.5 bg-blue-50/50 rounded-lg border border-blue-100 space-y-3 animate-fade-in">
                    <h3 className="text-xs font-bold text-blue-800 flex items-center gap-1">
                      <Sparkles className="w-3.5 h-3.5 text-blue-500" />
                      <span>Rychlý převodník tuzemského účtu na IBAN</span>
                    </h3>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">Předčíslí účtu</label>
                        <input
                          type="text"
                          value={bankPrefix}
                          onChange={e => handleBankFormChange(e.target.value, bankNumber, selectedBankCode)}
                          className="w-full px-2 py-1.5 text-xs border border-slate-200 bg-white rounded-md font-mono"
                          placeholder="Volitelné"
                          id="bank-convert-prefix"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">Číslo účtu (hlavní)</label>
                        <input
                          type="text"
                          value={bankNumber}
                          onChange={e => handleBankFormChange(bankPrefix, e.target.value, selectedBankCode)}
                          className="w-full px-2 py-1.5 text-xs border border-slate-200 bg-white rounded-md font-mono"
                          placeholder="Např. 12345678"
                          id="bank-convert-number"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">Banka (Kód)</label>
                        <select
                          value={selectedBankCode}
                          onChange={e => handleBankFormChange(bankPrefix, bankNumber, e.target.value)}
                          className="w-full px-2 py-1.5 text-xs border border-slate-200 bg-white rounded-md"
                          id="bank-convert-select"
                        >
                          {CZECH_BANKS.map(bank => (
                            <option key={bank.code} value={bank.code}>
                              {bank.code} - {bank.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>

                  {/* Direct payment fields */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Zobrazené bankovní spojení (ve fakturovaném textu)</label>
                    <input
                      type="text"
                      value={faktura.payment.cisloUctu}
                      onChange={e => setFaktura(prev => ({ ...prev, payment: { ...prev.payment, cisloUctu: e.target.value } }))}
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-mono"
                      placeholder="Např. 1234567890/2010"
                      id="input-payment-cislo-uctu"
                    />
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">IBAN (automatický nebo přepsaný)</label>
                      <input
                        type="text"
                        value={faktura.payment.iban}
                        onChange={e => setFaktura(prev => ({ ...prev, payment: { ...prev.payment, iban: e.target.value.toUpperCase() } }))}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-mono uppercase"
                        placeholder="Automaticky přepočítán z dat výše"
                        id="input-payment-iban"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">SWIFT / BIC kód banky</label>
                      <input
                        type="text"
                        value={faktura.payment.swift}
                        onChange={e => setFaktura(prev => ({ ...prev, payment: { ...prev.payment, swift: e.target.value.toUpperCase() } }))}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-mono uppercase"
                        placeholder="Např. FIOBCZPP"
                        id="input-payment-swift"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Konstantní symbol (volitelný)</label>
                      <input
                        type="text"
                        value={faktura.payment.konstantniSymbol}
                        onChange={e => setFaktura(prev => ({ ...prev, payment: { ...prev.payment, konstantniSymbol: e.target.value } }))}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-mono"
                        placeholder="Např. 0308"
                        id="input-payment-ks"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Specifický symbol (volitelný)</label>
                      <input
                        type="text"
                        value={faktura.payment.specifickySymbol}
                        onChange={e => setFaktura(prev => ({ ...prev, payment: { ...prev.payment, specifickySymbol: e.target.value } }))}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-mono"
                        placeholder="Např. 123"
                        id="input-payment-ss"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Měna faktury</label>
                      <select
                        value={faktura.payment.mena}
                        onChange={e => setFaktura(prev => ({ ...prev, payment: { ...prev.payment, mena: e.target.value } }))}
                        className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 font-medium"
                        id="input-payment-mena"
                      >
                        <option value="CZK">CZK (Kč)</option>
                        <option value="EUR">EUR (€)</option>
                        <option value="USD">USD ($)</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: POLOŽKY & TERMÍNY */}
              {activeTab === 'polozky' && (
                <div className="space-y-5" id="form-polozky-pane">
                  
                  {/* Save Step 4 values to active entrepreneur profile banner */}
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xs">
                    <div className="flex items-center gap-2">
                      <div className="p-1.5 bg-blue-100 text-blue-700 rounded-lg">
                        <Bookmark className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-xs font-bold text-slate-900">
                          Uložit nastavení položek & DPH k dodavateli
                        </h3>
                        <p className="text-[10px] text-slate-500">
                          {faktura.dodavatel.jmeno ? (
                            <span>Profil: <strong>{faktura.dodavatel.jmeno}</strong> ({faktura.showVat !== false ? 'Plátce DPH' : 'Neplátce DPH'}, {faktura.polozky.length} položek)</span>
                          ) : (
                            <span className="text-amber-600 font-medium">Nejprve vyplňte název dodavatele v 1. kroku</span>
                          )}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={saveStep4ToEntrepreneur}
                      className="text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 px-3 py-1.5 rounded-lg flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 shadow-2xs"
                      title="Uložit tento DPH režim, položky a poznámku k profilu dodavatele"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Uložit k profilu dodavatele</span>
                    </button>
                  </div>

                  {/* VAT (DPH) Toggle Setting */}
                  <div className="bg-blue-50/40 border border-blue-100/60 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-2xs">
                    <div>
                      <h3 className="text-xs font-bold text-blue-900 flex items-center gap-1.5">
                        <Percent className="w-3.5 h-3.5 text-blue-600" />
                        <span>Režim DPH (Plátce vs Neplátce)</span>
                      </h3>
                      <p className="text-[10px] text-slate-500 mt-0.5 leading-normal">
                        Chcete na faktuře uvádět a počítat DPH? Neplátci DPH tuto volbu vypnou.
                      </p>
                    </div>
                    
                    <label className="inline-flex items-center gap-2 cursor-pointer select-none shrink-0 bg-white border border-blue-200 px-3 py-1.5 rounded-lg shadow-2xs hover:bg-blue-50/50 transition-colors">
                      <input
                        type="checkbox"
                        checked={faktura.showVat !== false}
                        onChange={e => {
                          const checked = e.target.checked;
                          setFaktura(prev => ({ ...prev, showVat: checked }));
                          setAlertMsg({ 
                            type: 'success', 
                            text: checked ? 'Režim plátce DPH byl aktivován.' : 'Režim neplátce DPH byl aktivován (DPH skryto).' 
                          });
                        }}
                        className="w-4 h-4 text-blue-600 border-slate-300 rounded focus:ring-blue-500 cursor-pointer"
                        id="checkbox-toggle-vat"
                      />
                      <span className="text-xs font-bold text-slate-700">Počítat a zobrazovat DPH</span>
                    </label>
                  </div>

                  {/* Calendar Dates Block */}
                  <div className="space-y-3 p-3.5 bg-slate-50/70 border border-slate-200 rounded-xl">
                    <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-slate-500" />
                      <span>Termíny plnění a splatnosti</span>
                    </h3>

                    <div className={`grid grid-cols-1 ${faktura.showVat !== false ? 'md:grid-cols-3' : 'md:grid-cols-2'} gap-3`}>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">Datum vystavení</label>
                        <input
                          type="date"
                          value={faktura.terminy.datumVystaveni}
                          onChange={e => setFaktura(prev => ({ ...prev, terminy: { ...prev.terminy, datumVystaveni: e.target.value } }))}
                          className="w-full px-2 py-1.5 text-xs border border-slate-200 bg-white rounded-md font-mono"
                          id="input-date-vystaveni"
                        />
                      </div>
                      {faktura.showVat !== false && (
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5" title="Datum zdanitelného plnění">DUZP (Zdanitelné plnění)</label>
                          <input
                            type="date"
                            value={faktura.terminy.datumZdanitelnehoPlneni}
                            onChange={e => setFaktura(prev => ({ ...prev, terminy: { ...prev.terminy, datumZdanitelnehoPlneni: e.target.value } }))}
                            className="w-full px-2 py-1.5 text-xs border border-slate-200 bg-white rounded-md font-mono"
                            id="input-date-duzp"
                          />
                        </div>
                      )}
                      <div>
                        <label className="block text-[10px] font-bold text-slate-600 uppercase mb-0.5">Datum splatnosti</label>
                        <input
                          type="date"
                          value={faktura.terminy.datumSplatnosti}
                          onChange={e => setFaktura(prev => ({ ...prev, terminy: { ...prev.terminy, datumSplatnosti: e.target.value } }))}
                          className="w-full px-2 py-1.5 text-xs border border-slate-200 bg-white rounded-md font-mono"
                          id="input-date-splatnost"
                        />
                      </div>
                    </div>

                    <div className="flex gap-2 justify-end pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          const today = new Date();
                          const val = today.toISOString().split('T')[0];
                          const due = new Date();
                          due.setDate(due.getDate() + 14);
                          const dueVal = due.toISOString().split('T')[0];
                          setFaktura(prev => ({
                            ...prev,
                            terminy: { datumVystaveni: val, datumZdanitelnehoPlneni: val, datumSplatnosti: dueVal }
                          }));
                        }}
                        className="text-[10px] bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 px-2 py-1 rounded"
                        id="btn-date-quick-14"
                      >
                        Nastavit 14 dní splatnost od dnes
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const today = new Date();
                          const val = today.toISOString().split('T')[0];
                          const due = new Date();
                          due.setDate(due.getDate() + 30);
                          const dueVal = due.toISOString().split('T')[0];
                          setFaktura(prev => ({
                            ...prev,
                            terminy: { ...prev.terminy, datumSplatnosti: dueVal }
                          }));
                        }}
                        className="text-[10px] bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 px-2 py-1 rounded"
                        id="btn-date-quick-30"
                      >
                        Splatnost 30 dní
                      </button>
                    </div>
                  </div>

                  {/* Line Items Container */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between pb-1.5">
                      <h3 className="text-xs font-bold text-slate-800">Fakturované položky a práce</h3>
                      <button
                        type="button"
                        onClick={handleAddItem}
                        className="inline-flex items-center gap-1 px-2.5 py-1 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold rounded-lg border border-blue-100 transition-colors cursor-pointer"
                        id="btn-add-line-item"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Přidat položku</span>
                      </button>
                    </div>

                  {/* Array list mapping of editable rows */}
                  <div className="space-y-3" id="line-items-edit-list">
                    <AnimatePresence initial={false}>
                      {faktura.polozky.map((item, idx) => (
                        <motion.div
                          key={item.id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.9 }}
                          className="p-3 bg-slate-50 border border-slate-200 rounded-lg relative space-y-2 group"
                        >
                          <div className="absolute right-2 top-2">
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(item.id)}
                              className="text-slate-400 hover:text-rose-600 p-1 rounded transition-colors cursor-pointer"
                              title="Smazat tuto položku"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <span className="text-[10px] font-bold text-slate-400">Položka #{idx + 1}</span>

                          {/* Item Title Description */}
                          <div>
                            <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Popis / Název plnění</label>
                            <input
                              type="text"
                              value={item.popis}
                              onChange={e => handleItemUpdate(item.id, 'popis', e.target.value)}
                              className="w-full px-2 py-1 text-xs border border-slate-200 bg-white rounded-md focus:outline-none focus:ring-1 focus:ring-blue-600"
                              placeholder="Např. Grafické práce na logotypu"
                            />
                          </div>

                          <div className={`grid grid-cols-2 ${faktura.showVat !== false ? 'sm:grid-cols-4' : 'sm:grid-cols-3'} gap-2`}>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Počet / Množství</label>
                              <input
                                type="number"
                                value={item.pocet}
                                onChange={e => handleItemUpdate(item.id, 'pocet', parseFloat(e.target.value) || 0)}
                                className="w-full px-2 py-1 text-xs border border-slate-200 bg-white rounded-md font-mono focus:outline-none focus:ring-1 focus:ring-blue-600"
                                min="0"
                                step="any"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">Jednotka</label>
                              <input
                                type="text"
                                value={item.jednotka}
                                onChange={e => handleItemUpdate(item.id, 'jednotka', e.target.value)}
                                className="w-full px-2 py-1 text-xs border border-slate-200 bg-white rounded-md font-medium text-center focus:outline-none focus:ring-1 focus:ring-blue-600"
                                placeholder="hod, ks"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                {faktura.showVat !== false ? 'Cena bez DPH' : 'Cena za jednotku'}
                              </label>
                              <input
                                type="number"
                                value={item.cenaZaJednotku}
                                onChange={e => handleItemUpdate(item.id, 'cenaZaJednotku', parseFloat(e.target.value) || 0)}
                                className="w-full px-2 py-1 text-xs border border-slate-200 bg-white rounded-md font-mono focus:outline-none focus:ring-1 focus:ring-blue-600"
                                min="0"
                              />
                            </div>
                            {faktura.showVat !== false && (
                              <div>
                                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">DPH Sazba</label>
                                <select
                                  value={item.sazbaDph}
                                  onChange={e => handleItemUpdate(item.id, 'sazbaDph', parseInt(e.target.value) || 0)}
                                  className="w-full px-2 py-1 text-xs border border-slate-200 bg-white rounded-md font-medium focus:outline-none focus:ring-1 focus:ring-blue-600"
                                >
                                  <option value="21">21% (Základní)</option>
                                  <option value="12">12% (Snížená)</option>
                                  <option value="0">0% (Osvobozeno)</option>
                                </select>
                              </div>
                            )}
                          </div>

                          {/* Row Calculation Info bar */}
                          <div className="flex justify-between items-center bg-white/60 p-1.5 rounded border border-slate-100 text-[11px] text-slate-600">
                            {faktura.showVat !== false ? (
                              <>
                                <div>
                                  Bez DPH: <span className="font-semibold">{formatCzechNumberOnly(item.pocet * item.cenaZaJednotku)} {faktura.payment.mena}</span>
                                </div>
                                <div>
                                  Výše DPH ({item.sazbaDph}%): <span className="font-semibold">{formatCzechNumberOnly((item.pocet * item.cenaZaJednotku) * (item.sazbaDph / 100))} {faktura.payment.mena}</span>
                                </div>
                                <div className="text-slate-900 font-bold">
                                  Celkem s DPH: {formatCzechNumberOnly((item.pocet * item.cenaZaJednotku) * (1 + item.sazbaDph / 100))} {faktura.payment.mena}
                                </div>
                              </>
                            ) : (
                              <div className="text-slate-900 font-bold ml-auto">
                                Celkem: {formatCzechNumberOnly(item.pocet * item.cenaZaJednotku)} {faktura.payment.mena}
                              </div>
                            )}
                          </div>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </div>
                </div>

                {/* Notes / Footer fields */}
                <div className="border-t border-slate-200 pt-3">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Poznámka / Vzkaz pro klienta (Volitelné)</label>
                  <textarea
                    value={faktura.poznamka}
                    onChange={e => setFaktura(prev => ({ ...prev, poznamka: e.target.value }))}
                    className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-600 min-h-[70px] leading-relaxed"
                    placeholder="Přidejte platební instrukce, poděkování klientele apod."
                    id="input-faktura-poznamka"
                  />
                </div>
              </div>
            )}

              {/* TAB 5: DIGITAL SIGNATURE / STAMP */}
              {activeTab === 'podpis' && (
                <div className="space-y-4" id="form-podpis-pane">
                  <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 flex items-start gap-2.5">
                    <PenTool className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                    <p className="text-xs text-slate-600 leading-normal">
                      <strong>Podpisová a razítkovací zóna:</strong> Namalujte myší nebo dotykem prstu svůj podpis či razítko přímo do pole níže. Podpis se ihned přenese do spodní pravé části faktury k tisku.
                    </p>
                  </div>

                  <div className="flex flex-col items-center gap-3">
                    {/* Drawing Area Container */}
                    <div className="w-full max-w-[340px] bg-slate-100 rounded-xl p-2 border border-slate-200 shadow-inner">
                      <canvas
                        ref={canvasRef}
                        width={300}
                        height={130}
                        onMouseDown={startDrawing}
                        onMouseMove={draw}
                        onMouseUp={stopDrawing}
                        onMouseLeave={stopDrawing}
                        onTouchStart={startDrawing}
                        onTouchMove={draw}
                        onTouchEnd={stopDrawing}
                        className="w-full h-[130px] bg-white rounded-lg cursor-crosshair border border-slate-200 shadow-xs touch-none"
                        style={{ imageRendering: 'pixelated' }}
                      />
                    </div>

                    <div className="flex gap-2 justify-center">
                      <button
                        type="button"
                        onClick={clearSignatureCanvas}
                        className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
                        id="btn-signature-clear"
                      >
                        Smazat podpis
                      </button>
                      <button
                        type="button"
                        onClick={saveCanvasData}
                        className="px-3 py-1.5 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-lg transition-all cursor-pointer flex items-center gap-1"
                        id="btn-signature-apply"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Aplikovat</span>
                      </button>
                    </div>

                    <p className="text-[11px] text-slate-500 text-center italic">
                      Jakmile nakreslíte podpis, stiskněte tlačítko Aplikovat. Podpis bude ukotven v náhledu faktury.
                    </p>
                  </div>
                </div>
              )}

            </div>

            {/* Quick Summary Sticky Footer */}
            <div className="bg-slate-50 border-t border-slate-200 p-4 flex items-center justify-between">
              <div>
                <span className="text-[10px] text-slate-500 uppercase block font-bold leading-tight">Celkem k úhradě</span>
                <span className="text-base font-bold text-slate-900 tracking-tight" id="quick-total-price">
                  {formatCzechCurrency(faktura.showVat !== false ? grandTotalSum : totalBaseSum, faktura.payment.mena)}
                </span>
                {faktura.showVat !== false && (
                  <span className="text-[10px] text-slate-400 block">včetně {formatCzechCurrency(totalVatSum, faktura.payment.mena)} DPH</span>
                )}
              </div>

              {/* Prev / Next steps buttons */}
              <div className="flex gap-2">
                {activeTab === 'dodavatel' && (
                  <button
                    onClick={() => setActiveTab('odberatel')}
                    className="px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
                    id="btn-next-step-1"
                  >
                    Pokračovat k Odběrateli
                  </button>
                )}
                {activeTab === 'odberatel' && (
                  <button
                    onClick={() => setActiveTab('platba')}
                    className="px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
                    id="btn-next-step-2"
                  >
                    Banka a Platba
                  </button>
                )}
                {activeTab === 'platba' && (
                  <button
                    onClick={() => setActiveTab('polozky')}
                    className="px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
                    id="btn-next-step-3"
                  >
                    Položky a DUZP
                  </button>
                )}
                {activeTab === 'polozky' && (
                  <button
                    onClick={() => setActiveTab('podpis')}
                    className="px-3 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-lg cursor-pointer"
                    id="btn-next-step-4"
                  >
                    Nahrát / Vytvořit Podpis
                  </button>
                )}
                {activeTab === 'podpis' && (
                  <button
                    onClick={() => {
                      setViewMode('preview');
                      // Wait brief moment and scroll preview into screen
                      setTimeout(() => {
                        document.getElementById('faktura-sheet-preview')?.scrollIntoView({ behavior: 'smooth' });
                      }, 100);
                    }}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-lg cursor-pointer"
                    id="btn-finalize-preview"
                  >
                    Zobrazit celou fakturu
                  </button>
                )}
              </div>
            </div>

          </div>
        </div>

        {/* RIGHT COLUMN: A4 SHEET PREVIEW */}
        <div id="invoice-preview-section" className={`grow ${
          viewMode === 'preview' ? 'w-full flex' : viewMode === 'split' ? 'w-full lg:w-1/2 flex' : 'hidden'
        } justify-center overflow-x-auto`}>
          
          {/* Main Visual A4 Paper Styled Canvas wrapper */}
          <div 
            id="faktura-sheet-preview" 
            className="faktura-paper bg-white text-slate-900 w-full max-w-[21cm] p-6 sm:p-10 shadow-lg select-text font-sans relative border border-slate-200/60 print:shadow-none print:border-none print:my-0 print:mx-0 min-h-[29.7cm] flex flex-col justify-between"
          >
            {/* INVOICE CONTENT PORTION */}
            <div>
              {/* Row 1 Banner: Double Column Headings & Company Title Badge */}
              <div className="flex flex-col sm:flex-row justify-between items-start gap-4 pb-6 border-b-2 border-slate-900">
                <div>
                  <h2 className="text-xl sm:text-2xl font-black uppercase tracking-tight text-slate-800">
                    {faktura.showVat !== false ? 'FAKTURA - DAŇOVÝ DOKLAD' : 'FAKTURA'}
                  </h2>
                  <div className="mt-1 text-sm">
                    <span>Číslo dokladu (ID): </span>
                    <strong className="text-slate-900 font-mono text-base">{faktura.cisloFaktury}</strong>
                  </div>
                  {/* Variable symbol callout for quick invoice indexing */}
                  <div className="text-xs text-slate-500 mt-1 font-medium">
                    Variabilní symbol: <strong className="text-slate-800 font-mono">{faktura.payment.variabilniSymbol || faktura.cisloFaktury}</strong>
                  </div>
                </div>

                <div className="text-right sm:self-end text-xs text-slate-500 leading-tight">
                  {faktura.showVat !== false ? (
                    <>
                      <span className="block italic text-[10px] text-slate-400">Tento doklad splňuje standardní náležitosti</span>
                      <span className="block font-semibold text-slate-700">Zákona o DPH č. 235/2004 Sb.</span>
                    </>
                  ) : (
                    <>
                      <span className="block italic text-[10px] text-slate-400">Dodavatel není plátcem DPH</span>
                      <span className="block font-semibold text-slate-700">Faktura splňuje náležitosti obchodního zákoníku</span>
                    </>
                  )}
                </div>
              </div>

              {/* Row 2: Dodavatel vs Odběratel Boxes Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 border-b-2 border-slate-900">
                
                {/* DODAVATEL (Supplier) - Left side */}
                <div className="p-4 sm:p-6 border-r-0 md:border-r-2 border-slate-900 relative">
                  <span className="absolute top-2 right-4 text-[10px] uppercase font-black tracking-wider text-slate-400">
                    {faktura.showVat !== false ? 'DODAVATEL / PLÁTCE DPH' : 'DODAVATEL / NEPLÁTCE DPH'}
                  </span>
                  
                  <div className="space-y-4">
                    {/* Supplier Corporate name with highlighted background */}
                    <div>
                      <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                        {faktura.dodavatel.jmeno || <span className="text-rose-400 italic">"Vyplňte jméno dodavatele"</span>}
                      </h3>
                      <div className="text-sm text-slate-700 mt-1 space-y-0.5">
                        <p>{faktura.dodavatel.ulice || <span className="text-rose-400 italic">"Vyplňte ulici"</span>}</p>
                        <p>{faktura.dodavatel.mesto || <span className="text-rose-400 italic">"Vyplňte město"</span>}</p>
                      </div>
                    </div>

                    {/* Numeric IDs: IČO / DIČ */}
                    <div className="grid grid-cols-2 gap-2 text-sm bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                      <div>
                        <span className="text-[10px] text-slate-500 uppercase block font-bold leading-none">IČO</span>
                        <strong className="text-slate-800 font-mono text-xs">{faktura.dodavatel.ico || '—'}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 uppercase block font-bold leading-none">DIČ</span>
                        <strong className="text-slate-900 font-mono text-xs text-semibold">{faktura.dodavatel.dic || '—'}</strong>
                      </div>
                    </div>

                    {/* Trade register registration doložka */}
                    {faktura.dodavatel.registrace && (
                      <div className="text-[10px] leading-relaxed text-slate-500 bg-slate-50/50 p-2 rounded">
                        {faktura.dodavatel.registrace}
                      </div>
                    )}
                    {faktura.showVat === false && (
                      <div className="text-[10px] font-bold text-slate-600 bg-slate-100 p-2 rounded">
                        Firma není plátcem DPH.
                      </div>
                    )}
                  </div>
                </div>

                {/* ODBĚRATEL (Client) - Right side */}
                <div className="p-4 sm:p-6 bg-slate-50/20 relative">
                  <span className="absolute top-2 right-4 text-[10px] uppercase font-black tracking-wider text-slate-400">ODBĚRATEL / KLIENT</span>

                  <div className="space-y-4">
                    <div>
                      <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                        {faktura.odberatel.jmeno || <span className="text-rose-400 italic">"Vyplňte jméno odběratele"</span>}
                      </h3>
                      <div className="text-sm text-slate-700 mt-1 space-y-0.5">
                        <p>{faktura.odberatel.ulice || <span className="text-rose-400 italic">"Vyplňte ulici klienta"</span>}</p>
                        <p>{faktura.odberatel.mesto || <span className="text-rose-400 italic">"Vyplňte město klienta"</span>}</p>
                      </div>
                    </div>

                    {/* Numeric IDs */}
                    <div className="grid grid-cols-2 gap-2 text-sm bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                      <div>
                        <span className="text-[10px] text-slate-500 uppercase block font-bold leading-none">IČO</span>
                        <strong className="text-slate-800 font-mono text-xs">{faktura.odberatel.ico || '—'}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-500 uppercase block font-bold leading-none">DIČ</span>
                        <strong className="text-slate-800 font-mono text-xs">{faktura.odberatel.dic || '—'}</strong>
                      </div>
                    </div>
                  </div>
                </div>

              </div>

              {/* Row 3: Termíny vs Platební údaje (Dates and Account details) */}
              <div className="grid grid-cols-1 md:grid-cols-2 border-b-2 border-slate-900 pb-2">
                
                {/* Bank Account and identifiers */}
                <div className="p-4 sm:p-6 space-y-3">
                  <h4 className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">PLATEBNÍ ÚDAJE</h4>

                  <table className="w-full text-xs">
                    <tbody>
                      <tr className="border-b border-slate-100">
                        <td className="py-2 text-slate-500 font-medium">Číslo účtu:</td>
                        <td className="py-2 text-right text-slate-900 font-bold font-mono">
                          {faktura.payment.cisloUctu || <span className="text-rose-500 font-semibold italic">Chybí účet</span>}
                        </td>
                      </tr>
                      <tr className="border-b border-slate-100">
                        <td className="py-2 text-slate-500 font-medium">IBAN:</td>
                        <td className="py-2 text-right text-slate-800 font-mono tracking-tight text-[11px]">
                          {faktura.payment.iban ? formatIbanWithSpaces(faktura.payment.iban) : <span className="text-rose-500 italic">Chybí IBAN</span>}
                        </td>
                      </tr>
                      <tr className="border-b border-slate-100">
                        <td className="py-2 text-slate-500 font-medium">SWIFT / BIC:</td>
                        <td className="py-2 text-right text-slate-800 font-mono uppercase">
                          {faktura.payment.swift || '—'}
                        </td>
                      </tr>
                      {/* Standard identifiers row */}
                      <tr className="border-b border-slate-100">
                        <td className="py-2 text-slate-500 font-medium">Variabilní symbol:</td>
                        <td className="py-2 text-right text-slate-950 font-bold font-mono">{faktura.payment.variabilniSymbol || faktura.cisloFaktury}</td>
                      </tr>
                      {faktura.payment.konstantniSymbol && (
                        <tr className="border-b border-slate-100">
                          <td className="py-2 text-slate-500 font-medium">Konstantní symbol:</td>
                          <td className="py-2 text-right text-slate-800 font-mono">{faktura.payment.konstantniSymbol}</td>
                        </tr>
                      )}
                      {faktura.payment.specifickySymbol && (
                        <tr className="border-b border-slate-100">
                          <td className="py-2 text-slate-500 font-medium">Specifický symbol:</td>
                          <td className="py-2 text-right text-slate-800 font-mono">{faktura.payment.specifickySymbol}</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Date specifications */}
                <div className="p-4 sm:p-6 space-y-3 bg-slate-50/10 md:border-l border-slate-900">
                  <h4 className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">DŮLEŽITÁ DATA</h4>

                  <table className="w-full text-xs">
                    <tbody>
                      <tr className="border-b border-slate-100">
                        <td className="py-2.5 text-slate-500 font-medium">Datum vystavení:</td>
                        <td className="py-2.5 text-right text-slate-900 font-bold font-mono">
                          {formatInputToCzechDate(faktura.terminy.datumVystaveni)}
                        </td>
                      </tr>
                      {faktura.showVat !== false && (
                        <tr className="border-b border-slate-100 bg-blue-50/20">
                          <td className="py-2.5 text-blue-900 font-semibold" title="Datum zdanitelného plnění - DUZP">
                            Datum zdanitelného plnění (DUZP):
                          </td>
                          <td className="py-2.5 text-right text-slate-900 font-black font-mono">
                            {formatInputToCzechDate(faktura.terminy.datumZdanitelnehoPlneni)}
                          </td>
                        </tr>
                      )}
                      <tr className="border-b-2 border-slate-900 text-sm">
                        <td className="py-3 text-slate-700 font-bold">Datum splatnosti (Lhůta):</td>
                        <td className="py-3 text-right text-rose-600 font-black font-mono decoration-2">
                          {formatInputToCzechDate(faktura.terminy.datumSplatnosti)}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  <div className="mt-2 text-[10px] text-right text-slate-500">
                    Splatnost: <strong className="text-slate-700">Převodem na bankovní účet</strong>
                  </div>
                </div>

              </div>

              {/* Row 4: ITEM TABLE */}
              <div className="mt-6">
                <table className="w-full text-[11px] sm:text-xs">
                  <thead>
                    <tr className="border-b-2 border-slate-900 text-left bg-slate-100 print:bg-slate-100">
                      <th className="py-2 px-2 shrink-0 max-w-[40%] text-slate-800 font-bold">Popis plnění (Práce / Služby)</th>
                      <th className="py-2 px-1 text-center text-slate-800 font-bold">Množství</th>
                      <th className="py-2 px-1 text-right text-slate-800 font-bold">
                        {faktura.showVat !== false ? 'Cena / j. bez DPH' : 'Cena za jednotku'}
                      </th>
                      {faktura.showVat !== false && (
                        <>
                          <th className="py-2 px-1 text-center text-slate-800 font-bold">DPH %</th>
                          <th className="py-2 px-1 text-right text-slate-800 font-bold">Základ bez DPH</th>
                          <th className="py-2 px-1 text-right text-slate-800 font-bold">Výše DPH</th>
                        </>
                      )}
                      <th className="py-2 px-2 text-right text-slate-900 font-black">
                        {faktura.showVat !== false ? 'Celkem s DPH' : 'Celkem'}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {itemsCalculated.map((item, idx) => (
                      <tr key={item.id} className="border-b border-slate-200 hover:bg-slate-50/50">
                        <td className="py-3 px-2 font-medium text-slate-900 text-[11px] leading-relaxed break-words max-w-[200px]">
                          {item.popis || <span className="text-slate-400 italic">Nepojmenovaná položka</span>}
                        </td>
                        <td className="py-3 px-1 text-center font-mono">
                          {item.pocet} <span className="text-[10px] text-slate-500">{item.jednotka}</span>
                        </td>
                        <td className="py-3 px-1 text-right font-mono">
                          {formatCzechNumberOnly(item.cenaZaJednotku)}
                        </td>
                        {faktura.showVat !== false && (
                          <>
                            <td className="py-3 px-1 text-center font-mono font-semibold text-slate-700">
                              {item.sazbaDph}%
                            </td>
                            <td className="py-3 px-1 text-right font-mono">
                              {formatCzechNumberOnly(item.base)}
                            </td>
                            <td className="py-3 px-1 text-right font-mono text-slate-600">
                              {formatCzechNumberOnly(item.vatAmount)}
                            </td>
                          </>
                        )}
                        <td className="py-3 px-2 text-right font-mono text-slate-900 font-bold">
                          {formatCzechNumberOnly(faktura.showVat !== false ? item.withVat : item.base)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Row 5: VAT RECAP (Rekapitulace DPH) - Legal requirement */}
              {faktura.showVat !== false && (
                <div className="mt-6 flex justify-end">
                  <div className="w-full sm:max-w-[12cm] border border-slate-300 rounded-lg p-3 bg-slate-50/30">
                    <h5 className="text-[10px] font-black uppercase text-slate-500 mb-2 tracking-wider">Rekapitulace DPH (v {faktura.payment.mena})</h5>
                    
                    <table className="w-full text-[11px] text-right font-mono">
                      <thead>
                        <tr className="border-b border-slate-300 text-[10px] uppercase font-bold text-slate-600">
                          <th className="pb-1 text-left">Sazba DPH %</th>
                          <th className="pb-1">Základ (Před zdaněním)</th>
                          <th className="pb-1">Výše DPH (Daň)</th>
                          <th className="pb-1">Celkem (Včetně daně)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {vatSummaryList.map(summary => (
                          <tr key={summary.rate} className="border-b border-slate-200">
                            <td className="py-1.5 text-left font-bold font-sans text-slate-700">
                              {summary.rate === 0 ? 'Osvobozeno (0 %)' : `${summary.rate} %`}
                            </td>
                            <td className="py-1.5">{formatCzechNumberOnly(summary.base)}</td>
                            <td className="py-1.5 text-slate-600">{formatCzechNumberOnly(summary.vat)}</td>
                            <td className="py-1.5 text-slate-900 font-semibold">{formatCzechNumberOnly(summary.total)}</td>
                          </tr>
                        ))}
                        <tr className="font-extrabold text-slate-950 text-xs text-sans border-t-2 border-slate-600">
                          <td className="pt-2 text-left text-[11px] font-black uppercase">Celkový součet:</td>
                          <td className="pt-2">{formatCzechNumberOnly(totalBaseSum)}</td>
                          <td className="pt-2 text-slate-800">{formatCzechNumberOnly(totalVatSum)}</td>
                          <td className="pt-2">{formatCzechNumberOnly(grandTotalSum)}</td>
                        </tr>
                      </tbody>
                    </table>
                    
                    <p className="text-[9px] text-slate-500 mt-2 leading-tight">
                      Hodnoty byly vypočteny matematicky s ohledem na zaokrouhlovací pravijala zákona o DPH.
                    </p>
                  </div>
                </div>
              )}

            </div>

            {/* LOWER PORTION: PAYMENT IDENTIFIERS & SIGNATURE */}
            <div className="pt-6 sm:pt-10 border-t-2 border-slate-300 mt-12">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-6">
                
                {/* QR Platba Scan Block */}
                <div>
                  {qrCodeUrl ? (
                    <div className="flex items-start gap-3">
                      <div className="bg-white border border-slate-300 p-1.5 rounded-lg shadow-xs flex flex-col items-center">
                        <img 
                          src={qrCodeUrl} 
                          alt="QR Platba" 
                          className="w-[110px] h-[110px]" 
                          referrerPolicy="no-referrer"
                        />
                        <span className="text-[8px] font-black tracking-widest text-slate-900 mt-0.5">QR PLATBA</span>
                      </div>
                      <div className="max-w-[200px] text-[10px] text-slate-500 space-y-1">
                        <p className="font-bold text-slate-800">Mobilní platba skenem</p>
                        <p className="leading-normal">
                          Tento standardní kód České bankovní asociace slouží pro okamžité zaplacení z Vašeho mobilního bankovnictví.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="text-[10px] text-rose-500 italic max-w-[200px]">
                      Zadejte platný IBAN bankovního účtu pro automatické zobrazení QR Platby.
                    </div>
                  )}
                </div>

                {/* Total amount due banner (Celkem k úhradě) & Signature visualizer */}
                <div className="flex flex-col items-end gap-4 text-right w-full sm:w-auto">
                  
                  <div>
                    <span className="text-[10px] text-slate-500 uppercase block font-black leading-none">CELKEM K ÚHRADĚ</span>
                    <span className="text-xl sm:text-2xl font-black text-slate-950 tracking-tight block mt-1 font-mono">
                      {formatCzechCurrency(faktura.showVat !== false ? grandTotalSum : totalBaseSum, faktura.payment.mena)}
                    </span>
                    {faktura.showVat !== false && (
                      <span className="text-[10px] text-slate-500 block">
                        Základ: {formatCzechCurrency(totalBaseSum, faktura.payment.mena)} | DPH: {formatCzechCurrency(totalVatSum, faktura.payment.mena)}
                      </span>
                    )}
                  </div>

                  {/* Stamp & Signature representation or Canvas draw output */}
                  <div className="border border-dashed border-slate-300 bg-slate-50/50 p-2 rounded-lg text-center min-w-[170px] min-h-[90px] flex flex-col justify-between relative mt-2">
                    <span className="text-[8px] uppercase tracking-wider text-slate-400 absolute top-1 left-2 font-bold select-none leading-none">Razítko a podpis</span>
                    
                    <div className="grow flex items-center justify-center p-2">
                      {signatureDataUrl ? (
                        <img
                          src={signatureDataUrl}
                          alt="Podpis"
                          className="max-h-[70px] w-auto max-w-[150px] object-contain rotate-[-2deg]"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="text-[9px] text-slate-400 italic py-4">
                          Podpis nebyl namalován.<br/>Prostor pro fyzický tisk a razítko.
                        </div>
                      )}
                    </div>

                    <div className="border-t border-slate-200 text-[9px] text-slate-500 pt-1 font-semibold">
                      vystavil: {faktura.dodavatel.jmeno?.split('-')[0].trim() || 'Dodavatel'}
                    </div>
                  </div>

                </div>

              </div>
              
              {/* Note / Terms footer copy */}
              {faktura.poznamka && (
                <div className="mt-6 text-[10px] leading-relaxed text-slate-500 bg-slate-50 p-2.5 rounded border border-slate-200/50">
                  <strong className="text-slate-700 block mb-0.5">Vzkaz / Doplňující informace:</strong>
                  {faktura.poznamka}
                </div>
              )}

              {/* Legal Note footer */}
              <div className="mt-8 pt-4 border-t border-slate-100 flex flex-col sm:flex-row justify-between text-[9px] text-slate-400 leading-snug">
                <span>Generováno aplikací Czech Invoice Generator — Prohlášení: Plátce nese plnou odpovědnost za správnost daňových sazeb.</span>
                <span className="text-right italic">DPH plátce OSVČ daňový systém</span>
              </div>

            </div>

          </div>

        </div>

      </main>

      {/* Persistent Tiny Footer (Hides during print) */}
      <footer className="no-print bg-slate-900 text-slate-400 border-t border-slate-800 text-xs py-4 px-4 mt-12">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-3">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse"></div>
            <span>Profesionální fakturovatelný formát A4 — Splňuje pravidla Finanční správy ČR</span>
          </div>

          <div className="text-slate-500 text-center sm:text-right">
            <span>© 2026 FakturaOSVČ Czech. Vyvinuto pro pohodlí českých IT specialistů a živnostníků.</span>
          </div>
        </div>
      </footer>

      {/* Global CSS style for print optimizations inside the document */}
      <style>{`
        @media print {
          /* Force page break settings for standard single A4 format */
          body {
            background-color: white !important;
            color: black !important;
            margin: 0 !important;
            padding: 0 !important;
            font-size: 11pt !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          
          /* Hide non-printable panels completely */
          .no-print, 
          #control-panel-header, 
          #invoice-editor-section,
          footer,
          header,
          button,
          nav {
            display: none !important;
            height: 0 !important;
            width: 0 !important;
            margin: 0 !important;
            padding: 0 !important;
          }

          /* Ensure preview takes exact full screen without limits during print layout */
          #invoice-preview-section {
            width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            display: block !important;
            overflow: visible !important;
          }

          .faktura-paper {
            border: none !important;
            box-shadow: none !important;
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            height: auto !important;
            min-height: auto !important;
            page-break-inside: avoid !important;
          }
        }
      `}</style>

      {/* Custom Confirmation Modal */}
      <AnimatePresence>
        {confirmModal && confirmModal.isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs no-print"
            onClick={() => setConfirmModal(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0, y: 10 }}
              transition={{ type: 'spring', duration: 0.2 }}
              className="bg-white rounded-2xl shadow-xl border border-slate-100 max-w-md w-full p-6 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className={`p-2.5 rounded-xl ${
                    confirmModal.confirmVariant === 'danger' 
                      ? 'bg-rose-100 text-rose-600' 
                      : confirmModal.confirmVariant === 'warning'
                      ? 'bg-amber-100 text-amber-700'
                      : 'bg-blue-100 text-blue-600'
                  }`}>
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      {confirmModal.title}
                    </h3>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmModal(null)}
                  className="text-slate-400 hover:text-slate-600 p-1 rounded-lg transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs text-slate-600 leading-relaxed">
                {confirmModal.message}
              </p>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setConfirmModal(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                >
                  Zrušit
                </button>
                <button
                  type="button"
                  onClick={() => {
                    confirmModal.onConfirm();
                    setConfirmModal(null);
                  }}
                  className={`px-4 py-2 text-xs font-bold text-white rounded-lg transition-colors cursor-pointer shadow-xs ${
                    confirmModal.confirmVariant === 'danger'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : confirmModal.confirmVariant === 'warning'
                      ? 'bg-amber-600 hover:bg-amber-700'
                      : 'bg-blue-600 hover:bg-blue-700'
                  }`}
                >
                  {confirmModal.confirmLabel || 'Potvrdit'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

    </div>
  );
}
