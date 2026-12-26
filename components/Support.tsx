"use client";

import { useEffect, useRef } from "react";

// Checked 26 December 2026 against Health Ministry releases and icallhelpline.org.
const CONTACTS = [
  { name: "Tele MANAS", number: "14416", tel: "14416", note: "Free, day and night, in many Indian languages" },
  { name: "iCALL", number: "91529 87821", tel: "+919152987821", note: "Trained counsellors, Monday to Saturday, 10 am to 8 pm" },
  { name: "Emergency", number: "112", tel: "112", note: "If you or someone else is in danger right now" },
];

/** Replaces the whole screen, so no tasks compete with it. */
export function Support({ onClose }: { onClose: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), []);

  return (
    <main className="support">
      <h1 ref={heading} tabIndex={-1}>
        That sounds really hard.
      </h1>
      <p>Your tasks can wait. You don’t have to handle this alone, and you can talk to someone now.</p>
      <ul>
        {CONTACTS.map((c) => (
          <li key={c.tel}>
            <a href={`tel:${c.tel}`}>
              <strong>
                Call {c.name}: {c.number}
              </strong>
              <span>{c.note}</span>
            </a>
          </li>
        ))}
      </ul>
      <p>If you can, tell a friend, family member or someone near you how you feel.</p>
      <button onClick={onClose}>Back to Ippo</button>
    </main>
  );
}
