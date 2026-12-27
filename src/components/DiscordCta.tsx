interface DiscordCtaProps {
  href: string;
  label: string;
  variant?: "primary" | "secondary";
}

export default function DiscordCta({ href, label, variant = "primary" }: DiscordCtaProps) {
  const className = variant === "secondary" ? "button secondary" : "button";
  return (
    <a class={className} href={href} rel="noopener noreferrer">
      {label}
    </a>
  );
}
