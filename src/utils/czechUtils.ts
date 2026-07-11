export interface CzechBank {
  code: string;
  name: string;
  swift: string;
}

export const CZECH_BANKS: CzechBank[] = [
  { code: '2010', name: 'Fio banka', swift: 'FIOBCZPP' },
  { code: '0800', name: 'Česká spořitelna', swift: 'GIBACZPX' },
  { code: '0100', name: 'Komerční banka', swift: 'KOMBCZPP' },
  { code: '0300', name: 'Československá obchodní banka (ČSOB)', swift: 'CEKOCZPP' },
  { code: '3030', name: 'Air Bank', swift: 'AIRBCZPP' },
  { code: '5500', name: 'Raiffeisenbank', swift: 'RZBCCZPP' },
  { code: '0600', name: 'MONETA Money Bank', swift: 'MONECZPP' },
  { code: '6210', name: 'mBank', swift: 'BREXCZPP' },
  { code: '2700', name: 'UniCredit Bank', swift: 'UNCRCZPX' },
  { code: '2250', name: 'Banka CREDITAS', swift: 'FIDECZ2P' },
  { code: '6000', name: 'PPF banka', swift: 'PPFBCZPP' },
  { code: '0710', name: 'Česká národní banka (ČNB)', swift: 'CNBACZPP' },
];

/**
 * Calculates Czech IBAN from standard account number and bank code.
 * Clean input format:
 *   prefix: up to 6 digits (e.g. "0", "123", or "")
 *   accountNum: up to 10 digits (e.g. "2101234567")
 *   bankCode: 4 digits (e.g. "2010")
 */
export function calculateCzechIban(prefix: string, accountNum: string, bankCode: string): string {
  // Sanitize input to digits only
  const cleanPrefix = prefix.replace(/\D/g, '').slice(0, 6);
  const cleanAccountNum = accountNum.replace(/\D/g, '').slice(0, 10);
  const cleanBankCode = bankCode.replace(/\D/g, '').slice(0, 4);

  if (!cleanBankCode || !cleanAccountNum) {
    return '';
  }

  const paddedPrefix = cleanPrefix.padStart(6, '0');
  const paddedAccount = cleanAccountNum.padStart(10, '0');
  const paddedBank = cleanBankCode.padStart(4, '0');

  // Country code numerical representation for CZ is C=12, Z=35.
  // IBAN check digit formula places C Z checkDigits at the end:
  // e.g. BBBBPPRRRRNNNNNNNNNN (20 chars) + '123500' (CZ00 as numbers)
  const numStr = `${paddedBank}${paddedPrefix}${paddedAccount}123500`;

  try {
    const bigNum = BigInt(numStr);
    const remainder = Number(bigNum % 97n);
    const checkDigitsVal = 98 - remainder;
    const checkDigits = String(checkDigitsVal).padStart(2, '0');
    return `CZ${checkDigits}${paddedBank}${paddedPrefix}${paddedAccount}`;
  } catch (e) {
    console.error('Failed to calculate IBAN', e);
    return '';
  }
}

/**
 * Formats Czech IBAN with spaces for layout purposes
 */
export function formatIbanWithSpaces(iban: string): string {
  const clean = iban.replace(/\s+/g, '').toUpperCase();
  const chunks = [];
  for (let i = 0; i < clean.length; i += 4) {
    chunks.push(clean.substring(i, i + 4));
  }
  return chunks.join(' ');
}

/**
 * Formats a CZ account number to standard form: prefix-number/bank
 */
export function formatCzechAccountNumber(prefix: string, num: string, bankCode: string): string {
  const cleanPrefix = prefix.replace(/\D/g, '');
  const cleanNum = num.replace(/\D/g, '');
  const cleanBank = bankCode.replace(/\D/g, '');

  if (!cleanNum) return '';
  
  const prefixPart = cleanPrefix && Number(cleanPrefix) > 0 ? `${cleanPrefix}-` : '';
  const bankPart = cleanBank ? `/${cleanBank}` : '';

  return `${prefixPart}${cleanNum}${bankPart}`;
}

/**
 * Validates Czech IČO (Identification Number) using modulo 11 algorithm.
 * Eight digit number where the last digit is a control sum.
 */
export function validateCzechIco(ico: string): boolean {
  const clean = ico.replace(/\s+/g, '');
  if (!/^\d{8}$/.test(clean)) {
    return false;
  }

  const digits = clean.split('').map(Number);
  const weights = [8, 7, 6, 5, 4, 3, 2];
  let sum = 0;
  for (let i = 0; i < 7; i++) {
    sum += digits[i] * weights[i];
  }

  const remainder = sum % 11;
  let controlDigit = 0;
  
  if (remainder === 0) {
    controlDigit = 1;
  } else if (remainder === 1) {
    controlDigit = 0;
  } else {
    controlDigit = 11 - remainder;
  }

  return digits[7] === controlDigit;
}
