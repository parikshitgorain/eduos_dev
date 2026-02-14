/**
 * Formatting utilities for Indian localization
 * Supports INR currency with Lakh/Crore notation and DD/MM/YYYY date format
 */

/**
 * Format currency in INR with Indian numbering system
 * Examples:
 * - 1000 → ₹1,000
 * - 100000 → ₹1,00,000 (1 Lakh)
 * - 10000000 → ₹1,00,00,000 (1 Crore)
 * 
 * @param amount - Numeric amount to format
 * @param showSymbol - Whether to show ₹ symbol (default: true)
 * @returns Formatted currency string
 */
export function formatCurrency(amount: number, showSymbol = true): string {
  if (isNaN(amount)) {
    return showSymbol ? '₹0' : '0';
  }

  const isNegative = amount < 0;
  const absAmount = Math.abs(amount);
  
  // Convert to string and split into integer and decimal parts
  const [integerPart, decimalPart] = absAmount.toFixed(2).split('.');
  
  // Apply Indian numbering system (groups of 2 after first 3 digits from right)
  let formatted = '';
  const len = integerPart.length;
  
  if (len <= 3) {
    formatted = integerPart;
  } else {
    // Last 3 digits
    formatted = integerPart.slice(-3);
    let remaining = integerPart.slice(0, -3);
    
    // Group remaining digits in pairs from right to left
    while (remaining.length > 0) {
      if (remaining.length <= 2) {
        formatted = remaining + ',' + formatted;
        remaining = '';
      } else {
        formatted = remaining.slice(-2) + ',' + formatted;
        remaining = remaining.slice(0, -2);
      }
    }
  }
  
  // Add decimal part if non-zero
  const result = decimalPart && decimalPart !== '00' 
    ? `${formatted}.${decimalPart}` 
    : formatted;
  
  const sign = isNegative ? '-' : '';
  const symbol = showSymbol ? '₹' : '';
  
  return `${sign}${symbol}${result}`;
}

/**
 * Format currency with Lakh/Crore labels
 * Examples:
 * - 100000 → ₹1 Lakh
 * - 10000000 → ₹1 Crore
 * - 15000000 → ₹1.5 Crore
 * 
 * @param amount - Numeric amount to format
 * @returns Formatted currency string with label
 */
export function formatCurrencyWithLabel(amount: number): string {
  if (isNaN(amount)) {
    return '₹0';
  }

  const absAmount = Math.abs(amount);
  const isNegative = amount < 0;
  const sign = isNegative ? '-' : '';
  
  if (absAmount >= 10000000) {
    // Crore (10 million)
    const crores = absAmount / 10000000;
    return `${sign}₹${crores.toFixed(2)} Crore`;
  } else if (absAmount >= 100000) {
    // Lakh (100 thousand)
    const lakhs = absAmount / 100000;
    return `${sign}₹${lakhs.toFixed(2)} Lakh`;
  } else {
    return formatCurrency(amount);
  }
}

/**
 * Format date in DD/MM/YYYY format (Indian standard)
 * 
 * @param date - Date object, ISO string, or timestamp
 * @returns Formatted date string
 */
export function formatDate(date: Date | string | number): string {
  const dateObj = typeof date === 'string' || typeof date === 'number' 
    ? new Date(date) 
    : date;
  
  if (isNaN(dateObj.getTime())) {
    return '';
  }
  
  const day = String(dateObj.getDate()).padStart(2, '0');
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const year = dateObj.getFullYear();
  
  return `${day}/${month}/${year}`;
}

/**
 * Format date and time in DD/MM/YYYY HH:MM format
 * 
 * @param date - Date object, ISO string, or timestamp
 * @returns Formatted date-time string
 */
export function formatDateTime(date: Date | string | number): string {
  const dateObj = typeof date === 'string' || typeof date === 'number' 
    ? new Date(date) 
    : date;
  
  if (isNaN(dateObj.getTime())) {
    return '';
  }
  
  const datePart = formatDate(dateObj);
  const hours = String(dateObj.getHours()).padStart(2, '0');
  const minutes = String(dateObj.getMinutes()).padStart(2, '0');
  
  return `${datePart} ${hours}:${minutes}`;
}

/**
 * Format number with Indian numbering system (Lakh/Crore)
 * 
 * @param num - Number to format
 * @returns Formatted number string
 */
export function formatNumber(num: number): string {
  if (isNaN(num)) {
    return '0';
  }
  
  return formatCurrency(num, false);
}

/**
 * Parse DD/MM/YYYY date string to Date object
 * 
 * @param dateString - Date string in DD/MM/YYYY format
 * @returns Date object or null if invalid
 */
export function parseDate(dateString: string): Date | null {
  const parts = dateString.split('/');
  
  if (parts.length !== 3) {
    return null;
  }
  
  const day = parseInt(parts[0], 10);
  const month = parseInt(parts[1], 10) - 1; // Month is 0-indexed
  const year = parseInt(parts[2], 10);
  
  if (isNaN(day) || isNaN(month) || isNaN(year)) {
    return null;
  }
  
  const date = new Date(year, month, day);
  
  // Validate that the date is valid
  if (
    date.getDate() !== day ||
    date.getMonth() !== month ||
    date.getFullYear() !== year
  ) {
    return null;
  }
  
  return date;
}

/**
 * Format relative time (e.g., "2 hours ago", "3 days ago")
 * 
 * @param date - Date object, ISO string, or timestamp
 * @returns Relative time string
 */
export function formatRelativeTime(date: Date | string | number): string {
  const dateObj = typeof date === 'string' || typeof date === 'number' 
    ? new Date(date) 
    : date;
  
  if (isNaN(dateObj.getTime())) {
    return '';
  }
  
  const now = new Date();
  const diffMs = now.getTime() - dateObj.getTime();
  const diffSec = Math.floor(diffMs / 1000);
  const diffMin = Math.floor(diffSec / 60);
  const diffHour = Math.floor(diffMin / 60);
  const diffDay = Math.floor(diffHour / 24);
  
  if (diffSec < 60) {
    return 'just now';
  } else if (diffMin < 60) {
    return `${diffMin} minute${diffMin > 1 ? 's' : ''} ago`;
  } else if (diffHour < 24) {
    return `${diffHour} hour${diffHour > 1 ? 's' : ''} ago`;
  } else if (diffDay < 7) {
    return `${diffDay} day${diffDay > 1 ? 's' : ''} ago`;
  } else {
    return formatDate(dateObj);
  }
}
