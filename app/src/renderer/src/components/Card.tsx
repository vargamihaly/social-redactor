import React from "react";

export default function Card({
  title,
  children
}: {
  title?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-ink-800 border border-ink-600 rounded-2xl p-4 mb-4 shadow-card">
      {title && (
        <div className="flex items-center gap-2 mb-3">
          <span className="w-1.5 h-1.5 rounded-full bg-brand-500" />
          <span className="font-medium">{title}</span>
        </div>
      )}
      {children}
    </div>
  );
}
