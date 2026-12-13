"use client";
import { useState } from "react";
import { Icon } from "./Icons";
import { SAMPLE_LIST } from "@/lib/sample";

// 공통 '샘플 불러오기' 버튼 + 고르는 칸
export function SamplePicker({ onPick, label = "샘플 불러오기", hint, done = [], busy = false, defaultOpen = false }: {
  defaultOpen?: boolean; onPick: (kind: string) => void; label?: string; hint?: string; done?: string[]; busy?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="sample-pick">
      <button type="button" className="btn sec" disabled={busy} onClick={() => setOpen(!open)} aria-expanded={open}>
        <Icon name="bubble" />{busy ? "불러오는 중…" : label}
      </button>
      {open && (
        <div className="sample-list" role="listbox" aria-label="샘플 고르기">
          {hint && <p className="muted small" style={{ margin: "0 0 4px" }}>{hint}</p>}
          {SAMPLE_LIST.map((s) => (
            <button key={s.kind} type="button" role="option" aria-selected={false} onClick={() => { setOpen(false); onPick(s.kind); }}>
              <b>{s.label}</b><span>{s.desc}</span>{done.includes(s.kind) && <em>불러옴</em>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
