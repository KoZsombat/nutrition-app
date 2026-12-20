import type { ReactNode } from "react";
import { LuLeaf } from "react-icons/lu";

type AuthLayoutProps = {
  title: string;
  subtitle?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
};

export default function AuthLayout({ title, subtitle, footer, children }: AuthLayoutProps) {
  return (
    <main className="auth-shell">
      <div className="auth-card">
        <div className="auth-brand">
          <span className="brand-mark" aria-hidden="true">
            <LuLeaf size={18} />
          </span>
          <span className="brand-name">Nutrition App</span>
        </div>
        <div className="panel">
          <div>
            <h1>{title}</h1>
            {subtitle && <p className="auth-sub">{subtitle}</p>}
          </div>
          {children}
        </div>
        {footer && <p className="auth-foot">{footer}</p>}
      </div>
    </main>
  );
}
