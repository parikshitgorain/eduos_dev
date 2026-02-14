import { type FC } from 'react';
import { useTranslation } from 'react-i18next';
import { Select } from './Select';

/**
 * Language switcher component
 * Dropdown for selecting application language
 * Persists selection to localStorage and updates i18next
 */

interface Language {
  code: string;
  name: string;
  nativeName: string;
}

const SUPPORTED_LANGUAGES: Language[] = [
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'bn', name: 'Bengali', nativeName: 'বাংলা' },
  { code: 'te', name: 'Telugu', nativeName: 'తెలుగు' },
  { code: 'mr', name: 'Marathi', nativeName: 'मराठी' },
  { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்' },
  { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી' },
  { code: 'ur', name: 'Urdu', nativeName: 'اردو' },
  { code: 'kn', name: 'Kannada', nativeName: 'ಕನ್ನಡ' },
  { code: 'ml', name: 'Malayalam', nativeName: 'മലയാളം' },
  { code: 'pa', name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ' },
];

interface LanguageSwitcherProps {
  /**
   * Show native language names (default: true)
   */
  showNativeNames?: boolean;
  
  /**
   * Additional CSS classes
   */
  className?: string;
}

export const LanguageSwitcher: FC<LanguageSwitcherProps> = ({
  showNativeNames = true,
  className = '',
}) => {
  const { i18n } = useTranslation();
  
  const handleLanguageChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    i18n.changeLanguage(e.target.value);
  };
  
  const options = SUPPORTED_LANGUAGES.map((lang) => ({
    value: lang.code,
    label: showNativeNames ? `${lang.name} (${lang.nativeName})` : lang.name,
  }));
  
  return (
    <div className={`language-switcher ${className}`}>
      <Select
        value={i18n.language}
        onChange={handleLanguageChange}
        options={options}
        aria-label="Select language"
        className="min-w-[200px]"
      />
    </div>
  );
};

/**
 * Compact language switcher for mobile/header
 * Shows only language codes
 */
export const CompactLanguageSwitcher: FC<{ className?: string }> = ({ className = '' }) => {
  const { i18n } = useTranslation();
  
  const handleLanguageChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    i18n.changeLanguage(e.target.value);
  };
  
  const options = SUPPORTED_LANGUAGES.map((lang) => ({
    value: lang.code,
    label: lang.code.toUpperCase(),
  }));
  
  return (
    <div className={`compact-language-switcher ${className}`}>
      <Select
        value={i18n.language}
        onChange={handleLanguageChange}
        options={options}
        aria-label="Select language"
        className="min-w-[80px]"
      />
    </div>
  );
};
