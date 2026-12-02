'use client';
import { useEffect, useState } from 'react';

const eventName = 'atlas:toast';

export function showToast(message: string) {
  window.dispatchEvent(new CustomEvent<string>(eventName, { detail: message }));
}

export function Toast() {
  const [message, setMessage] = useState('');
  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>;
    function show(event: CustomEvent<string>) {
      clearTimeout(timeout);
      setMessage(event.detail);
      timeout = setTimeout(() => setMessage(''), 3000);
    }
    const listener = (event: Event) => show(event as CustomEvent<string>);
    window.addEventListener(eventName, listener);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener(eventName, listener);
    };
  }, []);
  return (
    <div className="toast" role="status" aria-live="polite">
      {message && <span>{message}</span>}
    </div>
  );
}
