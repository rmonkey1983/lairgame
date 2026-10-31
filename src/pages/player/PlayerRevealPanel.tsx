import type { PlayerFinalReveal, PlayerRevealAggregates, PlayerRevealKeyEvidence } from '../../domain/player/player.reveal'
import { PlayerAvatar } from './PlayerVisualPrimitives'

export default function PlayerRevealPanel({ reveal, aggregates, keyEvidence = [], liarAvatarPath = null }: { reveal: PlayerFinalReveal; aggregates?: PlayerRevealAggregates | null; keyEvidence?: readonly PlayerRevealKeyEvidence[]; liarAvatarPath?: string | null }) {
  if (reveal.source_kind === 'BBL_SCENARIO') {
    const mark = (value: boolean | null | undefined) => value === true ? '✓' : '✕'
    return <section className="player-primary-moment" aria-labelledby="reveal-title">
      <p className="player-overline">Verità</p>
      <div className="player-reveal-person"><PlayerAvatar name={reveal.liar_display_name} avatarPath={liarAvatarPath} size="lg" /><div><h2 id="reveal-title" className="mt-3 text-4xl font-semibold text-primary">Il Bugiardo era {reveal.liar_display_name}</h2></div></div>
      {reveal.reveal_narrative && <p className="mt-6 leading-7 text-text">{reveal.reveal_narrative}</p>}
      <div className="mt-8 grid gap-5 sm:grid-cols-2">
        <section aria-labelledby="reveal-who-title"><p className="text-sm uppercase tracking-[0.16em] text-muted">Chi</p><h3 id="reveal-who-title" className="mt-2 text-xl font-semibold text-primary">{reveal.liar_display_name}</h3></section>
        <section aria-labelledby="reveal-what-title"><p className="text-sm uppercase tracking-[0.16em] text-muted">Cosa</p><h3 id="reveal-what-title" className="mt-2 text-xl font-semibold text-primary">{reveal.correct_what_label}</h3></section>
        <section aria-labelledby="reveal-why-title"><p className="text-sm uppercase tracking-[0.16em] text-muted">Perché</p><h3 id="reveal-why-title" className="mt-2 text-xl font-semibold text-primary">{reveal.correct_why_label}</h3></section>
      </div>
      <section className="mt-8 border-t border-border pt-5" aria-labelledby="reveal-roles-title">
        <p className="text-sm uppercase tracking-[0.16em] text-muted">I ruoli</p>
        <h3 id="reveal-roles-title" className="sr-only">I ruoli della partita</h3>
        <ul className="mt-3 grid gap-2 text-text">
          <li>Bugiardo: {reveal.liar_display_name}</li>
          <li>Complice: {reveal.accomplice_display_name}</li>
          <li>Capro Espiatorio: {reveal.scapegoat_display_name}</li>
        </ul>
        {reveal.scapegoat_explanation && <p className="mt-4 leading-7 text-text">{reveal.scapegoat_explanation}</p>}
      </section>{aggregates && <RevealAggregatePanel aggregates={aggregates} />}{keyEvidence.length > 0 && <KeyEvidencePanel evidence={keyEvidence} />}
      <section className="mt-8 border-t border-border pt-5" aria-labelledby="reveal-theory-title">
        <p className="text-sm uppercase tracking-[0.16em] text-muted">La tua teoria</p>
        <h3 id="reveal-theory-title" className="mt-2 text-2xl font-semibold text-primary">{reveal.theory_submitted ? 'Il tuo risultato' : 'Non hai inviato una teoria finale.'}</h3>
        {reveal.theory_submitted && <div className="mt-4 grid gap-2 text-text">
          <p>CHI {mark(reveal.theory_who_correct)} · {reveal.theory_who_display_name}</p>
          <p>COSA {mark(reveal.theory_what_correct)} · {reveal.theory_what_label}</p>
          <p>PERCHÉ {mark(reveal.theory_why_correct)} · {reveal.theory_why_label}</p>
          <p className="mt-2 font-semibold text-primary">Hai ricostruito {reveal.theory_dimensions_correct ?? 0} su 3 elementi.</p>
        </div>}
      </section>
    </section>
  }

  return <section className="player-primary-moment" aria-labelledby="reveal-title">
    <p className="player-overline">Rivelazione</p>
    <div className="player-reveal-person"><PlayerAvatar name={reveal.liar_display_name} avatarPath={liarAvatarPath} size="lg" /><div><h2 id="reveal-title" className="mt-3 text-4xl font-semibold text-primary">Il bugiardo era {reveal.liar_display_name}</h2></div></div>
    <div className="mt-8 grid gap-6">
      <section aria-labelledby="reveal-vote-title" className="border-t border-border pt-5">
        <p className="text-sm uppercase tracking-[0.16em] text-muted">Il tuo voto</p>
        <h3 id="reveal-vote-title" className="mt-2 text-2xl font-semibold text-primary">{reveal.vote_target_display_name ?? 'Nessun voto registrato'}</h3>
        {reveal.vote_is_correct === true && <p className="mt-3 text-success">Hai indovinato.</p>}
        {reveal.vote_is_correct === false && <p className="mt-3 text-danger">Non era il Bugiardo.</p>}
      </section>
      <section aria-labelledby="reveal-truth-title" className="border-t border-border pt-5">
        <p className="text-sm uppercase tracking-[0.16em] text-muted">La verità</p>
        <h3 id="reveal-truth-title" className="mt-2 text-2xl font-semibold text-primary">La {reveal.controlled_lie_dimension} reale era {reveal.truthful_value}.</h3>
      </section>
      <section aria-labelledby="reveal-lie-title" className="border-t border-border pt-5">
        <p className="text-sm uppercase tracking-[0.16em] text-muted">La bugia</p>
        <h3 id="reveal-lie-title" className="mt-2 text-2xl font-semibold text-primary">Durante il gioco è stata trasformata in {reveal.altered_value}.</h3>
      </section>
      <div className="grid gap-5 border-t border-border pt-5 sm:grid-cols-2">
        <section aria-labelledby="reveal-accomplice-title"><p className="text-sm uppercase tracking-[0.16em] text-muted">Il complice</p><h3 id="reveal-accomplice-title" className="mt-2 text-xl font-semibold text-primary">{reveal.accomplice_display_name}</h3></section>
        <section aria-labelledby="reveal-scapegoat-title"><p className="text-sm uppercase tracking-[0.16em] text-muted">Il capro espiatorio</p><h3 id="reveal-scapegoat-title" className="mt-2 text-xl font-semibold text-primary">{reveal.scapegoat_display_name}</h3></section>
      </div>
    </div>{aggregates && <RevealAggregatePanel aggregates={aggregates} />}{keyEvidence.length > 0 && <KeyEvidencePanel evidence={keyEvidence} />}
  </section>
}

function KeyEvidencePanel({ evidence }: { evidence: readonly PlayerRevealKeyEvidence[] }) {
  return <section className="mt-8 border-t border-border pt-5" aria-labelledby="reveal-key-evidence-title"><p className="text-sm uppercase tracking-[0.16em] text-muted">Gli indizi decisivi che hai ricevuto</p><h3 id="reveal-key-evidence-title" className="mt-2 text-2xl font-semibold text-primary">Indizi chiave</h3><ul className="mt-4 grid gap-3 text-text">{evidence.map((item) => <li key={item.evidenceId}>{item.text}</li>)}</ul></section>
}

function RevealAggregatePanel({ aggregates }: { aggregates: PlayerRevealAggregates }) {
  return <section className="mt-8 border-t border-border pt-5" aria-labelledby="reveal-aggregate-title"><p className="text-sm uppercase tracking-[0.16em] text-muted">Il tavolo dopo il voto</p><h3 id="reveal-aggregate-title" className="mt-2 text-2xl font-semibold text-primary">Distribuzione delle teorie</h3><ul className="mt-4 grid gap-2 text-text">{aggregates.voteDistribution.map((vote) => <li key={vote.playerId}>{vote.displayName}: {vote.votes} voti</li>)}</ul><div className="mt-5"><p className="text-sm font-semibold text-primary">Quanto era sicuro il tavolo?</p><ul className="mt-2 grid gap-1 text-sm text-text"><li>Poco sicuro: {aggregates.confidenceDistribution.LOW ?? 0}</li><li>Abbastanza sicuro: {aggregates.confidenceDistribution.MEDIUM ?? 0}</li><li>Molto sicuro: {aggregates.confidenceDistribution.HIGH ?? 0}</li></ul></div>{aggregates.theoryChanges.length > 0 && <div className="mt-5"><p className="text-sm font-semibold text-primary">Cambio di teoria</p><ul className="mt-2 grid gap-2 text-sm text-text">{aggregates.theoryChanges.map((change, index) => <li key={`${String(change.tableNumber ?? index)}-${String(change.checkpoint ?? index)}`}>Il tavolo {String(change.tableNumber ?? '')} è passato da {String(change.initialPlayerName ?? 'un sospetto')} a {String(change.finalPlayerName ?? 'un altro sospetto')}.</li>)}</ul></div>}</section>
}
