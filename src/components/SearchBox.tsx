import { useEffect, useRef } from 'react';
import { Search, X } from 'lucide-react';

interface SearchBoxProps {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}

export function SearchBox({ label, placeholder, value, onChange }: SearchBoxProps) {
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    function focusSearch(e: KeyboardEvent) {
      if (e.key !== '/' || e.defaultPrevented || e.isComposing || e.repeat ||
          e.ctrlKey || e.metaKey || e.altKey || e.shiftKey ||
          document.querySelector('[aria-modal="true"]')) return;
      if (e.target instanceof HTMLElement &&
          (e.target.isContentEditable || e.target.closest('input,textarea,select,[role="textbox"]'))) return;
      e.preventDefault();
      input.current?.focus();
      input.current?.select();
    }
    document.addEventListener('keydown', focusSearch);
    return () => document.removeEventListener('keydown', focusSearch);
  }, []);

  return (
    <div className="search-box">
      <Search aria-hidden="true" />
      <input
        type="search"
        ref={input}
        aria-label={label}
        aria-keyshortcuts="/"
        value={value}
        placeholder={placeholder}
        onChange={e => onChange(e.target.value)}
      />
      {value ? (
        <button type="button" aria-label="清空搜索" onClick={() => {
          onChange('');
          input.current?.focus();
        }}>
          <X />
        </button>
      ) : <kbd aria-hidden="true">/</kbd>}
    </div>
  );
}
