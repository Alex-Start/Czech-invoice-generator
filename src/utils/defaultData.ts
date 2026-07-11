import { Faktura } from '../types';
import { calculateCzechIban } from './czechUtils';

/**
 * Gets a default prefilled invoice state filled with realistic Czech OSVČ plátce DPH details
 */
export function getDefaultInvoice(): Faktura {
  const today = new Date();
  
  // Format as YYYY-MM-DD for native HTML date input fields
  const formatDate = (date: Date): string => {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  const duzpDate = new Date(today);
  
  const dueDate = new Date(today);
  dueDate.setDate(dueDate.getDate() + 14); // Standard 14-day due date

  const currentYear = today.getFullYear();
  const invoiceNumber = `${currentYear}001`;

  const bankAccount = '1234567890';
  const bankCode = '2010'; // Fio banka
  const calculatedIban = calculateCzechIban('', bankAccount, bankCode);

  return {
    cisloFaktury: invoiceNumber,
    dodavatel: {
      jmeno: 'Ing. Jan Novák - Webový Vývojář',
      ulice: 'Nádražní 116/24',
      mesto: '150 00 Praha 5 - Smíchov',
      ico: '09482156', // Valid Czech ICO (passed check digits)
      dic: 'CZ9008241234', // Typical CZ physical person DIC format (CZ+birth number/rand)
      registrace: 'Fyzická osoba zapsaná v Živnostenském rejstříku Úřadu městské části Praha 5.'
    },
    odberatel: {
      jmeno: 'Flow Digital s.r.o.',
      ulice: 'Václavské náměstí 813/57',
      mesto: '110 00 Praha 1 - Nové Město',
      ico: '24128563', // Valid Czech ICO
      dic: 'CZ24128563'
    },
    payment: {
      cisloUctu: `${bankAccount}/${bankCode}`,
      iban: calculatedIban || 'CZ7420100000001234567890',
      swift: 'FIOBCZPP',
      variabilniSymbol: invoiceNumber,
      konstantniSymbol: '0308',
      specifickySymbol: '',
      mena: 'CZK'
    },
    terminy: {
      datumVystaveni: formatDate(today),
      datumZdanitelnehoPlneni: formatDate(duzpDate),
      datumSplatnosti: formatDate(dueDate)
    },
    polozky: [
      {
        id: '1',
        popis: 'Vývoj webové platformy (React / Tailwind UI)',
        pocet: 45,
        jednotka: 'hod',
        cenaZaJednotku: 850,
        sazbaDph: 21
      },
      {
        id: '2',
        popis: 'Konzultace softwarové architektury',
        pocet: 6,
        jednotka: 'hod',
        cenaZaJednotku: 1200,
        sazbaDph: 21
      }
    ],
    poznamka: 'Děkujeme za spolupráci! Fakturovaná částka bude považována za uhrazenou okamžikem připsání na výše uvedený bankovní účet.'
  };
}
