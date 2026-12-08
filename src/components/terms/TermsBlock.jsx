import React from "react";

export default function TermsBlock({ block }) {
  if (block.type === "ul") {
    return (
      <ul className="space-y-2">
        {block.items.map((item, i) => (
          <li key={i} className="flex gap-2.5 text-sm leading-relaxed text-foreground/90">
            <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-primary flex-shrink-0" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    );
  }
  if (block.type === "note") {
    return (
      <p className="text-sm leading-relaxed border-l-2 border-primary/40 bg-muted/40 px-3 py-2 rounded-r-md text-foreground/90">
        {block.text}
      </p>
    );
  }
  return <p className="text-sm leading-relaxed text-foreground/90">{block.text}</p>;
}