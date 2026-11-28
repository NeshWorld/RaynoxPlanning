export function AbsencesPage() {
  return (
    <section>
      <h1>Absences et congés</h1>
      <div className="empty-state">
        <p>Vue mensuelle et « Déclarer une absence » : prévues en phase 4 (L08 §9).</p>
        <p className="small muted">Deux catégories seulement, sans motif : Congés et Absent (D-012).</p>
      </div>
    </section>
  );
}

export function NotFoundPage() {
  return (
    <section className="empty-state">
      <p>Cette page n’existe pas.</p>
    </section>
  );
}
