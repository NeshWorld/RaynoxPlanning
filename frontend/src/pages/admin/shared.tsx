import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { api, ApiError } from '../../api';
import { formatTimestamp } from '../../lib/dates';

/** A fresh idempotency key: the SAME key is reused when the same request is replayed. */
export const newIdempotencyKey = () => crypto.randomUUID();

/** Error text for the admin screens: the server message, never a technical trace (L08 §12). */
export function errorText(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return 'L’action n’a pas abouti. Vérifiez votre connexion, puis réessayez.';
}

/**
 * Native modal <dialog>: focus is trapped inside and Esc closes it.
 * `canClose = false` blocks Esc (e.g. until the passphrase is marked as noted).
 */
export function Modal({ title, onClose, canClose = true, children }: {
  title: string; onClose: () => void; canClose?: boolean; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      className="modal"
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault(); // React decides when the dialog disappears
        if (canClose) onClose();
      }}
    >
      <h2 id={titleId}>{title}</h2>
      {children}
    </dialog>
  );
}

/** "Confirm your identity" before a sensitive action (contracts §3.9, L04 U-03). */
function ConfirmIdentityDialog({ onDone }: { onDone: (confirmed: boolean) => void }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api.reauthenticate(password);
      onDone(true);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }

  return (
    <Modal title="Confirmez votre identité" onClose={() => onDone(false)}>
      <form className="modal-form" onSubmit={submit}>
        <p>Cette action est sensible. Retapez votre mot de passe pour continuer.</p>
        <label>
          Votre mot de passe
          <input type="password" autoComplete="current-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={() => onDone(false)}>Annuler</button>
          <button type="submit" className="btn btn-primary" disabled={busy || password.length === 0}>Confirmer</button>
        </div>
      </form>
    </Modal>
  );
}

/**
 * Runs an admin action. If the server answers REAUTH_REQUIRED, the identity dialog opens,
 * then the SAME action is replayed (same body, same idempotency key). Returns undefined
 * if the person cancels the dialog.
 */
export function useReauth() {
  const [waiting, setWaiting] = useState<((confirmed: boolean) => void) | null>(null);

  async function run<T>(action: () => Promise<T>): Promise<T | undefined> {
    try {
      return await action();
    } catch (error) {
      if (!(error instanceof ApiError && error.code === 'REAUTH_REQUIRED')) throw error;
      // useState stores a function only through an updater, hence `() => resolve`.
      const confirmed = await new Promise<boolean>((resolve) => setWaiting(() => resolve));
      setWaiting(null);
      return confirmed ? action() : undefined;
    }
  }

  const dialog = waiting ? <ConfirmIdentityDialog onDone={waiting} /> : null;
  return { run, dialog };
}

/** Temporary passphrase, shown ONCE (L05 §4.8 bis, mockup admin-droits.html). */
export function PassphraseDialog({ title, personName, passphrase, expiresAt, onClose }: {
  title: string; personName: string; passphrase: string; expiresAt: string; onClose: () => void;
}) {
  const [noted, setNoted] = useState(false);
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(passphrase);
      setCopied(true);
    } catch {
      setCopied(false); // clipboard refused: the person reads it from the screen
    }
  }

  return (
    <Modal title={title} onClose={onClose} canClose={noted}>
      <div className="modal-form">
        <p>Phrase de passe provisoire de <strong>{personName}</strong>, affichée <strong>une seule fois</strong> :</p>
        <div className="passphrase">
          <code>{passphrase}</code>
          <button type="button" className="btn" onClick={() => void copy()}>{copied ? 'Copiée ✓' : 'Copier'}</button>
        </div>
        <ul className="small">
          <li>Transmettez-la comme vous voulez : en personne, par appel, par SMS ou par messagerie.</li>
          <li>Elle ne sert qu’une fois : la personne devra la remplacer à sa première connexion.</li>
          <li>Valable jusqu’au {formatTimestamp(expiresAt)}. Si elle est perdue : « Réinitialiser le mot de passe ».</li>
        </ul>
        <label className="check">
          <input type="checkbox" checked={noted} onChange={(e) => setNoted(e.target.checked)} />
          J’ai noté la phrase de passe
        </label>
        <div className="modal-actions">
          <button type="button" className="btn btn-primary" disabled={!noted} onClick={onClose}>
            {noted ? 'Fermer' : 'Fermer (cochez d’abord la case)'}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/** Short confirmation ("Saved ✓") read aloud by screen readers. */
export function SuccessNotice({ text, onClose }: { text: string | null; onClose: () => void }) {
  if (!text) return null;
  return (
    <div className="toast" role="status">
      {text}
      <button className="btn-quiet toast-close" onClick={onClose} aria-label="Fermer le message">×</button>
    </div>
  );
}
