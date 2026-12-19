"use client";
import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";

/** A form button that shows progress while its server action runs, then a short confirmation. */
export default function SubmitButton({ children, pending, done, className = "btn-ghost" }: { children: React.ReactNode; pending: string; done: string; className?: string }) {
  const { pending: busy } = useFormStatus();
  const [showDone, setShowDone] = useState(false);
  const was = useRef(false);
  useEffect(() => {
    if (was.current && !busy) {
      setShowDone(true);
      const t = setTimeout(() => setShowDone(false), 4000);
      return () => clearTimeout(t);
    }
    was.current = busy;
  }, [busy]);
  return (
    <button className={className} disabled={busy}>
      {busy ? pending : showDone ? done : children}
    </button>
  );
}
