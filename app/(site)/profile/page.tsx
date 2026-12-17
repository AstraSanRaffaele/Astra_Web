"use client";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import Image from "next/image";
import Link from "next/link";
import { ChevronDown, Pencil } from "lucide-react";
import { DropdownMenu } from "radix-ui";
import { Spinner } from "@/components/ui/spinner";
import { SidePanel } from "@/components/ui/side-panel";
import styles from "./profile.module.css";
import { PUBLIC_CALENDAR_PATH } from "./calendario-universita/_lib/config";
import { canUseCalendar } from "./calendario-universita/_lib/eligibility";
import ProfileCalendarCard from "./calendario-universita/_components/profile-calendar-card";
import {
  FACULTY_OPTIONS as facultyOptions,
  GRADUATION_YEAR_OPTIONS as graduationYearOptions,
  getDegreeOptions,
} from "@/lib/profile-options";

type Role = "user" | "admin";
type Facolta = "medicina" | "psicologia" | "filosofia";

type Profile = {
  id: string;
  nome: string;
  cognome: string;
  email_istituzionale: string;
  numero_telefono: string;
  facolta: Facolta;
  corso_di_laurea: string;
  anno_di_laurea: number;
  data_di_nascita: string;
  role: Role;
  locked: boolean;
  created_at: string;
  updated_at: string;
};

const PASSWORD_RESET_COOLDOWN_MS = 60 * 60 * 1000;

function formatCooldownRemaining(ms: number) {
  const totalMinutes = Math.ceil(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  if (hours > 0 && minutes > 0) return `${hours}h ${minutes}min`;
  if (hours > 0) return `${hours} ora${hours > 1 ? "e" : ""}`;
  return `${minutes} minuto${minutes > 1 ? "i" : ""}`;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("it-IT", { day: "2-digit", month: "long", year: "numeric" }).format(new Date(value));
}

function getInitials(nome: string, cognome: string) {
  return `${nome?.[0] ?? ""}${cognome?.[0] ?? ""}`.toUpperCase() || "A";
}

export default function ProfilePage() {
  const supabase = createClient();
  const router = useRouter();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [passwordResetLoading, setPasswordResetLoading] = useState(false);
  const [passwordResetMessage, setPasswordResetMessage] = useState("");
  const [passwordResetCooldownUntil, setPasswordResetCooldownUntil] = useState<number | null>(null);
  const [passwordResetCurrentTime, setPasswordResetCurrentTime] = useState<number | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);

  const [nome, setNome] = useState("");
  const [cognome, setCognome] = useState("");
  const [emailIstituzionale, setEmailIstituzionale] = useState("");
  const [numeroTelefono, setNumeroTelefono] = useState("");
  const [facolta, setFacolta] = useState("");
  const [corsoDiLaurea, setCorsoDiLaurea] = useState("");
  const [annoLaurea, setAnnoLaurea] = useState("");
  const [dataDiNascita, setDataDiNascita] = useState("");

  const passwordResetStorageKey = useMemo(() => {
    if (!emailIstituzionale) return "";
    return `password-reset-cooldown:${emailIstituzionale.toLowerCase()}`;
  }, [emailIstituzionale]);

  const remainingPasswordResetMs = passwordResetCooldownUntil && passwordResetCurrentTime !== null
    ? Math.max(passwordResetCooldownUntil - passwordResetCurrentTime, 0)
    : 0;
  const isPasswordResetLocked = remainingPasswordResetMs > 0;
  const courseOptions = useMemo(
    () => getDegreeOptions(facolta, corsoDiLaurea),
    [corsoDiLaurea, facolta],
  );

  useEffect(() => {
    async function loadProfile() {
      setLoading(true);
      const { data: { user }, error: userError } = await supabase.auth.getUser();
      if (userError || !user) { router.replace("/login"); return; }


      const { data, error: profileError } = await supabase.from("profiles").select("*").eq("id", user.id).maybeSingle();
      if (profileError) { setError(profileError.message || "Impossibile caricare il profilo."); setLoading(false); return; }
      if (!data) { setError("Profilo non trovato. Contatta un amministratore."); setLoading(false); return; }

      const p = data as Profile;
      setProfile(p);
      setNome(p.nome); setCognome(p.cognome); setEmailIstituzionale(p.email_istituzionale);
      setNumeroTelefono(p.numero_telefono); setFacolta(p.facolta); setCorsoDiLaurea(p.corso_di_laurea);
      setAnnoLaurea(String(p.anno_di_laurea)); setDataDiNascita(p.data_di_nascita);

      if (typeof window !== "undefined") {
        const key = `password-reset-cooldown:${p.email_istituzionale.toLowerCase()}`;
        const stored = window.localStorage.getItem(key);
        if (stored) {
          const until = Number(stored);
          const currentTime = Date.now();
          if (Number.isFinite(until) && until > currentTime) {
            setPasswordResetCurrentTime(currentTime);
            setPasswordResetCooldownUntil(until);
          }
          else { window.localStorage.removeItem(key); setPasswordResetCooldownUntil(null); }
        }
      }
      setLoading(false);
    }
    loadProfile();
  }, [router, supabase]);

  useEffect(() => {
    if (!passwordResetCooldownUntil) return;
    const interval = window.setInterval(() => {
      const currentTime = Date.now();
      if (passwordResetCooldownUntil <= currentTime) {
        if (passwordResetStorageKey) window.localStorage.removeItem(passwordResetStorageKey);
        setPasswordResetCooldownUntil(null);
        setPasswordResetCurrentTime(null);
        setPasswordResetMessage("Ora puoi richiedere una nuova email per reimpostare la password.");
      } else {
        setPasswordResetCurrentTime(currentTime);
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [passwordResetCooldownUntil, passwordResetStorageKey]);

  async function handlePasswordReset() {
    if (!emailIstituzionale) { setPasswordResetMessage("Email istituzionale non disponibile."); return; }
    if (isPasswordResetLocked) { setPasswordResetMessage(`Riprova tra ${formatCooldownRemaining(remainingPasswordResetMs)}.`); return; }
    setPasswordResetLoading(true); setPasswordResetMessage("");
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(emailIstituzionale, { redirectTo: `${window.location.origin}/update-password` });
    if (resetError) { setPasswordResetMessage(resetError.message || "Non è stato possibile inviare l'email."); setPasswordResetLoading(false); return; }
    const currentTime = Date.now();
    const until = currentTime + PASSWORD_RESET_COOLDOWN_MS;
    if (passwordResetStorageKey) window.localStorage.setItem(passwordResetStorageKey, String(until));
    setPasswordResetCurrentTime(currentTime);
    setPasswordResetCooldownUntil(until);
    setPasswordResetMessage("Email inviata. Puoi richiederne una nuova solo ogni ora.");
    setPasswordResetLoading(false);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    if (profile.locked) { setError("Questo profilo è protetto e non può essere modificato."); return; }
    setSaving(true); setError(""); setSuccess("");
    const n = nome.trim(), c = cognome.trim(), t = numeroTelefono.trim();
    const nextAnnoLaurea = isAdmin ? annoLaurea : String(profile.anno_di_laurea);
    if (!n || !c || !t || !facolta || !corsoDiLaurea || !nextAnnoLaurea || !dataDiNascita) {
      setError("Compila tutti i campi richiesti."); setSaving(false); return;
    }
    const { error: updateError } = await supabase.from("profiles").update({
      nome: n, cognome: c, numero_telefono: t, facolta, corso_di_laurea: corsoDiLaurea,
      anno_di_laurea: Number(nextAnnoLaurea),
      ...(dataDiNascita !== profile.data_di_nascita && { data_di_nascita: dataDiNascita }),
    }).eq("id", profile.id);
    if (updateError) { setError(updateError.message || "Impossibile aggiornare il profilo."); setSaving(false); return; }
    const next: Profile = { ...profile, nome: n, cognome: c, numero_telefono: t, facolta: facolta as Facolta, corso_di_laurea: corsoDiLaurea, anno_di_laurea: Number(nextAnnoLaurea), data_di_nascita: dataDiNascita, updated_at: new Date().toISOString() };
    window.dispatchEvent(new CustomEvent("astra:calendar-eligibility", { detail: canUseCalendar(next) }));
    setProfile(next); setNome(n); setCognome(c); setNumeroTelefono(t); setAnnoLaurea(String(next.anno_di_laurea));
    setSuccess("Profilo aggiornato con successo."); setIsEditing(false); setSaving(false);
  }

  function handleCancelEdit() {
    if (!profile) return;
    setNome(profile.nome); setCognome(profile.cognome); setEmailIstituzionale(profile.email_istituzionale);
    setNumeroTelefono(profile.numero_telefono); setFacolta(profile.facolta); setCorsoDiLaurea(profile.corso_di_laurea);
    setAnnoLaurea(String(profile.anno_di_laurea)); setDataDiNascita(profile.data_di_nascita);
    setError(""); setSuccess(""); setIsEditing(false);
  }

  const isAdmin = profile?.role === "admin";

  if (loading) return <main className={styles.page} aria-busy="true"><Spinner /> Caricamento profilo…</main>;
  if (!profile) return <main className={styles.page}><Msg type="error">{error}</Msg></main>;

  const course = getDegreeOptions(profile.facolta, profile.corso_di_laurea)
    .find(option => option.value === profile.corso_di_laurea)?.label ?? profile.corso_di_laurea;
  const faculty = facultyOptions.find(option => option.value === profile.facolta)?.label ?? profile.facolta;
  return (
    <main className={styles.page}>
      <ProfileNavigation calendarEnabled={canUseCalendar(profile)} />
      <header className={styles.head}>
        <h1>Il tuo profilo</h1>
        <div><strong>{getInitials(profile.nome, profile.cognome)}</strong>{profile.nome} {profile.cognome}</div>
      </header>
      <div className={styles.grid}>
        <div>
          <section>
            <div className={styles.sectionHead}>
              <h2>Dati personali</h2>
              <SidePanel
                title="Modifica profilo"
                description="Aggiorna i recapiti e il tuo percorso di studi."
                open={isEditing}
                busy={saving}
                onOpenChange={open => {
                  if (saving || profile.locked) return;
                  if (!open) return handleCancelEdit();
                  setError(""); setSuccess(""); setIsEditing(true);
                }}
                trigger={<button type="button" className={styles.action} disabled={profile.locked}
                  title={profile.locked ? "Profilo protetto" : undefined}>
                  <Pencil size={15} /> Modifica profilo
                </button>}
                footer={<>
                  <button type="button" className={styles.action} onClick={handleCancelEdit} disabled={saving}>Annulla</button>
                  <button type="submit" form="profile-edit" className={styles.save} disabled={saving}>
                    {saving && <Spinner aria-hidden="true" />} {saving ? "Salvataggio…" : "Salva modifiche"}
                  </button>
                </>}
              >
                <form id="profile-edit" className={styles.form} onSubmit={handleSave}>
                  <Field label="Nome" id="nome" value={nome} onChange={setNome} />
                  <Field label="Cognome" id="cognome" value={cognome} onChange={setCognome} />
                  <Field label="Email istituzionale" id="email" value={emailIstituzionale} disabled />
                  <Field label="Numero di telefono" id="telefono" type="tel" value={numeroTelefono} onChange={setNumeroTelefono} />
                  <Field label="Data di nascita" id="dataNascita" type="date" value={dataDiNascita} onChange={setDataDiNascita} />
                  <h3>Percorso di studi</h3>
                  <SelectField label="Facoltà" id="facolta" value={facolta} onChange={v => { setFacolta(v); setCorsoDiLaurea(""); }}
                    options={[{ value: "", label: "Seleziona facoltà" }, ...facultyOptions]} />
                  <SelectField label="Corso di laurea" id="corso" value={corsoDiLaurea} onChange={setCorsoDiLaurea}
                    disabled={!facolta} options={[{ value: "", label: facolta ? "Seleziona corso" : "Seleziona prima la facoltà" }, ...courseOptions]} />
                  <SelectField label="Anno di laurea" id="anno" value={annoLaurea} onChange={setAnnoLaurea}
                    disabled={!isAdmin} options={[{ value: "", label: "Seleziona anno" }, ...graduationYearOptions]} />
                  {error && <Msg type="error">{error}</Msg>}
                </form>
              </SidePanel>
            </div>
            {success && <Msg type="success">{success}</Msg>}
            <dl>
              <div><dt>Nome</dt><dd>{profile.nome}</dd></div>
              <div><dt>Cognome</dt><dd>{profile.cognome}</dd></div>
              <div><dt>Email istituzionale</dt><dd>{profile.email_istituzionale}</dd></div>
              <div><dt>Telefono</dt><dd>{profile.numero_telefono || "—"}</dd></div>
              <div><dt>Data di nascita</dt><dd>{profile.data_di_nascita ? formatDate(profile.data_di_nascita) : "—"}</dd></div>
            </dl>
          </section>
          <section>
            <h2>Percorso di studi</h2>
            <dl>
              <div><dt>Corso di laurea</dt><dd>{course || "—"}</dd></div>
              <div><dt>Facoltà</dt><dd>{faculty || "—"}</dd></div>
              <div><dt>Anno di laurea</dt><dd>{profile.anno_di_laurea || "—"}</dd></div>
            </dl>
          </section>
          <section>
            <h2>Password</h2>
            <p>Puoi richiedere un’email di reimpostazione una volta all’ora.</p>
            <button type="button" className={styles.action} onClick={handlePasswordReset}
              disabled={passwordResetLoading || isPasswordResetLocked}>
              {passwordResetLoading && <Spinner aria-hidden="true" />}
              {passwordResetLoading ? "Invio…" : isPasswordResetLocked ? `Riprova tra ${formatCooldownRemaining(remainingPasswordResetMs)}` : "Reimposta password"}
            </button>
            {passwordResetMessage && <Msg type={passwordResetMessage.includes("Non è stato") || passwordResetMessage.includes("non disponibile") ? "error" : "success"}>{passwordResetMessage}</Msg>}
          </section>
        </div>
        <aside>
          <section className={styles.overview}>
            <h2>Panoramica account</h2>
            <dl>
              <div><dt>Ruolo</dt><dd>{isAdmin ? "Admin" : "Utente"}</dd></div>
              <div><dt>Iscritto dal</dt><dd>{profile.created_at ? formatDate(profile.created_at) : "—"}</dd></div>
              <div><dt>Ultimo aggiornamento</dt><dd>{profile.updated_at ? formatDate(profile.updated_at) : "—"}</dd></div>
            </dl>
          </section>
          <ProfileCalendarCard profile={profile} />
          <section className={styles.walletSection}>
            <h2>Astra Card</h2>
            <div className={styles.wallet}>
              <WalletLinks />
            </div>
          </section>
        </aside>
      </div>
    </main>
  );
}

function ProfileNavigation({ calendarEnabled }: { calendarEnabled: boolean }) {
  return (
    <nav className={styles.mobileNav} aria-label="Area utenti">
      <Link href="/profile" aria-current="page">Profilo</Link>
      {calendarEnabled && <Link href={PUBLIC_CALENDAR_PATH} prefetch={false}>Calendario</Link>}
      <DropdownMenu.Root modal={false}>
        <DropdownMenu.Trigger>
          Astra Card <ChevronDown size={15} aria-hidden="true" />
        </DropdownMenu.Trigger>
        <DropdownMenu.Content className="nb-profile-menu" aria-label="Astra Card"
          align="end" sideOffset={6} collisionPadding={12}>
          <WalletLinks menu />
        </DropdownMenu.Content>
      </DropdownMenu.Root>
    </nav>
  );
}

const wallets = [
  { id: "apple", name: "Apple Wallet", label: "Aggiungi Astra Card ad Apple Wallet", size: 24 },
  { id: "google", name: "Google Wallet", label: "Aggiungi Astra Card a Google Wallet", size: 28 },
];

function WalletLinks({ menu = false }: { menu?: boolean }) {
  return wallets.map(({ id, name, label, size }) => {
    const link = (
      <a key={id} href={`/api/wallet/${id}`} aria-label={label} className={menu ? undefined : styles.action}>
        <Image className={styles.walletIcon} src={`/wallet/${id}-wallet.webp`} alt="" width={size} height={size} unoptimized />
        {name}
      </a>
    );
    return menu ? <DropdownMenu.Item key={id} asChild>{link}</DropdownMenu.Item> : link;
  });
}

const profileAutofill: Record<string, string> = {
  nome: "given-name", cognome: "family-name", email: "email", telefono: "tel", dataNascita: "bday",
};

function Field({ label, id, value, onChange, disabled, type = "text" }: {
  label: string; id: string; value: string;
  onChange?: (v: string) => void; disabled?: boolean; type?: string;
}) {
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <input
        id={id} type={type} autoComplete={profileAutofill[id]} value={value}
        onChange={e => onChange?.(e.target.value)}
        disabled={disabled} required={!disabled}
      />
    </div>
  );
}

function SelectField({ label, id, value, onChange, disabled, options }: {
  label: string; id: string; value: string;
  onChange: (v: string) => void; disabled?: boolean;
  options: { value: string; label: string }[];
}) {
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <select
        id={id} value={value}
        onChange={e => onChange(e.target.value)}
        disabled={disabled} required
      >
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  );
}

function Msg({ type, children }: { type: "error" | "success"; children: React.ReactNode }) {
  const isError = type === "error";
  return (
    <div role={isError ? "alert" : "status"} style={{
      padding: ".85rem 1.1rem", borderRadius: "var(--astra-radius)",
      background: isError ? "#fff1f2" : "#f0fdf4",
      border: `1px solid ${isError ? "#fecdd3" : "#bbf7d0"}`,
      color: isError ? "#be123c" : "#15803d",
      fontSize: ".88rem", fontWeight: 600,
    }}>
      {children}
    </div>
  );
}
