import Link from "next/link";
import { adminSignOut } from "@/app/admin/signin/actions";
import { AdminNav } from "@/components/admin/AdminNav";
import styles from "@/components/admin/Admin.module.css";
import { Logo } from "@/components/brand/Logo";
import { requireAdmin } from "@/lib/admin/auth";
import { needsActionCount } from "@/lib/admin/data";

// Layouts don't re-render on every navigation, so each page and action checks access too.
export default async function AdminConsoleLayout({ children }: LayoutProps<"/admin">) {
  const admin = await requireAdmin();
  const count = await needsActionCount();
  return (
    <div className={styles.shell}>
      <header className={styles.sidebar}>
        <Link href="/admin" className={styles.brand} aria-label="Fursah House admin overview">
          <span className={styles.brandLogo}>
            <Logo tone="dark" />
          </span>
          <span className={styles.adminTag}>ADMIN</span>
        </Link>
        <AdminNav needsAction={count} />
        <div className={styles.who}>
          <p>{admin.email}</p>
          <p className={styles.whoSmall}>Two-step sign-in on</p>
          <form action={adminSignOut}>
            <button type="submit" className={styles.signOut}>
              Sign out
            </button>
          </form>
        </div>
      </header>
      <main id="main" tabIndex={-1} className={styles.main}>
        {children}
      </main>
    </div>
  );
}
